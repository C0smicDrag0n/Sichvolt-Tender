"""
CSV and PDF Tender Importer for SichVolt Tender Intelligence.
Allows users to import tender exports from CAPTCHA-gated portals (GeM, CPPP, IREPS, etc.).
"""
from __future__ import annotations
import csv
import hashlib
import io
from typing import Any, Dict, List
from pypdf import PdfReader

from .database import log_crawl, upsert_tender
from .segments import classify_tender


def _hash_id(prefix: str, text: str) -> str:
    return hashlib.sha256(f"{prefix}|{text}".encode("utf-8", errors="ignore")).hexdigest()[:16]


def import_csv_bytes(content: bytes, source_name: str = "CSV Import", region: str = "India Gov & PSU") -> Dict[str, Any]:
    text = content.decode("utf-8", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    total = 0
    matched = 0

    for row in reader:
        total += 1
        # Flexible column mapping
        title = (
            row.get("title")
            or row.get("Title")
            or row.get("Tender Title")
            or row.get("Work Description")
            or row.get("subject")
            or f"Imported Tender #{total}"
        ).strip()
        org = (row.get("organization") or row.get("Organization") or row.get("Department") or "Imported Portal").strip()
        desc = (row.get("description") or row.get("Description") or row.get("Details") or "").strip()
        url = (row.get("url") or row.get("URL") or row.get("Link") or "").strip()
        deadline = (row.get("deadline") or row.get("Closing Date") or row.get("Bid End Date") or "Check Document").strip()
        val = (row.get("value") or row.get("Estimated Value") or "N/A").strip()

        cls = classify_tender(title, desc)
        if cls["relevance_score"] >= 15:
            matched += 1
        upsert_tender({
            "external_id": _hash_id("csv", f"{title}|{org}|{deadline}"),
            "title": title,
            "organization": org,
            "source_name": source_name,
            "source_region": region,
            "url": url,
            "published_date": "",
            "deadline_date": deadline,
            "estimated_value": val,
            "currency": "INR" if region == "India Gov & PSU" else "USD",
            "description": desc[:600],
            **cls,
            "status": "Open",
            "ingest_type": "imported_csv",
        })

    log_crawl(source_name, "imported", total, matched, f"Imported {total} rows from CSV")
    return {"total": total, "matched": matched}


def import_pdf_bytes(content: bytes, filename: str, region: str = "India Gov & PSU") -> Dict[str, Any]:
    reader = PdfReader(io.BytesIO(content))
    full_text = "\n".join(page.extract_text() or "" for page in reader.pages)
    lines = [ln.strip() for ln in full_text.splitlines() if ln.strip()]
    title = lines[0][:140] if lines else filename
    desc = " ".join(lines[1:12])[:600]

    cls = classify_tender(title, full_text[:3000])
    upsert_tender({
        "external_id": _hash_id("pdf", f"{filename}|{title}"),
        "title": title,
        "organization": f"PDF: {filename}",
        "source_name": "PDF Tender Import",
        "source_region": region,
        "url": "",
        "published_date": "",
        "deadline_date": "See PDF",
        "estimated_value": "N/A",
        "currency": "INR" if region == "India Gov & PSU" else "USD",
        "description": desc,
        **cls,
        "status": "Open",
        "ingest_type": "imported_pdf",
    })
    log_crawl("PDF Tender Import", "imported", 1, 1 if cls["relevance_score"] > 0 else 0, f"Imported {filename}")
    return {"total": 1, "matched": 1 if cls["relevance_score"] > 0 else 0, "title": title, "classification": cls}
