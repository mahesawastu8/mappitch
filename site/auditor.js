"use strict";

/* MapPitch Client-Side Auditor, RFC-4180 CSV Importer (gosom/Outscraper/Apify), & Instantly Exporter */
(() => {
  const SOCIAL_DOMAINS = ["facebook.com", "instagram.com", "linktr.ee", "yelp.com", "tiktok.com"];
  const NICHE_LTV = {
    dental: 850,
    medspa: 650,
    roofing: 4200,
    hvac: 1100,
    law: 3500,
    chiropractic: 700,
    plumbing: 600,
    auto: 550,
    default: 750,
  };

  function detectNicheKey(niche) {
    const low = String(niche || "").toLowerCase();
    if (/dent|ortho|implant|smile/.test(low)) return "dental";
    if (/spa|aesthet|botox|laser|derma|skin/.test(low)) return "medspa";
    if (/roof|siding|gutter/.test(low)) return "roofing";
    if (/hvac|heating|cooling|air cond/.test(low)) return "hvac";
    if (/law|attorney|legal|injury/.test(low)) return "law";
    if (/chiro|physio|spine/.test(low)) return "chiropractic";
    if (/plumb|drain|sewer/.test(low)) return "plumbing";
    if (/auto|detail|mechanic|body shop/.test(low)) return "auto";
    return "default";
  }

  function parseCsvText(text) {
    const rows = [];
    let cur = [];
    let field = "";
    let inQuotes = false;
    const s = String(text || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    for (let i = 0; i < s.length; i += 1) {
      const ch = s[i];
      if (inQuotes) {
        if (ch === '"' && s[i + 1] === '"') {
          field += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        cur.push(field);
        field = "";
      } else if (ch === "\n") {
        cur.push(field);
        if (cur.some((c) => c.trim())) rows.push(cur);
        cur = [];
        field = "";
      } else {
        field += ch;
      }
    }
    if (field || cur.length) {
      cur.push(field);
      if (cur.some((c) => c.trim())) rows.push(cur);
    }
    if (rows.length < 2) return [];
    const headers = rows[0].map((h) => h.trim().toLowerCase());
    return rows.slice(1).map((vals) => {
      const obj = {};
      headers.forEach((h, idx) => { obj[h] = (vals[idx] || "").trim(); });
      return obj;
    });
  }

  function toInt(v, fb = 0) {
    const n = Number(String(v ?? "").replace(/,/g, "").trim());
    return Number.isFinite(n) ? Math.round(n) : fb;
  }

  function toFloat(v, fb = 0) {
    const n = Number(String(v ?? "").replace(/,/g, ".").trim());
    return Number.isFinite(n) ? n : fb;
  }

  function parseBool(v) {
    if (typeof v === "boolean") return v;
    const raw = String(v ?? "").trim().toLowerCase();
    if (raw === "true" || raw === "1" || raw === "yes" || raw === "y") return true;
    if (raw === "false" || raw === "0" || raw === "no" || raw === "n" || raw === "") return false;
    return false;
  }

  function safeHttpUrl(url, fallback = "") {
    const raw = String(url || "").trim();
    if (!raw) return fallback;
    try {
      const u = new URL(raw);
      if (u.protocol === "http:" || u.protocol === "https:") return u.href;
    } catch {
      // invalid URL
    }
    return fallback;
  }

  function parseClaimed(r) {
    const raw = String(r.claimed ?? r.owner_status ?? r.verified ?? "").trim().toLowerCase();
    if (!raw) return null;
    if (/unclaimed|claim this|false|^0$|^no$/.test(raw)) return false;
    if (/claimed|verified|true|^1$|^yes$/.test(raw)) return true;
    return null;
  }

  function normalizeRow(r) {
    const name = String(r.name || r.business_name || r.title || "").trim();
    const city = String(r.city || r.municipality || "").trim();
    const state = String(r.state || r.us_state || "").trim();
    const cityFull = city && state && !city.toLowerCase().includes(state.toLowerCase())
      ? `${city}, ${state}`
      : (city || state || "Local Market");
    const website = String(r.website || r.web_site || r.site || "").trim();
    let webKind = String(r.website_kind || "").trim().toLowerCase();
    if (!webKind) {
      if (!website) webKind = "none";
      else if (SOCIAL_DOMAINS.some((d) => website.toLowerCase().includes(d))) webKind = "social_only";
      else webKind = "healthy";
    }
    const catsRaw = Array.isArray(r.categories) ? r.categories.join(",") : String(r.categories || r.subtypes || "");
    const catList = catsRaw.split(/[,;|]+/).map((x) => x.trim()).filter(Boolean);
    const catCount = Math.max(1, toInt(r.category_count, catList.length || 1));
    const lowRevSum = toInt(r.reviews_per_score_1) + toInt(r.reviews_per_score_2) + toInt(r.reviews_per_score_3);
    const primaryCat = String(r.primary_category || r.category || r.type || "Local Business").trim();
    const emailRaw = Array.isArray(r.emails) ? r.emails[0] : (r.email || r.emails || "");
    const email = String(emailRaw || "").split(/[,;\s]+/).find((x) => x.includes("@")) || "";
    const fallbackMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${cityFull}`)}`;
    const hasLinkMenu = Boolean(
      String(r.menu_link || "").trim()
      || String(r.reservation_link || "").trim()
      || (Array.isArray(r.order_links) ? r.order_links.length > 0 : String(r.order_links || "").trim())
    );

    return {
      id: String(r.id || "").trim(),
      name,
      city: cityFull,
      neighborhood: String(r.neighborhood || r.borough || city || cityFull).trim(),
      niche: String(r.niche || primaryCat).trim(),
      primary_category: primaryCat,
      suggested_categories: Array.isArray(r.suggested_categories) ? r.suggested_categories : catList.slice(1, 5),
      rating: Math.max(0, Math.min(5, Number(toFloat(r.rating, 0).toFixed(1)))),
      reviews: Math.max(0, toInt(r.reviews ?? r.reviews_count, 0)),
      claimed: parseClaimed(r),
      website,
      website_kind: webKind,
      web_http_code: toInt(r.web_http_code, webKind === "healthy" ? 200 : 0),
      phone: String(r.phone || "").trim(),
      email,
      place_id: String(r.place_id || "").trim(),
      maps_url: safeHttpUrl(r.maps_url || r.location_link, fallbackMapsUrl),
      category_count: catCount,
      description_len: Math.max(0, toInt(r.description_len, String(r.description || "").trim().length)),
      has_services_menu: parseBool(r.has_services_menu) || hasLinkMenu,
      reply_rate_pct: Math.max(0, Math.min(100, toFloat(r.reply_rate_pct, 0))),
      unreplied_low_star: Math.max(0, toInt(r.unreplied_low_star, Math.min(6, lowRevSum))),
      hours_days: Math.max(0, Math.min(7, toInt(r.hours_days, r.hours || r.working_hours ? 6 : 5))),
      photo_count: Math.max(0, toInt(r.photo_count ?? r.photos_count, 6)),
      competitors_3mi: Math.max(1, toInt(r.competitors_3mi, 14)),
      top_competitor: String(r.top_competitor || "").trim(),
      sample_low_review: r.sample_low_review || null,
    };
  }

  function scoreNormalized(norm) {
    const gaps = [];
    let score = 0;

    if (norm.claimed === true) score += 20;
    else if (norm.claimed === false) {
      gaps.push({
        code: "unclaimed", severity: "critical", impact_pts: 20,
        title: "Unclaimed Google Business Profile",
        detail: "Not owner-verified. Anyone can suggest edits to hours/phone, and owner cannot reply to reviews.",
      });
    } else score += 8;

    if (norm.website_kind === "healthy") score += 15;
    else if (norm.website_kind === "social_only") {
      score += 7;
      gaps.push({
        code: "social_web", severity: "medium", impact_pts: 8,
        title: "Website links to social page instead of booking site",
        detail: "High-intent searchers drop off when sent to a social feed instead of a direct booking page.",
      });
    } else if (norm.website_kind === "broken") {
      gaps.push({
        code: "broken_web", severity: "critical", impact_pts: 15,
        title: `Broken Website Link (HTTP ${norm.web_http_code || 404})`,
        detail: "Prospects clicking Website on Google Maps hit a dead page and call the next listing.",
      });
    } else {
      gaps.push({
        code: "no_web", severity: "high", impact_pts: 15,
        title: "Missing Website / Booking URL",
        detail: "No clickable website or booking link configured on Google Business Profile.",
      });
    }

    if (norm.category_count >= 4) score += 15;
    else if (norm.category_count >= 2) {
      score += 9;
      gaps.push({
        code: "few_cats", severity: "medium", impact_pts: 6,
        title: `Only ${norm.category_count} GBP categories configured`,
        detail: "Missing high-margin secondary service categories limits Local Pack visibility.",
      });
    } else {
      score += 4;
      gaps.push({
        code: "single_cat", severity: "high", impact_pts: 11,
        title: "Only 1 Primary Category (Missing Secondary Keywords)",
        detail: "Top-3 Map Pack rivals capture 4-6 high-intent secondary searches.",
      });
    }

    if (norm.description_len >= 450) score += 15;
    else if (norm.description_len >= 180) score += 9;
    else {
      score += norm.description_len > 0 ? 3 : 0;
      gaps.push({
        code: "weak_desc", severity: "medium", impact_pts: norm.description_len === 0 ? 12 : 8,
        title: norm.description_len === 0 ? "Empty Business Description" : `Short Description (${norm.description_len}/750 chars)`,
        detail: "Under-utilizing the 750-character SEO description weakens neighborhood relevance.",
      });
    }

    if (norm.has_services_menu) score += 10;
    else {
      gaps.push({
        code: "no_services", severity: "high", impact_pts: 10,
        title: "Services & Pricing Tab Empty",
        detail: "High-intent mobile searchers skip listings without structured services listed.",
      });
    }

    const revPts = (norm.reviews >= 80 && norm.rating >= 4.4 ? 7 : norm.reviews >= 25 ? 5 : 2)
      + (norm.reply_rate_pct >= 70 && norm.unreplied_low_star === 0 ? 8 : norm.reply_rate_pct >= 30 ? 4 : 0);
    score += revPts;
    if (norm.unreplied_low_star > 0) {
      gaps.push({
        code: "unreplied_low", severity: norm.unreplied_low_star >= 3 ? "critical" : "high",
        impact_pts: Math.min(12, 4 + norm.unreplied_low_star * 2),
        title: `${norm.unreplied_low_star} Unreplied 1-3 Star Reviews Visible`,
        detail: "Unanswered negative reviews under the Lowest filter directly suppress call click-through.",
      });
    } else if (norm.reply_rate_pct < 25) {
      gaps.push({
        code: "low_reply_rate", severity: "medium", impact_pts: 6,
        title: `Low Owner Review Reply Rate (${Math.round(norm.reply_rate_pct)}%)`,
        detail: "Silent listings lose trust against responsive competitors in the same 3-mile radius.",
      });
    }

    const compPts = (norm.hours_days >= 6 ? 5 : norm.hours_days >= 4 ? 3 : 0)
      + (norm.photo_count >= 20 ? 5 : norm.photo_count >= 8 ? 3 : 1);
    score += compPts;
    if (norm.hours_days < 5 || norm.photo_count < 8) {
      gaps.push({
        code: "thin_visuals", severity: "medium", impact_pts: 10 - compPts,
        title: "Incomplete Hours or Thin Photo Gallery",
        detail: `Listing shows ${norm.hours_days} operating days and ${norm.photo_count} photos.`,
      });
    }

    const rank = { critical: 3, high: 2, medium: 1 };
    gaps.sort((a, b) => (rank[b.severity] - rank[a.severity]) || (b.impact_pts - a.impact_pts));
    return { score: Math.max(12, Math.min(98, score)), gaps };
  }

  function auditBusiness(raw, retainerUsd = 1500) {
    const norm = normalizeRow(raw);
    if (!norm.name) return null;
    const { score, gaps } = scoreNormalized(norm);
    const projected = Math.min(96, Math.max(score + 22, 88));
    const custVal = NICHE_LTV[detectNicheKey(norm.niche)];
    const missedLeads = Math.max(2, Math.round(Math.max(0.15, (100 - score) / 100) * (6 + Math.min(14, norm.reviews / 35))));
    const modeledLeak = Math.round((missedLeads * custVal * 0.45) / 50) * 50;
    const pReply = 0.11 + (norm.claimed === false ? 0.07 : 0) + (norm.website_kind === "broken" ? 0.06 : 0) + (norm.unreplied_low_star >= 2 ? 0.04 : 0);
    const pClose = 0.14 + (score < 55 ? 0.06 : 0) + (norm.reviews >= 40 ? 0.04 : 0);
    const closeProb = Number(Math.min(18, pReply * pClose * 100).toFixed(1));
    const ev6m = Math.round((closeProb / 100) * retainerUsd * 6);
    const tier = (score <= 52 && (norm.claimed === false || norm.website_kind === "broken" || norm.unreplied_low_star >= 2))
      ? "S"
      : (score <= 68 ? "A" : "B");
    const id = norm.id || `${norm.name}-${norm.city}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return {
      ...norm,
      id,
      health_score: score,
      projected_score: projected,
      tier,
      gaps,
      modeled_missed_leads_mo: missedLeads,
      modeled_monthly_leak_usd: modeledLeak,
      customer_ltv_usd: custVal,
      close_prob_pct: closeProb,
      agency_ev_6m_usd: ev6m,
    };
  }

  function buildSummary(prospects) {
    const total = prospects.length;
    return {
      total,
      tier_s: prospects.filter((x) => x.tier === "S").length,
      unclaimed: prospects.filter((x) => x.claimed === false).length,
      broken_web: prospects.filter((x) => x.website_kind === "broken").length,
      unreplied_low: prospects.filter((x) => x.unreplied_low_star > 0).length,
      avg_score: Math.round(prospects.reduce((a, b) => a + b.health_score, 0) / Math.max(1, total)),
      total_ev_6m_usd: prospects.reduce((a, b) => a + b.agency_ev_6m_usd, 0),
    };
  }

  function parseUploadedFile(text, fileName, retainerUsd) {
    let rawRows = [];
    if (String(fileName || "").toLowerCase().endsWith(".json")) {
      const parsed = JSON.parse(text);
      rawRows = Array.isArray(parsed) ? parsed : (parsed.prospects || []);
    } else {
      rawRows = parseCsvText(text);
    }
    const audited = rawRows
      .map((r) => auditBusiness(r, retainerUsd))
      .filter(Boolean)
      .sort((a, b) => (b.agency_ev_6m_usd - a.agency_ev_6m_usd) || (a.health_score - b.health_score));
    return { prospects: audited, summary: buildSummary(audited) };
  }

  function csvEsc(val) {
    let s = String(val ?? "");
    if (/^[\t\r ]*[=+\-@]/.test(s) || /^[\t\r]/.test(s)) {
      s = "'" + s;
    }
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function exportInstantlyCsv(prospects, brand) {
    const headers = [
      "company_name", "city", "neighborhood", "email", "phone", "gbp_score", "tier",
      "top_gap", "second_gap", "modeled_monthly_leak_usd", "personalized_subject",
      "personalized_opener", "maps_url",
    ];
    const rows = prospects.map((p) => {
      const g1 = p.gaps[0]?.title || "key Google Maps visibility gaps";
      const g2 = p.gaps[1]?.title || "missing secondary categories";
      const subject = `Quick visual mockup for ${p.name}'s Google Maps profile`;
      const opener = Number(p.reviews || 0) > 0
        ? `Noticed ${p.name} in ${p.neighborhood} has ${p.rating.toFixed(1)} stars (${p.reviews} reviews) but ${g1.toLowerCase()} on Google Maps. Built a 1-image Before/After mockup under ${brand.agencyName} — mind if I send it over? — ${brand.senderName}`
        : `Noticed ${p.name} in ${p.neighborhood} currently shows ${g1.toLowerCase()} on Google Maps. Built a 1-image Before/After mockup under ${brand.agencyName} — mind if I send it over? — ${brand.senderName}`;
      return [
        p.name, p.city, p.neighborhood, p.email || "", p.phone || "", p.health_score, p.tier,
        g1, g2, p.modeled_monthly_leak_usd, subject, opener, p.maps_url,
      ];
    });
    const csv = "\uFEFF" + [headers, ...rows].map((r) => r.map(csvEsc).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `MapPitch_Instantly_${brand.agencyName.replace(/[^a-z0-9]+/gi, "_")}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  window.MapPitchAuditor = {
    parseCsvText,
    auditBusiness,
    buildSummary,
    parseUploadedFile,
    exportInstantlyCsv,
    safeHttpUrl,
  };
})();
