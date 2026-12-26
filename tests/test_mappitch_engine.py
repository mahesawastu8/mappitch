#!/usr/bin/env python3
"""Automated unit & security tests for MapPitch Global Engine."""

from __future__ import annotations

import csv
import io
import json
import sys
import tempfile
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from unittest import mock

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR / "engine"))

import auditor  # noqa: E402
import mappitch_engine as mp  # noqa: E402


class TestMapPitchEngine(unittest.TestCase):
    def test_ssrf_guard_blocks_private_and_loopback(self) -> None:
        self.assertFalse(auditor.is_safe_public_url("http://127.0.0.1:8787/api"))
        self.assertFalse(auditor.is_safe_public_url("http://localhost/admin"))
        self.assertFalse(auditor.is_safe_public_url("http://169.254.169.254/latest/meta-data/"))
        self.assertFalse(auditor.is_safe_public_url("http://100.64.0.1/cgnat"))
        self.assertFalse(auditor.is_safe_public_url("http://[::ffff:127.0.0.1]/"))
        self.assertFalse(auditor.is_safe_public_url("http://[::ffff:100.64.0.1]/"))
        self.assertFalse(auditor.is_safe_public_url("file:///etc/passwd"))
        self.assertFalse(auditor.is_safe_public_url("javascript:alert(1)"))

    def test_safe_redirect_handler_and_website_checker_hardening(self) -> None:
        handler = auditor._SafeRedirectHandler()
        req = urllib.request.Request("https://example.com/")
        with self.assertRaises(urllib.error.URLError) as ctx:
            handler.redirect_request(
                req, None, 302, "Found", {}, "http://127.0.0.1/admin"
            )
        self.assertIn("Unsafe redirect target", str(ctx.exception.reason))

        with self.assertRaises(urllib.error.URLError):
            handler.redirect_request(
                req, None, 302, "Found", {}, "http://100.64.0.1/internal"
            )

        # Unsafe schemes must be blocked without prepending https://
        self.assertEqual(auditor.check_website_status("javascript:alert(1)"), ("blocked", 0))
        self.assertEqual(auditor.check_website_status("data:text/html,hi"), ("blocked", 0))
        self.assertEqual(auditor.check_website_status("file:/etc/passwd"), ("blocked", 0))

        # Social check must match hostname (exact or subdomain), not URL substring
        self.assertEqual(
            auditor.check_website_status("https://www.facebook.com/myclinic"),
            ("social_only", 200),
        )

        # HEAD 405 fallback to capped GET (read(4096)) and non-social URL with social substring
        calls: list[tuple[str, int | None]] = []

        class _FakeResp:
            status = 200

            def __enter__(self) -> _FakeResp:
                return self

            def __exit__(self, *args: object) -> None:
                return None

            def read(self, amt: int | None = None) -> bytes:
                calls.append(("read", amt))
                return b"<html>ok</html>"

        class _FakeOpener:
            def open(self, request: urllib.request.Request, timeout: float = 5.0) -> _FakeResp:
                calls.append((request.get_method(), None))
                if request.get_method() == "HEAD":
                    raise urllib.error.HTTPError(
                        request.full_url,
                        405,
                        "Method Not Allowed",
                        hdrs={},
                        fp=io.BytesIO(b""),
                    )
                return _FakeResp()

        with (
            mock.patch.object(
                auditor.socket,
                "getaddrinfo",
                return_value=[(2, 1, 6, "", ("93.184.216.34", 0))],
            ),
            mock.patch.object(
                auditor.urllib.request, "build_opener", return_value=_FakeOpener()
            ),
        ):
            kind, code = auditor.check_website_status(
                "https://example.com/?ref=facebook.com"
            )
        self.assertEqual((kind, code), ("healthy", 200))
        self.assertEqual(calls, [("HEAD", None), ("GET", None), ("read", 4096)])

    def test_csv_boolean_zero_photo_and_safe_maps_url(self) -> None:
        base = {
            "name": "Zero Photo Clinic",
            "city": "Austin, TX",
            "niche": "Dental",
            "rating": 4.5,
            "reviews": 40,
            "claimed": True,
            "website": "https://zerophoto.example.com",
            "category_count": 4,
            "description_len": 500,
            "reply_rate_pct": 80,
            "unreplied_low_star": 0,
            "hours_days": 6,
            "photo_count": 0,
            "maps_url": "javascript:alert(1)",
        }
        res_false = mp.audit_business({**base, "has_services_menu": "false"})
        res_true = mp.audit_business({**base, "has_services_menu": "true"})

        self.assertFalse(res_false["has_services_menu"])
        self.assertTrue(res_true["has_services_menu"])
        self.assertIn("no_services", {g["code"] for g in res_false["gaps"]})
        self.assertEqual(res_true["health_score"] - res_false["health_score"], 10)
        self.assertEqual(res_false["photo_count"], 0)
        self.assertEqual(
            mp.audit_business({**base, "photo_count": "0"})["photo_count"], 0
        )
        self.assertTrue(
            res_false["maps_url"].startswith("https://www.google.com/maps/search/")
        )

    def test_csv_formula_injection_and_zero_review_opener_guard(self) -> None:
        self.assertEqual(auditor.csv_safe_cell("\t512-555-0100"), "'\t512-555-0100")
        self.assertEqual(auditor.csv_safe_cell("\r=1+1"), "'\r=1+1")
        self.assertEqual(auditor.csv_safe_cell("  =1+1"), "'  =1+1")
        with tempfile.TemporaryDirectory() as td:
            out_csv = Path(td) / "instantly.csv"
            prospect = mp.audit_business(
                {
                    "name": "=CMD|' /C calc'!A0",
                    "city": "+Austin, TX",
                    "neighborhood": "-Downtown",
                    "niche": "Dental",
                    "rating": 0.0,
                    "reviews": 0,
                    "claimed": False,
                    "website": "",
                    "email": "@evil@example.com",
                    "phone": "+1-512-555-0100",
                }
            )
            prospect["phone"] = "\t512-555-0100"
            mp.export_instantly_csv(
                [prospect], out_csv, agency_name="Apex", sender_name="Alex"
            )
            with out_csv.open("r", encoding="utf-8", newline="") as fh:
                rows = list(csv.DictReader(fh))
            self.assertEqual(len(rows), 1)
            row = rows[0]
            self.assertTrue(row["company_name"].startswith("'=CMD"))
            self.assertTrue(row["city"].startswith("'+Austin"))
            self.assertTrue(row["neighborhood"].startswith("'-Downtown"))
            self.assertTrue(row["email"].startswith("'@evil"))
            self.assertTrue(row["phone"].startswith("'\t512"))
            self.assertNotIn("0.0 stars", row["personalized_opener"])
            self.assertNotIn("0 reviews", row["personalized_opener"])
            self.assertNotIn("0.0★", row["personalized_opener"])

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
            bundle_path = out_dir / "data-bundle.js"
            self.assertTrue(bundle_path.exists())
            bundle_text = bundle_path.read_text(encoding="utf-8")
            marker = "window.__MAPPITCH_FALLBACK_DATA__ = "
            self.assertIn(marker, bundle_text)
            bundled = json.loads(
                bundle_text.split(marker, 1)[1]
                .strip()
                .rstrip(";")
                .replace("<\\/", "</")
            )
            self.assertEqual(bundled, data)
            self.assertEqual(bundled["prospects"][0]["name"], "Bondi Glow Medspa")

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
