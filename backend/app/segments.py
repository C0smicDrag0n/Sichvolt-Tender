"""
SichVolt India Private Limited — Product & Segment Taxonomy
Derived from SichVolt Product Write-up PDF.
"""
from __future__ import annotations
import re
from typing import Dict, List, Tuple

SICHVOLT_PROFILE = {
    "company": "SICHVOLT India Private Limited",
    "certifications": ["ISO 9001", "ISO 14001", "ISO 45001", "Make in India"],
    "target_sectors": [
        "Power",
        "Mining",
        "Ports",
        "Railways",
        "Infrastructure",
        "Heavy Industries",
    ],
    "business_units": [
        {
            "id": "BU1",
            "name": "Industrial Plugs & Sockets",
            "short_name": "Plugs & Sockets",
            "series": [
                {
                    "code": "6100/2 Series",
                    "description": "High-Ampere Low Voltage up to 1.0 kV (200A, 250A, 320A, 400A, 500A; future 800A)",
                    "applications": ["Industrial", "Shore Power"],
                    "standards": ["IEC 60309-1", "IEC 60309-5", "IEC 80005-3"],
                },
                {
                    "code": "6100/3 Series",
                    "description": "Medium Voltage 7.2 kV & 12 kV (125A, 250A, 350A, 500A)",
                    "applications": ["Industrial", "Shore Power"],
                    "standards": ["IEC 60309-1", "IEC 62613-2", "IEC 80005-1"],
                },
                {
                    "code": "6100/1 Series",
                    "description": "Standard Low Voltage up to 1.0 kV (16A, 32A, 63A, 125A) & Phase III Hazardous-Area (Zone 1 & Zone 2)",
                    "applications": ["Industrial", "Hazardous-Area"],
                    "standards": ["IEC 60309-1", "IEC 60309-2", "CE", "BIS/ISI", "IRS", "DNV"],
                },
            ],
            "keywords": [
                "industrial plug", "industrial socket", "plug and socket", "plugs & sockets",
                "high ampere connector", "high-ampere connector", "shore power", "cold ironing",
                "iec 60309", "iec 80005", "iec 62613", "power connector", "reefer socket",
                "crane power connector", "medium voltage connector", "heavy duty connector",
                "200a", "250a", "320a", "400a", "500a", "7.2 kv", "12 kv", "125a", "63a",
                "receptacle", "interlocked socket", "shore connection",
                "plug", "socket", "connector", "switchgear", "power distribution",
                "substation", "electrification", "feeder", "electrical supply",
            ],
        },
        {
            "id": "BU2",
            "name": "Industrial Stainless Steel Enclosure Systems",
            "short_name": "SS Enclosures",
            "series": [
                {
                    "code": "9100/1 Series",
                    "description": "Safe-Area Stainless Steel Enclosures (IP66 / IP67, 24 Sizes, TÜV tested)",
                    "applications": ["Safe-Area Industrial"],
                    "standards": ["IP66", "IP67", "CE", "TÜV"],
                },
                {
                    "code": "9100/2 & 9100/3 Series",
                    "description": "Hazardous-Area Enclosures (Ex e & Ex i, 24 Sizes)",
                    "applications": ["Hazardous-Area", "Zone 1", "Zone 2"],
                    "standards": ["ATEX", "IECEx", "PESO", "CMRI", "BIS/ISI", "CE"],
                },
            ],
            "keywords": [
                "stainless steel enclosure", "ss enclosure", "junction box", "terminal box",
                "ip66", "ip67", "ex e", "ex i", "flameproof enclosure", "explosion proof enclosure",
                "atex enclosure", "iecex enclosure", "peso", "cmri", "control cabinet",
                "instrumentation enclosure", "weatherproof enclosure", "nema 4x",
                "electrical enclosure", "ss316", "ss304",
                "enclosure", "cabinet", "control panel", "distribution board", "panel board",
                "stainless steel", "metering box",
            ],
        },
        {
            "id": "BU3",
            "name": "Industrial LED Lighting Systems",
            "short_name": "Hazardous LED Lighting",
            "series": [
                {
                    "code": "3100/1 Series",
                    "description": "Hazardous-Area LED Lighting (25W, 40W, 60W, 80W, 100W, Zone 1 & Zone 2, Stainless Steel zero-welding)",
                    "applications": ["Zone 1", "Zone 2", "Hazardous-Area"],
                    "standards": ["ATEX", "IECEx", "PESO", "CE"],
                },
            ],
            "keywords": [
                "hazardous area led", "hazardous-area led", "explosion proof led", "flameproof led",
                "zone 1", "zone 2", "atex led", "iecex led", "industrial led lighting",
                "floodlight", "well glass", "bulkhead", "high bay", "25w", "40w", "60w", "80w", "100w",
                "ex-proof light", "mining light", "port lighting", "refinery lighting",
                "led", "lighting", "luminaire", "luminaires", "illumination", "street light",
            ],
        },
    ],
}

SECTOR_KEYWORDS: Dict[str, List[str]] = {
    "Power": ["power", "substation", "ntpc", "grid", "transformer", "switchgear", "thermal", "solar", "hydro", "electricity"],
    "Mining": ["mining", "coal", "cil", "ncl", "secl", "mcl", "wcl", "bccl", "mine", "quarry", "mineral"],
    "Ports": ["port", "shore power", "marine", "dock", "shipyard", "harbour", "harbor", "berth", "terminal", "vessel", "maritime"],
    "Railways": ["railway", "railways", "ireps", "loco", "metro", "traction", "rolling stock", "coach", "station"],
    "Infrastructure": ["infrastructure", "tunnel", "highway", "airport", "smart city", "epc", "construction", "metro rail"],
    "Heavy Industries": ["steel", "sail", "refinery", "iocl", "bpcl", "hpcl", "ongc", "chemical", "petrochemical", "cement", "heavy industry", "plant"],
}


def classify_tender(title: str, description: str = "") -> Dict:
    """
    Score and classify a tender against SichVolt's 3 Business Units and Target Sectors.
    Returns dict with business_unit, matched_series, relevance_score, matched_keywords, sectors.
    """
    text = f"{title} {description}".lower()

    best_bu = "General Segment"
    best_score = 0
    matched_kws: List[str] = []
    matched_series: List[str] = []

    for bu in SICHVOLT_PROFILE["business_units"]:
        bu_hits = []
        for kw in bu["keywords"]:
            if re.search(r"\b" + re.escape(kw) + r"\b", text) or (len(kw) > 5 and kw in text):
                bu_hits.append(kw)

        if bu_hits:
            # Base score: 45 + 12 per unique keyword, capped at 95 before sector boost
            score = min(95, 45 + len(bu_hits) * 12)
            if score > best_score:
                best_score = score
                best_bu = bu["id"]
                matched_kws = bu_hits[:8]
                matched_series = [s["code"] for s in bu["series"]]

    # Sector matching
    matched_sectors = []
    for sector, kws in SECTOR_KEYWORDS.items():
        if any(kw in text for kw in kws):
            matched_sectors.append(sector)

    if matched_sectors and best_score > 0:
        best_score = min(100, best_score + 5)
    elif matched_sectors and best_score == 0:
        best_score = 25  # Sector match only

    return {
        "business_unit": best_bu,
        "matched_series": matched_series,
        "relevance_score": best_score,
        "matched_keywords": matched_kws,
        "sectors": matched_sectors if matched_sectors else ["Infrastructure"],
    }
