"use strict";

/* MapPitch Fulfillment Kit Generator & Standalone White-Label Client Audit Microsite */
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

  function buildFulfillmentKit(p) {
    const hasReviews = Number(p.reviews || 0) > 0;
    const cats = (p.suggested_categories && p.suggested_categories.length)
      ? p.suggested_categories
      : ["Local Service Specialist", "Consultation Center", "Emergency Service"];
    const revSentence = hasReviews
      ? `backed by ${p.rating.toFixed(1)} stars across ${p.reviews} verified local client reviews. `
      : `delivering responsive, verified local service across ${p.neighborhood}. `;
    const seoDesc = (
      `${p.name} is a trusted ${p.niche.toLowerCase()} serving ${p.neighborhood} and greater ${p.city}, ` +
      revSentence +
      `Our experienced team specializes in ${p.primary_category.toLowerCase()}, ${cats.slice(0, 2).join(", ").toLowerCase()}, ` +
      `and transparent same-week scheduling designed for busy ${p.neighborhood} residents. ` +
      `Whether you are visiting for a first consultation or ongoing care, we prioritize clear upfront pricing, ` +
      `minimal wait times, and modern standards. Call ${p.phone || "our front desk"} or book directly through our official Google profile today.`
    ).slice(0, 745);

    const low = p.sample_low_review;
    const reviewReply = low
      ? `Hi ${low.author}, thank you for sharing this candid feedback about your experience at ${p.name}. We sincerely apologize for the frustration you encountered — this is below the standard we hold our ${p.neighborhood} team to. We have reviewed this directly with our front desk and operations lead to make sure it does not happen again. Please reach out to our manager directly at ${p.phone || "our clinic line"} so we can make this right for you.`
      : `Thank you for taking the time to share your feedback with ${p.name}. We take every guest experience seriously and use candid reviews to sharpen our scheduling, communication, and care quality in ${p.neighborhood}. Please contact our team directly so we can assist you personally.`;

    const qaPairs = [
      {
        q: `Does ${p.name} accept new ${p.niche.toLowerCase().includes("dent") || p.niche.toLowerCase().includes("spa") ? "patients" : "clients"} in ${p.neighborhood}, ${p.city}?`,
        a: `Yes — we welcome new ${p.neighborhood} and ${p.city} appointments every week. Call ${p.phone || "our office"} or tap the booking button on this Google profile for same-week availability.`,
      },
      {
        q: `What are the main services offered at ${p.name}?`,
        a: `We focus on ${p.primary_category}, ${cats.slice(0, 3).join(", ")}, with clear upfront consultations before any work begins.`,
      },
      {
        q: `How do I verify current hours and parking before visiting?`,
        a: `Our verified operating hours and direct Maps directions pin are kept live on this Google Business Profile, including holiday updates.`,
      },
      {
        q: `Can I request pricing or an estimate before coming in?`,
        a: `Yes. Tap our Website / Booking link or call our front desk directly and our coordinator will walk you through transparent options upfront.`,
      },
    ];

    const postRevLine = hasReviews
      ? `With ${p.rating.toFixed(1)}★ from ${p.reviews} local reviews, our team makes scheduling fast and transparent.`
      : `Our ${p.neighborhood} team makes scheduling fast, friendly, and transparent.`;
    const googlePosts = [
      {
        title: `Now Welcoming New ${p.neighborhood} Appointments — ${p.name}`,
        cta: "Book Online",
        body: `Looking for a reliable ${p.primary_category.toLowerCase()} in ${p.neighborhood}, ${p.city}? ${postRevLine} Tap below to reserve your preferred slot this week.`,
      },
      {
        title: `Transparent ${p.niche} Consultations Near ${p.neighborhood}`,
        cta: "Call Now",
        body: `Have questions about ${cats[0] || p.primary_category} or treatment options? Our ${p.city} specialists provide clear, no-pressure guidance from day one. Tap Call or visit our official profile link to get started.`,
      },
    ];

    const fullText = [
      `=== GBP FULFILLMENT PACK: ${p.name} (${p.neighborhood}, ${p.city}) ===`,
      `\n[1] PRIMARY & SECONDARY CATEGORIES\nPrimary: ${p.primary_category}\nSecondary: ${cats.join(", ")}`,
      `\n[2] 750-CHAR LOCAL SEO DESCRIPTION (${seoDesc.length} chars)\n${seoDesc}`,
      `\n[3] DIPLOMATIC LOW-STAR REVIEW REPLY DRAFT\n${reviewReply}`,
      `\n[4] 4 GBP Q&A PAIRS\n${qaPairs.map((x, i) => `Q${i + 1}: ${x.q}\nA${i + 1}: ${x.a}`).join("\n\n")}`,
      `\n[5] 2 GOOGLE BUSINESS POSTS\n${googlePosts.map((g, i) => `Post ${i + 1}: ${g.title} [${g.cta}]\n${g.body}`).join("\n\n")}`,
    ].join("\n");

    return { categories: cats, seoDesc, reviewReply, qaPairs, googlePosts, fullText };
  }

  function buildClientAuditMicrositeHtml(p, brand) {
    const accent = safeAccent(brand.accentColor);
    const logoUrl = safeLogoDataUrl(brand.logoDataUrl);
    const kit = buildFulfillmentKit(p);
    const logoHtml = logoUrl
      ? `<img src="${esc(logoUrl)}" alt="${esc(brand.agencyName)}" style="height:28px;max-width:150px;object-fit:contain">`
      : `<strong style="color:${accent};font-size:16px">${esc(brand.agencyName)}</strong>`;
    const mailHref = `mailto:?subject=${encodeURIComponent(`Fix Google Maps for ${p.name}`)}&body=${encodeURIComponent(`Hi ${brand.senderName},\n\nWe reviewed the Google Maps audit for ${p.name} (${p.health_score}/100) and want to discuss fixing these gaps.\n`)}`;
    const ratingMeta = Number(p.reviews || 0) > 0
      ? `${p.rating.toFixed(1)}★ (${p.reviews} reviews)`
      : "Google Maps Listing Audit";
    const safeBeforeItemsJson = JSON.stringify((p.gaps || []).slice(0, 4).map((g) => g.title))
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/&/g, "\\u0026");

    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Google Maps Visibility Audit — ${esc(p.name)} | ${esc(brand.agencyName)}</title>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=IBM+Plex+Mono:wght@500;600&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}body{margin:0;background:#F6F5F1;color:#14161A;font-family:"DM Sans",-apple-system,sans-serif;line-height:1.55}
.wrap{max-width:920px;margin:0 auto;padding:28px 20px 64px}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;padding-bottom:18px;border-bottom:1px solid #E2DFD6;margin-bottom:28px;flex-wrap:wrap}
.cta{display:inline-block;padding:10px 18px;border-radius:10px;background:${accent};color:#FFF;font-weight:700;text-decoration:none;font-size:14px}
h1{margin:0 0 8px;font-size:clamp(1.7rem,3.5vw,2.4rem);font-weight:800;letter-spacing:-0.03em;line-height:1.1}
.sub{color:#4B515E;margin:0 0 22px;font-size:15px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:26px}
.kpi{background:#FFF;border:1px solid #E2DFD6;border-radius:12px;padding:14px 16px}
.kpi span{display:block;font-size:12px;color:#68707E;font-weight:600}
.kpi strong{display:block;font-size:22px;font-family:"IBM Plex Mono",monospace;margin-top:4px}
.card{background:#FFF;border:1px solid #E2DFD6;border-radius:14px;padding:22px;margin-bottom:18px}
.card h2{margin:0 0 12px;font-size:17px;font-weight:800}
.gap{padding:12px 14px;border:1px solid #ECEAE3;border-radius:10px;background:#FAF9F6;margin-bottom:10px}
.gap strong{display:block;font-size:14px;margin-bottom:2px}
.gap p{margin:0;font-size:13px;color:#4B515E}
.toggle-row{display:flex;gap:8px;margin-bottom:14px}
.tbtn{padding:7px 14px;border-radius:999px;border:1px solid #CEC9BC;background:#FFF;font-weight:700;cursor:pointer;font-family:inherit}
.tbtn.on{background:#14161A;color:#FFF;border-color:#14161A}
.banner{background:#14161A;color:#FFF;border-radius:16px;padding:26px;display:flex;justify-content:space-between;align-items:center;gap:18px;flex-wrap:wrap;margin-top:26px}
.banner h2{margin:0 0 6px;font-size:20px;color:#FFF}.banner p{margin:0;color:#CBD5E1;font-size:13.5px;max-width:480px}
</style></head><body>
<div class="wrap">
  <header class="top">
    <div>${logoHtml}</div>
    <a class="cta" href="${mailHref}">Book 10-Min Review Call</a>
  </header>
  <h1>Google Maps Audit for ${esc(p.name)}</h1>
  <p class="sub">${esc(p.neighborhood)}, ${esc(p.city)} · ${esc(p.niche)} · ${esc(ratingMeta)} · Prepared by ${esc(brand.senderName)}</p>
  <section class="kpis">
    <div class="kpi"><span>Current GBP Health</span><strong style="color:#B91C1C">${p.health_score}/100</strong></div>
    <div class="kpi"><span>30-Day Target Score</span><strong style="color:#047857">${p.projected_score}/100</strong></div>
    <div class="kpi"><span>Competing Rivals (3 mi)</span><strong>${p.competitors_3mi}</strong></div>
    <div class="kpi"><span>Modeled Monthly Leak</span><strong>${fmtUsd(p.modeled_monthly_leak_usd)}/mo</strong></div>
  </section>
  <section class="card">
    <h2>Interactive Before vs. After Snapshot</h2>
    <div class="toggle-row">
      <button class="tbtn on" id="bBefore" type="button">Current Profile (${p.health_score}/100)</button>
      <button class="tbtn" id="bAfter" type="button">After Optimization (${p.projected_score}/100)</button>
    </div>
    <div id="snapBox"></div>
  </section>
  <section class="card">
    <h2>Verifiable Issues Found (${p.gaps.length})</h2>
    ${p.gaps.map((g) => `<div class="gap"><strong>${esc(g.title)} (+${g.impact_pts} pts)</strong><p>${esc(g.detail)}</p></div>`).join("")}
  </section>
  <section class="card">
    <h2>Complimentary Sample Draft (Ready to Paste)</h2>
    <div class="gap"><strong>Recommended Local SEO Description</strong><p>${esc(kit.seoDesc)}</p></div>
    <div class="gap"><strong>Diplomatic Low-Star Review Reply</strong><p>${esc(kit.reviewReply)}</p></div>
  </section>
  <section class="banner">
    <div>
      <h2>Ready to recover ${fmtUsd(p.modeled_monthly_leak_usd)}/mo in local calls?</h2>
      <p>Zero password sharing required — we execute everything via official Google Business Profile Manager access in 7 days under ${esc(brand.agencyName)} (${fmtUsd(brand.retainerUsd)}/mo, cancel anytime).</p>
    </div>
    <a class="cta" href="${mailHref}">Claim Your Fix Slot →</a>
  </section>
</div>
<script>
const beforeItems = ${safeBeforeItemsJson};
const afterItems = [
  "Owner-verified & locked against competitor edits",
  "Direct HTTPS booking link + UTM call/click tracking active",
  "All high-intent secondary categories & structured services live",
  "100% owner review responses + A6 front-desk QR review stand deployed"
];
function show(mode){
  document.getElementById("bBefore").className = mode==="before"?"tbtn on":"tbtn";
  document.getElementById("bAfter").className = mode==="after"?"tbtn on":"tbtn";
  const list = mode==="before"?beforeItems:afterItems;
  const box = document.getElementById("snapBox");
  box.textContent = "";
  list.forEach((t)=>{
    const d=document.createElement("div");
    d.className="gap";
    d.style.borderColor = mode==="after" ? "#A7F3D0" : "#FECACA";
    d.style.background = mode==="after" ? "#ECFDF5" : "#FEF2F2";
    const s=document.createElement("strong"); s.textContent=t; d.appendChild(s); box.appendChild(d);
  });
}
document.getElementById("bBefore").onclick=()=>show("before");
document.getElementById("bAfter").onclick=()=>show("after");
show("before");
</script></body></html>`;
  }

  function downloadClientAuditMicrosite(p, brand) {
    const html = buildClientAuditMicrositeHtml(p, brand);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Audit_${p.id}_${brand.agencyName.replace(/[^a-z0-9]+/gi, "_")}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function previewClientAuditMicrosite(p, brand, onBlocked) {
    const html = buildClientAuditMicrositeHtml(p, brand);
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

  window.MapPitchFulfillment = {
    buildFulfillmentKit,
    downloadClientAuditMicrosite,
    previewClientAuditMicrosite,
  };
})();
