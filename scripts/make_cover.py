#!/usr/bin/env python3
"""Generate crisp 1280x720 MapPitch product cover PNG via headless Playwright."""

from __future__ import annotations

from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT_PATH = ROOT / "dist" / "mappitch-cover-1280x720.png"

COVER_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=1280, initial-scale=1" />
<style>
  :root {
    --canvas: #F6F5F1;
    --surface: #FFFFFF;
    --border: #DFDCD2;
    --border-strong: #CCC7BA;
    --ink: #14161A;
    --ink-2: #4B515E;
    --ink-3: #68707E;
    --brand: #D44418;
    --brand-soft: #FDF1ED;
    --brand-bd: #F3C4B4;
    --dark: #12151B;
    --dark-2: #1A1F29;
    --dark-bd: #2B3242;
    --crit: #B91C1C;
    --crit-bg: #FEF2F2;
    --crit-bd: #FECACA;
    --ok: #047857;
    --ok-bg: #ECFDF5;
    --ok-bd: #A7F3D0;
    --sans: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", "Avenir Next", Arial, sans-serif;
    --mono: "SF Mono", Menlo, Monaco, "Cascadia Mono", monospace;
  }

  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  html, body {
    width: 1280px;
    height: 720px;
    overflow: hidden;
    background: var(--canvas);
    color: var(--ink);
    font-family: var(--sans);
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }

  .stage {
    position: relative;
    width: 1280px;
    height: 720px;
    padding: 46px 52px 42px;
    display: grid;
    grid-template-columns: 486px 1fr;
    gap: 42px;
    align-items: stretch;
    background-image:
      radial-gradient(circle at 1px 1px, rgba(20, 22, 26, 0.065) 1px, transparent 0);
    background-size: 24px 24px;
  }

  /* Subtle top editorial hairline accent */
  .top-rule {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 5px;
    background: var(--brand);
  }

  /* LEFT COLUMN */
  .left {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }

  .brand-row {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .brand-wordmark {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-size: 21px;
    font-weight: 800;
    letter-spacing: -0.025em;
    color: var(--ink);
  }

  .eyebrow-pill {
    font-family: var(--mono);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--brand);
    background: var(--brand-soft);
    border: 1px solid var(--brand-bd);
    padding: 5px 10px;
    border-radius: 999px;
  }

  .hero-block {
    margin-top: 24px;
  }

  h1 {
    font-size: 47px;
    font-weight: 800;
    line-height: 1.06;
    letter-spacing: -0.036em;
    color: var(--ink);
  }

  h1 .accent {
    color: var(--brand);
  }

  .subhead {
    margin-top: 18px;
    font-size: 16.5px;
    line-height: 1.5;
    color: var(--ink-2);
    font-weight: 450;
    max-width: 466px;
  }

  .spec-grid {
    margin-top: 28px;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  .spec-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 13px 15px;
    box-shadow: 0 1px 2px rgba(20, 22, 26, 0.04);
  }

  .spec-kicker {
    font-family: var(--mono);
    font-size: 11.5px;
    font-weight: 600;
    color: var(--brand);
    letter-spacing: 0.01em;
    margin-bottom: 4px;
  }

  .spec-title {
    font-size: 14.5px;
    font-weight: 700;
    color: var(--ink);
    letter-spacing: -0.015em;
  }

  .spec-sub {
    margin-top: 2px;
    font-size: 12px;
    color: var(--ink-3);
  }

  .left-footer {
    margin-top: 22px;
    padding-top: 16px;
    border-top: 1px solid var(--border);
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-family: var(--mono);
    font-size: 11px;
    color: var(--ink-3);
    gap: 12px;
  }

  .left-footer strong {
    color: var(--ink);
    font-weight: 600;
  }

  /* RIGHT COLUMN */
  .right {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 14px;
  }

  .studio-frame {
    background: var(--dark);
    border-radius: 18px;
    border: 1px solid #252B38;
    box-shadow:
      0 24px 48px -18px rgba(18, 21, 27, 0.34),
      0 8px 18px -6px rgba(18, 21, 27, 0.16);
    overflow: hidden;
    display: flex;
    flex-direction: column;
    flex: 1;
  }

  .frame-top {
    padding: 18px 22px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
  }

  .clinic-title {
    font-size: 18px;
    font-weight: 800;
    color: #FFFFFF;
    letter-spacing: -0.02em;
  }

  .clinic-meta {
    margin-top: 3px;
    font-size: 12px;
    color: #9BA3B4;
    font-weight: 500;
  }

  .score-box {
    background: var(--dark-2);
    border: 1px solid var(--dark-bd);
    border-radius: 11px;
    padding: 8px 13px;
    text-align: right;
    flex-shrink: 0;
  }

  .score-label {
    font-family: var(--mono);
    font-size: 9.5px;
    font-weight: 600;
    letter-spacing: 0.06em;
    color: #9BA3B4;
    text-transform: uppercase;
  }

  .score-nums {
    margin-top: 2px;
    font-family: var(--mono);
    font-size: 17px;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .score-bad { color: #F87171; }
  .score-arrow { color: #64748B; font-size: 14px; }
  .score-good { color: #34D399; }

  .phones-grid {
    padding: 2px 22px 18px;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    flex: 1;
  }

  .phone {
    background: #FFFFFF;
    border-radius: 24px;
    padding: 12px 14px 14px;
    display: flex;
    flex-direction: column;
    border: 2px solid #3A4254;
  }

  .phone.after {
    border: 2.5px solid var(--brand);
  }

  .phone-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 9px;
  }

  .phone-time {
    font-size: 10.5px;
    font-weight: 700;
    color: var(--ink);
  }

  .island {
    width: 62px;
    height: 14px;
    border-radius: 999px;
    background: #14161A;
  }

  .signal-dots {
    display: flex;
    gap: 3px;
    align-items: center;
  }

  .signal-dots span {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #CBD5E1;
  }

  .mini-map {
    position: relative;
    height: 56px;
    border-radius: 10px;
    overflow: hidden;
    background: #EFECE6;
    margin-bottom: 10px;
  }

  .phone.after .mini-map {
    background: #E8F4EC;
  }

  .map-badge {
    position: absolute;
    top: 8px;
    left: 8px;
    font-family: var(--mono);
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: #FFFFFF;
    padding: 3px 8px;
    border-radius: 999px;
    background: #B91C1C;
  }

  .phone.after .map-badge {
    background: #047857;
  }

  .status-pill {
    align-self: flex-start;
    font-family: var(--mono);
    font-size: 9.5px;
    font-weight: 700;
    padding: 4px 9px;
    border-radius: 999px;
    margin-bottom: 8px;
    background: var(--crit-bg);
    color: var(--crit);
    border: 1px solid var(--crit-bd);
  }

  .phone.after .status-pill {
    background: var(--ok-bg);
    color: var(--ok);
    border-color: var(--ok-bd);
  }

  .listing-name {
    font-size: 14.5px;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: var(--ink);
  }

  .listing-rating {
    margin-top: 2px;
    font-size: 11px;
    color: var(--ink-3);
    margin-bottom: 8px;
  }

  .stars {
    color: #D97706;
    font-weight: 700;
  }

  .action-pills {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 5px;
    margin-bottom: 10px;
  }

  .apill {
    text-align: center;
    font-size: 9.5px;
    font-weight: 700;
    padding: 5px 4px;
    border-radius: 999px;
    background: #EEF2FF;
    color: #1D4ED8;
  }

  .apill.bad {
    background: var(--crit-bg);
    color: var(--crit);
  }

  .apill.cta {
    background: var(--brand);
    color: #FFFFFF;
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: 7px;
    flex: 1;
    justify-content: center;
  }

  .audit-row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 7px 9px;
    border-radius: 9px;
    background: #FAFAFA;
    border: 1px solid #F1D5D5;
  }

  .phone.after .audit-row {
    background: #F7FBF9;
    border-color: #CBEFE0;
  }

  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #DC2626;
    margin-top: 4px;
    flex-shrink: 0;
  }

  .phone.after .dot {
    background: #059669;
  }

  .row-h {
    font-size: 11px;
    font-weight: 700;
    color: var(--ink);
    line-height: 1.25;
  }

  .row-d {
    margin-top: 1px;
    font-size: 9.8px;
    color: var(--ink-2);
    line-height: 1.25;
  }

  .frame-footer {
    background: var(--dark-2);
    border-top: 3px solid var(--brand);
    padding: 11px 22px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 11.5px;
  }

  .frame-footer-left {
    color: #FFFFFF;
    font-weight: 700;
  }

  .frame-footer-right {
    font-family: var(--mono);
    font-size: 11px;
    color: #9BA3B4;
  }

  /* Bottom deliverable strip aligned with left footer */
  .deliverable-strip {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
  }

  .deliv-chip {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 11px;
    padding: 10px 13px;
    display: flex;
    align-items: center;
    gap: 10px;
    box-shadow: 0 1px 2px rgba(20, 22, 26, 0.04);
  }

  .deliv-tag {
    font-family: var(--mono);
    font-size: 10.5px;
    font-weight: 700;
    color: #FFFFFF;
    background: var(--ink);
    padding: 4px 7px;
    border-radius: 6px;
    flex-shrink: 0;
  }

  .deliv-tag.brand {
    background: var(--brand);
  }

  .deliv-text {
    font-size: 12.2px;
    font-weight: 700;
    color: var(--ink);
    line-height: 1.2;
  }

  .deliv-sub {
    font-size: 10.5px;
    color: var(--ink-3);
    font-weight: 500;
    margin-top: 2px;
  }
</style>
</head>
<body>
  <div class="stage">
    <div class="top-rule"></div>

    <section class="left">
      <div>
        <div class="brand-row">
          <div class="brand-wordmark">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="2" y="2" width="20" height="20" rx="5.5" fill="#D44418" />
              <path d="M12 6.5a4 4 0 0 0-4 4c0 2.9 4 7 4 7s4-4.1 4-7a4 4 0 0 0-4-4Z" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round" />
              <circle cx="12" cy="10.5" r="1.4" fill="#FFFFFF" />
            </svg>
            <span>MapPitch</span>
          </div>
          <span class="eyebrow-pill">White-Label Agency Kit</span>
        </div>

        <div class="hero-block">
          <h1>Turn Google Maps gaps into <span class="accent">signed retainers.</span></h1>
          <p class="subhead">
            Audit scraped local CSVs in-browser, then export Retina Dual-iPhone mockups, 2-page PDF proposals, and offline QR review stands under your agency brand.
          </p>
        </div>

        <div class="spec-grid">
          <div class="spec-card">
            <div class="spec-kicker">1600 x 960 PNG</div>
            <div class="spec-title">Dual-iPhone Mockup</div>
            <div class="spec-sub">Before vs After visual proof</div>
          </div>
          <div class="spec-card">
            <div class="spec-kicker">2-PAGE LETTER / A4</div>
            <div class="spec-title">Executive PDF Proposal</div>
            <div class="spec-sub">Gaps, roadmap, retainer terms</div>
          </div>
          <div class="spec-card">
            <div class="spec-kicker">100% LOCAL-FIRST</div>
            <div class="spec-title">Zero API Keys Needed</div>
            <div class="spec-sub">gosom, Outscraper &amp; Apify CSV</div>
          </div>
          <div class="spec-card">
            <div class="spec-kicker">STATIC WEB + CLI</div>
            <div class="spec-title">Full Source Code</div>
            <div class="spec-sub">Host on your agency domain</div>
          </div>
        </div>
      </div>

      <div class="left-footer">
        <span><strong>Solo $49</strong> &middot; <strong>Agency $149</strong> &middot; <strong>DFY $950</strong></span>
        <span>mahesawastu8.github.io/mappitch</span>
      </div>
    </section>

    <section class="right">
      <div class="studio-frame">
        <div class="frame-top">
          <div>
            <div class="clinic-title">Cedar Ridge Dental Studio</div>
            <div class="clinic-meta">GBP Visual Audit &middot; South Congress, Austin, TX &middot; 4.6&#9733; (118 reviews)</div>
          </div>
          <div class="score-box">
            <div class="score-label">GBP Health Score</div>
            <div class="score-nums">
              <span class="score-bad">38</span>
              <span class="score-arrow">&rarr;</span>
              <span class="score-good">92/100</span>
            </div>
          </div>
        </div>

        <div class="phones-grid">
          <!-- BEFORE PHONE -->
          <div class="phone before">
            <div class="phone-bar">
              <span class="phone-time">9:41</span>
              <div class="island"></div>
              <div class="signal-dots"><span></span><span></span><span></span></div>
            </div>
            <div class="mini-map">
              <svg width="100%" height="56" viewBox="0 0 280 56" fill="none" preserveAspectRatio="none">
                <path d="M-8 22 L288 30 M58 -6 L72 62 M195 -6 L178 62" stroke="#FAF9F5" stroke-width="4.5" />
                <circle cx="48" cy="18" r="4" fill="#DC2626" />
                <circle cx="116" cy="40" r="4" fill="#DC2626" />
                <circle cx="222" cy="18" r="4" fill="#DC2626" />
                <circle cx="248" cy="39" r="4" fill="#DC2626" />
                <circle cx="150" cy="30" r="6" fill="#64748B" stroke="#FFFFFF" stroke-width="2" />
              </svg>
              <span class="map-badge">BURIED BELOW RIVALS</span>
            </div>
            <div class="status-pill">CURRENT LIVE (38/100)</div>
            <div class="listing-name">Cedar Ridge Dental</div>
            <div class="listing-rating"><span class="stars">4.6 &#9733;&#9733;&#9733;&#9733;&#9733;</span> (118) &middot; 1 Category</div>
            <div class="action-pills">
              <span class="apill">Call</span>
              <span class="apill bad">Web (404)</span>
              <span class="apill bad">No Menu</span>
            </div>
            <div class="rows">
              <div class="audit-row">
                <span class="dot"></span>
                <div>
                  <div class="row-h">Unclaimed Profile</div>
                  <div class="row-d">Public users can edit hours &amp; phone</div>
                </div>
              </div>
              <div class="audit-row">
                <span class="dot"></span>
                <div>
                  <div class="row-h">Broken Booking URL (404)</div>
                  <div class="row-d">Maps clicks drop off to nearby rivals</div>
                </div>
              </div>
              <div class="audit-row">
                <span class="dot"></span>
                <div>
                  <div class="row-h">3 Unreplied 1-3&#9733; Reviews</div>
                  <div class="row-d">Visible at top of Lowest sort filter</div>
                </div>
              </div>
              <div class="audit-row">
                <span class="dot"></span>
                <div>
                  <div class="row-h">Single Primary Category</div>
                  <div class="row-d">Missing 4 high-ticket service keywords</div>
                </div>
              </div>
            </div>
          </div>

          <!-- AFTER PHONE -->
          <div class="phone after">
            <div class="phone-bar">
              <span class="phone-time">9:41</span>
              <div class="island"></div>
              <div class="signal-dots"><span></span><span></span><span></span></div>
            </div>
            <div class="mini-map">
              <svg width="100%" height="56" viewBox="0 0 280 56" fill="none" preserveAspectRatio="none">
                <path d="M-8 22 L288 30 M58 -6 L72 62 M195 -6 L178 62" stroke="#FFFFFF" stroke-width="4.5" />
                <circle cx="48" cy="18" r="3.5" fill="#94A3B8" />
                <circle cx="116" cy="40" r="3.5" fill="#94A3B8" />
                <circle cx="222" cy="18" r="3.5" fill="#94A3B8" />
                <circle cx="152" cy="30" r="8" fill="#D44418" stroke="#FFFFFF" stroke-width="2.5" />
              </svg>
              <span class="map-badge">TOP-3 MAP PACK TARGET</span>
            </div>
            <div class="status-pill">AFTER OPTIMIZATION (92/100)</div>
            <div class="listing-name">Cedar Ridge Dental</div>
            <div class="listing-rating"><span class="stars">4.6 &#9733;&#9733;&#9733;&#9733;&#9733;</span> (118) &middot; 5 Categories</div>
            <div class="action-pills">
              <span class="apill">Call</span>
              <span class="apill cta">Book Now</span>
              <span class="apill">Services</span>
            </div>
            <div class="rows">
              <div class="audit-row">
                <span class="dot"></span>
                <div>
                  <div class="row-h">Owner Verified &amp; Locked</div>
                  <div class="row-d">Protected against competitor edits</div>
                </div>
              </div>
              <div class="audit-row">
                <span class="dot"></span>
                <div>
                  <div class="row-h">HTTPS Booking + UTM</div>
                  <div class="row-d">Direct appointment click attribution</div>
                </div>
              </div>
              <div class="audit-row">
                <span class="dot"></span>
                <div>
                  <div class="row-h">Review Engine + QR Stand</div>
                  <div class="row-d">100% owner replies &amp; A6 desk standee</div>
                </div>
              </div>
              <div class="audit-row">
                <span class="dot"></span>
                <div>
                  <div class="row-h">5 Categories + Services</div>
                  <div class="row-d">750-char local SEO copy &amp; Q&amp;A live</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="frame-footer">
          <div class="frame-footer-left">Prepared by Your Agency Name &middot; White-Label Footer</div>
          <div class="frame-footer-right">SSRF-Safe Python CLI + Browser Studio</div>
        </div>
      </div>

      <div class="deliverable-strip">
        <div class="deliv-chip">
          <span class="deliv-tag brand">PDF</span>
          <div>
            <div class="deliv-text">2-Page Proposal</div>
            <div class="deliv-sub">Print-ready Letter / A4</div>
          </div>
        </div>
        <div class="deliv-chip">
          <span class="deliv-tag">HTML</span>
          <div>
            <div class="deliv-text">Client Microsite</div>
            <div class="deliv-sub">Standalone audit page</div>
          </div>
        </div>
        <div class="deliv-chip">
          <span class="deliv-tag">CSV</span>
          <div>
            <div class="deliv-text">Instantly Export</div>
            <div class="deliv-sub">Personalized cold copy</div>
          </div>
        </div>
      </div>
    </section>
  </div>
</body>
</html>
"""


def _launch_browser(p):
    """Launch headless Chromium, falling back to system Google Chrome if Playwright cache is absent."""
    launch_args = ["--disable-gpu", "--disable-dev-shm-usage", "--no-first-run"]
    chrome_paths = (
        Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
        Path("/usr/bin/google-chrome"),
        Path("/usr/bin/chromium"),
    )
    try:
        return p.chromium.launch(args=launch_args)
    except Exception:
        for exe in chrome_paths:
            if exe.exists():
                return p.chromium.launch(executable_path=str(exe), args=launch_args)
        return p.chromium.launch(channel="chrome", args=launch_args)


def build_cover(out_path: Path = OUT_PATH) -> Path:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = _launch_browser(p)
        page = browser.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
        page.set_content(COVER_HTML, wait_until="load")
        page.screenshot(path=str(out_path), type="png")
        browser.close()
    return out_path


if __name__ == "__main__":
    result = build_cover()
    print(f"Generated cover: {result}")
