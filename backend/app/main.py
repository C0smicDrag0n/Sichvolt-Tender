"""
FastAPI entrypoint for SichVolt Tender Intelligence Dashboard.
"""
from __future__ import annotations
from typing import Optional
import httpx
from fastapi import FastAPI, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .crawler import run_all_crawlers
from .database import get_stats, init_db, query_tenders
from .importer import import_csv_bytes, import_pdf_bytes
from .segments import SICHVOLT_PROFILE

app = FastAPI(title="SichVolt Tender Intelligence API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    init_db()


@app.get("/api/health")
def health():
    return {"status": "ok", "company": SICHVOLT_PROFILE["company"]}


@app.get("/api/profile")
def get_profile():
    return SICHVOLT_PROFILE


@app.get("/api/stats")
def stats():
    return get_stats()


@app.get("/api/tenders")
def list_tenders(
    business_unit: Optional[str] = None,
    sector: Optional[str] = None,
    region: Optional[str] = None,
    min_score: int = 0,
    search: Optional[str] = None,
    limit: int = 100,
):
    return {
        "tenders": query_tenders(
            business_unit=business_unit,
            sector=sector,
            region=region,
            min_score=min_score,
            search=search,
            limit=limit,
        )
    }


@app.post("/api/crawl")
async def trigger_crawl():
    return await run_all_crawlers()


@app.post("/api/import")
async def import_tender_file(
    file: UploadFile = File(...),
    region: str = Form("India Gov & PSU"),
):
    content = await file.read()
    fname = (file.filename or "").lower()
    if fname.endswith(".pdf"):
        return import_pdf_bytes(content, file.filename or "tender.pdf", region=region)
    return import_csv_bytes(content, source_name=f"CSV: {file.filename}", region=region)


class TranslateRequest(BaseModel):
    text: str
    target_lang: str = "en"


@app.post("/api/translate")
async def translate_text(req: TranslateRequest):
    if not req.text.strip():
        return {"translated_text": "", "detected_lang": "en"}
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                "https://translate.googleapis.com/translate_a/single",
                params={
                    "client": "gtx",
                    "sl": "auto",
                    "tl": req.target_lang,
                    "dt": "t",
                    "q": req.text[:1500],
                },
            )
            data = resp.json()
            translated = "".join(seg[0] for seg in data[0] if seg and seg[0])
            detected = data[2] if len(data) > 2 else "auto"
            return {"translated_text": translated, "detected_lang": detected}
    except Exception as exc:
        return {"translated_text": req.text, "detected_lang": "unknown", "error": str(exc)}
