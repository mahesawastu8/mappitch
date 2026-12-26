#!/usr/bin/env python3
"""MapPitch Global CLI — White-Label Portal Builder & Instantly/Smartlead CSV Exporter."""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import shutil
from pathlib import Path
from typing import Any

from auditor import audit_business, check_website_status, csv_safe_cell

BASE_DIR = Path(__file__).resolve().parent.parent
SITE_SRC = BASE_DIR / "site"
DEMO_DATA_PATH = Path(__file__).resolve().parent / "demo_austin_clinics.json"


def load_raw_prospects(input_path: Path | None = None) -> list[dict[str, Any]]:
    path = input_path or DEMO_DATA_PATH
    if path.suffix.lower() == ".csv":
        with path.open("r", encoding="utf-8-sig", newline="") as fh:
            return [
                dict(r)
                for r in csv.DictReader(fh)
                if any(str(v or "").strip() for v in r.values())
            ]
    data = json.loads(path.read_text(encoding="utf-8"))
    return data if isinstance(data, list) else data.get("prospects", [])


def export_instantly_csv(
    prospects: list[dict[str, Any]],
    out_csv: Path,
    agency_name: str,
    sender_name: str,
) -> int:
    """Export personalized cold-email sequence CSV ready for Instantly.ai / Smartlead / Apollo."""
    headers = [
        "company_name",
        "city",
        "neighborhood",
        "email",
        "phone",
        "gbp_score",
        "tier",
        "top_gap",
        "second_gap",
        "modeled_monthly_leak_usd",
        "personalized_subject",
        "personalized_opener",
        "maps_url",
    ]
    out_csv.parent.mkdir(parents=True, exist_ok=True)
    with out_csv.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.writer(fh)
        writer.writerow(headers)
        for p in prospects:
            g1 = (
                p["gaps"][0]["title"]
                if p.get("gaps")
                else "key Google Maps visibility gaps"
            )
            g2 = (
                p["gaps"][1]["title"]
                if len(p.get("gaps") or []) > 1
                else "missing secondary categories"
            )
            subject = f"Quick visual mockup for {p['name']}'s Google Maps profile"
            if int(p.get("reviews") or 0) > 0:
                opener = (
                    f"Noticed {p['name']} in {p['neighborhood']} has {p['rating']:.1f} stars ({p['reviews']} reviews) "
                    f"but {g1.lower()} on Google Maps. Built a 1-image Before/After mockup under {agency_name} — "
                    f"mind if I send it over? — {sender_name}"
                )
            else:
                location_phrase = (
                    f" in {p['neighborhood']}" if p.get("neighborhood") else ""
                )
                opener = (
                    f"Noticed {p['name']}'s Google Maps listing{location_phrase} "
                    f"currently shows {g1.lower()}. Built a 1-image Before/After mockup under {agency_name} — "
                    f"mind if I send it over? — {sender_name}"
                )
            row_values = [
                p["name"],
                p["city"],
                p["neighborhood"],
                p.get("email", ""),
                p.get("phone", ""),
                p["health_score"],
                p["tier"],
                g1,
                g2,
                p["modeled_monthly_leak_usd"],
                subject,
                opener,
                p["maps_url"],
            ]
            writer.writerow([csv_safe_cell(cell) for cell in row_values])
    return len(prospects)


def build_white_label_portal(
    *,
    out_dir: Path,
    agency_name: str = "Apex Local Digital",
    agency_color: str = "#D44418",
    retainer_usd: int = 1500,
    sender_name: str = "Alex Morgan",
    sender_email: str = "alex@apexlocal.co",
    city_label: str = "Austin, TX",
    niche_label: str = "Dental & Medspa Clinics",
    input_path: Path | None = None,
    check_web: bool = False,
    export_outreach_csv: Path | None = None,
) -> dict[str, Any]:
    raw_list = load_raw_prospects(input_path)
    audited: list[dict[str, Any]] = []
    for raw in raw_list:
        item = dict(raw)
        if check_web and (
            item.get("website") or item.get("site") or item.get("web_site")
        ):
            wk, code = check_website_status(
                str(item.get("website") or item.get("site") or item.get("web_site"))
            )
            item["website_kind"] = wk
            item["web_http_code"] = code
        res = audit_business(item, retainer_usd=retainer_usd)
        if res["name"]:
            audited.append(res)

    audited.sort(
        key=lambda x: (x["agency_ev_6m_usd"], -x["health_score"], x["reviews"]),
        reverse=True,
    )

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
            "avg_score": round(
                sum(x["health_score"] for x in audited) / max(1, len(audited))
            ),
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

    serialized_json = json.dumps(payload, ensure_ascii=False, indent=2)
    (out_dir / "data.json").write_text(serialized_json, encoding="utf-8")
    bundle_js = (
        "/* Auto-generated by MapPitch Engine from data.json for offline file:// playback. */\n"
        f"window.__MAPPITCH_FALLBACK_DATA__ = {serialized_json.replace('</', '<\\/')};\n"
    )
    (out_dir / "data-bundle.js").write_text(bundle_js, encoding="utf-8")
    (out_dir / ".nojekyll").write_text("", encoding="utf-8")
    if export_outreach_csv is not None:
        export_instantly_csv(audited, export_outreach_csv, agency_name, sender_name)
    return payload["summary"]


def main() -> None:
    ap = argparse.ArgumentParser(
        description="MapPitch Global White-Label Local SEO Engine"
    )
    ap.add_argument(
        "--input",
        type=Path,
        default=None,
        help="Input CSV/JSON (gosom, Outscraper, Apify, or MapPitch)",
    )
    ap.add_argument(
        "--out",
        type=Path,
        default=SITE_SRC,
        help="Output directory for white-label portal",
    )
    ap.add_argument(
        "--agency",
        type=str,
        default="Apex Local Digital",
        help="Agency brand name",
    )
    ap.add_argument(
        "--color",
        type=str,
        default="#D44418",
        help="Agency hex accent color",
    )
    ap.add_argument(
        "--retainer",
        type=int,
        default=1500,
        help="Monthly agency retainer price in USD",
    )
    ap.add_argument(
        "--sender",
        type=str,
        default="Alex Morgan",
        help="Agency founder/sender name",
    )
    ap.add_argument(
        "--email",
        type=str,
        default="alex@apexlocal.co",
        help="Agency contact email",
    )
    ap.add_argument(
        "--city",
        type=str,
        default="Austin, TX",
        help="Target city label",
    )
    ap.add_argument(
        "--niche",
        type=str,
        default="Dental & Medspa Clinics",
        help="Target niche label",
    )
    ap.add_argument(
        "--check-web",
        action="store_true",
        help="Run SSRF-safe live HTTP checks on websites",
    )
    ap.add_argument(
        "--export-instantly",
        type=Path,
        default=None,
        help="Export Instantly/Smartlead cold email CSV",
    )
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
        export_outreach_csv=args.export_instantly,
    )
    print(
        f"Built MapPitch portal in {args.out}: {summary['total']} prospects | "
        f"Tier S={summary['tier_s']} | Unclaimed={summary['unclaimed']} | "
        f"Broken Web={summary['broken_web']} | Avg Score={summary['avg_score']}/100"
    )


if __name__ == "__main__":
    main()
