"use strict";

(() => {
  const CFG = window.MAPPITCH_CONFIG || {};
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const fmtUsd = (n) => "$" + Math.round(Number(n) || 0).toLocaleString("en-US");

  const state = {
    payload: null,
    prospects: [],
    selectedId: null,
    filter: "all",
    query: "",
    activeTab: "mockup",
    brand: {
      agencyName: "Apex Local Digital",
      senderName: "Alex Morgan",
      retainerUsd: 1500,
      accentColor: "#D44418",
    },
  };

  let toastTimer = null;
  function showToast(msg) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  function applyBrandColor(hex) {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    state.brand.accentColor = hex;
    document.documentElement.style.setProperty("--brand", hex);
    const picker = $("#wlAccentColor");
    if (picker && picker.value.toLowerCase() !== hex.toLowerCase()) picker.value = hex;
  }

  function calcAgencyEv(p) {
    return Math.round((Number(p.close_prob_pct || 0) / 100) * state.brand.retainerUsd * 6);
  }

  function filteredProspects() {
    const q = state.query.trim().toLowerCase();
    return state.prospects.filter((p) => {
      if (state.filter === "tier_s" && p.tier !== "S") return false;
      if (state.filter === "unclaimed" && p.claimed !== false) return false;
      if (state.filter === "broken_web" && p.website_kind !== "broken") return false;
      if (state.filter === "unreplied_low" && !(p.unreplied_low_star > 0)) return false;
      if (q) {
        const hay = `${p.name} ${p.neighborhood} ${p.city} ${p.niche} ${(p.gaps || []).map((g) => g.title).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderSummaryStrip() {
    const s = state.payload?.summary;
    const strip = $("#studioSummaryStrip");
    if (!s || !strip) return;
    strip.innerHTML = `
      <span class="stat-chip">Audited <strong>${s.total}</strong></span>
      <span class="stat-chip">Tier S <strong>${s.tier_s}</strong></span>
      <span class="stat-chip">Unclaimed <strong>${s.unclaimed}</strong></span>
      <span class="stat-chip">Broken Links <strong>${s.broken_web}</strong></span>
      <span class="stat-chip">Avg Score <strong>${s.avg_score}/100</strong></span>
    `;
  }

  function renderTable() {
    const tbody = $("#prospectTbody");
    if (!tbody) return;
    const list = filteredProspects();
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--ink-3);padding:24px">No prospects match this filter.</td></tr>`;
      return;
    }
    if (!list.some((p) => p.id === state.selectedId)) {
      state.selectedId = list[0].id;
    }
    tbody.innerHTML = list.map((p) => {
      const scoreCls = p.health_score < 50 ? "score-bad" : p.health_score < 70 ? "score-mid" : "score-ok";
      const badges = [];
      if (p.claimed === false) badges.push(`<span class="tag tag-crit">Unclaimed</span>`);
      if (p.website_kind === "broken") badges.push(`<span class="tag tag-crit">HTTP ${p.web_http_code || 404}</span>`);
      else if (p.website_kind === "none") badges.push(`<span class="tag tag-warn">No Website</span>`);
      if (p.unreplied_low_star > 0) badges.push(`<span class="tag tag-warn">${p.unreplied_low_star} Unreplied Low★</span>`);
      if (!badges.length) badges.push(`<span class="tag">${p.gaps.length} Gaps</span>`);
      const ev = calcAgencyEv(p);
      return `
        <tr data-pid="${esc(p.id)}" class="${p.id === state.selectedId ? "selected" : ""}">
          <th scope="row">
            <span class="biz-name">${esc(p.name)}</span>
            <span class="biz-sub">${esc(p.neighborhood)} · ${p.rating.toFixed(1)}★ (${p.reviews})</span>
          </th>
          <td class="num"><span class="score-pill ${scoreCls}">${p.health_score}/100</span></td>
          <td><div class="gap-badges">${badges.slice(0, 2).join("")}</div></td>
          <td class="num mono"><strong>${fmtUsd(ev)}</strong></td>
        </tr>
      `;
    }).join("");

    $$("tr[data-pid]", tbody).forEach((tr) => {
      tr.addEventListener("click", () => {
        state.selectedId = tr.dataset.pid;
        renderTable();
        renderDossier();
      });
    });
  }

  /* ==========================================================================
     RETINA DUAL-IPHONE BEFORE / AFTER MOCKUP PNG RENDERER (HTML5 CANVAS)
     ========================================================================== */
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function wrapLines(ctx, text, maxW, maxLines = 2) {
    const words = String(text || "").split(/\s+/);
    const lines = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width <= maxW) {
        cur = test;
      } else {
        if (cur) lines.push(cur);
        cur = w;
        if (lines.length >= maxLines - 1) break;
      }
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    return lines;
  }

  function drawMockupCanvas(canvas, p) {
    const W = 1200;
    const H = 720;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    const accent = state.brand.accentColor;

    // Background
    ctx.fillStyle = "#12151B";
    ctx.fillRect(0, 0, W, H);

    // Header
    ctx.fillStyle = "#FFFFFF";
    ctx.font = '800 30px "DM Sans", -apple-system, sans-serif';
    ctx.fillText(p.name, 48, 58);

    ctx.fillStyle = "#9BA3B4";
    ctx.font = '500 17px "DM Sans", -apple-system, sans-serif';
    ctx.fillText(
      `Google Business Profile Visual Simulation  ·  ${p.neighborhood}, ${p.city}  ·  ${p.rating.toFixed(1)}★ (${p.reviews} reviews)`,
      48,
      88
    );

    // Score Delta Badge on top-right
    roundRect(ctx, W - 270, 28, 222, 58, 12);
    ctx.fillStyle = "#1B202A";
    ctx.fill();
    ctx.strokeStyle = "#2E3545";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#9BA3B4";
    ctx.font = '600 12px "DM Sans", sans-serif';
    ctx.fillText("GBP HEALTH SCORE", W - 250, 48);
    ctx.fillStyle = "#F87171";
    ctx.font = '700 22px "IBM Plex Mono", monospace';
    ctx.fillText(`${p.health_score}`, W - 250, 74);
    ctx.fillStyle = "#9BA3B4";
    ctx.fillText("→", W - 208, 74);
    ctx.fillStyle = "#34D399";
    ctx.fillText(`${p.projected_score}/100`, W - 178, 74);

    // Helper for phone frame
    function drawPhone(x, isAfter) {
      const pw = 516;
      const ph = 524;
      const py = 114;

      // Phone shell
      roundRect(ctx, x, py, pw, ph, 28);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.strokeStyle = isAfter ? accent : "#323949";
      ctx.lineWidth = isAfter ? 3 : 2;
      ctx.stroke();

      // Top status pill
      roundRect(ctx, x + 22, py + 20, isAfter ? 210 : 186, 30, 999);
      ctx.fillStyle = isAfter ? "#ECFDF5" : "#FEF2F2";
      ctx.fill();
      ctx.fillStyle = isAfter ? "#047857" : "#B91C1C";
      ctx.font = '700 13px "DM Sans", sans-serif';
      ctx.fillText(isAfter ? "AFTER OPTIMIZATION (94/100)" : `CURRENT LIVE (${p.health_score}/100)`, x + 36, py + 40);

      // Listing Title inside phone
      ctx.fillStyle = "#14161A";
      ctx.font = '800 21px "DM Sans", sans-serif';
      const titleLines = wrapLines(ctx, p.name, pw - 48, 1);
      ctx.fillText(titleLines[0] || p.name, x + 24, py + 86);

      // Rating + Category
      ctx.fillStyle = "#D97706";
      ctx.font = '700 15px "DM Sans", sans-serif';
      ctx.fillText(`${p.rating.toFixed(1)} ★★★★★`, x + 24, py + 112);
      ctx.fillStyle = "#5B6472";
      ctx.font = '500 14px "DM Sans", sans-serif';
      const catRaw = isAfter
        ? `(${p.reviews} reviews) · ${p.primary_category} + ${(p.suggested_categories || []).slice(0, 1).join("")}`
        : `(${p.reviews} reviews) · ${p.primary_category} (${p.category_count} cat)`;
      let catText = catRaw;
      const maxCatW = pw - 156;
      while (catText.length > 8 && ctx.measureText(catText).width > maxCatW) {
        catText = catText.slice(0, -2) + "…";
      }
      ctx.fillText(catText, x + 130, py + 112);

      // Action buttons row
      const actions = isAfter
        ? [["Call", true], ["Directions", true], ["Book Now", true], ["Services", true]]
        : [["Call", true], ["Directions", true], [p.website_kind === "broken" ? "Web (404)" : "No Web", false], ["Services", false]];
      actions.forEach(([lbl, ok], idx) => {
        const bx = x + 24 + idx * 118;
        const by = py + 132;
        roundRect(ctx, bx, by, 110, 34, 999);
        ctx.fillStyle = ok ? (isAfter && idx === 2 ? accent : "#EEF2FF") : "#FEF2F2";
        ctx.fill();
        ctx.fillStyle = ok ? (isAfter && idx === 2 ? "#FFFFFF" : "#1D4ED8") : "#B91C1C";
        ctx.font = '700 12.5px "DM Sans", sans-serif';
        ctx.fillText(lbl, bx + 16, by + 22);
      });

      // Checklist rows inside phone
      const rows = isAfter
        ? [
            ["Owner Verified", "Profile locked against competitor & public edits"],
            ["Direct Booking Link", "Verified HTTPS appointment URL + UTM tracking live"],
            ["Services & Pricing", `Structured ${p.niche} service catalog + local keywords`],
            ["Review Trust Engine", "100% owner responses + 1-tap QR review stand active"],
            ["Local Pack Signals", `5 categories + 750-char ${p.neighborhood} SEO copy + weekly posts`],
          ]
        : [
            ["Ownership Status", p.claimed === false ? "UNCLAIMED — anyone can suggest edits to hours/phone" : "Claimed, but key optimization signals missing"],
            ["Website Health", p.website_kind === "broken" ? `BROKEN LINK (HTTP ${p.web_http_code || 404}) — losing ready-to-book clicks` : p.website_kind === "none" ? "NO WEBSITE LINK configured on Google Maps" : "Social/thin link without conversion tracking"],
            ["Services & Menu", p.has_services_menu ? "Basic list only" : "EMPTY — high-intent mobile searchers bounce to rivals"],
            ["Low-Star Reviews", p.unreplied_low_star > 0 ? `${p.unreplied_low_star} unanswered 1-3★ reviews visible at top of feed` : `Only ${p.reply_rate_pct}% owner reply rate`],
            ["Category Reach", `Only ${p.category_count} category vs ${p.competitors_3mi} rivals within 3 miles`],
          ];

      rows.forEach(([head, desc], i) => {
        const ry = py + 186 + i * 62;
        roundRect(ctx, x + 22, ry, pw - 44, 52, 10);
        ctx.fillStyle = isAfter ? "#F8FAFC" : "#FAFAFA";
        ctx.fill();
        ctx.strokeStyle = isAfter ? "#D1FAE5" : "#F3D4D4";
        ctx.lineWidth = 1;
        ctx.stroke();

        // Status dot
        ctx.beginPath();
        ctx.arc(x + 40, ry + 26, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = isAfter ? "#059669" : "#DC2626";
        ctx.fill();

        ctx.fillStyle = "#14161A";
        ctx.font = '700 13.5px "DM Sans", sans-serif';
        ctx.fillText(head, x + 56, ry + 22);

        ctx.fillStyle = "#4B515E";
        ctx.font = '500 12px "DM Sans", sans-serif';
        ctx.fillText(desc.slice(0, 62), x + 56, ry + 40);
      });
    }

    drawPhone(48, false);
    drawPhone(W - 48 - 516, true);

    // Executive White-Label Footer
    ctx.fillStyle = "#1B202A";
    ctx.fillRect(0, H - 58, W, 58);
    ctx.fillStyle = accent;
    ctx.fillRect(0, H - 58, W, 3);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = '700 15px "DM Sans", sans-serif';
    ctx.fillText(`Prepared by ${state.brand.agencyName}  ·  ${state.brand.senderName}`, 48, H - 24);

    ctx.fillStyle = "#9BA3B4";
    ctx.font = '500 13.5px "IBM Plex Mono", monospace';
    const rightTxt = `Modeled Lead Recovery: ~${p.modeled_missed_leads_mo} leads/mo (${fmtUsd(p.modeled_monthly_leak_usd)}/mo est.)`;
    const rw = ctx.measureText(rightTxt).width;
    ctx.fillText(rightTxt, W - 48 - rw, H - 24);
  }

  /* ==========================================================================
     2-PAGE EXECUTIVE WHITE-LABEL PROPOSAL PDF (PRINT-READY US LETTER / A4)
     ========================================================================== */
  function openProposalPdf(p) {
    const accent = state.brand.accentColor;
    const retainer = fmtUsd(state.brand.retainerUsd);
    const gapsHtml = (p.gaps || []).slice(0, 5).map((g) => `
      <tr>
        <td><strong>${esc(g.title)}</strong><div class="sub">${esc(g.detail)}</div></td>
        <td class="num"><span class="sev sev-${esc(g.severity)}">${esc(g.severity.toUpperCase())}</span></td>
        <td class="num mono">+${g.impact_pts} pts</td>
      </tr>
    `).join("");

    const sampleRevHtml = p.sample_low_review ? `
      <div class="quote-box">
        <div class="quote-meta">Recent Unreplied ${p.sample_low_review.stars}★ Review · ${esc(p.sample_low_review.author)} (${esc(p.sample_low_review.when)})</div>
        <p>"${esc(p.sample_low_review.text)}"</p>
      </div>
    ` : "";

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Google Maps Growth Proposal — ${esc(p.name)} | ${esc(state.brand.agencyName)}</title>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=IBM+Plex+Mono:wght@500;600&display=swap" rel="stylesheet" />
<style>
  @page { size: letter portrait; margin: 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "DM Sans", -apple-system, sans-serif; color: #14161A; background: #EFECE6; font-size: 13px; line-height: 1.48; }
  .bar { max-width: 820px; margin: 16px auto; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 16px; background: #14161A; color: #FFF; border-radius: 10px; }
  .bar button { padding: 8px 16px; border: 0; border-radius: 8px; background: ${accent}; color: #FFF; font-weight: 700; cursor: pointer; font-family: inherit; }
  .page { max-width: 820px; margin: 0 auto 20px; background: #FFF; padding: 34px 38px; border-radius: 12px; border: 1px solid #DFDCD4; }
  .p-head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid ${accent}; padding-bottom: 14px; margin-bottom: 20px; }
  .agency { font-weight: 800; font-size: 15px; color: ${accent}; }
  h1 { margin: 4px 0 4px; font-size: 24px; font-weight: 800; letter-spacing: -0.025em; }
  .meta { color: #525866; font-size: 12.5px; }
  .kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 20px; }
  .kpi { padding: 12px; border-radius: 10px; background: #F7F6F2; border: 1px solid #E2DFD6; }
  .kpi span { display: block; font-size: 11px; color: #5B6270; font-weight: 600; }
  .kpi strong { display: block; font-size: 18px; margin-top: 2px; font-family: "IBM Plex Mono", monospace; }
  h2 { font-size: 14.5px; font-weight: 800; margin: 18px 0 8px; color: #14161A; }
  table { width: 100%; border-collapse: collapse; font-size: 12.2px; }
  th { text-align: left; padding: 8px; background: #F7F6F2; border-bottom: 1px solid #DCD9D0; font-size: 11px; text-transform: uppercase; color: #5B6270; }
  td { padding: 9px 8px; border-bottom: 1px solid #ECEAE3; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; }
  .mono { font-family: "IBM Plex Mono", monospace; font-weight: 600; }
  .sub { color: #525866; font-size: 11.5px; margin-top: 2px; }
  .sev { display: inline-block; padding: 2px 7px; border-radius: 5px; font-size: 10px; font-weight: 700; }
  .sev-critical { background: #FEF2F2; color: #B91C1C; border: 1px solid #FECACA; }
  .sev-high { background: #FFFBEB; color: #B45309; border: 1px solid #FDE68A; }
  .sev-medium { background: #F3F4F6; color: #374151; border: 1px solid #E5E7EB; }
  .quote-box { margin-top: 14px; padding: 12px 14px; border-radius: 10px; background: #FEF2F2; border: 1px solid #FECACA; }
  .quote-meta { font-size: 11px; font-weight: 700; color: #B91C1C; margin-bottom: 4px; }
  .quote-box p { margin: 0; font-style: italic; font-size: 12.5px; }
  .steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 10px; }
  .step { padding: 13px; border-radius: 10px; border: 1px solid #E2DFD6; background: #F7F6F2; }
  .step strong { display: block; margin-bottom: 4px; color: ${accent}; }
  .invest { margin-top: 18px; padding: 18px 20px; border-radius: 12px; background: #14161A; color: #FFF; display: flex; justify-content: space-between; align-items: center; gap: 16px; }
  .invest h3 { margin: 0 0 4px; font-size: 16px; }
  .invest p { margin: 0; font-size: 12px; color: #CBD5E1; max-width: 440px; }
  .invest-price { text-align: right; }
  .invest-price strong { display: block; font-size: 24px; font-family: "IBM Plex Mono", monospace; color: #FFF; }
  .invest-price span { font-size: 11.5px; color: #CBD5E1; }
  .foot { margin-top: 18px; padding-top: 10px; border-top: 1px solid #E2DFD6; display: flex; justify-content: space-between; font-size: 11px; color: #68707E; }
  .page-break { break-before: page; }
  @media print {
    body { background: #FFF; }
    .bar { display: none; }
    .page { max-width: none; margin: 0; padding: 0; border: 0; border-radius: 0; }
  }
</style>
</head>
<body>
  <div class="bar">
    <span>2-Page White-Label Proposal · Branded for ${esc(state.brand.agencyName)}</span>
    <button onclick="window.print()">Print / Save 2-Page PDF</button>
  </div>

  <article class="page">
    <header class="p-head">
      <div>
        <div class="agency">${esc(state.brand.agencyName)}</div>
        <h1>Google Maps Growth Audit: ${esc(p.name)}</h1>
        <div class="meta">${esc(p.neighborhood)}, ${esc(p.city)} · ${esc(p.niche)} · ${p.rating.toFixed(1)}★ (${p.reviews} reviews)</div>
      </div>
      <div style="text-align:right">
        <div class="meta">Prepared by <strong>${esc(state.brand.senderName)}</strong></div>
        <div class="meta">${new Date().toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}</div>
      </div>
    </header>

    <div class="kpi-row">
      <div class="kpi"><span>Current GBP Health</span><strong style="color:#B91C1C">${p.health_score}/100</strong></div>
      <div class="kpi"><span>Target Score (30 Days)</span><strong style="color:#047857">${p.projected_score}/100</strong></div>
      <div class="kpi"><span>Local Rivals (3 mi)</span><strong>${p.competitors_3mi}</strong></div>
      <div class="kpi"><span>Modeled Monthly Leak</span><strong>${fmtUsd(p.modeled_monthly_leak_usd)}/mo</strong></div>
    </div>

    <h2>Verifiable Profile Gaps Blocking High-Intent Calls</h2>
    <table>
      <thead><tr><th>Audit Finding</th><th class="num">Priority</th><th class="num">Score Lift</th></tr></thead>
      <tbody>${gapsHtml}</tbody>
    </table>
    ${sampleRevHtml}
    <footer class="foot">
      <span>${esc(state.brand.agencyName)} · Confidential Local Visibility Audit</span>
      <span>Page 1 of 2</span>
    </footer>
  </article>

  <article class="page page-break">
    <header class="p-head">
      <div>
        <div class="agency">${esc(state.brand.agencyName)}</div>
        <h1>Execution Roadmap &amp; Retainer Scope</h1>
        <div class="meta">Zero password sharing required — executed securely via official Google Business Profile Manager access.</div>
      </div>
    </header>

    <h2>3-Phase Local Pack Recovery Plan</h2>
    <div class="steps">
      <div class="step">
        <strong>Days 1–3 · Lock &amp; Fix</strong>
        Verify ownership, repair broken website/booking links with UTM tracking, and configure all ${p.suggested_categories?.length ? p.suggested_categories.length + 1 : 5} revenue categories.
      </div>
      <div class="step">
        <strong>Days 4–7 · Convert Traffic</strong>
        Publish structured ${esc(p.niche)} services menu, 750-char ${esc(p.neighborhood)} SEO description, Q&amp;A, and craft diplomatic responses to every unreplied low-star review.
      </div>
      <div class="step">
        <strong>Monthly · Compound Rank</strong>
        Weekly Google Posts, continuous review response within 24 hours, QR review standee deployment, and monthly Calls/Directions ROI reporting.
      </div>
    </div>

    <h2>Projected ROI Math (Illustrative Model)</h2>
    <table>
      <thead><tr><th>Metric</th><th class="num">Conservative</th><th class="num">Base Case</th></tr></thead>
      <tbody>
        <tr><td>Average New ${esc(p.niche)} Customer Value</td><td class="num mono">${fmtUsd(p.customer_ltv_usd)}</td><td class="num mono">${fmtUsd(p.customer_ltv_usd)}</td></tr>
        <tr><td>Recovered Monthly Customers from Google Maps</td><td class="num mono">2 / mo</td><td class="num mono">${Math.max(3, Math.round(p.modeled_missed_leads_mo * 0.45))} / mo</td></tr>
        <tr><td><strong>Estimated Monthly Revenue Added</strong></td><td class="num mono"><strong>${fmtUsd(p.customer_ltv_usd * 2)}/mo</strong></td><td class="num mono"><strong>${fmtUsd(p.modeled_monthly_leak_usd)}/mo</strong></td></tr>
      </tbody>
    </table>

    <div class="invest">
      <div>
        <h3>Local Pack Growth &amp; Reputation Retainer</h3>
        <p>Full profile overhaul in Week 1 + ongoing weekly review management, Google Posts, spam defense against ${esc(p.top_competitor || "nearby competitors")}, and monthly ROI reporting. Month-to-month, cancel anytime.</p>
      </div>
      <div class="invest-price">
        <strong>${retainer}</strong>
        <span>per month · 0 long-term lock-in</span>
      </div>
    </div>

    <footer class="foot">
      <span>Prepared exclusively for ${esc(p.name)} by ${esc(state.brand.senderName)} (${esc(state.brand.agencyName)})</span>
      <span>Page 2 of 2</span>
    </footer>
  </article>
</body>
</html>`;

    const win = window.open("", "_blank");
    if (!win) {
      showToast("Allow pop-ups to open the 2-Page PDF Proposal");
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  /* ==========================================================================
     PRINTABLE A6 QR REVIEW STANDEE
     ========================================================================== */
  function openQrStand(p) {
    const accent = state.brand.accentColor;
    const targetUrl = p.place_id
      ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(p.place_id)}`
      : p.maps_url;
    const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&data=${encodeURIComponent(targetUrl)}`;
    const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>QR Review Stand — ${esc(p.name)}</title>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@500;700;800&display=swap" rel="stylesheet">
<style>
  *{box-sizing:border-box}body{margin:0;padding:24px;background:#F6F5F1;font-family:"DM Sans",sans-serif;display:flex;flex-direction:column;align-items:center}
  .bar{width:105mm;display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;font-size:13px}
  .bar button{padding:8px 14px;border:0;border-radius:8px;background:${accent};color:#FFF;font-weight:700;cursor:pointer}
  .card{width:105mm;min-height:148mm;background:#14161A;color:#FFF;border-radius:16px;padding:28px 24px;text-align:center;display:flex;flex-direction:column;justify-content:space-between}
  .qr{background:#FFF;padding:12px;border-radius:14px;display:inline-block;margin:12px auto}
  @media print{body{background:#FFF;padding:0}.bar{display:none}.card{border-radius:0}}
</style></head><body>
  <div class="bar"><span>A6 Front-Desk Standee</span><button onclick="window.print()">Print / Save PDF</button></div>
  <div class="card">
    <div>
      <div style="font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:${accent};font-weight:700">Google Review</div>
      <div style="font-size:23px;font-weight:800;margin:8px 0 4px">${esc(p.name)}</div>
      <div style="font-size:12px;color:#9BA3B4">${esc(p.neighborhood)}, ${esc(p.city)}</div>
    </div>
    <div>
      <div style="font-size:24px;letter-spacing:4px;color:#F59E0B;margin-bottom:8px">★★★★★</div>
      <div style="font-size:15px;font-weight:700;margin-bottom:10px">Loved your visit today?<br>Scan to share a 15-second Google review.</div>
      <div class="qr"><img src="${qrSrc}" alt="Google Review QR Code" width="196" height="196"></div>
    </div>
    <div style="font-size:11px;color:#9BA3B4;border-top:1px solid #2A303D;padding-top:12px">Designed by ${esc(state.brand.agencyName)}</div>
  </div>
</body></html>`;
    const win = window.open("", "_blank");
    if (!win) {
      showToast("Allow pop-ups to open the QR Review Stand");
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  function buildOutreachCopy(p) {
    const topGap = p.gaps[0]?.title || "key Google Maps visibility gaps";
    const secondGap = p.gaps[1]?.title || "unoptimized service categories";
    const subject = `Quick visual mockup for ${p.name}'s Google Maps profile`;
    const email = [
      `Subject: ${subject}`,
      "",
      `Hi ${p.name} team,`,
      "",
      `I was reviewing top ${p.niche.toLowerCase()} listings in ${p.neighborhood} and noticed your ${p.rating.toFixed(1)}-star reputation (${p.reviews} reviews) is strong, but two technical issues on Google Maps are costing you local calls right now:`,
      `- ${topGap}`,
      `- ${secondGap}`,
      "",
      `Rather than sending a generic pitch, I built a 1-image side-by-side Before/After mockup and a 2-page action audit specifically for ${p.name}.`,
      "",
      `Mind if I send the mockup over? No strings attached.`,
      "",
      `Best,`,
      `${state.brand.senderName}`,
      `${state.brand.agencyName}`,
    ].join("\n");

    const dm = `Hey! Noticed ${p.name} in ${p.neighborhood} has ${p.rating.toFixed(1)}★ (${p.reviews} reviews) but ${topGap.toLowerCase()} on Google Maps. Put together a quick Before/After phone mockup showing how it'd look fixed — mind if I drop it here?`;
    return { email, dm };
  }

  function renderDossier() {
    const panel = $("#dossierPanel");
    const p = state.prospects.find((x) => x.id === state.selectedId);
    if (!panel || !p) return;
    const scoreCls = p.health_score < 50 ? "score-bad" : p.health_score < 70 ? "score-mid" : "score-ok";
    const ev = calcAgencyEv(p);
    const outreach = buildOutreachCopy(p);

    let tabBody = "";
    if (state.activeTab === "mockup") {
      tabBody = `
        <div class="mockup-frame">
          <canvas id="mockupCanvas" aria-label="Before and After Dual-iPhone Google Maps Mockup for ${esc(p.name)}"></canvas>
          <div class="mockup-bar">
            <span>White-labeled for <strong>${esc(state.brand.agencyName)}</strong> · 1200×720 PNG</span>
            <button type="button" class="btn btn-primary btn-sm" id="btnDownloadPng">Download PNG</button>
          </div>
        </div>
      `;
    } else if (state.activeTab === "gaps") {
      tabBody = `
        <div class="gap-list">
          ${p.gaps.map((g) => `
            <div class="gap-row">
              <div class="gap-row-head">
                <strong>${esc(g.title)}</strong>
                <span class="tag ${g.severity === "critical" ? "tag-crit" : g.severity === "high" ? "tag-warn" : ""}">+${g.impact_pts} pts</span>
              </div>
              <p>${esc(g.detail)}</p>
            </div>
          `).join("")}
        </div>
      `;
    } else {
      tabBody = `
        <div class="gap-list">
          <div class="copy-block">
            <div class="copy-block-head">
              <span>Cold Email (Personalized to Verifiable Gaps)</span>
              <button type="button" class="btn btn-ghost btn-sm" data-copy-target="email">Copy Email</button>
            </div>
            <pre id="copyEmailPre">${esc(outreach.email)}</pre>
          </div>
          <div class="copy-block">
            <div class="copy-block-head">
              <span>LinkedIn / SMS Quick Opener</span>
              <button type="button" class="btn btn-ghost btn-sm" data-copy-target="dm">Copy Opener</button>
            </div>
            <pre id="copyDmPre">${esc(outreach.dm)}</pre>
          </div>
        </div>
      `;
    }

    panel.innerHTML = `
      <div class="dossier-top">
        <div>
          <h3>${esc(p.name)}</h3>
          <div class="dossier-meta">
            <span>${esc(p.neighborhood)}, ${esc(p.city)}</span>
            <span>·</span>
            <span>${p.rating.toFixed(1)}★ (${p.reviews} reviews)</span>
            <span>·</span>
            <span class="score-pill ${scoreCls}">${p.health_score} → ${p.projected_score}/100</span>
          </div>
        </div>
        <span class="tag ${p.tier === "S" ? "tag-crit" : "tag-warn"}">Tier ${esc(p.tier)}</span>
      </div>

      <div class="dossier-metrics">
        <div class="metric-box">
          <span>Modeled Monthly Leak</span>
          <strong>${fmtUsd(p.modeled_monthly_leak_usd)}/mo</strong>
        </div>
        <div class="metric-box">
          <span>6-Mo Agency EV</span>
          <strong>${fmtUsd(ev)}</strong>
        </div>
        <div class="metric-box">
          <span>Local Rivals (3 mi)</span>
          <strong>${p.competitors_3mi}</strong>
        </div>
      </div>

      <div class="dossier-actions">
        <button type="button" class="btn btn-primary btn-sm" id="btnOpenPdf">Open 2-Page PDF Proposal</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btnOpenQr">A6 QR Review Stand</button>
        <button type="button" class="btn btn-ghost btn-sm" id="btnQuickPng">Export Mockup PNG</button>
      </div>

      <div class="dossier-tabs" role="tablist" aria-label="Prospect closing assets">
        <button type="button" class="dtab ${state.activeTab === "mockup" ? "active" : ""}" role="tab" aria-selected="${state.activeTab === "mockup"}" data-tab="mockup">Dual-iPhone Mockup</button>
        <button type="button" class="dtab ${state.activeTab === "gaps" ? "active" : ""}" role="tab" aria-selected="${state.activeTab === "gaps"}" data-tab="gaps">Audit Gaps (${p.gaps.length})</button>
        <button type="button" class="dtab ${state.activeTab === "outreach" ? "active" : ""}" role="tab" aria-selected="${state.activeTab === "outreach"}" data-tab="outreach">Cold Outreach Copy</button>
      </div>

      ${tabBody}
    `;

    const downloadPng = () => {
      const c = $("#mockupCanvas") || document.createElement("canvas");
      if (!$("#mockupCanvas")) drawMockupCanvas(c, p);
      const a = document.createElement("a");
      a.download = `MapPitch_${p.id}_${state.brand.agencyName.replace(/[^a-z0-9]+/gi, "_")}.png`;
      a.href = c.toDataURL("image/png");
      a.click();
      showToast(`Downloaded white-label PNG for ${p.name}`);
    };

    const canvas = $("#mockupCanvas");
    if (canvas) drawMockupCanvas(canvas, p);

    $("#btnDownloadPng")?.addEventListener("click", downloadPng);
    $("#btnQuickPng")?.addEventListener("click", downloadPng);
    $("#btnOpenPdf")?.addEventListener("click", () => openProposalPdf(p));
    $("#btnOpenQr")?.addEventListener("click", () => openQrStand(p));

    $$(".dtab", panel).forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeTab = btn.dataset.tab;
        renderDossier();
      });
    });

    $$("[data-copy-target]", panel).forEach((btn) => {
      btn.addEventListener("click", () => {
        const txt = btn.dataset.copyTarget === "email" ? outreach.email : outreach.dm;
        navigator.clipboard?.writeText(txt).then(() => showToast("Outreach copy saved to clipboard"));
      });
    });
  }

  /* ==========================================================================
     INTERACTIVE AGENCY ROI CALCULATOR
     ========================================================================== */
  function updateRoi() {
    const retainer = Number($("#roiRetainerSlider")?.value || 1500);
    const clients = Number($("#roiClientsSlider")?.value || 2);
    const months = Number($("#roiMonthsSlider")?.value || 8);
    const mrr = retainer * clients;
    const ltv = mrr * months;
    const mult = (ltv / Number(CFG.dfyPriceUsd || 950)).toFixed(1);

    $("#roiRetainerVal").textContent = `${fmtUsd(retainer)}/mo`;
    $("#roiClientsVal").textContent = `${clients} ${clients === 1 ? "client" : "clients"}/mo`;
    $("#roiMonthsVal").textContent = `${months} months`;
    $("#roiMrrOut").textContent = `${fmtUsd(mrr)}/mo`;
    $("#roiLtvOut").textContent = fmtUsd(ltv);
    $("#roiMultOut").textContent = `${mult}× ROI`;
  }

  /* ==========================================================================
     NATIVE <dialog> ORDER INTAKE (WITH SAFARI LIGHT-DISMISS FALLBACK)
     ========================================================================== */
  function setupOrderDialog() {
    const dialog = $("#orderDialog");
    if (!dialog) return;

    // Fallback for browsers without native closedby="any" (per Modern Web Guidance)
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const isOutside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dialog.addEventListener("pointerdown", (e) => { pressedOutside = isOutside(e); });
      dialog.addEventListener("pointerup", (e) => { if (pressedOutside && isOutside(e)) dialog.close(); });
    }

    $$("[data-open-order]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const plan = btn.dataset.openOrder;
        if (plan === "dfy" && CFG.dfyCheckoutUrl) {
          window.open(CFG.dfyCheckoutUrl, "_blank", "noopener");
          return;
        }
        if (plan === "saas" && CFG.saasCheckoutUrl) {
          window.open(CFG.saasCheckoutUrl, "_blank", "noopener");
          return;
        }
        $("#ordPlan").value = plan === "saas" ? "saas" : "dfy";
        if (!$("#ordAgency").value) $("#ordAgency").value = state.brand.agencyName;
        $("#orderConfirmBox").hidden = true;
        dialog.showModal();
      });
    });

    $("#btnCloseDialog")?.addEventListener("click", () => dialog.close());
    $("#btnCancelDialog")?.addEventListener("click", () => dialog.close());

    $("#orderIntakeForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const plan = $("#ordPlan").value;
      const agency = $("#ordAgency").value.trim();
      const email = $("#ordEmail").value.trim();
      const city = $("#ordCity").value.trim();
      const niche = $("#ordNiche").value.trim();
      const planLabel = plan === "dfy"
        ? "Done-For-You White-Label Engine ($950)"
        : plan === "saas"
        ? "Agency Pro SaaS ($149/mo)"
        : "Free 5-Prospect Sample";

      const subject = `[MapPitch] ${planLabel} — ${agency} (${city})`;
      const body = [
        `Plan: ${planLabel}`,
        `Agency: ${agency}`,
        `Reply Email: ${email}`,
        `Target City: ${city}`,
        `Target Niche: ${niche}`,
        `Brand Accent: ${state.brand.accentColor}`,
        `Agency Retainer: ${fmtUsd(state.brand.retainerUsd)}/mo`,
      ].join("\n");

      const mailHref = `mailto:${encodeURIComponent(CFG.contactEmail || "hello@mappitch.co")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      const waHref = CFG.whatsappNumber
        ? `https://wa.me/${CFG.whatsappNumber}?text=${encodeURIComponent(subject + "\n\n" + body)}`
        : "";

      const box = $("#orderConfirmBox");
      box.innerHTML = `
        <strong>Brief ready for ${esc(agency)} (${esc(city)} · ${esc(niche)}).</strong><br>
        Send directly via <a href="${mailHref}">Email</a>${waHref ? ` or <a href="${waHref}" target="_blank" rel="noopener">WhatsApp</a>` : ""} — or click below to copy your brief.
        <div style="margin-top:8px"><button type="button" class="btn btn-secondary btn-sm" id="btnCopyBrief">Copy Brief</button></div>
      `;
      box.hidden = false;
      $("#btnCopyBrief")?.addEventListener("click", () => {
        navigator.clipboard?.writeText(`${subject}\n\n${body}`).then(() => showToast("Order brief copied"));
      });
    });
  }

  /* ==========================================================================
     BOOTSTRAP
     ========================================================================== */
  async function init() {
    setupOrderDialog();
    ["roiRetainerSlider", "roiClientsSlider", "roiMonthsSlider"].forEach((id) => {
      $(`#${id}`)?.addEventListener("input", updateRoi);
    });
    updateRoi();

    $("#wlAgencyName")?.addEventListener("input", (e) => {
      state.brand.agencyName = e.target.value.trim() || "Your Agency";
      renderDossier();
    });
    $("#wlSenderName")?.addEventListener("input", (e) => {
      state.brand.senderName = e.target.value.trim() || "Founder";
      renderDossier();
    });
    $("#wlRetainerUsd")?.addEventListener("input", (e) => {
      state.brand.retainerUsd = Math.max(300, Number(e.target.value) || 1500);
      renderTable();
      renderDossier();
    });
    $("#wlAccentColor")?.addEventListener("input", (e) => {
      applyBrandColor(e.target.value);
      renderDossier();
    });
    $$("[data-swatch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyBrandColor(btn.dataset.swatch);
        renderDossier();
      });
    });

    $$("[data-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filter = btn.dataset.filter;
        $$("[data-filter]").forEach((b) => b.classList.toggle("active", b === btn));
        renderTable();
        renderDossier();
      });
    });
    $("#prospectSearch")?.addEventListener("input", (e) => {
      state.query = e.target.value;
      renderTable();
      renderDossier();
    });

    try {
      const resp = await fetch("./data.json", { cache: "no-cache" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const payload = await resp.json();
      state.payload = payload;
      state.prospects = payload.prospects || [];
      if (payload.brand) {
        state.brand.agencyName = payload.brand.agency_name || state.brand.agencyName;
        state.brand.senderName = payload.brand.sender_name || state.brand.senderName;
        state.brand.retainerUsd = Number(payload.brand.retainer_usd || 1500);
        if (payload.brand.accent_color) applyBrandColor(payload.brand.accent_color);
        $("#wlAgencyName").value = state.brand.agencyName;
        $("#wlSenderName").value = state.brand.senderName;
        $("#wlRetainerUsd").value = state.brand.retainerUsd;
      }
      if (!payload.is_illustrative_demo && $("#demoDatasetNote")) {
        $("#demoDatasetNote").textContent = `${payload.brand?.city_label || ""} · ${payload.brand?.niche_label || ""}`;
      }
      renderSummaryStrip();
      renderTable();
      renderDossier();
    } catch (err) {
      const tbody = $("#prospectTbody");
      if (tbody) tbody.innerHTML = `<tr><td colspan="4" style="padding:24px;color:var(--crit)">Failed to load prospect dataset (${esc(err.message)}).</td></tr>`;
    }
  }

  init();
})();
