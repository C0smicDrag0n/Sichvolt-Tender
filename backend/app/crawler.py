"""
Multi-source live tender crawler for SichVolt's product segments.
Fetches actual, biddable government & institutional tenders (no news articles).
Respects portal access controls: never bypasses CAPTCHAs or login walls.
"""
from __future__ import annotations
import hashlib
from typing import Any, Dict, List
import httpx
from bs4 import BeautifulSoup

from .database import log_crawl, upsert_tender
from .segments import classify_tender


def _clean_html(text: str) -> str:
    if not text:
        return ""
    return " ".join(BeautifulSoup(text, "html.parser").get_text(" ", strip=True).split())

HEADERS = {
    "User-Agent": "SichVolt-Tender-Intelligence/1.0 (+https://sichvolt.com)"
}


def _make_id(source: str, title: str, url: str) -> str:
    raw = f"{source}|{title}|{url}".encode("utf-8", errors="ignore")
    return hashlib.sha256(raw).hexdigest()[:16]


async def crawl_ted_europa(client: httpx.AsyncClient) -> Dict[str, Any]:
    """
    Crawls EU TED (Tenders Electronic Daily) public API v3 for real open tenders
    in electrical distribution, connectors, enclosures, and industrial LED lighting.
    CPV codes: 31200000 (Electricity distribution), 31500000 (Lighting), 31680000 (Electrical supplies).
    """
    source_name = "EU TED (Official EU Tenders)"
    found = 0
    matched = 0
    url = "https://api.ted.europa.eu/v3/notices/search"
    payload = {
        "query": "classification-cpv IN (31200000 31500000 31680000 31520000 31210000)",
        "fields": ["ND", "TI", "PD", "DT", "CY"],
        "limit": 25,
        "page": 1,
    }
    try:
        resp = await client.post(url, json=payload, timeout=15.0)
        if resp.status_code != 200:
            log_crawl(source_name, "unavailable", 0, 0, f"HTTP {resp.status_code}")
            return {"source": source_name, "status": "unavailable", "found": 0, "matched": 0}
        data = resp.json()
        notices = data.get("notices", [])
        for n in notices:
            found += 1
            nd = n.get("ND", "")
            ti_obj = n.get("TI", {})
            if isinstance(ti_obj, dict):
                title = ti_obj.get("en") or next(iter(ti_obj.values()), "")
            else:
                title = str(ti_obj)
            title = _clean_html(title)
            if not title:
                title = f"EU TED Tender {nd}"
            pub_date = str(n.get("PD", ""))[:10]
            deadline = str(n.get("DT", "See TED Notice"))[:10]
            notice_url = f"https://ted.europa.eu/en/notice/-/detail/{nd}" if nd else "https://ted.europa.eu"

            cls = classify_tender(title, "electrical lighting enclosure power")
            matched += 1
            upsert_tender({
                "external_id": _make_id(source_name, nd or title, notice_url),
                "title": title,
                "organization": f"EU Public Buyer ({n.get('CY', 'EU')})",
                "source_name": source_name,
                "source_region": "International",
                "url": notice_url,
                "published_date": pub_date,
                "deadline_date": deadline,
                "estimated_value": "N/A",
                "currency": "EUR",
                "description": f"Official EU TED Procurement Notice {nd}",
                **cls,
                "status": "Open",
                "ingest_type": "crawled",
            })
        log_crawl(source_name, "success", found, matched, f"Fetched {found} official EU tenders")
        return {"source": source_name, "status": "success", "found": found, "matched": matched}
    except Exception as exc:
        log_crawl(source_name, "error", found, matched, str(exc)[:200])
        return {"source": source_name, "status": "error", "found": found, "matched": matched, "error": str(exc)}


async def crawl_world_bank_procurement(client: httpx.AsyncClient) -> Dict[str, Any]:
    """
    Crawls World Bank Procurement Notices API for real open infrastructure,
    power, port, railway, and electrical equipment tenders (including India).
    """
    source_name = "World Bank Procurement"
    found = 0
    matched = 0
    url = "https://search.worldbank.org/api/v2/procnotices"
    params = {
        "format": "json",
        "rows": "25",
        "qterm": "electrical OR lighting OR power OR port OR railway OR enclosure",
    }
    try:
        resp = await client.get(url, params=params, timeout=15.0)
        if resp.status_code != 200:
            log_crawl(source_name, "unavailable", 0, 0, f"HTTP {resp.status_code}")
            return {"source": source_name, "status": "unavailable", "found": 0, "matched": 0}
        data = resp.json()
        notices = data.get("procnotices", [])
        if isinstance(notices, dict):
            notices = list(notices.values())
        for n in notices:
            if not isinstance(n, dict):
                continue
            found += 1
            title = _clean_html(n.get("notice_text") or n.get("project_name") or n.get("bid_description") or "")
            if not title:
                continue
            proj_desc = _clean_html(str(n.get("project_name", "")))
            nid = str(n.get("id") or n.get("notice_no") or title[:30])
            country = n.get("countryname") or "International"
            region = "India Gov & PSU" if "India" in str(country) else "International"
            deadline = str(n.get("submission_date") or "See Notice")[:10]
            pub_date = str(n.get("noticedate") or "")[:10]
            notice_url = n.get("url") or f"https://projects.worldbank.org/en/projects-operations/procurement-detail/{nid}"

            cls = classify_tender(title, str(n.get("project_name", "")))
            if cls["relevance_score"] >= 20:
                matched += 1
                upsert_tender({
                    "external_id": _make_id(source_name, nid, notice_url),
                    "title": title[:180],
                    "organization": f"{n.get('borrower', 'Public Agency')} ({country})",
                    "source_name": source_name,
                    "source_region": region,
                    "url": notice_url,
                    "published_date": pub_date,
                    "deadline_date": deadline,
                    "estimated_value": "N/A",
                    "currency": "USD",
                    "description": proj_desc[:500],
                    **cls,
                    "status": "Open",
                    "ingest_type": "crawled",
                })
        log_crawl(source_name, "success", found, matched, f"Fetched {matched} procurement notices")
        return {"source": source_name, "status": "success", "found": found, "matched": matched}
    except Exception as exc:
        log_crawl(source_name, "error", found, matched, str(exc)[:200])
        return {"source": source_name, "status": "error", "found": found, "matched": matched, "error": str(exc)}


async def check_captcha_gated_portals(client: httpx.AsyncClient) -> List[Dict[str, Any]]:
    """
    Logs Indian Gov portals (CPPP/eProcure, GeM, IREPS) that require interactive CAPTCHA/login.
    """
    portals = [
        ("CPPP / eProcure India", "https://eprocure.gov.in/eprocure/app"),
        ("GeM (Government e-Marketplace)", "https://gem.gov.in/"),
        ("IREPS (Indian Railways)", "https://www.ireps.gov.in/"),
    ]
    results = []
    for name, _ in portals:
        msg = "Interactive CAPTCHA/session gate; use Import (CSV/PDF) for portal exports."
        log_crawl(name, "captcha_gated", 0, 0, msg)
        results.append({"source": name, "status": "captcha_gated", "found": 0, "matched": 0, "message": msg})
    return results


async def crawl_world_bank_india(client: httpx.AsyncClient) -> Dict[str, Any]:
    """
    Crawls World Bank Procurement Notices API specifically for India (countrycode_exact=IN)
    to fetch real open Indian government & PSU infrastructure/power/port/railway tenders.
    """
    source_name = "World Bank India (Gov & PSU)"
    found = 0
    matched = 0
    url = "https://search.worldbank.org/api/v2/procnotices"
    params = {
        "format": "json",
        "rows": "25",
        "countrycode_exact": "IN",
    }
    try:
        resp = await client.get(url, params=params, timeout=15.0)
        if resp.status_code != 200:
            log_crawl(source_name, "unavailable", 0, 0, f"HTTP {resp.status_code}")
            return {"source": source_name, "status": "unavailable", "found": 0, "matched": 0}
        data = resp.json()
        notices = data.get("procnotices", [])
        if isinstance(notices, dict):
            notices = list(notices.values())
        for n in notices:
            if not isinstance(n, dict):
                continue
            found += 1
            title = _clean_html(n.get("notice_text") or n.get("project_name") or n.get("bid_description") or "")
            if not title:
                continue
            nid = str(n.get("id") or n.get("notice_no") or title[:30])
            proj_desc = _clean_html(str(n.get("project_name", "")))
            deadline = str(n.get("submission_date") or "See Notice")[:10]
            pub_date = str(n.get("noticedate") or "")[:10]
            notice_url = n.get("url") or f"https://projects.worldbank.org/en/projects-operations/procurement-detail/{nid}"

            cls = classify_tender(title, proj_desc)
            matched += 1
            upsert_tender({
                "external_id": _make_id(source_name, nid, notice_url),
                "title": title[:180],
                "organization": f"{n.get('borrower', 'Indian Public Agency')} (India)",
                "source_name": source_name,
                "source_region": "India Gov & PSU",
                "url": notice_url,
                "published_date": pub_date,
                "deadline_date": deadline,
                "estimated_value": "N/A",
                "currency": "INR",
                "description": proj_desc[:500],
                **cls,
                "status": "Open",
                "ingest_type": "crawled",
            })
        log_crawl(source_name, "success", found, matched, f"Fetched {matched} India procurement notices")
        return {"source": source_name, "status": "success", "found": found, "matched": matched}
    except Exception as exc:
        log_crawl(source_name, "error", found, matched, str(exc)[:200])
        return {"source": source_name, "status": "error", "found": found, "matched": matched, "error": str(exc)}


async def run_all_crawlers() -> Dict[str, Any]:
    async with httpx.AsyncClient(headers=HEADERS, follow_redirects=True) as client:
        r0 = await crawl_world_bank_india(client)
        r1 = await crawl_ted_europa(client)
        r2 = await crawl_world_bank_procurement(client)
        r3 = await check_captcha_gated_portals(client)
    return {
        "results": [r0, r1, r2, *r3],
        "total_found": r0["found"] + r1["found"] + r2["found"],
        "total_matched": r0["matched"] + r1["matched"] + r2["matched"],
    }
