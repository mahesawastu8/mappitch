# MapPitch — Global White-Label Local SEO Pre-Sales Engine

Turn cold Google Business Profile audits into **$1,500/mo retainers** in 60 seconds.

## What It Does
1. **Audit & Score Engine (`engine/mappitch_engine.py`)**: Imports any scraped CSV/JSON of local businesses (US/UK/AU/SG/EU), scores verifiable GBP gaps (Unclaimed, HTTP 404 Website, Single Category, Empty Services, Unreplied 1-3★ Reviews), and ranks prospects by 6-month Agency Expected Value ($ USD).
2. **White-Label Pre-Sales Studio (`site/`)**:
   - Live agency brand switcher (Agency Name, Brand Accent Color, Monthly Retainer $, Sender Name)
   - Instant Retina **Dual-iPhone Before/After PNG** generator (`<canvas>`)
   - Instant **2-Page Executive PDF Proposal** (print-ready US Letter / A4)
   - Instant **A6 QR Review Table Stand**
   - Personalized **Cold Email & LinkedIn/SMS Opener** copy

## Build a Client White-Label Portal in 1 Command
```bash
python3 engine/mappitch_engine.py \
  --input your_scraped_clinics.csv \
  --out ./dist/client-portal \
  --agency "Apex Local Digital" \
  --color "#1D4ED8" \
  --retainer 1500 \
  --sender "Alex Morgan" \
  --city "Dallas, TX" \
  --niche "Dental Clinics"
```

## Run Tests
```bash
python3 -m unittest tests/test_mappitch_engine.py
```
