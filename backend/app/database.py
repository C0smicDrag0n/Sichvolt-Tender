"""
SQLite database layer for SichVolt Tender Intelligence.
"""
from __future__ import annotations
import json
import sqlite3
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

DB_PATH = (
    Path("/tmp/sichvolt_tenders.db")
    if os.environ.get("VERCEL")
    else Path(__file__).resolve().parent.parent / "sichvolt_tenders.db"
)


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = get_conn()
    cur = conn.cursor()
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS tenders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            external_id TEXT UNIQUE,
            title TEXT NOT NULL,
            organization TEXT,
            source_name TEXT NOT NULL,
            source_region TEXT NOT NULL,
            url TEXT,
            published_date TEXT,
            deadline_date TEXT,
            estimated_value TEXT,
            currency TEXT,
            description TEXT,
            business_unit TEXT,
            matched_series TEXT,
            relevance_score INTEGER DEFAULT 0,
            matched_keywords TEXT,
            sectors TEXT,
            status TEXT DEFAULT 'Open',
            ingest_type TEXT DEFAULT 'crawled',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS crawl_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            source_name TEXT NOT NULL,
            status TEXT NOT NULL,
            items_found INTEGER DEFAULT 0,
            items_matched INTEGER DEFAULT 0,
            message TEXT,
            crawled_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    conn.commit()
    conn.close()


def upsert_tender(tender: Dict[str, Any]) -> bool:
    """Insert or update a tender by external_id. Returns True if newly inserted."""
    conn = get_conn()
    cur = conn.cursor()
    cur.execute("SELECT id FROM tenders WHERE external_id = ?", (tender["external_id"],))
    exists = cur.fetchone() is not None

    cur.execute(
        """
        INSERT INTO tenders (
            external_id, title, organization, source_name, source_region, url,
            published_date, deadline_date, estimated_value, currency, description,
            business_unit, matched_series, relevance_score, matched_keywords,
            sectors, status, ingest_type
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(external_id) DO UPDATE SET
            title = excluded.title,
            organization = excluded.organization,
            deadline_date = excluded.deadline_date,
            relevance_score = excluded.relevance_score,
            business_unit = excluded.business_unit,
            matched_series = excluded.matched_series,
            matched_keywords = excluded.matched_keywords,
            sectors = excluded.sectors,
            status = excluded.status
        """,
        (
            tender["external_id"],
            tender["title"],
            tender.get("organization", ""),
            tender["source_name"],
            tender["source_region"],
            tender.get("url", ""),
            tender.get("published_date", ""),
            tender.get("deadline_date", ""),
            tender.get("estimated_value", ""),
            tender.get("currency", ""),
            tender.get("description", ""),
            tender.get("business_unit", "General Segment"),
            json.dumps(tender.get("matched_series", [])),
            tender.get("relevance_score", 0),
            json.dumps(tender.get("matched_keywords", [])),
            json.dumps(tender.get("sectors", [])),
            tender.get("status", "Open"),
            tender.get("ingest_type", "crawled"),
        ),
    )
    conn.commit()
    conn.close()
    return not exists


def log_crawl(source_name: str, status: str, items_found: int, items_matched: int, message: str = "") -> None:
    conn = get_conn()
    conn.execute(
        """
        INSERT INTO crawl_logs (source_name, status, items_found, items_matched, message)
        VALUES (?, ?, ?, ?, ?)
        """,
        (source_name, status, items_found, items_matched, message),
    )
    conn.commit()
    conn.close()


def query_tenders(
    business_unit: Optional[str] = None,
    sector: Optional[str] = None,
    region: Optional[str] = None,
    min_score: int = 0,
    search: Optional[str] = None,
    limit: int = 100,
) -> List[Dict[str, Any]]:
    conn = get_conn()
    sql = "SELECT * FROM tenders WHERE relevance_score >= ?"
    params: List[Any] = [min_score]

    if business_unit and business_unit != "ALL":
        sql += " AND business_unit = ?"
        params.append(business_unit)
    if region and region != "ALL":
        sql += " AND source_region = ?"
        params.append(region)
    if sector and sector != "ALL":
        sql += " AND sectors LIKE ?"
        params.append(f"%{sector}%")
    if search:
        sql += " AND (title LIKE ? OR description LIKE ? OR organization LIKE ? OR matched_keywords LIKE ?)"
        q = f"%{search}%"
        params.extend([q, q, q, q])

    sql += " ORDER BY relevance_score DESC, id DESC LIMIT ?"
    params.append(limit)

    rows = conn.execute(sql, params).fetchall()
    conn.close()

    results = []
    for r in rows:
        d = dict(r)
        for jf in ("matched_series", "matched_keywords", "sectors"):
            try:
                d[jf] = json.loads(d[jf] or "[]")
            except Exception:
                d[jf] = []
        results.append(d)
    return results


def get_stats() -> Dict[str, Any]:
    conn = get_conn()
    total = conn.execute("SELECT COUNT(*) FROM tenders").fetchone()[0]
    high_rel = conn.execute("SELECT COUNT(*) FROM tenders WHERE relevance_score >= 60").fetchone()[0]
    by_bu = conn.execute(
        "SELECT business_unit, COUNT(*) as cnt FROM tenders GROUP BY business_unit"
    ).fetchall()
    by_region = conn.execute(
        "SELECT source_region, COUNT(*) as cnt FROM tenders GROUP BY source_region"
    ).fetchall()
    recent_logs = conn.execute(
        "SELECT * FROM crawl_logs ORDER BY id DESC LIMIT 12"
    ).fetchall()
    conn.close()

    return {
        "total_tenders": total,
        "high_relevance": high_rel,
        "by_business_unit": {r["business_unit"]: r["cnt"] for r in by_bu},
        "by_region": {r["source_region"]: r["cnt"] for r in by_region},
        "recent_crawl_logs": [dict(r) for r in recent_logs],
    }
