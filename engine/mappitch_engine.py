#!/usr/bin/env python3
"""MapPitch Global Engine — White-Label Local SEO Audit, Scoring & Portal Builder.

Audits local business Google Business Profiles (US/UK/AU/SG/EU), calculates verifiable
GBP health scores (0-100), estimates modeled revenue leak & agency close EV ($ USD),
and exports a self-contained white-label pre-sales studio for Local SEO agencies.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import ipaddress
import json
import re
import shutil
import socket
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Optional

BASE_DIR = Path(__file__).resolve().parent.parent
SITE_SRC = BASE_DIR / "site"
DEMO_DATA_PATH = Path(__file__).resolve().parent / "demo_austin_clinics.json"

# Modeled average new-customer value by high-ticket local niche (USD)
NICHE_CUSTOMER_VALUE_USD: dict[str, int] = {
    "dental": 850,
    "medspa": 650,
    "roofing": 4200,
    "hvac": 1100,
    "law": 3500,
    "chiropractic": 700,
    "plumbing": 600,
    "auto": 550,
    "default": 750,
}


def _niche_key(niche: str) -> str:
    low = str(niche or "").lower()
    if any(k in low for k in ("dent", "ortho", "implant", "smile")):
        return "dental"
    if any(k in low for k in ("spa", "aesthet", "botox", "laser", "derma", "skin")):
        return "medspa"
    if any(k in low for k in ("roof", "siding", "gutter")):
        return "roofing"
    if any(k in low for k in ("hvac", "heating", "cooling", "air cond")):
        return "hvac"
    if any(k in low for k in ("law", "attorney", "legal", "injury")):
        return "law"
    if any(k in low for k in ("chiro", "physio", "spine")):
        return "chiropractic"
    if any(k in low for k in ("plumb", "drain", "sewer")):
        return "plumbing"
    if any(k in low for k in ("auto", "detail", "body shop", "mechanic")):
        return "auto"
    return "default"


def is_safe_public_url(url: str) -> bool:
    """SSRF guard: allow only public http/https hostnames (never loopback/private/link-local)."""
    try:
        parsed = urllib.parse.urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            return False
        infos = socket.getaddrinfo(parsed.hostname, None)
        for info in infos:
            ip = ipaddress.ip_address(info[4][0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                return False
        return True
    except (OSError, ValueError):
        return False


def check_website_status(url: str, timeout: float = 5.0) -> tuple[str, int]:
    """Return (website_kind, http_status) cleanly with SSRF protection."""
    clean = str(url or "").strip()
    if not clean:
        return "none", 0
    if not clean.startswith(("http://", "https://")):
        clean = "https://" + clean
    low = clean.lower()
    if any(s in low for s in ("facebook.com", "instagram.com", "linktr.ee", "yelp.com", "tiktok.com")):
        return "social_only", 200
    if not is_safe_public_url(clean):
        return "blocked", 0
    req = urllib.request.Request(clean, method="HEAD", headers={"User-Agent": "MapPitchAuditor/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            code = int(getattr(resp, "status", 200) or 200)
            return ("healthy" if code < 400 else "broken"), code
    except urllib.error.HTTPError as err:
        return ("broken" if err.code >= 400 else "healthy"), int(err.code)
    except Exception:
        return "broken", 503


def audit_business(raw: dict[str, Any], retainer_usd: int = 1500) -> dict[str, Any]:
    """Score a single Google Business Profile (0-100) and compute verifiable gaps & agency EV."""
    name = str(raw.get("name") or "").strip()
    city = str(raw.get("city") or "").strip()
    niche = str(raw.get("niche") or raw.get("primary_category") or "Local Business").strip()
    rating = round(max(0.0, min(5.0, float(raw.get("rating") or 0.0))), 1)
    reviews = max(0, int(raw.get("reviews") or 0))
    claimed = raw.get("claimed")
    web_kind = str(raw.get("website_kind") or ("healthy" if raw.get("website") else "none")).strip().lower()
    web_code = int(raw.get("web_http_code") or (200 if web_kind == "healthy" else 0))
    cat_count = max(1, int(raw.get("category_count") or 1))
    desc_len = max(0, int(raw.get("description_len") or 0))
    has_services = bool(raw.get("has_services_menu"))
    reply_rate = max(0.0, min(100.0, float(raw.get("reply_rate_pct") or 0.0)))
    unreplied_low = max(0, int(raw.get("unreplied_low_star") or 0))
    hours_days = max(0, min(7, int(raw.get("hours_days") or 0)))
    photo_count = max(0, int(raw.get("photo_count") or 0))
    competitors_3mi = max(0, int(raw.get("competitors_3mi") or 8))

    gaps: list[dict[str, Any]] = []
    score = 0

    # 1. Ownership / Claimed (20 pts)
    if claimed is True:
        score += 20
    elif claimed is False:
        gaps.append({
            "code": "unclaimed",
            "severity": "critical",
            "title": "Unclaimed Google Business Profile",
            "detail": "Profile is not owner-verified. Competitors or random users can edit hours/phone, and owner cannot reply to reviews.",
            "impact_pts": 20,
        })
    else:
        score += 8

    # 2. Website & HTTP Health (15 pts)
    if web_kind == "healthy":
        score += 15
    elif web_kind == "social_only":
        score += 7
        gaps.append({
            "code": "social_web",
            "severity": "medium",
            "title": "Website links to social page instead of booking site",
            "detail": "High-intent searchers drop off when forced into a social feed instead of a direct booking/service page.",
            "impact_pts": 8,
        })
    elif web_kind == "broken":
        gaps.append({
            "code": "broken_web",
            "severity": "critical",
            "title": f"Broken Website Link (HTTP {web_code or 404})",
            "detail": "Prospects clicking the Website button on Google Maps hit a dead or error page and immediately call the next listing.",
            "impact_pts": 15,
        })
    else:
        gaps.append({
            "code": "no_web",
            "severity": "high",
            "title": "Missing Website / Booking URL",
            "detail": "No clickable website or booking link configured on Google Business Profile.",
            "impact_pts": 15,
        })

    # 3. Secondary Categories (15 pts)
    if cat_count >= 4:
        score += 15
    elif cat_count >= 2:
        score += 9
        gaps.append({
            "code": "few_cats",
            "severity": "medium",
            "title": f"Only {cat_count} GBP categories configured",
            "detail": "Missing high-margin secondary service categories limits Local Pack visibility for specific treatment/service queries.",
            "impact_pts": 6,
        })
    else:
        score += 4
        gaps.append({
            "code": "single_cat",
            "severity": "high",
            "title": "Only 1 Primary Category (Missing Secondary Keywords)",
            "detail": "Profile competes on a single broad label while top-3 Map Pack rivals capture 4-6 high-intent secondary searches.",
            "impact_pts": 11,
        })

    # 4. SEO Description (15 pts)
    if desc_len >= 450:
        score += 15
    elif desc_len >= 180:
        score += 9
    else:
        score += 3 if desc_len > 0 else 0
        gaps.append({
            "code": "weak_desc",
            "severity": "medium",
            "title": "Empty or Thin Business Description" if desc_len == 0 else f"Short Business Description ({desc_len}/750 chars)",
            "detail": "Under-utilizing the 750-character local SEO description field hurts relevance signals for neighborhood + service searches.",
            "impact_pts": 12 if desc_len == 0 else 8,
        })

    # 5. Services / Price Transparency (10 pts)
    if has_services:
        score += 10
    else:
        gaps.append({
            "code": "no_services",
            "severity": "high",
            "title": "Services & Pricing Tab Empty",
            "detail": "High-intent mobile searchers skip listings without structured services listed in Google Maps.",
            "impact_pts": 10,
        })

    # 6. Reviews & Owner Response Rate (15 pts)
    rev_pts = 0
    if reviews >= 80 and rating >= 4.4:
        rev_pts += 7
    elif reviews >= 25 and rating >= 4.1:
        rev_pts += 5
    else:
        rev_pts += 2
    if reply_rate >= 70 and unreplied_low == 0:
        rev_pts += 8
    elif reply_rate >= 30 and unreplied_low <= 1:
        rev_pts += 4
    score += rev_pts
    if unreplied_low > 0:
        gaps.append({
            "code": "unreplied_low",
            "severity": "critical" if unreplied_low >= 3 else "high",
            "title": f"{unreplied_low} Unreplied 1-3 Star Reviews Visible",
            "detail": "Prospects sort by 'Lowest' reviews first. Unanswered negative complaints directly suppress call and direction click-through.",
            "impact_pts": min(12, 4 + unreplied_low * 2),
        })
    elif reply_rate < 25:
        gaps.append({
            "code": "low_reply_rate",
            "severity": "medium",
            "title": f"Low Owner Review Reply Rate ({round(reply_rate)}%)",
            "detail": "Google rewards active owner engagement; silent listings lose trust against responsive local competitors.",
            "impact_pts": 6,
        })

    # 7. Hours & Visual Freshness (10 pts)
    comp_pts = (5 if hours_days >= 6 else (3 if hours_days >= 4 else 0)) + (5 if photo_count >= 20 else (3 if photo_count >= 8 else 1))
    score += comp_pts
    if hours_days < 5 or photo_count < 8:
        gaps.append({
            "code": "thin_visuals",
            "severity": "medium",
            "title": "Incomplete Hours or Thin Photo Gallery",
            "detail": f"Listing shows {hours_days} operating days and {photo_count} photos — below Local Pack trust baseline.",
            "impact_pts": 10 - comp_pts,
        })

    score = max(12, min(98, int(score)))
    projected_score = min(96, max(score + 22, 88))
    severity_rank = {"critical": 3, "high": 2, "medium": 1}
    gaps.sort(key=lambda g: (severity_rank.get(g["severity"], 0), g["impact_pts"]), reverse=True)

    # Modeled agency close probability & monthly customer revenue leak (transparently illustrative)
    niche_k = _niche_key(niche)
    cust_val = NICHE_CUSTOMER_VALUE_USD[niche_k]
    damage_factor = max(0.15, (100 - score) / 100.0)
    missed_leads_mo = max(2, round(damage_factor * (6 + min(14, reviews / 35.0))))
    modeled_leak_usd = int(round(missed_leads_mo * cust_val * 0.45 / 50.0) * 50)

    p_reply = 0.11 + (0.07 if claimed is False else 0.0) + (0.06 if web_kind == "broken" else 0.0) + (0.04 if unreplied_low >= 2 else 0.0)
    p_close_given_reply = 0.14 + (0.06 if score < 55 else 0.0) + (0.04 if reviews >= 40 else 0.0)
    close_prob_pct = round(min(18.0, p_reply * p_close_given_reply * 100.0), 1)
    # 6-month agency LTV EV per prospect pitched
    expected_deal_ev_usd = int(round((close_prob_pct / 100.0) * retainer_usd * 6))

    tier = "S" if (score <= 52 and (claimed is False or web_kind == "broken" or unreplied_low >= 2)) else ("A" if score <= 68 else "B")

    return {
        "id": str(raw.get("id") or re.sub(r"[^a-z0-9]+", "-", f"{name}-{city}".lower()).strip("-")),
        "name": name,
        "city": city,
        "neighborhood": str(raw.get("neighborhood") or city).strip(),
        "niche": niche,
        "primary_category": str(raw.get("primary_category") or niche).strip(),
        "suggested_categories": raw.get("suggested_categories") or [],
        "rating": rating,
        "reviews": reviews,
        "claimed": claimed,
        "website": str(raw.get("website") or "").strip(),
        "website_kind": web_kind,
        "web_http_code": web_code,
        "phone": str(raw.get("phone") or "").strip(),
        "email": str(raw.get("email") or "").strip(),
        "place_id": str(raw.get("place_id") or "").strip(),
        "maps_url": str(raw.get("maps_url") or f"https://www.google.com/maps/search/?api=1&query={urllib.parse.quote(name + ' ' + city)}"),
        "category_count": cat_count,
        "description_len": desc_len,
        "has_services_menu": has_services,
        "reply_rate_pct": round(reply_rate, 1),
        "unreplied_low_star": unreplied_low,
        "hours_days": hours_days,
        "photo_count": photo_count,
        "competitors_3mi": competitors_3mi,
        "top_competitor": str(raw.get("top_competitor") or "").strip(),
        "sample_low_review": raw.get("sample_low_review") or None,
        "health_score": score,
        "projected_score": projected_score,
        "tier": tier,
        "gaps": gaps,
        "modeled_missed_leads_mo": missed_leads_mo,
        "modeled_monthly_leak_usd": modeled_leak_usd,
        "customer_ltv_usd": cust_val,
        "close_prob_pct": close_prob_pct,
        "agency_ev_6m_usd": expected_deal_ev_usd,
    }


def load_raw_prospects(input_path: Optional[Path] = None) -> list[dict[str, Any]]:
    path = input_path or DEMO_DATA_PATH
    if path.suffix.lower() == ".csv":
        with path.open("r", encoding="utf-8-sig", newline="") as fh:
            rows = []
            for r in csv.DictReader(fh):
                claimed_raw = str(r.get("claimed") or "").strip().lower()
                claimed = True if claimed_raw in ("true", "1", "yes") else (False if claimed_raw in ("false", "0", "no") else None)
                rows.append({
                    "id": r.get("id") or "",
                    "name": r.get("name") or r.get("business_name") or "",
                    "city": r.get("city") or "",
                    "neighborhood": r.get("neighborhood") or r.get("city") or "",
                    "niche": r.get("niche") or r.get("category") or "Local Business",
                    "primary_category": r.get("primary_category") or r.get("category") or "",
                    "rating": float(r.get("rating") or 0),
                    "reviews": int(float(r.get("reviews") or 0)),
                    "claimed": claimed,
                    "website": r.get("website") or "",
                    "phone": r.get("phone") or "",
                    "email": r.get("email") or "",
                    "place_id": r.get("place_id") or "",
                    "category_count": int(float(r.get("category_count") or 1)),
                    "description_len": int(float(r.get("description_len") or 0)),
                    "has_services_menu": str(r.get("has_services_menu") or "").lower() in ("true", "1", "yes"),
                    "reply_rate_pct": float(r.get("reply_rate_pct") or 0),
                    "unreplied_low_star": int(float(r.get("unreplied_low_star") or 0)),
                    "hours_days": int(float(r.get("hours_days") or 5)),
                    "photo_count": int(float(r.get("photo_count") or 5)),
                })
            return [x for x in rows if x["name"]]
    data = json.loads(path.read_text(encoding="utf-8"))
    return data if isinstance(data, list) else data.get("prospects", [])


def build_white_label_portal(
    *,
    out_dir: Path,
    agency_name: str = "Apex Local Digital",
    agency_color: str = "#D9481E",
    retainer_usd: int = 1500,
    sender_name: str = "Alex Morgan",
    sender_email: str = "alex@apexlocal.co",
    city_label: str = "Austin, TX",
    niche_label: str = "Dental & Medspa Clinics",
    input_path: Optional[Path] = None,
    check_web: bool = False,
) -> dict[str, Any]:
    raw_list = load_raw_prospects(input_path)
    audited: list[dict[str, Any]] = []
    for raw in raw_list:
        item = dict(raw)
        if check_web and item.get("website"):
            wk, code = check_website_status(str(item["website"]))
            item["website_kind"] = wk
            item["web_http_code"] = code
        audited.append(audit_business(item, retainer_usd=retainer_usd))

    audited.sort(key=lambda x: (x["agency_ev_6m_usd"], -x["health_score"], x["reviews"]), reverse=True)

    payload = {
        "generated_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "is_illustrative_demo": input_path is None,
        "brand": {
            "agency_name": agency_name,
            "accent_color": agency_color,
            "retainer_usd": retainer_usd,
            "sender_name": sender_name,
            "sender_email": sender_email,
            "city_label": city_label,
            "niche_label": niche_label,
        },
        "summary": {
            "total": len(audited),
            "tier_s": sum(1 for x in audited if x["tier"] == "S"),
            "unclaimed": sum(1 for x in audited if x["claimed"] is False),
            "broken_web": sum(1 for x in audited if x["website_kind"] == "broken"),
            "unreplied_low": sum(1 for x in audited if x["unreplied_low_star"] > 0),
            "avg_score": round(sum(x["health_score"] for x in audited) / max(1, len(audited))),
            "total_ev_6m_usd": sum(x["agency_ev_6m_usd"] for x in audited),
        },
        "prospects": audited,
    }

    out_dir.mkdir(parents=True, exist_ok=True)
    if SITE_SRC.exists() and SITE_SRC.resolve() != out_dir.resolve():
        for src_file in SITE_SRC.iterdir():
            dst = out_dir / src_file.name
            if src_file.is_dir():
                shutil.copytree(src_file, dst, dirs_exist_ok=True)
            else:
                shutil.copy2(src_file, dst)

    (out_dir / "data.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    (out_dir / ".nojekyll").write_text("", encoding="utf-8")
    return payload["summary"]


def main() -> None:
    ap = argparse.ArgumentParser(description="MapPitch Global White-Label Local SEO Engine")
    ap.add_argument("--input", type=Path, default=None, help="Input CSV/JSON of scraped businesses (defaults to Austin TX demo dataset)")
    ap.add_argument("--out", type=Path, default=SITE_SRC, help="Output directory for white-label portal")
    ap.add_argument("--agency", type=str, default="Apex Local Digital", help="Agency brand name")
    ap.add_argument("--color", type=str, default="#D9481E", help="Agency hex accent color")
    ap.add_argument("--retainer", type=int, default=1500, help="Monthly agency retainer price in USD")
    ap.add_argument("--sender", type=str, default="Alex Morgan", help="Agency founder/sender name")
    ap.add_argument("--email", type=str, default="alex@apexlocal.co", help="Agency contact email")
    ap.add_argument("--city", type=str, default="Austin, TX", help="Target city label")
    ap.add_argument("--niche", type=str, default="Dental & Medspa Clinics", help="Target niche label")
    ap.add_argument("--check-web", action="store_true", help="Run live HTTP HEAD checks on prospect websites")
    args = ap.parse_args()

    summary = build_white_label_portal(
        out_dir=args.out,
        agency_name=args.agency,
        agency_color=args.color,
        retainer_usd=args.retainer,
        sender_name=args.sender,
        sender_email=args.email,
        city_label=args.city,
        niche_label=args.niche,
        input_path=args.input,
        check_web=args.check_web,
    )
    print(
        f"Built MapPitch portal in {args.out}: {summary['total']} prospects | "
        f"Tier S={summary['tier_s']} | Unclaimed={summary['unclaimed']} | "
        f"Broken Web={summary['broken_web']} | Avg Score={summary['avg_score']}/100"
    )


if __name__ == "__main__":
    main()
