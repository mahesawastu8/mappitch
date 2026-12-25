"""GBP Audit Scoring, SSRF-Safe Website Checker, and Universal Scraper Adapters.

Supports direct imports from:
- gosom/google-maps-scraper (GitHub open-source Go scraper)
- Outscraper Google Maps CSV/JSON exports
- Apify / generic local business CSV/JSON exports
"""

from __future__ import annotations

import ipaddress
import re
import socket
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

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

SOCIAL_DOMAINS = (
    "facebook.com",
    "instagram.com",
    "linktr.ee",
    "yelp.com",
    "tiktok.com",
)


def detect_niche_key(niche: str) -> str:
    low = str(niche or "").lower()
    mapping = (
        ("dental", ("dent", "ortho", "implant", "smile")),
        ("medspa", ("spa", "aesthet", "botox", "laser", "derma", "skin")),
        ("roofing", ("roof", "siding", "gutter")),
        ("hvac", ("hvac", "heating", "cooling", "air cond")),
        ("law", ("law", "attorney", "legal", "injury")),
        ("chiropractic", ("chiro", "physio", "spine")),
        ("plumbing", ("plumb", "drain", "sewer")),
        ("auto", ("auto", "detail", "body shop", "mechanic")),
    )
    for key, tokens in mapping:
        if any(tok in low for tok in tokens):
            return key
    return "default"


def is_safe_public_url(url: str) -> bool:
    """SSRF guard: reject non-HTTP(S) schemes and private/loopback/link-local IPs."""
    try:
        parsed = urllib.parse.urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            return False
        for info in socket.getaddrinfo(parsed.hostname, None):
            ip = ipaddress.ip_address(info[4][0])
            if (
                ip.is_private
                or ip.is_loopback
                or ip.is_link_local
                or ip.is_reserved
                or ip.is_multicast
            ):
                return False
        return True
    except (OSError, ValueError):
        return False


def check_website_status(url: str, timeout: float = 5.0) -> tuple[str, int]:
    """Return (website_kind, http_status) with SSRF guard."""
    clean = str(url or "").strip()
    if not clean:
        return "none", 0
    if not clean.startswith(("http://", "https://")):
        clean = "https://" + clean
    if any(dom in clean.lower() for dom in SOCIAL_DOMAINS):
        return "social_only", 200
    if not is_safe_public_url(clean):
        return "blocked", 0
    req = urllib.request.Request(
        clean,
        method="HEAD",
        headers={"User-Agent": "MapPitchAuditor/2.0"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            code = int(getattr(resp, "status", 200) or 200)
            return ("healthy" if code < 400 else "broken"), code
    except urllib.error.HTTPError as err:
        return ("broken" if err.code >= 400 else "healthy"), int(err.code)
    except Exception:
        return "broken", 503


def _to_int(val: Any, default: int = 0) -> int:
    try:
        return int(float(str(val or "").replace(",", "").strip()))
    except (TypeError, ValueError):
        return default


def _to_float(val: Any, default: float = 0.0) -> float:
    try:
        return float(str(val or "").replace(",", ".").strip())
    except (TypeError, ValueError):
        return default


def _parse_claimed(row: dict[str, Any]) -> bool | None:
    if "claimed" in row and row["claimed"] is not None and str(row["claimed"]).strip() != "":
        low = str(row["claimed"]).strip().lower()
        if low in ("true", "1", "yes", "verified", "claimed"):
            return True
        if low in ("false", "0", "no", "unclaimed"):
            return False
    owner_st = str(row.get("owner_status") or row.get("verified") or "").strip().lower()
    if owner_st:
        if any(tok in owner_st for tok in ("unclaimed", "claim this", "false", "no")):
            return False
        if any(tok in owner_st for tok in ("claimed", "verified", "true", "yes")):
            return True
    return None


def _count_categories(row: dict[str, Any]) -> int:
    if row.get("category_count"):
        return max(1, _to_int(row.get("category_count"), 1))
    cats = row.get("categories") or row.get("subtypes") or ""
    if isinstance(cats, list):
        return max(1, len([c for c in cats if str(c).strip()]))
    parts = [p.strip() for p in re.split(r"[,;|]+", str(cats)) if p.strip()]
    return max(1, len(parts))


def _first_email(raw: Any) -> str:
    if isinstance(raw, list):
        raw = raw[0] if raw else ""
    parts = [p.strip() for p in re.split(r"[,;\s]+", str(raw or "")) if "@" in p]
    return parts[0] if parts else ""


def normalize_scraped_row(row: dict[str, Any]) -> dict[str, Any]:
    """Normalize a row from gosom/google-maps-scraper, Outscraper, Apify, or MapPitch."""
    name = str(row.get("name") or row.get("business_name") or row.get("title") or "").strip()
    city = str(row.get("city") or row.get("municipality") or "").strip()
    state = str(row.get("state") or row.get("us_state") or "").strip()
    city_full = f"{city}, {state}" if (city and state and state.lower() not in city.lower()) else (city or state)
    website = str(row.get("website") or row.get("web_site") or row.get("site") or "").strip()
    web_kind = str(row.get("website_kind") or "").strip().lower()
    if not web_kind:
        if not website:
            web_kind = "none"
        elif any(dom in website.lower() for dom in SOCIAL_DOMAINS):
            web_kind = "social_only"
        else:
            web_kind = "healthy"

    desc = str(row.get("description") or "").strip()
    desc_len = _to_int(row.get("description_len"), len(desc))
    low_rev_sum = (
        _to_int(row.get("reviews_per_score_1"))
        + _to_int(row.get("reviews_per_score_2"))
        + _to_int(row.get("reviews_per_score_3"))
    )
    unreplied_low = _to_int(row.get("unreplied_low_star"), min(6, low_rev_sum))
    hours_raw = row.get("hours") or row.get("working_hours") or ""
    hours_days = _to_int(row.get("hours_days"), 6 if hours_raw else 5)
    has_services = bool(
        row.get("has_services_menu")
        or row.get("menu_link")
        or row.get("reservation_link")
        or row.get("order_links")
    )
    primary_cat = str(
        row.get("primary_category") or row.get("category") or row.get("type") or "Local Business"
    ).strip()

    return {
        "id": str(row.get("id") or "").strip(),
        "name": name,
        "city": city_full,
        "neighborhood": str(row.get("neighborhood") or row.get("borough") or city or city_full).strip(),
        "niche": str(row.get("niche") or primary_cat).strip(),
        "primary_category": primary_cat,
        "suggested_categories": row.get("suggested_categories") or [],
        "rating": _to_float(row.get("rating"), 0.0),
        "reviews": _to_int(row.get("reviews") or row.get("reviews_count"), 0),
        "claimed": _parse_claimed(row),
        "website": website,
        "website_kind": web_kind,
        "web_http_code": _to_int(row.get("web_http_code"), 200 if web_kind == "healthy" else 0),
        "phone": str(row.get("phone") or "").strip(),
        "email": _first_email(row.get("email") or row.get("emails")),
        "place_id": str(row.get("place_id") or "").strip(),
        "maps_url": str(row.get("maps_url") or row.get("location_link") or "").strip(),
        "category_count": _count_categories(row),
        "description_len": desc_len,
        "has_services_menu": has_services,
        "reply_rate_pct": _to_float(row.get("reply_rate_pct"), 0.0),
        "unreplied_low_star": unreplied_low,
        "hours_days": hours_days,
        "photo_count": _to_int(row.get("photo_count") or row.get("photos_count"), 6),
        "competitors_3mi": _to_int(row.get("competitors_3mi"), 14),
        "top_competitor": str(row.get("top_competitor") or "").strip(),
        "sample_low_review": row.get("sample_low_review"),
    }


def _score_profile_dimensions(norm: dict[str, Any]) -> tuple[int, list[dict[str, Any]]]:
    gaps: list[dict[str, Any]] = []
    score = 0
    claimed = norm["claimed"]
    web_kind = norm["website_kind"]
    web_code = norm["web_http_code"]
    cat_count = max(1, int(norm["category_count"]))
    desc_len = max(0, int(norm["description_len"]))
    reply_rate = max(0.0, min(100.0, float(norm["reply_rate_pct"])))
    unreplied_low = max(0, int(norm["unreplied_low_star"]))

    if claimed is True:
        score += 20
    elif claimed is False:
        gaps.append({
            "code": "unclaimed",
            "severity": "critical",
            "title": "Unclaimed Google Business Profile",
            "detail": "Not owner-verified. Anyone can suggest edits to hours/phone, and owner cannot reply to reviews.",
            "impact_pts": 20,
        })
    else:
        score += 8

    if web_kind == "healthy":
        score += 15
    elif web_kind == "social_only":
        score += 7
        gaps.append({
            "code": "social_web",
            "severity": "medium",
            "title": "Website links to social page instead of booking site",
            "detail": "High-intent searchers drop off when sent to a social feed instead of a booking page.",
            "impact_pts": 8,
        })
    elif web_kind == "broken":
        gaps.append({
            "code": "broken_web",
            "severity": "critical",
            "title": f"Broken Website Link (HTTP {web_code or 404})",
            "detail": "Prospects clicking Website on Google Maps hit a dead page and call the next listing.",
            "impact_pts": 15,
        })
    else:
        gaps.append({
            "code": "no_web",
            "severity": "high",
            "title": "Missing Website / Booking URL",
            "detail": "No clickable website or booking URL configured on Google Business Profile.",
            "impact_pts": 15,
        })

    if cat_count >= 4:
        score += 15
    elif cat_count >= 2:
        score += 9
        gaps.append({
            "code": "few_cats",
            "severity": "medium",
            "title": f"Only {cat_count} GBP categories configured",
            "detail": "Missing secondary service categories limits Local Pack visibility for high-ticket queries.",
            "impact_pts": 6,
        })
    else:
        score += 4
        gaps.append({
            "code": "single_cat",
            "severity": "high",
            "title": "Only 1 Primary Category (Missing Secondary Keywords)",
            "detail": "Top-3 Map Pack rivals capture 4-6 high-intent secondary service searches.",
            "impact_pts": 11,
        })

    if desc_len >= 450:
        score += 15
    elif desc_len >= 180:
        score += 9
    else:
        score += 3 if desc_len > 0 else 0
        gaps.append({
            "code": "weak_desc",
            "severity": "medium",
            "title": "Empty Business Description" if desc_len == 0 else f"Short Description ({desc_len}/750 chars)",
            "detail": "Under-utilizing the 750-character description weakens neighborhood + service relevance.",
            "impact_pts": 12 if desc_len == 0 else 8,
        })

    if norm["has_services_menu"]:
        score += 10
    else:
        gaps.append({
            "code": "no_services",
            "severity": "high",
            "title": "Services & Pricing Tab Empty",
            "detail": "Mobile searchers skip listings without structured services listed in Google Maps.",
            "impact_pts": 10,
        })

    rev_pts = (7 if (norm["reviews"] >= 80 and norm["rating"] >= 4.4) else (5 if norm["reviews"] >= 25 else 2))
    rev_pts += (8 if (reply_rate >= 70 and unreplied_low == 0) else (4 if reply_rate >= 30 else 0))
    score += rev_pts
    if unreplied_low > 0:
        gaps.append({
            "code": "unreplied_low",
            "severity": "critical" if unreplied_low >= 3 else "high",
            "title": f"{unreplied_low} Unreplied 1-3 Star Reviews Visible",
            "detail": "Unanswered negative reviews at the top of the Lowest filter suppress call click-through.",
            "impact_pts": min(12, 4 + unreplied_low * 2),
        })
    elif reply_rate < 25:
        gaps.append({
            "code": "low_reply_rate",
            "severity": "medium",
            "title": f"Low Owner Review Reply Rate ({round(reply_rate)}%)",
            "detail": "Silent listings lose trust against responsive competitors in the same 3-mile radius.",
            "impact_pts": 6,
        })

    hours_days = max(0, min(7, int(norm["hours_days"])))
    photos = max(0, int(norm["photo_count"]))
    comp_pts = (5 if hours_days >= 6 else (3 if hours_days >= 4 else 0)) + (5 if photos >= 20 else (3 if photos >= 8 else 1))
    score += comp_pts
    if hours_days < 5 or photos < 8:
        gaps.append({
            "code": "thin_visuals",
            "severity": "medium",
            "title": "Incomplete Hours or Thin Photo Gallery",
            "detail": f"Listing shows {hours_days} operating days and {photos} photos — below Local Pack trust baseline.",
            "impact_pts": 10 - comp_pts,
        })

    sev_rank = {"critical": 3, "high": 2, "medium": 1}
    gaps.sort(key=lambda g: (sev_rank.get(g["severity"], 0), g["impact_pts"]), reverse=True)
    return max(12, min(98, int(score))), gaps


def audit_business(raw: dict[str, Any], retainer_usd: int = 1500) -> dict[str, Any]:
    """Audit a single local business and compute health score, gaps, and agency EV."""
    norm = normalize_scraped_row(raw)
    score, gaps = _score_profile_dimensions(norm)
    projected = min(96, max(score + 22, 88))

    cust_val = NICHE_CUSTOMER_VALUE_USD[detect_niche_key(norm["niche"])]
    damage = max(0.15, (100 - score) / 100.0)
    missed_leads = max(2, round(damage * (6 + min(14, norm["reviews"] / 35.0))))
    modeled_leak = int(round(missed_leads * cust_val * 0.45 / 50.0) * 50)

    p_reply = (
        0.11
        + (0.07 if norm["claimed"] is False else 0.0)
        + (0.06 if norm["website_kind"] == "broken" else 0.0)
        + (0.04 if norm["unreplied_low_star"] >= 2 else 0.0)
    )
    p_close = 0.14 + (0.06 if score < 55 else 0.0) + (0.04 if norm["reviews"] >= 40 else 0.0)
    close_prob = round(min(18.0, p_reply * p_close * 100.0), 1)
    ev_6m = int(round((close_prob / 100.0) * retainer_usd * 6))
    tier = (
        "S"
        if (score <= 52 and (norm["claimed"] is False or norm["website_kind"] == "broken" or norm["unreplied_low_star"] >= 2))
        else ("A" if score <= 68 else "B")
    )
    slug = norm["id"] or re.sub(r"[^a-z0-9]+", "-", f"{norm['name']}-{norm['city']}".lower()).strip("-")
    maps_url = norm["maps_url"] or f"https://www.google.com/maps/search/?api=1&query={urllib.parse.quote(norm['name'] + ' ' + norm['city'])}"

    return {
        **norm,
        "id": slug,
        "rating": round(max(0.0, min(5.0, float(norm["rating"]))), 1),
        "maps_url": maps_url,
        "health_score": score,
        "projected_score": projected,
        "tier": tier,
        "gaps": gaps,
        "modeled_missed_leads_mo": missed_leads,
        "modeled_monthly_leak_usd": modeled_leak,
        "customer_ltv_usd": cust_val,
        "close_prob_pct": close_prob,
        "agency_ev_6m_usd": ev_6m,
    }
