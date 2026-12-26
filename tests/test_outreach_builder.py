#!/usr/bin/env python3
"""Unit tests for MapPitch Global Agency Outreach Builder."""

from __future__ import annotations

import csv
import os
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR / "engine"))

import agency_outreach_builder as aob  # noqa: E402


class TestAgencyOutreachBuilder(unittest.TestCase):
    def test_extract_email_and_theme_color_skips_noise(self) -> None:
        html = (
            '<meta name="theme-color" content="#1d4ed8">'
            '<a href="mailto:noreply@example.com">x</a>'
            '<a href="mailto:founder@brightpeakseo.com">Contact</a>'
        )
        email, color = aob.extract_email_and_color_from_html(html)
        self.assertEqual(email, "founder@brightpeakseo.com")
        self.assertEqual(color, "1D4ED8")

    def test_build_personalized_demo_url_and_csv(self) -> None:
        url = aob.build_personalized_demo_url("BrightPeak SEO", "Marcus", "#1d4ed8", 2000)
        self.assertIn("agency=BrightPeak+SEO", url)
        self.assertIn("color=1D4ED8", url)
        self.assertIn("retainer=2000", url)

        with tempfile.TemporaryDirectory() as td:
            out_csv = Path(td) / "out.csv"
            n = aob.generate_outreach_csv(
                [
                    {
                        "agency_name": "BrightPeak SEO",
                        "founder_name": "Marcus Reed",
                        "email": "marcus@brightpeakseo.com",
                        "website": "https://brightpeakseo.com",
                        "city": "Austin, TX",
                        "brand_color": "#1D4ED8",
                        "retainer_usd": 1500,
                    }
                ],
                out_csv,
            )
            self.assertEqual(n, 1)
            with out_csv.open("r", encoding="utf-8", newline="") as fh:
                rows = list(csv.DictReader(fh))
            self.assertEqual(rows[0]["first_name"], "Marcus")
            self.assertIn("agency=BrightPeak+SEO", rows[0]["personalized_demo_url"])
            self.assertIn("BrightPeak SEO", rows[0]["email_body"])
            self.assertIn("BrightPeak SEO", rows[0]["linkedin_dm"])
            self.assertIn("Best,\nFounder", rows[0]["email_body"])
            self.assertNotIn("Dimas", rows[0]["email_body"])

    def test_retainer_parser_csv_formula_guard_and_demo_url_override(self) -> None:
        self.assertEqual(aob.parse_retainer_usd("$1,500"), 1500)
        self.assertEqual(aob.parse_retainer_usd("$2,250"), 2250)
        self.assertEqual(aob.parse_retainer_usd("N/A"), 1500)
        self.assertEqual(aob.parse_retainer_usd(""), 1500)

        with mock.patch.dict(
            os.environ, {"MAPPITCH_DEMO_URL": "https://demo.customagency.io/pitch/"}
        ):
            env_url = aob.build_personalized_demo_url("Peak SEO", retainer_usd="$2,500")
        self.assertTrue(env_url.startswith("https://demo.customagency.io/pitch/?"))
        self.assertIn("retainer=2500", env_url)

        with tempfile.TemporaryDirectory() as td:
            out_csv = Path(td) / "outreach.csv"
            n = aob.generate_outreach_csv(
                [
                    {
                        "agency_name": "=CMD|' /C calc'!A0",
                        "founder_name": "+Jane Doe",
                        "email": "@bad@example.com",
                        "website": "https://example.com",
                        "city": "-Austin, TX",
                        "brand_color": "#1D4ED8",
                        "retainer_usd": "$1,500",
                    },
                    {
                        "agency_name": "Clean Agency",
                        "founder_name": "Sam",
                        "email": "sam@clean.co",
                        "website": "https://clean.co",
                        "city": "Denver, CO",
                        "brand_color": "",
                        "retainer_usd": "N/A",
                    },
                ],
                out_csv,
                demo_url="https://pitch.myagency.com/mappitch/",
            )
            self.assertEqual(n, 2)
            with out_csv.open("r", encoding="utf-8", newline="") as fh:
                rows = list(csv.DictReader(fh))
            self.assertTrue(rows[0]["agency_name"].startswith("'=CMD"))
            self.assertTrue(rows[0]["first_name"].startswith("'+Jane"))
            self.assertTrue(rows[0]["email"].startswith("'@bad"))
            self.assertTrue(rows[0]["city"].startswith("'-Austin"))
            self.assertIn("retainer=1500", rows[0]["personalized_demo_url"])
            self.assertTrue(
                rows[1]["personalized_demo_url"].startswith(
                    "https://pitch.myagency.com/mappitch/?"
                )
            )
            self.assertIn("retainer=1500", rows[1]["personalized_demo_url"])

    def test_inspect_agency_site_blocks_unsafe_redirect(self) -> None:
        class _RedirectingOpener:
            def open(self, req: object, timeout: float = 6.0) -> object:
                raise urllib.error.URLError("Unsafe redirect target")

        with (
            mock.patch.object(aob, "is_safe_public_url", return_value=True),
            mock.patch.object(
                aob.urllib.request, "build_opener", return_value=_RedirectingOpener()
            ) as mock_build,
        ):
            email, color = aob.inspect_agency_site("https://agency.example.com")
        self.assertEqual((email, color), ("", ""))
        mock_build.assert_called_once_with(aob._SafeRedirectHandler)


if __name__ == "__main__":
    unittest.main(verbosity=2)
