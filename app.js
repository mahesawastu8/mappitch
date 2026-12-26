"use strict";

/* MapPitch Interactive White-Label Studio Controller (Zero-innerHTML Safe DOM Builder) */
(() => {
  const CFG = window.MAPPITCH_CONFIG || {};
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const fmtUsd = (n) => "$" + Math.round(Number(n) || 0).toLocaleString("en-US");
  const ALLOWED_LOGO_MIMES = new Set(["image/png", "image/jpeg", "image/webp", "image/svg+xml"]);
  const MAX_LOGO_BYTES = 2 * 1024 * 1024;

  function safeHttpUrl(url) {
    const raw = String(url || "").trim();
    if (!raw) return "";
    try {
      const u = new URL(raw);
      if (u.protocol === "http:" || u.protocol === "https:") return u.href;
    } catch {
      // invalid URL
    }
    return "";
  }

  function clampRetainer(val, fallback = 1500) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(15000, Math.max(300, Math.round(n)));
  }

  function copyText(str, okMsg = "Copied") {
    const text = String(str ?? "");
    const fallbackCopy = () => {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.top = "-9999px";
        ta.style.left = "-9999px";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        showToast(ok ? okMsg : "Copy failed — select text manually");
      } catch {
        showToast("Copy failed — select text manually");
      }
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(() => showToast(okMsg)).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  function makeCopyCard(title, txt, btnLabel = "Copy", okMsg = `${title} copied`) {
    return el("div", { className: "copy-block" }, [
      el("div", { className: "copy-block-head" }, [
        el("span", { text: title }),
        el("button", {
          type: "button",
          className: "btn btn-ghost btn-sm",
          text: btnLabel,
          onClick: () => copyText(txt, okMsg),
        }),
      ]),
      el("pre", { text: txt }),
    ]);
  }

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || v === false) return;
      if (k === "className") node.className = v;
      else if (k === "text") node.textContent = String(v);
      else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
      else node.setAttribute(k, v === true ? "" : String(v));
    });
    (Array.isArray(children) ? children : [children]).forEach((ch) => {
      if (ch === null || ch === undefined || ch === false) return;
      node.appendChild(typeof ch === "string" || typeof ch === "number" ? document.createTextNode(String(ch)) : ch);
    });
    return node;
  }

  const state = {
    defaultPayload: null,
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
      accentColor: "#C43A10",
      logoDataUrl: "",
      logoImg: null,
    },
  };

  let toastTimer = null;
  function showToast(msg) {
    const t = $("#toast");
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  function applyBrandColor(hex) {
    const clean = hex.startsWith("#") ? hex : `#${hex}`;
    if (!/^#[0-9a-fA-F]{6}$/.test(clean)) return;
    state.brand.accentColor = clean;
    document.documentElement.style.setProperty("--brand", clean);
    const picker = $("#wlAccentColor");
    if (picker && picker.value.toLowerCase() !== clean.toLowerCase()) picker.value = clean;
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
    const chips = [
      ["Audited", String(s.total)],
      ["Tier S", String(s.tier_s)],
      ["Unclaimed", String(s.unclaimed)],
      ["Broken Links", String(s.broken_web)],
      ["Avg Score", `${s.avg_score}/100`],
    ];
    strip.replaceChildren(
      ...chips.map(([lbl, val]) => el("span", { className: "stat-chip" }, [lbl + " ", el("strong", { text: val })]))
    );
  }

  function renderEmptyDossier() {
    const panel = $("#dossierPanel");
    if (!panel) return;
    panel.replaceChildren(
      el("div", { className: "dossier-empty" }, [
        el("h3", { text: "No matching prospect" }),
        el("p", { text: "Adjust your search query or switch filter pills to inspect a prospect's mockup, audit gaps, and proposal." }),
        el("button", {
          type: "button",
          className: "btn btn-secondary btn-sm",
          text: "Clear Filters",
          onClick: () => {
            state.filter = "all";
            state.query = "";
            const input = $("#prospectSearch");
            if (input) input.value = "";
            $$("[data-filter]").forEach((b) => b.classList.toggle("active", b.dataset.filter === "all"));
            renderTable();
            renderDossier();
          },
        }),
      ])
    );
  }

  function renderTable() {
    const tbody = $("#prospectTbody");
    if (!tbody) return;
    const list = filteredProspects();
    if (!list.length) {
      state.selectedId = null;
      tbody.replaceChildren(
        el("tr", {}, [el("td", { colspan: "4", className: "empty-cell", text: "No prospects match this filter." })])
      );
      renderEmptyDossier();
      return;
    }
    if (!list.some((p) => p.id === state.selectedId)) state.selectedId = list[0].id;

    const rows = list.map((p) => {
      const scoreCls = p.health_score < 50 ? "score-bad" : p.health_score < 70 ? "score-mid" : "score-ok";
      const badges = [];
      if (p.claimed === false) badges.push(el("span", { className: "tag tag-crit", text: "Unclaimed" }));
      if (p.website_kind === "broken") badges.push(el("span", { className: "tag tag-crit", text: `HTTP ${p.web_http_code || 404}` }));
      else if (p.website_kind === "none") badges.push(el("span", { className: "tag tag-warn", text: "No Website" }));
      if (p.unreplied_low_star > 0) badges.push(el("span", { className: "tag tag-warn", text: `${p.unreplied_low_star} Unreplied Low★` }));
      if (!badges.length) badges.push(el("span", { className: "tag", text: `${p.gaps.length} Gaps` }));

      const revMeta = p.reviews > 0 ? `${p.rating.toFixed(1)}★ (${p.reviews})` : "Live OSM (import CSV for Google reviews)";
      return el(
        "tr",
        {
          "data-pid": p.id,
          className: p.id === state.selectedId ? "selected" : "",
          onClick: () => {
            state.selectedId = p.id;
            renderTable();
            renderDossier();
          },
        },
        [
          el("th", { scope: "row" }, [
            el("span", { className: "biz-name", text: p.name }),
            el("span", { className: "biz-sub", text: `${p.neighborhood} · ${revMeta}` }),
          ]),
          el("td", { className: "num" }, [el("span", { className: `score-pill ${scoreCls}`, text: `${p.health_score}/100` })]),
          el("td", {}, [el("div", { className: "gap-badges" }, badges.slice(0, 2))]),
          el("td", { className: "num mono" }, [el("strong", { text: fmtUsd(calcAgencyEv(p)) })]),
        ]
      );
    });
    tbody.replaceChildren(...rows);
  }

  function buildTabContent(p, downloadPng) {
    const R = window.MapPitchRenderers;
    if (state.activeTab === "mockup") {
      const canvas = el("canvas", {
        id: "mockupCanvas",
        "aria-label": `Before and After Dual-iPhone Google Maps Mockup for ${p.name}`,
      });
      R.drawMockupCanvas(canvas, p, state.brand);
      return el("div", { className: "mockup-frame" }, [
        canvas,
        el("div", { className: "mockup-bar" }, [
          el("span", {}, ["White-labeled for ", el("strong", { text: state.brand.agencyName }), " · 1600×960 Retina PNG"]),
          el("button", { type: "button", className: "btn btn-primary btn-sm", id: "btnDownloadPng", text: "Download PNG", onClick: downloadPng }),
        ]),
      ]);
    }
    if (state.activeTab === "fulfillment") {
      const kit = window.MapPitchFulfillment.buildFulfillmentKit(p);
      return el("div", { className: "gap-list" }, [
        el("div", { className: "dossier-actions" }, [
          el("button", {
            type: "button",
            className: "btn btn-primary btn-sm",
            text: "Copy Full Week-1 Fulfillment Pack",
            onClick: () => copyText(kit.fullText, "Full fulfillment pack copied"),
          }),
          el("button", {
            type: "button",
            className: "btn btn-secondary btn-sm",
            text: "Download Client Audit Microsite (.html)",
            onClick: () => {
              window.MapPitchFulfillment.downloadClientAuditMicrosite(p, state.brand);
              showToast(`Exported standalone audit page for ${p.name}`);
            },
          }),
        ]),
        makeCopyCard(`750-Char Local SEO Description (${kit.seoDesc.length} chars)`, kit.seoDesc),
        makeCopyCard("Diplomatic Low-Star Review Reply Draft", kit.reviewReply),
        makeCopyCard("Recommended Secondary GBP Categories", kit.categories.join(", ")),
        makeCopyCard("4 Official GBP Q&A Pairs", kit.qaPairs.map((x, i) => `Q${i + 1}: ${x.q}\nA${i + 1}: ${x.a}`).join("\n\n")),
      ]);
    }
    if (state.activeTab === "gaps") {
      return el(
        "div",
        { className: "gap-list" },
        p.gaps.map((g) => el("div", { className: "gap-row" }, [
          el("div", { className: "gap-row-head" }, [
            el("strong", { text: g.title }),
            el("span", { className: `tag ${g.severity === "critical" ? "tag-crit" : g.severity === "high" ? "tag-warn" : ""}`, text: `+${g.impact_pts} pts` }),
          ]),
          el("p", { text: g.detail }),
        ]))
      );
    }
    const outreach = R.buildOutreachCopy(p, state.brand);
    return el("div", { className: "gap-list" }, [
      makeCopyCard("Cold Email (Personalized to Verifiable Gaps)", outreach.email, "Copy Email", "Outreach copy copied"),
      makeCopyCard("LinkedIn / SMS Quick Opener", outreach.dm, "Copy Opener", "Outreach copy copied"),
    ]);
  }

  function renderDossier() {
    const panel = $("#dossierPanel");
    if (!panel) return;
    const p = state.prospects.find((x) => x.id === state.selectedId);
    if (!p) {
      renderEmptyDossier();
      return;
    }
    const R = window.MapPitchRenderers;
    const scoreCls = p.health_score < 50 ? "score-bad" : p.health_score < 70 ? "score-mid" : "score-ok";

    const downloadPng = () => {
      const c = $("#mockupCanvas") || document.createElement("canvas");
      if (!$("#mockupCanvas")) R.drawMockupCanvas(c, p, state.brand);
      const a = document.createElement("a");
      a.download = `MapPitch_${p.id}_${state.brand.agencyName.replace(/[^a-z0-9]+/gi, "_")}.png`;
      a.href = c.toDataURL("image/png");
      a.click();
      showToast(`Downloaded white-label PNG for ${p.name}`);
    };

    const tabs = [
      ["mockup", "Dual-iPhone Mockup"],
      ["gaps", `Audit Gaps (${p.gaps.length})`],
      ["outreach", "Cold Outreach"],
      ["fulfillment", "Fulfillment Kit"],
    ];

    panel.replaceChildren(
      el("div", { className: "dossier-top" }, [
        el("div", {}, [
          el("h3", { text: p.name }),
          el("div", { className: "dossier-meta" }, [
            el("span", { text: `${p.neighborhood}, ${p.city}` }),
            el("span", { text: "·" }),
            el("span", { text: p.reviews > 0 ? `${p.rating.toFixed(1)}★ (${p.reviews} reviews)` : "Live OSM directory (upload CSV for Google review metrics)" }),
            el("span", { text: "·" }),
            el("span", { className: `score-pill ${scoreCls}`, text: `${p.health_score} → ${p.projected_score}/100` }),
          ]),
        ]),
        el("span", { className: `tag ${p.tier === "S" ? "tag-crit" : "tag-warn"}`, text: `Tier ${p.tier}` }),
      ]),
      el("div", { className: "dossier-metrics" }, [
        el("div", { className: "metric-box" }, [el("span", { text: "Modeled Monthly Leak" }), el("strong", { text: `${fmtUsd(p.modeled_monthly_leak_usd)}/mo` })]),
        el("div", { className: "metric-box" }, [el("span", { text: "6-Mo Agency EV" }), el("strong", { text: fmtUsd(calcAgencyEv(p)) })]),
        el("div", { className: "metric-box" }, [el("span", { text: "Local Rivals (3 mi)" }), el("strong", { text: String(p.competitors_3mi) })]),
      ]),
      el("div", { className: "dossier-actions" }, [
        el("button", { type: "button", className: "btn btn-primary btn-sm", text: "PDF Proposal", onClick: () => R.openProposalPdf(p, state.brand, () => showToast("Allow pop-ups to open PDF Proposal")) }),
        el("button", { type: "button", className: "btn btn-secondary btn-sm", text: "Audit Microsite", onClick: () => window.MapPitchFulfillment.previewClientAuditMicrosite(p, state.brand, () => showToast("Allow pop-ups to preview Audit Microsite")) }),
        el("button", { type: "button", className: "btn btn-secondary btn-sm", text: "A6 QR Stand", onClick: () => R.openQrStand(p, state.brand, () => showToast("Allow pop-ups to open QR Stand")) }),
        el("button", { type: "button", className: "btn btn-ghost btn-sm", text: "Export PNG", onClick: downloadPng }),
      ]),
      el(
        "div",
        { className: "dossier-tabs", role: "tablist", "aria-label": "Prospect closing assets" },
        tabs.map(([id, lbl]) => el("button", {
          type: "button",
          className: `dtab ${state.activeTab === id ? "active" : ""}`,
          role: "tab",
          "aria-selected": String(state.activeTab === id),
          text: lbl,
          onClick: () => {
            state.activeTab = id;
            renderDossier();
          },
        }))
      ),
      buildTabContent(p, downloadPng)
    );
  }

  function updateRoi() {
    const retainer = Number($("#roiRetainerSlider")?.value || 1500);
    const clients = Number($("#roiClientsSlider")?.value || 2);
    const months = Number($("#roiMonthsSlider")?.value || 8);
    const mrr = retainer * clients;
    const ltv = mrr * months;
    const mult = (mrr / Number(CFG.kitPriceUsd || 49)).toFixed(1);
    $("#roiRetainerVal").textContent = `${fmtUsd(retainer)}/mo`;
    $("#roiClientsVal").textContent = `${clients} ${clients === 1 ? "client" : "clients"}/mo`;
    $("#roiMonthsVal").textContent = `${months} months`;
    $("#roiMrrOut").textContent = `${fmtUsd(mrr)}/mo`;
    $("#roiLtvOut").textContent = fmtUsd(ltv);
    $("#roiMultOut").textContent = `${mult}× ROI`;
  }

  function buildShareableBrandUrl() {
    const u = new URL(window.location.href);
    u.search = "";
    u.hash = "#studio";
    u.searchParams.set("agency", state.brand.agencyName);
    u.searchParams.set("sender", state.brand.senderName);
    u.searchParams.set("retainer", String(state.brand.retainerUsd));
    u.searchParams.set("color", state.brand.accentColor.replace("#", ""));
    return u.toString();
  }

  function hydrateBrandFromUrl() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("agency")) state.brand.agencyName = params.get("agency").slice(0, 42);
    if (params.get("sender")) state.brand.senderName = params.get("sender").slice(0, 36);
    if (params.get("retainer")) state.brand.retainerUsd = clampRetainer(params.get("retainer"), state.brand.retainerUsd);
    if (params.get("color")) applyBrandColor(params.get("color"));
  }

  function setupOrderDialog() {
    const dialog = $("#orderDialog");
    if (!dialog) return;

    const PLANS = {
      kit: {
        label: `Solo Source Kit ($${Number(CFG.kitPriceUsd || 49)} one-time)`,
        checkoutUrl: () => CFG.kitCheckoutUrl || "",
        needsTerritory: false,
      },
      agency: {
        label: `Agency Unlimited License ($${Number(CFG.agencyPriceUsd || 149)} one-time)`,
        checkoutUrl: () => CFG.agencyCheckoutUrl || "",
        needsTerritory: false,
      },
      dfy: {
        label: `Done-For-You Territory ($${Number(CFG.dfyPriceUsd || 950)} one-time · 500 leads)`,
        checkoutUrl: () => CFG.dfyCheckoutUrl || "",
        needsTerritory: true,
      },
      sample: {
        label: "Free 5-Prospect Sample",
        checkoutUrl: () => "",
        needsTerritory: true,
      },
    };

    const syncPlanFields = (planKey) => {
      const meta = PLANS[planKey] || PLANS.kit;
      const cityInput = $("#ordCity");
      const nicheInput = $("#ordNiche");
      const cityLbl = $("#ordCityLabel");
      const nicheLbl = $("#ordNicheLabel");
      if (cityInput) cityInput.required = meta.needsTerritory;
      if (nicheInput) nicheInput.required = meta.needsTerritory;
      if (cityLbl) cityLbl.textContent = meta.needsTerritory ? "Target City & Country" : "Target City & Country (optional)";
      if (nicheLbl) nicheLbl.textContent = meta.needsTerritory ? "Target High-Ticket Niche" : "Target Niche (optional)";
    };

    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const isOutside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dialog.addEventListener("pointerdown", (e) => { pressedOutside = isOutside(e); });
      dialog.addEventListener("pointerup", (e) => { if (pressedOutside && isOutside(e)) dialog.close(); });
    }
    $("#ordPlan")?.addEventListener("change", (e) => syncPlanFields(e.target.value));
    $$("[data-open-order]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const plan = PLANS[btn.dataset.openOrder] ? btn.dataset.openOrder : "kit";
        const directUrl = safeHttpUrl(PLANS[plan].checkoutUrl());
        if (directUrl) { window.open(directUrl, "_blank", "noopener,noreferrer"); return; }
        $("#ordPlan").value = plan;
        syncPlanFields(plan);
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
      const meta = PLANS[plan] || PLANS.kit;
      const agency = $("#ordAgency").value.trim();
      const email = $("#ordEmail").value.trim();
      const city = $("#ordCity").value.trim();
      const niche = $("#ordNiche").value.trim();
      const planLabel = meta.label;
      const territoryNote = city ? ` (${city})` : "";
      const subject = `[MapPitch] ${planLabel} — ${agency}${territoryNote}`;
      const bodyLines = [
        `Plan: ${planLabel}`,
        `Agency: ${agency}`,
        `Reply Email: ${email}`,
      ];
      if (city) bodyLines.push(`Target City: ${city}`);
      if (niche) bodyLines.push(`Target Niche: ${niche}`);
      bodyLines.push(`Brand Accent: ${state.brand.accentColor}`, `Agency Retainer: ${fmtUsd(state.brand.retainerUsd)}/mo`);
      const body = bodyLines.join("\n");
      const mailHref = `mailto:${encodeURIComponent(CFG.contactEmail || "hello@mappitch.co")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      const waDigits = String(CFG.whatsappNumber || "").replace(/\D+/g, "");
      const waHref = waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(`${subject}\n\n${body}`)}` : "";

      const box = $("#orderConfirmBox");
      const links = [el("a", { href: mailHref, text: "Email" })];
      if (waHref) links.push(" or ", el("a", { href: waHref, target: "_blank", rel: "noopener noreferrer", text: "WhatsApp" }));
      const summaryScope = [city, niche].filter(Boolean).join(" · ");
      box.replaceChildren(
        el("strong", { text: `Brief ready for ${agency}${summaryScope ? ` (${summaryScope})` : ""} — ${planLabel}.` }),
        el("br"),
        "Send directly via ",
        ...links,
        " — or copy your brief below.",
        el("div", { className: "confirm-copy-wrap" }, [
          el("button", {
            type: "button",
            className: "btn btn-secondary btn-sm",
            text: "Copy Brief",
            onClick: () => copyText(`${subject}\n\n${body}`, "Order brief copied"),
          }),
        ])
      );
      box.hidden = false;
    });
  }

  function setupWhiteLabelControls() {
    $("#wlAgencyName")?.addEventListener("input", (e) => {
      state.brand.agencyName = e.target.value.trim() || "Your Agency";
      renderDossier();
    });
    $("#wlSenderName")?.addEventListener("input", (e) => {
      state.brand.senderName = e.target.value.trim() || "Founder";
      renderDossier();
    });
    $("#wlRetainerUsd")?.addEventListener("input", (e) => {
      state.brand.retainerUsd = clampRetainer(e.target.value, 1500);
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
    $("#wlLogoInput")?.addEventListener("change", (ev) => {
      const file = ev.target.files?.[0];
      ev.target.value = "";
      if (!file) return;
      if (!ALLOWED_LOGO_MIMES.has(file.type)) {
        showToast("Unsupported logo type — use PNG, JPEG, WebP, or SVG");
        return;
      }
      if (file.size > MAX_LOGO_BYTES) {
        showToast("Logo file must be 2 MB or smaller");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const rawDataUrl = String(reader.result || "");
        const img = new Image();
        img.onload = () => {
          try {
            const natW = img.naturalWidth || 400;
            const natH = img.naturalHeight || 120;
            const scale = Math.min(400 / natW, 120 / natH, 1);
            const outW = Math.max(1, Math.round(natW * scale));
            const outH = Math.max(1, Math.round(natH * scale));
            const off = document.createElement("canvas");
            off.width = outW;
            off.height = outH;
            const ctx = off.getContext("2d");
            ctx.drawImage(img, 0, 0, outW, outH);
            const pngDataUrl = off.toDataURL("image/png");
            const safeImg = new Image();
            safeImg.onload = () => {
              state.brand.logoDataUrl = pngDataUrl;
              state.brand.logoImg = safeImg;
              renderDossier();
              showToast(`Agency logo loaded (${file.name})`);
            };
            safeImg.src = pngDataUrl;
          } catch {
            showToast("Could not sanitize logo image — try a PNG or JPEG");
          }
        };
        img.onerror = () => showToast("Could not decode logo image");
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    });
    $("#btnCopyBrandedLink")?.addEventListener("click", () => {
      copyText(buildShareableBrandUrl(), "Personalized agency demo link copied");
    });
    $("#csvUploadInput")?.addEventListener("change", (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const res = window.MapPitchAuditor.parseUploadedFile(String(reader.result || ""), file.name, state.brand.retainerUsd);
          if (!res.prospects.length) {
            showToast("No valid business rows found in uploaded file");
            return;
          }
          state.payload = { ...state.payload, is_illustrative_demo: false, summary: res.summary };
          state.prospects = res.prospects;
          state.selectedId = res.prospects[0].id;
          const note = $("#demoDatasetNote");
          if (note) note.textContent = `Loaded locally: ${file.name} (${res.prospects.length} businesses · 100% private in browser)`;
          renderSummaryStrip();
          renderTable();
          renderDossier();
          showToast(`Audited ${res.prospects.length} businesses from ${file.name}`);
        } catch {
          showToast("Could not parse file — use gosom, Outscraper, or standard CSV/JSON");
        }
      };
      reader.readAsText(file, "utf-8");
      ev.target.value = "";
    });
    $("#btnExportInstantly")?.addEventListener("click", () => {
      const list = filteredProspects();
      if (!list.length) { showToast("No prospects to export"); return; }
      window.MapPitchAuditor.exportInstantlyCsv(list, state.brand);
      showToast(`Exported ${list.length} leads for Instantly / Smartlead`);
    });
    $("#liveScannerForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const city = ($("#scanCityInput")?.value || "").trim();
      const nicheKey = $("#scanNicheSelect")?.value || "dental";
      const btn = $("#btnRunLiveScan");
      if (!city || !btn) return;
      btn.disabled = true;
      btn.textContent = "Scanning Live City…";
      try {
        const res = await window.MapPitchScanner.scanLiveCity(city, nicheKey, state.brand.retainerUsd);
        if (!res.prospects.length) {
          showToast(`No ${res.nicheLabel} records returned in ${res.cityLabel} — try a larger city`);
          return;
        }
        state.payload = { ...state.payload, is_illustrative_demo: false, summary: res.summary };
        state.prospects = res.prospects;
        state.selectedId = res.prospects[0].id;
        const note = $("#demoDatasetNote");
        if (note) note.textContent = `Live OpenStreetMap scan: ${res.prospects.length} real ${res.nicheLabel} listings in ${res.cityLabel}`;
        renderSummaryStrip();
        renderTable();
        renderDossier();
        showToast(`Scanned ${res.prospects.length} live businesses in ${res.cityLabel}`);
      } catch (err) {
        showToast(`Live scan failed (${err.message}) — try again or drop a CSV`);
      } finally {
        btn.disabled = false;
        btn.textContent = "Scan Live City";
      }
    });
    $("#btnResetDemo")?.addEventListener("click", () => {
      if (!state.defaultPayload) return;
      state.payload = state.defaultPayload;
      state.prospects = state.defaultPayload.prospects || [];
      state.selectedId = state.prospects[0]?.id || null;
      const note = $("#demoDatasetNote");
      if (note) note.textContent = "Illustrative Austin, TX dental & medspa sample.";
      renderSummaryStrip();
      renderTable();
      renderDossier();
      showToast("Restored Austin, TX demo dataset");
    });
  }

  async function init() {
    setupOrderDialog();
    setupWhiteLabelControls();
    ["roiRetainerSlider", "roiClientsSlider", "roiMonthsSlider"].forEach((id) => {
      $(`#${id}`)?.addEventListener("input", updateRoi);
    });
    updateRoi();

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

    const loadInitialPayload = async () => {
      const fallback = window.__MAPPITCH_FALLBACK_DATA__;
      if (window.location.protocol === "file:" && fallback && typeof fallback === "object") {
        return fallback;
      }
      try {
        const resp = await fetch("./data.json", { cache: "no-cache" });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        return await resp.json();
      } catch (err) {
        if (fallback && typeof fallback === "object") return fallback;
        throw err;
      }
    };

    try {
      const payload = await loadInitialPayload();
      state.defaultPayload = payload;
      state.payload = payload;
      state.prospects = payload.prospects || [];
      if (payload.brand) {
        state.brand.agencyName = payload.brand.agency_name || state.brand.agencyName;
        state.brand.senderName = payload.brand.sender_name || state.brand.senderName;
        state.brand.retainerUsd = clampRetainer(payload.brand.retainer_usd, 1500);
        if (payload.brand.accent_color) applyBrandColor(payload.brand.accent_color);
      }
      hydrateBrandFromUrl();
      $("#wlAgencyName").value = state.brand.agencyName;
      $("#wlSenderName").value = state.brand.senderName;
      $("#wlRetainerUsd").value = state.brand.retainerUsd;
      if (!payload.is_illustrative_demo && $("#demoDatasetNote")) {
        $("#demoDatasetNote").textContent = `${payload.brand?.city_label || ""} · ${payload.brand?.niche_label || ""}`;
      }
      renderSummaryStrip();
      renderTable();
      renderDossier();
    } catch (err) {
      const tbody = $("#prospectTbody");
      if (tbody) {
        tbody.replaceChildren(
          el("tr", {}, [
            el("td", {
              colspan: "4",
              className: "err-cell",
              text: `Failed to load prospect dataset (${err.message}). Upload a CSV/JSON or run a Live City Scan above.`,
            }),
          ])
        );
      }
    }
  }

  init();
})();
