#!/usr/bin/env python3
"""Unit tests for MapPitch Commercial Agency Kit packaging & sample leads."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR / "engine"))
sys.path.insert(0, str(BASE_DIR / "scripts"))

import build_commercial_kit as bck  # noqa: E402
import mappitch_engine as mp  # noqa: E402


class TestCommercialKit(unittest.TestCase):
    def test_generate_data_bundle_matches_data_json(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            src_json = Path(td) / "data.json"
            out_js = Path(td) / "data-bundle.js"
            sample = {
                "brand": {"agency_name": "Test Agency"},
                "prospects": [{"name": "Clinic </script> One", "health_score": 40}],
            }
            src_json.write_text(json.dumps(sample), encoding="utf-8")

            nbytes = bck.generate_data_bundle(src_json, out_js)
            self.assertGreater(nbytes, 0)
            content = out_js.read_text(encoding="utf-8")
            self.assertIn("window.__MAPPITCH_FALLBACK_DATA__ = ", content)
            self.assertNotIn("</script>", content)

            raw_json = (
                content.split("window.__MAPPITCH_FALLBACK_DATA__ = ", 1)[1]
                .strip()
                .rstrip(";")
                .replace("<\\/", "</")
            )
            self.assertEqual(json.loads(raw_json), sample)

    def test_sanitize_config_js_strips_personal_data(self) -> None:
        raw = (
            "window.MAPPITCH_CONFIG = {\n"
            '  contactEmail: "mahesaawastu8@gmail.com",\n'
            '  whatsappNumber: "6282322972702",\n'
            "};\n"
        )
        cleaned = bck.sanitize_config_js(raw)
        self.assertIn('contactEmail: "hello@youragency.com"', cleaned)
        self.assertIn('whatsappNumber: ""', cleaned)
        self.assertNotIn("mahesaawastu8@gmail.com", cleaned)
        self.assertNotIn("6282322972702", cleaned)

    def test_sanitize_index_html_and_outreach_builder(self) -> None:
        raw_html = (
            '<meta property="og:image" '
            'content="https://mahesawastu8.github.io/mappitch/og.png" />'
        )
        cleaned_html = bck.sanitize_index_html(raw_html)
        self.assertIn('content="./og.png"', cleaned_html)
        self.assertNotIn("mahesawastu8", cleaned_html)

        raw_py = 'DEMO_BASE_URL = "https://mahesawastu8.github.io/mappitch/"'
        cleaned_py = bck.sanitize_outreach_builder(raw_py)
        self.assertIn("https://youragency.com/mappitch/", cleaned_py)
        self.assertNotIn("mahesawastu8", cleaned_py)

    def test_sample_leads_csv_compatible_with_engine(self) -> None:
        sample_csv = BASE_DIR / "sample_leads.csv"
        self.assertTrue(sample_csv.is_file())
        raw_rows = mp.load_raw_prospects(sample_csv)
        self.assertEqual(len(raw_rows), 10)
        for row in raw_rows:
            self.assertIn("-example.com", row["email"])
            self.assertIn("555-", row["phone"])

        with tempfile.TemporaryDirectory() as td:
            out_dir = Path(td) / "portal"
            out_instantly = Path(td) / "instantly.csv"
            summary = mp.build_white_label_portal(
                out_dir=out_dir,
                agency_name="BrightPeak Local SEO",
                input_path=sample_csv,
                export_outreach_csv=out_instantly,
            )
            self.assertEqual(summary["total"], 10)
            self.assertGreaterEqual(summary["tier_s"], 5)
            self.assertGreaterEqual(summary["unclaimed"], 4)
            self.assertGreaterEqual(summary["broken_web"], 3)
            self.assertTrue(out_instantly.is_file())

    def test_build_and_verify_commercial_kit_zip(self) -> None:
        orig_config = (BASE_DIR / "site" / "config.js").read_text(encoding="utf-8")
        orig_index = (BASE_DIR / "site" / "index.html").read_text(encoding="utf-8")
        with tempfile.TemporaryDirectory() as td:
            zip_out = Path(td) / "mappitch-agency-kit-v1.0.zip"
            result = bck.build_commercial_kit(base_dir=BASE_DIR, zip_path=zip_out)
            self.assertTrue(zip_out.is_file())
            self.assertGreater(result["size_bytes"], 1000)
            self.assertGreaterEqual(result["entry_count"], len(bck.REQUIRED_ENTRIES))

            with zipfile.ZipFile(zip_out, "r") as zf:
                names = set(zf.namelist())
                for req in bck.REQUIRED_ENTRIES:
                    self.assertIn(req, names)
                for forbidden in (
                    "AGENTS.md",
                    "LAUNCH_PACK.md",
                    "outreach/austin_live_agencies_pitch.csv",
                    "outreach/GLOBAL_LAUNCH_PLAYBOOK.md",
                ):
                    self.assertNotIn(forbidden, names)
                self.assertFalse(
                    any("__pycache__" in n or n.endswith(".pyc") for n in names)
                )
                self.assertFalse(any(n.startswith(".git") for n in names))

                zipped_cfg = zf.read("site/config.js").decode("utf-8")
                self.assertIn("hello@youragency.com", zipped_cfg)
                self.assertIn('whatsappNumber: ""', zipped_cfg)

                zipped_index = zf.read("site/index.html").decode("utf-8")
                self.assertIn('content="./og.png"', zipped_index)

                for name in names:
                    if Path(name).suffix.lower() in bck.BINARY_SUFFIXES:
                        continue
                    text_low = zf.read(name).decode("utf-8", errors="ignore").lower()
                    for token in (
                        "mahesawastu8",
                        "mahesaawastu8@gmail.com",
                        "6282322972702",
                        "dimas",
                    ):
                        self.assertNotIn(token, text_low, f"Leak {token} in {name}")

        after_config = (BASE_DIR / "site" / "config.js").read_text(encoding="utf-8")
        after_index = (BASE_DIR / "site" / "index.html").read_text(encoding="utf-8")
        self.assertEqual(orig_config, after_config)
        self.assertEqual(orig_index, after_index)


if __name__ == "__main__":
    unittest.main(verbosity=2)
