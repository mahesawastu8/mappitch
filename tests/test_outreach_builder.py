#!/usr/bin/env python3
"""Unit tests for MapPitch Global Agency Outreach Builder."""

from __future__ import annotations

import csv
import sys
import tempfile
import unittest
from pathlib import Path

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
            rows = list(csv.DictReader(out_csv.open("r", encoding="utf-8")))
            self.assertEqual(rows[0]["first_name"], "Marcus")
            self.assertIn("agency=BrightPeak+SEO", rows[0]["personalized_demo_url"])
            self.assertIn("BrightPeak SEO", rows[0]["email_body"])
            self.assertIn("BrightPeak SEO", rows[0]["linkedin_dm"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
