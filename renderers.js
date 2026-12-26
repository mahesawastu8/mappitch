"use strict";

/* MapPitch Asset Renderers — Retina Dual-iPhone PNG, 2-Page Consultancy PDF, Offline Vector SVG QR Stand */
(() => {
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const fmtUsd = (n) => "$" + Math.round(Number(n) || 0).toLocaleString("en-US");
  const safeAccent = (hex) => (/^#[0-9a-fA-F]{6}$/.test(String(hex || "").trim()) ? String(hex).trim() : "#C43A10");
  const safeLogoDataUrl = (url) => {
    const s = String(url || "").trim();
    return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : "";
  };
  const safeHttpUrl = (url, fallback = "") => {
    const raw = String(url || "").trim();
    if (!raw) return fallback;
    try {
      const u = new URL(raw);
      if (u.protocol === "http:" || u.protocol === "https:") return u.href;
    } catch {
      // invalid URL
    }
    return fallback;
  };

  function fitText(ctx, text, maxW) {
    let out = String(text || "");
    while (out.length > 6 && ctx.measureText(out).width > maxW) {
      out = out.slice(0, -2) + "…";
    }
    return out;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function buildPhoneRows(p, isAfter) {
    if (isAfter) {
      return [
        ["Owner Verified", "Profile locked against competitor & public edits"],
        ["Direct Booking Link", "Verified HTTPS appointment URL + UTM tracking live"],
        ["Services & Pricing", `Structured ${p.niche} service catalog + local keywords`],
        ["Review Trust Engine", "100% owner responses + 1-tap QR review stand active"],
        ["Local Pack Signals", `5 categories + 750-char ${p.neighborhood} SEO copy + weekly posts`],
      ];
    }
    return [
      ["Ownership Status", p.claimed === false ? "UNCLAIMED — anyone can suggest edits to hours/phone" : "Claimed, but key optimization signals missing"],
      ["Website Health", p.website_kind === "broken" ? `BROKEN LINK (HTTP ${p.web_http_code || 404}) — losing ready-to-book clicks` : p.website_kind === "none" ? "NO WEBSITE LINK configured on Google Maps" : "Social/thin link without conversion tracking"],
      ["Services & Menu", p.has_services_menu ? "Basic list only" : "EMPTY — high-intent mobile searchers bounce to rivals"],
      ["Low-Star Reviews", p.unreplied_low_star > 0 ? `${p.unreplied_low_star} unanswered 1-3★ reviews visible at top of feed` : `Only ${p.reply_rate_pct}% owner reply rate`],
      ["Category Reach", `Only ${p.category_count} category vs ${p.competitors_3mi} rivals within 3 miles`],
    ];
  }

  function drawMiniMapBanner(ctx, x, y, w, h, isAfter, accent) {
    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, 14);
    ctx.clip();
    ctx.fillStyle = isAfter ? "#EAF3EC" : "#EFECE6";
    ctx.fillRect(x, y, w, h);
    // Clean schematic street grid
    ctx.strokeStyle = isAfter ? "#FFFFFF" : "#FAF9F5";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x - 10, y + 34); ctx.lineTo(x + w + 10, y + 48);
    ctx.moveTo(x + 90, y - 10); ctx.lineTo(x + 120, y + h + 10);
    ctx.moveTo(x + 280, y - 10); ctx.lineTo(x + 250, y + h + 10);
    ctx.stroke();

    // Nearby competitor dots
    const compCoords = [[70, 26], [190, 62], [355, 28], [405, 58]];
    compCoords.forEach(([cx, cy]) => {
      ctx.beginPath();
      ctx.arc(x + cx, y + cy, 5, 0, Math.PI * 2);
      ctx.fillStyle = isAfter ? "#94A3B8" : "#DC2626";
      ctx.fill();
    });

    // Primary clinic pin
    const px = x + w * 0.52;
    const py = y + h * 0.54;
    ctx.beginPath();
    ctx.arc(px, py, isAfter ? 13 : 9, 0, Math.PI * 2);
    ctx.fillStyle = isAfter ? accent : "#64748B";
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Badge on map corner
    drawRoundedRect(ctx, x + 12, y + 12, isAfter ? 164 : 156, 26, 999);
    ctx.fillStyle = isAfter ? "#047857" : "#B91C1C";
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = '700 11.5px "DM Sans", sans-serif';
    ctx.fillText(isAfter ? "TOP-3 MAP PACK TARGET" : "BURIED BELOW RIVALS", x + 23, y + 29);
    ctx.restore();
  }

  function drawPhoneCard(ctx, p, x, isAfter, accent) {
    const pw = 696;
    const ph = 720;
    const py = 136;

    // iPhone outer chassis
    drawRoundedRect(ctx, x, py, pw, ph, 42);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = isAfter ? accent : "#3A4254";
    ctx.lineWidth = isAfter ? 4 : 2.5;
    ctx.stroke();

    // iOS Status bar + Dynamic Island
    ctx.fillStyle = "#14161A";
    ctx.font = '700 14px "DM Sans", sans-serif';
    ctx.fillText("9:41", x + 36, py + 32);
    drawRoundedRect(ctx, x + pw / 2 - 58, py + 15, 116, 26, 999);
    ctx.fillStyle = "#14161A";
    ctx.fill();

    // Map header graphic
    drawMiniMapBanner(ctx, x + 26, py + 54, pw - 52, 92, isAfter, accent);

    // Status pill
    drawRoundedRect(ctx, x + 26, py + 160, isAfter ? 250 : 218, 32, 999);
    ctx.fillStyle = isAfter ? "#ECFDF5" : "#FEF2F2";
    ctx.fill();
    ctx.fillStyle = isAfter ? "#047857" : "#B91C1C";
    ctx.font = '700 14px "DM Sans", sans-serif';
    ctx.fillText(isAfter ? `AFTER OPTIMIZATION (${p.projected_score}/100)` : `CURRENT LIVE (${p.health_score}/100)`, x + 42, py + 181);

    // Listing Title
    ctx.fillStyle = "#14161A";
    ctx.font = '800 26px "DM Sans", sans-serif';
    ctx.fillText(fitText(ctx, p.name, pw - 56), x + 26, py + 228);

    // Rating + Category
    const hasRev = Number(p.reviews || 0) > 0;
    ctx.fillStyle = hasRev ? "#D97706" : "#64748B";
    ctx.font = '700 17px "DM Sans", sans-serif';
    ctx.fillText(hasRev ? `${p.rating.toFixed(1)} ★★★★★` : "Live OSM", x + 26, py + 258);
    ctx.fillStyle = "#5B6472";
    ctx.font = '500 16px "DM Sans", sans-serif';
    const revPrefix = hasRev ? `(${p.reviews} reviews) · ` : "Directory · ";
    const catRaw = isAfter
      ? `${revPrefix}${p.primary_category}${p.suggested_categories?.[0] ? ` + ${p.suggested_categories[0]}` : ""}`
      : `${revPrefix}${p.primary_category} (${p.category_count} cat)`;
    ctx.fillText(fitText(ctx, catRaw, pw - 180), x + 152, py + 258);

    // Google Maps Action Pills
    const actions = isAfter
      ? [["Call", true], ["Directions", true], ["Book Now", true], ["Services", true]]
      : [["Call", true], ["Directions", true], [p.website_kind === "broken" ? "Web (404)" : "No Web", false], ["Services", false]];
    actions.forEach(([lbl, ok], idx) => {
      const bx = x + 26 + idx * 162;
      const by = py + 280;
      drawRoundedRect(ctx, bx, by, 150, 40, 999);
      ctx.fillStyle = ok ? (isAfter && idx === 2 ? accent : "#EEF2FF") : "#FEF2F2";
      ctx.fill();
      ctx.fillStyle = ok ? (isAfter && idx === 2 ? "#FFFFFF" : "#1D4ED8") : "#B91C1C";
      ctx.font = '700 14.5px "DM Sans", sans-serif';
      ctx.fillText(lbl, bx + 24, by + 25);
    });

    // 5 Audit / Upgrade Checklist Cards
    buildPhoneRows(p, isAfter).forEach(([head, desc], i) => {
      const ry = py + 340 + i * 72;
      drawRoundedRect(ctx, x + 26, ry, pw - 52, 60, 12);
      ctx.fillStyle = isAfter ? "#F8FAFC" : "#FAFAFA";
      ctx.fill();
      ctx.strokeStyle = isAfter ? "#D1FAE5" : "#F3D4D4";
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x + 48, ry + 30, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = isAfter ? "#059669" : "#DC2626";
      ctx.fill();

      ctx.fillStyle = "#14161A";
      ctx.font = '700 16px "DM Sans", sans-serif';
      ctx.fillText(head, x + 68, ry + 26);

      ctx.fillStyle = "#4B515E";
      ctx.font = '500 14px "DM Sans", sans-serif';
      ctx.fillText(fitText(ctx, desc, pw - 134), x + 68, ry + 47);
    });
  }

  function drawMockupCanvas(canvas, p, brand) {
    const W = 1600;
    const H = 960;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    const accent = safeAccent(brand.accentColor);

    ctx.fillStyle = "#12151B";
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = '800 38px "DM Sans", -apple-system, sans-serif';
    ctx.fillText(fitText(ctx, p.name, W - 440), 64, 68);

    ctx.fillStyle = "#9BA3B4";
    ctx.font = '500 20px "DM Sans", -apple-system, sans-serif';
    const headerRating = Number(p.reviews || 0) > 0 ? `${p.rating.toFixed(1)}★ (${p.reviews} reviews)` : "Live OSM Directory";
    ctx.fillText(
      fitText(ctx, `Google Business Profile Visual Simulation  ·  ${p.neighborhood}, ${p.city}  ·  ${headerRating}`, W - 440),
      64,
      104
    );

    drawRoundedRect(ctx, W - 344, 34, 280, 74, 14);
    ctx.fillStyle = "#1B202A";
    ctx.fill();
    ctx.strokeStyle = "#2E3545";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#9BA3B4";
    ctx.font = '600 13.5px "DM Sans", sans-serif';
    ctx.fillText("GBP HEALTH SCORE", W - 318, 58);
    ctx.fillStyle = "#F87171";
    ctx.font = '700 28px "IBM Plex Mono", monospace';
    ctx.fillText(`${p.health_score}`, W - 318, 92);
    ctx.fillStyle = "#9BA3B4";
    ctx.fillText("→", W - 262, 92);
    ctx.fillStyle = "#34D399";
    ctx.fillText(`${p.projected_score}/100`, W - 224, 92);

    drawPhoneCard(ctx, p, 64, false, accent);
    drawPhoneCard(ctx, p, W - 64 - 696, true, accent);

    ctx.fillStyle = "#1B202A";
    ctx.fillRect(0, H - 72, W, 72);
    ctx.fillStyle = accent;
    ctx.fillRect(0, H - 72, W, 4);

    let footerX = 64;
    if (brand.logoImg && brand.logoImg.complete && brand.logoImg.naturalWidth > 0) {
      const lh = 34;
      const lw = Math.min(140, (brand.logoImg.naturalWidth / brand.logoImg.naturalHeight) * lh);
      ctx.drawImage(brand.logoImg, footerX, H - 53, lw, lh);
      footerX += lw + 16;
    }
    ctx.fillStyle = "#FFFFFF";
    ctx.font = '700 18.5px "DM Sans", sans-serif';
    ctx.fillText(`Prepared by ${brand.agencyName}  ·  ${brand.senderName}`, footerX, H - 29);

    ctx.fillStyle = "#9BA3B4";
    ctx.font = '500 16.5px "IBM Plex Mono", monospace';
    const rightTxt = `Modeled Lead Recovery: ~${p.modeled_missed_leads_mo} leads/mo (${fmtUsd(p.modeled_monthly_leak_usd)}/mo est.)`;
    ctx.fillText(rightTxt, W - 64 - ctx.measureText(rightTxt).width, H - 29);
  }

  function makeQrSvgDataUri(targetUrl, fallbackUrl = "https://www.google.com/maps") {
    if (typeof window.qrcode !== "function") return "";
    const encodeSvg = (u) => {
      const qr = window.qrcode(0, "M");
      qr.addData(u);
      qr.make();
      const svgTag = qr.createSvgTag({ cellSize: 5, margin: 3, scalable: true });
      return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgTag);
    };
    const primary = String(targetUrl || "").trim();
    const safeFallback = String(fallbackUrl || "https://www.google.com/maps").slice(0, 1000);
    const chosen = primary && primary.length <= 1000 ? primary : safeFallback;
    try {
      return encodeSvg(chosen);
    } catch {
      try {
        return encodeSvg(safeFallback);
      } catch {
        return "";
      }
    }
  }

  function openHtmlDocument(html, onBlocked) {
    const win = window.open("", "_blank");
    if (!win) {
      if (onBlocked) onBlocked();
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.opener = null;
  }

  function openProposalPdf(p, brand, onBlocked) {
    const accent = safeAccent(brand.accentColor);
    const logoUrl = safeLogoDataUrl(brand.logoDataUrl);
    const retainer = fmtUsd(brand.retainerUsd);
    const ratingMeta = Number(p.reviews || 0) > 0
      ? `${p.rating.toFixed(1)}★ (${p.reviews} reviews)`
      : "Google Maps Listing Audit";
    const baseCust = Math.max(3, Math.round(p.modeled_missed_leads_mo * 0.45));
    const baseRev = Math.max(p.modeled_monthly_leak_usd, p.customer_ltv_usd * baseCust);
    const logoHtml = logoUrl
      ? `<img src="${esc(logoUrl)}" alt="${esc(brand.agencyName)}" style="height:26px;max-width:140px;object-fit:contain;margin-bottom:4px;display:block">`
      : "";
    const gapsHtml = (p.gaps || []).slice(0, 5).map((g) => `
      <tr>
        <td><strong>${esc(g.title)}</strong><div class="sub">${esc(g.detail)}</div></td>
        <td class="num"><span class="sev sev-${esc(g.severity)}">${esc(g.severity.toUpperCase())}</span></td>
        <td class="num mono">+${g.impact_pts} pts</td>
      </tr>
    `).join("");
    const sampleRevHtml = p.sample_low_review ? `
      <div class="quote-box">
        <div class="quote-meta">Recent Unreplied ${Number(p.sample_low_review.stars) || 0}★ Review · ${esc(p.sample_low_review.author)} (${esc(p.sample_low_review.when)})</div>
        <p>"${esc(p.sample_low_review.text)}"</p>
      </div>
    ` : "";

    const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" />
<title>Google Maps Growth Proposal — ${esc(p.name)} | ${esc(brand.agencyName)}</title>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=IBM+Plex+Mono:wght@500;600&display=swap" rel="stylesheet" />
<style>
@page{size:letter portrait;margin:12mm}*{box-sizing:border-box}
body{margin:0;font-family:"DM Sans",-apple-system,sans-serif;color:#14161A;background:#EFECE6;font-size:13px;line-height:1.48}
.bar{max-width:820px;margin:16px auto;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 16px;background:#14161A;color:#FFF;border-radius:10px}
.bar button{padding:8px 16px;border:0;border-radius:8px;background:${accent};color:#FFF;font-weight:700;cursor:pointer;font-family:inherit}
.page{max-width:820px;margin:0 auto 20px;background:#FFF;padding:34px 38px;border-radius:12px;border:1px solid #DFDCD4}
.p-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:2px solid ${accent};padding-bottom:14px;margin-bottom:20px}
.agency{font-weight:800;font-size:15px;color:${accent}}
h1{margin:4px 0;font-size:23px;font-weight:800;letter-spacing:-0.025em}
.meta{color:#525866;font-size:12.5px}
.kpi-row{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:20px}
.kpi{padding:12px;border-radius:10px;background:#F7F6F2;border:1px solid #E2DFD6}
.kpi span{display:block;font-size:11px;color:#5B6270;font-weight:600}
.kpi strong{display:block;font-size:18px;margin-top:2px;font-family:"IBM Plex Mono",monospace}
h2{font-size:14.5px;font-weight:800;margin:18px 0 8px}
table{width:100%;border-collapse:collapse;font-size:12.2px}
th{text-align:left;padding:8px;background:#F7F6F2;border-bottom:1px solid #DCD9D0;font-size:11px;text-transform:uppercase;color:#5B6270}
td{padding:9px 8px;border-bottom:1px solid #ECEAE3;vertical-align:top}
.num{text-align:right;white-space:nowrap}.mono{font-family:"IBM Plex Mono",monospace;font-weight:600}
.sub{color:#525866;font-size:11.5px;margin-top:2px}
.sev{display:inline-block;padding:2px 7px;border-radius:5px;font-size:10px;font-weight:700}
.sev-critical{background:#FEF2F2;color:#B91C1C;border:1px solid #FECACA}
.sev-high{background:#FFFBEB;color:#B45309;border:1px solid #FDE68A}
.sev-medium{background:#F3F4F6;color:#374151;border:1px solid #E5E7EB}
.quote-box{margin-top:14px;padding:12px 14px;border-radius:10px;background:#FEF2F2;border:1px solid #FECACA}
.quote-meta{font-size:11px;font-weight:700;color:#B91C1C;margin-bottom:4px}
.quote-box p{margin:0;font-style:italic;font-size:12.5px}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:10px}
.step{padding:13px;border-radius:10px;border:1px solid #E2DFD6;background:#F7F6F2}
.step strong{display:block;margin-bottom:4px;color:${accent}}
.invest{margin-top:18px;padding:18px 20px;border-radius:12px;background:#14161A;color:#FFF;display:flex;justify-content:space-between;align-items:center;gap:16px}
.invest h3{margin:0 0 4px;font-size:16px}.invest p{margin:0;font-size:12px;color:#CBD5E1;max-width:440px}
.invest-price{text-align:right}.invest-price strong{display:block;font-size:24px;font-family:"IBM Plex Mono",monospace}.invest-price span{font-size:11.5px;color:#CBD5E1}
.foot{margin-top:18px;padding-top:10px;border-top:1px solid #E2DFD6;display:flex;justify-content:space-between;font-size:11px;color:#68707E}
.page-break{break-before:page}
@media print{body{background:#FFF}.bar{display:none}.page{max-width:none;margin:0;padding:0;border:0;border-radius:0}}
</style></head><body>
<div class="bar"><span>2-Page White-Label Proposal · Branded for ${esc(brand.agencyName)}</span><button onclick="window.print()">Print / Save 2-Page PDF</button></div>
<article class="page">
  <header class="p-head">
    <div>${logoHtml}<div class="agency">${esc(brand.agencyName)}</div><h1>Google Maps Growth Audit: ${esc(p.name)}</h1><div class="meta">${esc(p.neighborhood)}, ${esc(p.city)} · ${esc(p.niche)} · ${esc(ratingMeta)}</div></div>
    <div style="text-align:right;white-space:nowrap;flex-shrink:0"><div class="meta">Prepared by <strong>${esc(brand.senderName)}</strong></div><div class="meta">${new Date().toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}</div></div>
  </header>
  <div class="kpi-row">
    <div class="kpi"><span>Current GBP Health</span><strong style="color:#B91C1C">${p.health_score}/100</strong></div>
    <div class="kpi"><span>Target Score (30 Days)</span><strong style="color:#047857">${p.projected_score}/100</strong></div>
    <div class="kpi"><span>Local Rivals (3 mi)</span><strong>${p.competitors_3mi}</strong></div>
    <div class="kpi"><span>Modeled Monthly Leak</span><strong>${fmtUsd(p.modeled_monthly_leak_usd)}/mo</strong></div>
  </div>
  <h2>Verifiable Profile Gaps Blocking High-Intent Calls</h2>
  <table><thead><tr><th>Audit Finding</th><th class="num">Priority</th><th class="num">Score Lift</th></tr></thead><tbody>${gapsHtml}</tbody></table>
  ${sampleRevHtml}
  <footer class="foot"><span>${esc(brand.agencyName)} · Confidential Local Visibility Audit</span><span>Page 1 of 2</span></footer>
</article>
<article class="page page-break">
  <header class="p-head"><div>${logoHtml}<div class="agency">${esc(brand.agencyName)}</div><h1>Execution Roadmap &amp; Retainer Scope</h1><div class="meta">Zero password sharing required — executed via official Google Business Profile Manager access.</div></div></header>
  <h2>3-Phase Local Pack Recovery Plan</h2>
  <div class="steps">
    <div class="step"><strong>Days 1–3 · Lock &amp; Fix</strong>Verify ownership, repair broken booking links with UTM tracking, and configure all revenue categories.</div>
    <div class="step"><strong>Days 4–7 · Convert Traffic</strong>Publish structured ${esc(p.niche)} services menu, 750-char ${esc(p.neighborhood)} SEO description, Q&amp;A, and diplomatic low-star review replies.</div>
    <div class="step"><strong>Monthly · Compound Rank</strong>Weekly Google Posts, 24h review response, A6 QR review standee deployment, and monthly Calls/Directions ROI report.</div>
  </div>
  <h2>Projected ROI Math (Illustrative Model)</h2>
  <table><thead><tr><th>Metric</th><th class="num">Conservative</th><th class="num">Base Case</th></tr></thead><tbody>
    <tr><td>Average New ${esc(p.niche)} Customer Value</td><td class="num mono">${fmtUsd(p.customer_ltv_usd)}</td><td class="num mono">${fmtUsd(p.customer_ltv_usd)}</td></tr>
    <tr><td>Recovered Monthly Customers from Google Maps</td><td class="num mono">2 / mo</td><td class="num mono">${baseCust} / mo</td></tr>
    <tr><td><strong>Estimated Monthly Revenue Added</strong></td><td class="num mono"><strong>${fmtUsd(p.customer_ltv_usd * 2)}/mo</strong></td><td class="num mono"><strong>${fmtUsd(baseRev)}/mo</strong></td></tr>
  </tbody></table>
  <div class="invest">
    <div><h3>Local Pack Growth &amp; Reputation Retainer</h3><p>Full overhaul in Week 1 + ongoing weekly review management, Google Posts, spam defense against ${esc(p.top_competitor || "local competitors")}, and monthly ROI reporting. Month-to-month.</p></div>
    <div class="invest-price"><strong>${retainer}</strong><span>per month · cancel anytime</span></div>
  </div>
  <footer class="foot"><span>Prepared exclusively for ${esc(p.name)} by ${esc(brand.senderName)} (${esc(brand.agencyName)})</span><span>Page 2 of 2</span></footer>
</article></body></html>`;
    openHtmlDocument(html, onBlocked);
  }

  function openQrStand(p, brand, onBlocked) {
    const accent = safeAccent(brand.accentColor);
    const logoUrl = safeLogoDataUrl(brand.logoDataUrl);
    const fallbackMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name} ${p.city}`)}`;
    const targetUrl = p.place_id
      ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(p.place_id)}`
      : safeHttpUrl(p.maps_url, fallbackMapsUrl);
    const qrUri = makeQrSvgDataUri(targetUrl, fallbackMapsUrl);
    const qrBodyHtml = qrUri
      ? `<img src="${qrUri}" alt="Google Review Vector QR Code" width="196" height="196">`
      : `<div style="width:196px;height:196px;display:grid;place-items:center;color:#14161A;font-size:12px;font-weight:700">Scan on Google Maps</div>`;
    const logoHtml = logoUrl
      ? `<img src="${esc(logoUrl)}" alt="${esc(brand.agencyName)}" style="height:20px;max-width:120px;object-fit:contain;vertical-align:middle;margin-right:6px">`
      : "";
    const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>QR Review Stand — ${esc(p.name)}</title>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@500;700;800&display=swap" rel="stylesheet">
<style>*{box-sizing:border-box}body{margin:0;padding:24px;background:#F6F5F1;font-family:"DM Sans",sans-serif;display:flex;flex-direction:column;align-items:center}
.bar{width:105mm;display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;font-size:13px}
.bar button{padding:8px 14px;border:0;border-radius:8px;background:${accent};color:#FFF;font-weight:700;cursor:pointer}
.card{width:105mm;min-height:148mm;background:#14161A;color:#FFF;border-radius:16px;padding:28px 24px;text-align:center;display:flex;flex-direction:column;justify-content:space-between}
.qr{background:#FFF;padding:12px;border-radius:14px;display:inline-block;margin:12px auto}
@media print{body{background:#FFF;padding:0}.bar{display:none}.card{border-radius:0}}</style></head><body>
<div class="bar"><span>A6 Vector QR Standee (100% Offline SVG)</span><button onclick="window.print()">Print / Save PDF</button></div>
<div class="card">
  <div><div style="font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#FDBA74;color:color-mix(in srgb, ${accent} 38%, #FFFFFF);font-weight:700">Google Review</div>
  <div style="font-size:23px;font-weight:800;margin:8px 0 4px">${esc(p.name)}</div>
  <div style="font-size:12px;color:#9BA3B4">${esc(p.neighborhood)}, ${esc(p.city)}</div></div>
  <div><div style="font-size:24px;letter-spacing:4px;color:#F59E0B;margin-bottom:8px">★★★★★</div>
  <div style="font-size:15px;font-weight:700;margin-bottom:10px">Loved your visit today?<br>Scan to share a 15-second Google review.</div>
  <div class="qr">${qrBodyHtml}</div></div>
  <div style="font-size:11px;color:#9BA3B4;border-top:1px solid #2A303D;padding-top:12px">${logoHtml}Designed by ${esc(brand.agencyName)}</div>
</div></body></html>`;
    openHtmlDocument(html, onBlocked);
  }

  function buildOutreachCopy(p, brand) {
    const topGap = p.gaps[0]?.title || "key Google Maps visibility gaps";
    const secondGap = p.gaps[1]?.title || "unoptimized service categories";
    const hasReviews = Number(p.reviews || 0) > 0;
    const emailLead = hasReviews
      ? `I was reviewing top ${p.niche.toLowerCase()} listings in ${p.neighborhood} and noticed your ${p.rating.toFixed(1)}-star reputation (${p.reviews} reviews) is strong, but two technical issues on Google Maps are costing you local calls right now:`
      : `I was reviewing top ${p.niche.toLowerCase()} listings in ${p.neighborhood} and noticed two technical issues on ${p.name}'s Google Maps profile that are costing you local calls right now:`;
    const email = [
      `Subject: Quick visual mockup for ${p.name}'s Google Maps profile`,
      "",
      `Hi ${p.name} team,`,
      "",
      emailLead,
      `- ${topGap}`,
      `- ${secondGap}`,
      "",
      `Rather than sending a generic pitch, I built a 1-image side-by-side Before/After mockup and a 2-page action audit specifically for ${p.name}.`,
      "",
      `Mind if I send the mockup over? No strings attached.`,
      "",
      `Best,`,
      `${brand.senderName}`,
      `${brand.agencyName}`,
    ].join("\n");
    const dm = hasReviews
      ? `Hey! Noticed ${p.name} in ${p.neighborhood} has ${p.rating.toFixed(1)}★ (${p.reviews} reviews) but ${topGap.toLowerCase()} on Google Maps. Put together a quick Before/After phone mockup showing how it'd look fixed — mind if I drop it here?`
      : `Hey! Noticed ${p.name} in ${p.neighborhood} currently shows ${topGap.toLowerCase()} on Google Maps. Put together a quick Before/After phone mockup showing how it'd look fixed — mind if I drop it here?`;
    return { email, dm };
  }

  window.MapPitchRenderers = {
    drawMockupCanvas,
    openProposalPdf,
    openQrStand,
    buildOutreachCopy,
    makeQrSvgDataUri,
  };
})();
