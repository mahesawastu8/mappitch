#!/usr/bin/env python3
"""MapPitch Global Agency Outreach Builder.

Takes a CSV of Local SEO / Digital Marketing agencies (or discovers real agencies in a city),
optionally inspects each public agency website (SSRF-guarded) to extract contact email + real
brand hex color, and generates:
  1. Unique personalized MapPitch live demo URL pre-branded with that agency's name & color
  2. Ready-to-send Cold Email, Day-3 Follow-Up, and LinkedIn DM CSV (Instantly/Smartlead ready)
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from auditor import (
    _SafeRedirectHandler,
    csv_safe_cell,
    is_safe_public_url,
    prepare_http_url,
)

DEMO_BASE_URL = os.environ.get(
    "MAPPITCH_DEMO_URL", "https://youragency.com/mappitch/"
)
DEFAULT_COLOR = "D44418"

_EMAIL_RE = re.compile(r"\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b")
_THEME_COLOR_RE = re.compile(
    r'<meta[^>]+name=["\']theme-color["\'][^>]+content=["\']#?([0-9a-fA-F]{6})["\']',
    re.IGNORECASE,
)
_BAD_EMAIL_PARTS = (
    "example.com",
    "sentry.io",
    "wixpress",
    "wordpress",
    "schema.org",
    "noreply",
    "no-reply",
    ".png",
    ".jpg",
    ".svg",
    ".webp",
)


def clean_hex(color: str) -> str:
    raw = re.sub(r"[^0-9a-fA-F]", "", str(color or ""))
    return raw.upper() if len(raw) == 6 else DEFAULT_COLOR


def parse_retainer_usd(val: Any, default: int = 1500) -> int:
    """Parse retainer strings like '$1,500' or 'N/A' into a positive integer."""
    if val is None or isinstance(val, bool):
        return default
    cleaned = str(val).replace("$", "").replace(",", "").strip()
    if not cleaned:
        return default
    try:
        parsed = int(float(cleaned))
        return parsed if parsed > 0 else default
    except (TypeError, ValueError):
        return default


def extract_email_and_color_from_html(html_text: str) -> tuple[str, str]:
    email = ""
    for match in _EMAIL_RE.findall(html_text or ""):
        low = match.lower()
        if any(bad in low for bad in _BAD_EMAIL_PARTS):
            continue
        email = match
        break
    m_col = _THEME_COLOR_RE.search(html_text or "")
    color = clean_hex(m_col.group(1)) if m_col else ""
    return email, color


def inspect_agency_site(url: str, timeout: float = 6.0) -> tuple[str, str]:
    """SSRF-safe fetch of agency homepage to extract public contact email & theme hex color."""
    clean = prepare_http_url(url)
    if not clean or not is_safe_public_url(clean):
        return "", ""
    req = urllib.request.Request(clean, headers={"User-Agent": "MapPitchOutreach/1.0"})
    opener = urllib.request.build_opener(_SafeRedirectHandler)
    try:
        with opener.open(req, timeout=timeout) as resp:
            body = resp.read(160_000).decode("utf-8", errors="ignore")
            return extract_email_and_color_from_html(body)
    except Exception:
        return "", ""


def build_personalized_demo_url(
    agency_name: str,
    sender_name: str = "Founder",
    brand_color: str = DEFAULT_COLOR,
    retainer_usd: Any = 1500,
    base_url: str | None = None,
) -> str:
    resolved_base = (
        base_url or os.environ.get("MAPPITCH_DEMO_URL") or DEMO_BASE_URL
    ).strip()
    retainer_val = parse_retainer_usd(retainer_usd, 1500)
    params = urllib.parse.urlencode(
        {
            "agency": agency_name.strip(),
            "sender": sender_name.strip() or "Founder",
            "retainer": str(max(300, retainer_val)),
            "color": clean_hex(brand_color),
        }
    )
    return f"{resolved_base.rstrip('/')}/?{params}#studio"


def build_agency_messages(
    *,
    agency_name: str,
    first_name: str,
    city: str,
    demo_url: str,
    your_name: str = "Founder",
) -> dict[str, str]:
    greeting = f"Hi {first_name}," if first_name else f"Hi {agency_name} team,"
    city_clause = f" in {city}" if city else ""
    subject = f"built a quick white-label mockup tool for {agency_name}"
    email_body = (
        f"{greeting}\n\n"
        f"Saw {agency_name} helps local businesses grow on Google Maps{city_clause}.\n\n"
        f"Most agencies I talk to spend 45–90 minutes building a manual audit deck just to pitch one dentist or medspa — "
        f"so I built a lightweight tool that turns any city's Google Business Profile gaps into a Retina Dual-iPhone "
        f"Before/After PNG, a 2-page branded PDF proposal, and an Instantly-ready CSV in one click.\n\n"
        f"I pre-loaded a live interactive demo with {agency_name}'s branding so you can test it in 30 seconds (no login):\n"
        f"{demo_url}\n\n"
        f"Try typing your target city into 'Scan Live City' or dropping in an Outscraper/gosom CSV.\n\n"
        f"Want me to build a private 500-lead pack for your exact target city & niche?\n\n"
        f"Best,\n{your_name}"
    )
    followup_1 = (
        f"{greeting}\n\n"
        f"Quick bump on the {agency_name}-branded MapPitch demo below:\n{demo_url}\n\n"
        f"If you reply with one city + niche you're prospecting this month (e.g. 'Dentists in Dallas'), "
        f"I'll send back 5 real audited prospects with {agency_name}'s logo on the PDF & Dual-iPhone PNG for free so you can test reply rates yourself.\n\n"
        f"Best,\n{your_name}"
    )
    linkedin_dm = (
        f"{greeting} built a free interactive Local SEO pitch demo pre-branded for {agency_name} — "
        f"turns GBP gaps into a Dual-iPhone mockup + 2-page PDF proposal in 1 click (no signup): {demo_url} "
        f"— curious what you'd add for your team?"
    )
    return {
        "subject": subject,
        "email_body": email_body,
        "followup_1": followup_1,
        "linkedin_dm": linkedin_dm,
    }


def discover_agencies_in_city(city_query: str, limit: int = 25) -> list[dict[str, Any]]:
    """Discover real marketing/advertising/web agencies in a city via Nominatim + Overpass."""
    geo_url = (
        "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q="
        f"{urllib.parse.quote(city_query)}"
    )
    req = urllib.request.Request(
        geo_url,
        headers={"User-Agent": "MapPitchAgencyFinder/1.0"},
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        hits = json.loads(resp.read().decode("utf-8"))
    if not hits:
        return []
    lat, lon = float(hits[0]["lat"]), float(hits[0]["lon"])
    city_label = ", ".join(
        str(hits[0].get("display_name", city_query)).split(",")[:2]
    ).strip()

    ov_query = (
        f"[out:json][timeout:20];("
        f'nwr["office"="advertising_agency"](around:15000,{lat:.4f},{lon:.4f});'
        f'nwr["office"="marketing"](around:15000,{lat:.4f},{lon:.4f});'
        f'nwr["office"="it"](around:10000,{lat:.4f},{lon:.4f});'
        f");out center tags 50;"
    )
    ov_req = urllib.request.Request(
        "https://overpass-api.de/api/interpreter",
        data=urllib.parse.urlencode({"data": ov_query}).encode("utf-8"),
        headers={"User-Agent": "MapPitchAgencyFinder/1.0"},
    )
    with urllib.request.urlopen(ov_req, timeout=25) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    seen: set[str] = set()
    out: list[dict[str, Any]] = []
    for elem in data.get("elements") or []:
        tags = elem.get("tags") or {}
        name = str(tags.get("name") or "").strip()
        if not name or name.lower() in seen:
            continue
        seen.add(name.lower())
        out.append(
            {
                "agency_name": name,
                "founder_name": "",
                "email": str(
                    tags.get("email") or tags.get("contact:email") or ""
                ).strip(),
                "website": str(
                    tags.get("website") or tags.get("contact:website") or ""
                ).strip(),
                "city": city_label,
                "brand_color": "",
                "retainer_usd": 1500,
            }
        )
        if len(out) >= limit:
            break
    return out


def generate_outreach_csv(
    agencies: list[dict[str, Any]],
    out_csv: Path,
    *,
    enrich_sites: bool = False,
    your_name: str = "Founder",
    demo_url: str | None = None,
) -> int:
    headers = [
        "agency_name",
        "first_name",
        "email",
        "website",
        "city",
        "brand_color",
        "personalized_demo_url",
        "subject",
        "email_body",
        "followup_1",
        "linkedin_dm",
    ]
    out_csv.parent.mkdir(parents=True, exist_ok=True)
    written = 0
    with out_csv.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.writer(fh)
        writer.writerow(headers)
        for row in agencies:
            agency_name = str(row.get("agency_name") or row.get("name") or "").strip()
            if not agency_name:
                continue
            first_name = (
                str(row.get("founder_name") or row.get("first_name") or "")
                .strip()
                .split(" ")[0]
            )
            email = str(row.get("email") or "").strip()
            website = str(row.get("website") or "").strip()
            city = str(row.get("city") or "").strip()
            color = str(row.get("brand_color") or "").strip()
            retainer = parse_retainer_usd(row.get("retainer_usd"), 1500)

            if enrich_sites and website and (not email or not color):
                found_email, found_color = inspect_agency_site(website)
                if not email and found_email:
                    email = found_email
                if not color and found_color:
                    color = found_color

            color_hex = clean_hex(color)
            personalized_url = build_personalized_demo_url(
                agency_name=agency_name,
                sender_name=first_name or "Founder",
                brand_color=color_hex,
                retainer_usd=retainer,
                base_url=demo_url,
            )
            msgs = build_agency_messages(
                agency_name=agency_name,
                first_name=first_name,
                city=city,
                demo_url=personalized_url,
                your_name=your_name,
            )
            row_values = [
                agency_name,
                first_name,
                email,
                website,
                city,
                f"#{color_hex}",
                personalized_url,
                msgs["subject"],
                msgs["email_body"],
                msgs["followup_1"],
                msgs["linkedin_dm"],
            ]
            writer.writerow([csv_safe_cell(cell) for cell in row_values])
            written += 1
    return written


def main() -> None:
    ap = argparse.ArgumentParser(
        description=(
            "Generate personalized MapPitch demo links & B2B outreach CSV "
            "for Local SEO agencies"
        )
    )
    ap.add_argument(
        "--input",
        type=Path,
        default=None,
        help="Input CSV of target agencies",
    )
    ap.add_argument(
        "--find-agencies",
        type=str,
        default=None,
        help="Discover real marketing/SEO agencies in a city (e.g. 'Austin, TX')",
    )
    ap.add_argument(
        "--limit",
        type=int,
        default=25,
        help="Max agencies when using --find-agencies",
    )
    ap.add_argument(
        "--enrich-sites",
        action="store_true",
        help="Visit public agency sites (SSRF-safe) to pull email & brand hex color",
    )
    ap.add_argument(
        "--your-name", type=str, default="Founder", help="Your sender name"
    )
    ap.add_argument(
        "--demo-url",
        type=str,
        default=None,
        help="Base URL for your hosted MapPitch portal (overrides MAPPITCH_DEMO_URL)",
    )
    ap.add_argument(
        "--out",
        type=Path,
        required=True,
        help="Output CSV path (Instantly/Smartlead ready)",
    )
    args = ap.parse_args()

    if args.find_agencies:
        agencies = discover_agencies_in_city(args.find_agencies, limit=args.limit)
    elif args.input:
        with args.input.open("r", encoding="utf-8-sig", newline="") as fh:
            agencies = [dict(r) for r in csv.DictReader(fh)]
    else:
        raise SystemExit(
            "Provide either --input <agencies.csv> or --find-agencies '<City, Country>'."
        )

    count = generate_outreach_csv(
        agencies,
        args.out,
        enrich_sites=args.enrich_sites,
        your_name=args.your_name,
        demo_url=args.demo_url,
    )
    print(f"Generated {count} personalized agency pitches -> {args.out}")


if __name__ == "__main__":
    main()
