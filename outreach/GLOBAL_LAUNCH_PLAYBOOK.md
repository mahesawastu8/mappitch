# MapPitch Global Launch & 48-Hour Fulfillment Playbook ($0 → First $950 USD)

Live Product: `https://mahesawastu8.github.io/mappitch/`

---

## Phase 1 — Setup Pembayaran USD (Sekali Saja · 20 Menit · Rp 0 Modal)

1. **Daftar Wise (`wise.com`):** Buat rekening penerima USD & hubungkan ke rekening bank Indonesia kamu (untuk cairkan dolar dengan kurs terbaik).
2. **Daftar Polar.sh (`polar.sh`) atau Lemon Squeezy (`lemonsqueezy.com`):**
   - Keduanya adalah *Merchant of Record* (pajak global US/EU/AU otomatis diurus, tidak butuh PT/CV untuk mulai).
   - Buat 2 produk:
     - **Done-For-You White-Label Engine (500 Audited Leads)** — **$950 one-time**
     - **Agency Pro SaaS** — **$149/month**
3. **Pasang Link Checkout di [site/config.js](../site/config.js):**
   - Isi `dfyCheckoutUrl` dan `saasCheckoutUrl`, lalu push ke `gh-pages`.

---

## Phase 2 — Rekam Video Demo 45 Detik (Tanpa Tampil Muka · 15 Menit)

Pakai **QuickTime Player (Cmd + Shift + 5)** di Mac, resolusi `1440×900` atau `1280×720`:
- **00:00–00:07:** Buka `https://mahesawastu8.github.io/mappitch/`. Ketik nama agensi (`Summit Growth SEO`) & klik warna biru Cobalt.
- **00:07–00:18:** Ketik **`Miami, FL`** → pilih **Dental Clinics** → klik **Scan Live City** → 12 klinik nyata muncul otomatis ter-audit.
- **00:18–00:32:** Tunjukkan **Retina Dual-iPhone PNG** → klik **2-Page PDF Proposal** → klik **Live Audit Microsite**.
- **00:32–00:45:** Klik tab **Fulfillment Kit** → klik **Export Instantly CSV**.

---

## Phase 3 — Distribusi 3 Kanal (Target: 300 Agensi + 3 Post Organik)

### 1. Post Organik Gratis (Hari 1 — Uji Reaksi Pasar dalam 24 Jam)
Upload video 45 detik di atas ke:
- **Reddit:** `r/localseo` & `r/agency`
- **X / Twitter & LinkedIn**

**Copy Siap Post (English, Natural, Non-Spammy):**
> **Title:** Built a free browser tool that turns Google Maps gaps into a white-label Dual-iPhone mockup + 2-page PDF proposal (feedback welcome)
>
> I got tired of agencies sending 40-page automated SEO PDFs that local clinic owners never read, so I built a lightweight studio (`https://mahesawastu8.github.io/mappitch/`) that:
> 1. Scans any city live (or imports your Outscraper / `gosom/google-maps-scraper` CSV 100% locally in-browser — zero upload)
> 2. Flags verifiable GBP gaps (unclaimed, HTTP 404 website, unreplied 1-3★ reviews)
> 3. Generates a white-label 1600×960 Dual-iPhone Before/After PNG, a 2-page executive PDF proposal, a standalone client audit microsite (.html), an offline SVG QR review stand, and a Week-1 fulfillment kit.
>
> Type your agency name & color at the top and test it with zero signup. Brutal feedback welcome from Local SEO agency owners here.

### 2. Automated Personalized Agency Cold Outreach (Hari 2–20 · 15 Email/Hari)
Jalankan 1 perintah ini untuk mencari agensi marketing di kota target, tarik email + warna brand homepage mereka, dan hasilkan CSV siap kirim (Instantly / Smartlead / Gmail):

```bash
python3 engine/agency_outreach_builder.py \
  --find-agencies "Austin, TX" \
  --limit 30 \
  --enrich-sites \
  --out outreach/austin_agencies_pitch.csv
```

Atau dari daftar CSV agensi yang kamu kumpulkan dari Apollo/LinkedIn:
```bash
python3 engine/agency_outreach_builder.py \
  --input outreach/sample_agencies.csv \
  --out outreach/personalized_pitches.csv
```

### 3. Upwork Project Catalog ($950 Productized Offer)
- **Title:** `I will build your Local SEO agency a white-label GBP Audit, Mockup & Proposal Engine (500 leads)`
- **Delivery:** 2 days · **Price:** `$950`

---

## Phase 4 — SOP Pemenuhan 48 Jam saat Klien #1 Bayar $950

Begitu agensi bayar **$950** dan menyebutkan kota + niche target mereka (misal *"Dental Clinics in Dallas, TX"*, logo + warna `#1D4ED8`):

1. **Scrape 500 Prospek Google Maps Asli (Gratis pakai repo open-source GitHub `gosom/google-maps-scraper`):**
   ```bash
   # Jalankan gosom/google-maps-scraper untuk "Dentist in Dallas TX" -> dallas_dentists.csv
   ```
2. **Generate Portal White-Label Klien + Verifikasi HTTP 404 Website + Export Instantly CSV (1 Perintah!):**
   ```bash
   python3 engine/mappitch_engine.py \
     --input dallas_dentists.csv \
     --out ./dist/client-brightpeak \
     --agency "BrightPeak Local SEO" \
     --color "#1D4ED8" \
     --retainer 1500 \
     --sender "Marcus" \
     --city "Dallas, TX" \
     --niche "Dental Clinics" \
     --check-web \
     --export-instantly ./dist/client-brightpeak/instantly_leads.csv
   ```
3. **Deploy Folder `./dist/client-brightpeak`** ke Cloudflare Pages / GitHub Pages privat (atau kirim file ZIP-nya) + lampirkan `instantly_leads.csv`. Total waktu kerja: **< 2 jam** untuk **$950 netto (~Rp 15 juta)**!
