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

_UNSAFE_SCHEME_RE = re.compile(
    r"^(?:javascript|data|file|vbscript|mailto|tel|ftp|blob|about):",
    re.IGNORECASE,
)
_CSV_FORMULA_RE = re.compile(r"^[\t\r ]*[=+\-@]")


def csv_safe_cell(val: Any) -> Any:
    """Neutralize spreadsheet formula injection in CSV string cells."""
    if isinstance(val, str) and (
        val.startswith(("\t", "\r")) or _CSV_FORMULA_RE.match(val)
    ):
        return "'" + val
    return val


def prepare_http_url(url: str) -> str:
    """Prepend https:// only when no scheme is present and input is not an unsafe scheme."""
    clean = str(url or "").strip()
    if not clean:
        return ""
    if "://" not in clean:
        if _UNSAFE_SCHEME_RE.match(clean):
            return clean
        head = clean.split("/", 1)[0]
        if ":" in head:
            before_colon, after_colon = head.split(":", 1)
            if "." not in before_colon and not after_colon.isdigit():
                return clean
        clean = "https://" + clean
    return clean


def _is_social_host(url: str) -> bool:
    parsed = urllib.parse.urlparse(url)
    host = (parsed.hostname or "").lower().rstrip(".")
    if not host:
        return False
    return any(host == dom or host.endswith("." + dom) for dom in SOCIAL_DOMAINS)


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
    """SSRF guard: reject non-HTTP(S) schemes and non-global/private/CGNAT/loopback IPs."""
    try:
        parsed = urllib.parse.urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            return False
        infos = socket.getaddrinfo(parsed.hostname, None)
        if not infos:
            return False
        for info in infos:
            ip = ipaddress.ip_address(info[4][0])
            if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
                ip = ip.ipv4_mapped
            if (
                not ip.is_global
                or ip.is_private
                or ip.is_loopback
                or ip.is_link_local
                or ip.is_reserved
                or ip.is_multicast
                or ip.is_unspecified
            ):
                return False
        return True
    except (OSError, ValueError):
        return False


class _SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Re-validate redirect targets against SSRF rules before following."""

    def redirect_request(
        self,
        req: urllib.request.Request,
        fp: Any,
        code: int,
        msg: str,
        headers: Any,
        newurl: str,
    ) -> urllib.request.Request | None:
        target = urllib.parse.urljoin(req.full_url, newurl)
        if not is_safe_public_url(target):
            raise urllib.error.URLError("Unsafe redirect target")
        return super().redirect_request(req, fp, code, msg, headers, target)


def check_website_status(url: str, timeout: float = 5.0) -> tuple[str, int]:
    """Return (website_kind, http_status) with SSRF + redirect guard and GET fallback."""
    raw = str(url or "").strip()
    if not raw:
        return "none", 0
    clean = prepare_http_url(raw)
    parsed = urllib.parse.urlparse(clean)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return "blocked", 0
    if _is_social_host(clean):
        return "social_only", 200
    if not is_safe_public_url(clean):
        return "blocked", 0

    opener = urllib.request.build_opener(_SafeRedirectHandler)
    headers = {"User-Agent": "MapPitchAuditor/2.0"}

    def _try_get() -> tuple[str, int]:
        get_req = urllib.request.Request(clean, method="GET", headers=headers)
        try:
            with opener.open(get_req, timeout=timeout) as resp:
                resp.read(4096)
                code = int(getattr(resp, "status", 200) or 200)
                return ("healthy" if code < 400 else "broken"), code
        except urllib.error.HTTPError as get_err:
            code = int(get_err.code)
            get_err.close()
            return ("broken" if code >= 400 else "healthy"), code
        except urllib.error.URLError as get_url_err:
            if "Unsafe redirect target" in str(get_url_err.reason):
                return "blocked", 0
            return "broken", 503
        except Exception:
            return "broken", 503

    req = urllib.request.Request(clean, method="HEAD", headers=headers)
    try:
        with opener.open(req, timeout=timeout) as resp:
            code = int(getattr(resp, "status", 200) or 200)
            if code in (403, 405, 501):
                return _try_get()
            kind = "healthy" if code < 400 else "broken"
            return kind, code
    except urllib.error.HTTPError as err:
        code = int(err.code)
        err.close()
        if code in (403, 405, 501):
            return _try_get()
        kind = "broken" if code >= 400 else "healthy"
        return kind, code
    except urllib.error.URLError as url_err:
        if "Unsafe redirect target" in str(url_err.reason):
            return "blocked", 0
        return "broken", 503
    except Exception:
        return "broken", 503


def _parse_bool(val: Any) -> bool:
    if isinstance(val, bool):
        return val
    low = str(val or "").strip().lower()
    if low in ("true", "1", "yes", "y"):
        return True
    if low in ("false", "0", "no", "n", ""):
        return False
    return False


def _to_int(val: Any, default: int = 0) -> int:
    if val is None or isinstance(val, bool):
        return default
    s = str(val).replace(",", "").strip()
    if not s:
        return default
    try:
        return int(float(s))
    except (TypeError, ValueError):
        return default


def _to_float(val: Any, default: float = 0.0) -> float:
    if val is None or isinstance(val, bool):
        return default
    s = str(val).replace(",", ".").strip()
    if not s:
        return default
    try:
        return float(s)
    except (TypeError, ValueError):
        return default


def _parse_claimed(row: dict[str, Any]) -> bool | None:
    if (
        "claimed" in row
        and row["claimed"] is not None
        and str(row["claimed"]).strip() != ""
    ):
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
    name = str(
        row.get("name") or row.get("business_name") or row.get("title") or ""
    ).strip()
    city = str(row.get("city") or row.get("municipality") or "").strip()
    state = str(row.get("state") or row.get("us_state") or "").strip()
    if city and state and state.lower() not in city.lower():
        city_full = f"{city}, {state}"
    else:
        city_full = city or state
    website = str(
        row.get("website") or row.get("web_site") or row.get("site") or ""
    ).strip()
    web_kind = str(row.get("website_kind") or "").strip().lower()
    if not web_kind:
        if not website:
            web_kind = "none"
        elif _is_social_host(prepare_http_url(website)):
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
    has_services = (
        _parse_bool(row.get("has_services_menu"))
        or bool(str(row.get("menu_link") or "").strip())
        or bool(str(row.get("reservation_link") or "").strip())
        or bool(str(row.get("order_links") or "").strip())
    )
    primary_cat = str(
        row.get("primary_category")
        or row.get("category")
        or row.get("type")
        or "Local Business"
    ).strip()

    raw_reviews = row.get("reviews")
    if raw_reviews is None or str(raw_reviews).strip() == "":
        raw_reviews = row.get("reviews_count")
    raw_photos = row.get("photo_count")
    if raw_photos is None or str(raw_photos).strip() == "":
        raw_photos = row.get("photos_count")
    raw_maps_url = str(row.get("maps_url") or row.get("location_link") or "").strip()
    safe_maps_url = (
        raw_maps_url
        if raw_maps_url.lower().startswith(("http://", "https://"))
        else ""
    )

    default_http = 200 if web_kind == "healthy" else 0
    return {
        "id": str(row.get("id") or "").strip(),
        "name": name,
        "city": city_full,
        "neighborhood": str(
            row.get("neighborhood") or row.get("borough") or city or city_full
        ).strip(),
        "niche": str(row.get("niche") or primary_cat).strip(),
        "primary_category": primary_cat,
        "suggested_categories": row.get("suggested_categories") or [],
        "rating": _to_float(row.get("rating"), 0.0),
        "reviews": _to_int(raw_reviews, 0),
        "claimed": _parse_claimed(row),
        "website": website,
        "website_kind": web_kind,
        "web_http_code": _to_int(row.get("web_http_code"), default_http),
        "phone": str(row.get("phone") or "").strip(),
        "email": _first_email(row.get("email") or row.get("emails")),
        "place_id": str(row.get("place_id") or "").strip(),
        "maps_url": safe_maps_url,
        "category_count": _count_categories(row),
        "description_len": desc_len,
        "has_services_menu": has_services,
        "reply_rate_pct": _to_float(row.get("reply_rate_pct"), 0.0),
        "unreplied_low_star": unreplied_low,
        "hours_days": hours_days,
        "photo_count": _to_int(raw_photos, 6),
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
        gaps.append(
            {
                "code": "unclaimed",
                "severity": "critical",
                "title": "Unclaimed Google Business Profile",
                "detail": (
                    "Not owner-verified. Anyone can suggest edits to hours/phone, "
                    "and owner cannot reply to reviews."
                ),
                "impact_pts": 20,
            }
        )
    else:
        score += 8

    if web_kind == "healthy":
        score += 15
    elif web_kind == "social_only":
        score += 7
        gaps.append(
            {
                "code": "social_web",
                "severity": "medium",
                "title": "Website links to social page instead of booking site",
                "detail": (
                    "High-intent searchers drop off when sent to a social feed "
                    "instead of a booking page."
                ),
                "impact_pts": 8,
            }
        )
    elif web_kind == "broken":
        gaps.append(
            {
                "code": "broken_web",
                "severity": "critical",
                "title": f"Broken Website Link (HTTP {web_code or 404})",
                "detail": (
                    "Prospects clicking Website on Google Maps hit a dead page "
                    "and call the next listing."
                ),
                "impact_pts": 15,
            }
        )
    else:
        gaps.append(
            {
                "code": "no_web",
                "severity": "high",
                "title": "Missing Website / Booking URL",
                "detail": (
                    "No clickable website or booking URL configured on "
                    "Google Business Profile."
                ),
                "impact_pts": 15,
            }
        )

    if cat_count >= 4:
        score += 15
    elif cat_count >= 2:
        score += 9
        gaps.append(
            {
                "code": "few_cats",
                "severity": "medium",
                "title": f"Only {cat_count} GBP categories configured",
                "detail": (
                    "Missing secondary service categories limits Local Pack "
                    "visibility for high-ticket queries."
                ),
                "impact_pts": 6,
            }
        )
    else:
        score += 4
        gaps.append(
            {
                "code": "single_cat",
                "severity": "high",
                "title": "Only 1 Primary Category (Missing Secondary Keywords)",
                "detail": (
                    "Top-3 Map Pack rivals capture 4-6 high-intent secondary "
                    "service searches."
                ),
                "impact_pts": 11,
            }
        )

    if desc_len >= 450:
        score += 15
    elif desc_len >= 180:
        score += 9
    else:
        score += 3 if desc_len > 0 else 0
        desc_title = (
            "Empty Business Description"
            if desc_len == 0
            else f"Short Description ({desc_len}/750 chars)"
        )
        gaps.append(
            {
                "code": "weak_desc",
                "severity": "medium",
                "title": desc_title,
                "detail": (
                    "Under-utilizing the 750-character description weakens "
                    "neighborhood + service relevance."
                ),
                "impact_pts": 12 if desc_len == 0 else 8,
            }
        )

    if norm["has_services_menu"]:
        score += 10
    else:
        gaps.append(
            {
                "code": "no_services",
                "severity": "high",
                "title": "Services & Pricing Tab Empty",
                "detail": (
                    "Mobile searchers skip listings without structured services "
                    "listed in Google Maps."
                ),
                "impact_pts": 10,
            }
        )

    if norm["reviews"] >= 80 and norm["rating"] >= 4.4:
        rev_pts = 7
    elif norm["reviews"] >= 25:
        rev_pts = 5
    else:
        rev_pts = 2
    if reply_rate >= 70 and unreplied_low == 0:
        rev_pts += 8
    elif reply_rate >= 30:
        rev_pts += 4
    score += rev_pts
    if unreplied_low > 0:
        gaps.append(
            {
                "code": "unreplied_low",
                "severity": "critical" if unreplied_low >= 3 else "high",
                "title": f"{unreplied_low} Unreplied 1-3 Star Reviews Visible",
                "detail": (
                    "Unanswered negative reviews at the top of the Lowest filter "
                    "suppress call click-through."
                ),
                "impact_pts": min(12, 4 + unreplied_low * 2),
            }
        )
    elif reply_rate < 25:
        gaps.append(
            {
                "code": "low_reply_rate",
                "severity": "medium",
                "title": f"Low Owner Review Reply Rate ({round(reply_rate)}%)",
                "detail": (
                    "Silent listings lose trust against responsive competitors "
                    "in the same 3-mile radius."
                ),
                "impact_pts": 6,
            }
        )

    hours_days = max(0, min(7, int(norm["hours_days"])))
    photos = max(0, int(norm["photo_count"]))
    hours_pts = 5 if hours_days >= 6 else (3 if hours_days >= 4 else 0)
    photo_pts = 5 if photos >= 20 else (3 if photos >= 8 else 1)
    comp_pts = hours_pts + photo_pts
    score += comp_pts
    if hours_days < 5 or photos < 8:
        gaps.append(
            {
                "code": "thin_visuals",
                "severity": "medium",
                "title": "Incomplete Hours or Thin Photo Gallery",
                "detail": (
                    f"Listing shows {hours_days} operating days and {photos} photos "
                    "— below Local Pack trust baseline."
                ),
                "impact_pts": 10 - comp_pts,
            }
        )

    sev_rank = {"critical": 3, "high": 2, "medium": 1}
    gaps.sort(
        key=lambda g: (sev_rank.get(g["severity"], 0), g["impact_pts"]),
        reverse=True,
    )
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
    p_close = (
        0.14
        + (0.06 if score < 55 else 0.0)
        + (0.04 if norm["reviews"] >= 40 else 0.0)
    )
    close_prob = round(min(18.0, p_reply * p_close * 100.0), 1)
    ev_6m = int(round((close_prob / 100.0) * retainer_usd * 6))
    has_critical_gap = (
        norm["claimed"] is False
        or norm["website_kind"] == "broken"
        or norm["unreplied_low_star"] >= 2
    )
    if score <= 52 and has_critical_gap:
        tier = "S"
    elif score <= 68:
        tier = "A"
    else:
        tier = "B"
    raw_slug = f"{norm['name']}-{norm['city']}".lower()
    slug = norm["id"] or re.sub(r"[^a-z0-9]+", "-", raw_slug).strip("-")
    maps_url = (
        norm["maps_url"]
        if norm["maps_url"].lower().startswith(("http://", "https://"))
        else f"https://www.google.com/maps/search/?api=1&query={urllib.parse.quote(norm['name'] + ' ' + norm['city'])}"
    )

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
