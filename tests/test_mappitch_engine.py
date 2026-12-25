#!/usr/bin/env python3
"""Automated unit & security tests for MapPitch Global Engine."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR / "engine"))

import auditor  # noqa: E402
import mappitch_engine as mp  # noqa: E402


class TestMapPitchEngine(unittest.TestCase):
    def test_ssrf_guard_blocks_private_and_loopback(self) -> None:
        self.assertFalse(auditor.is_safe_public_url("http://127.0.0.1:8787/api"))
        self.assertFalse(auditor.is_safe_public_url("http://localhost/admin"))
        self.assertFalse(auditor.is_safe_public_url("http://169.254.169.254/latest/meta-data/"))
        self.assertFalse(auditor.is_safe_public_url("file:///etc/passwd"))

    def test_audit_business_scores_unclaimed_broken_clinic_as_tier_s(self) -> None:
        res = mp.audit_business(
            {
                "name": "Apex Dental Austin",
                "city": "Austin, TX",
                "niche": "Dental Clinic",
                "rating": 4.7,
                "reviews": 140,
                "claimed": False,
                "website_kind": "broken",
                "web_http_code": 404,
                "category_count": 1,
                "description_len": 0,
                "has_services_menu": False,
                "reply_rate_pct": 0,
                "unreplied_low_star": 4,
                "hours_days": 5,
                "photo_count": 5,
            },
            retainer_usd=1500,
        )
        self.assertEqual(res["tier"], "S")
        self.assertLess(res["health_score"], 45)
        self.assertGreater(res["projected_score"], res["health_score"])
        self.assertGreater(res["agency_ev_6m_usd"], 100)
        codes = {g["code"] for g in res["gaps"]}
        self.assertIn("unclaimed", codes)
        self.assertIn("broken_web", codes)
        self.assertIn("unreplied_low", codes)

    def test_white_label_portal_build_from_csv(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            td_path = Path(td)
            csv_path = td_path / "sydney_medspas.csv"
            csv_path.write_text(
                "name,city,neighborhood,niche,rating,reviews,claimed,website,category_count,description_len,has_services_menu,reply_rate_pct,unreplied_low_star,hours_days,photo_count\n"
                "Bondi Glow Medspa,Sydney AU,Bondi,Medspa,4.8,190,false,,1,0,false,0,3,6,8\n",
                encoding="utf-8",
            )
            out_dir = td_path / "portal_out"
            summary = mp.build_white_label_portal(
                out_dir=out_dir,
                agency_name="Harbour Growth Co",
                agency_color="#1D4ED8",
                retainer_usd=2000,
                city_label="Sydney, AU",
                niche_label="Medspas",
                input_path=csv_path,
            )
            self.assertEqual(summary["total"], 1)
            self.assertEqual(summary["unclaimed"], 1)
            data = json.loads((out_dir / "data.json").read_text(encoding="utf-8"))
            self.assertEqual(data["brand"]["agency_name"], "Harbour Growth Co")
            self.assertFalse(data["is_illustrative_demo"])
            self.assertTrue((out_dir / "index.html").exists())
            self.assertTrue((out_dir / "app.js").exists())

    def test_gosom_and_outscraper_csv_adapters_plus_instantly_export(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            td_path = Path(td)
            # Authentic gosom/google-maps-scraper + Outscraper mixed columns
            gosom_csv = td_path / "gosom_export.csv"
            gosom_csv.write_text(
                "place_id,name,category,categories,city,state,phone,web_site,emails,rating,reviews_count,owner_status,reviews_per_score_1,reviews_per_score_2,photos_count\n"
                "ChIJGosom01,Dallas Peak Dental,Dentist,\"Dentist, Cosmetic Dentist\",Dallas,TX,(214) 555-0199,,\"info@dallaspeak.com, front@dallaspeak.com\",4.6,120,Unclaimed,2,1,5\n",
                encoding="utf-8",
            )
            out_dir = td_path / "out_portal"
            inst_csv = td_path / "instantly.csv"
            summary = mp.build_white_label_portal(
                out_dir=out_dir,
                agency_name="LoneStar Local",
                retainer_usd=1800,
                input_path=gosom_csv,
                export_outreach_csv=inst_csv,
            )
            self.assertEqual(summary["total"], 1)
            self.assertEqual(summary["unclaimed"], 1)
            data = json.loads((out_dir / "data.json").read_text(encoding="utf-8"))
            p = data["prospects"][0]
            self.assertEqual(p["email"], "info@dallaspeak.com")
            self.assertEqual(p["city"], "Dallas, TX")
            self.assertEqual(p["unreplied_low_star"], 3)
            self.assertTrue(inst_csv.exists())
            self.assertIn("Dallas Peak Dental", inst_csv.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
