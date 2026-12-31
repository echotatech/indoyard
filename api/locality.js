
const { readFileSync } = require("node:fs");
const path = require("node:path");

// Locality names must match the values stored in Supabase.
const AREAS = {
  aundh: { name: "Aundh", blurb: "" },
  balewadi: { name: "Balewadi", blurb: "" },
  baner: { name: "Baner", blurb: "" },
  bavdhan: { name: "Bavdhan", blurb: "" },
  hadapsar: { name: "Hadapsar", blurb: "" },
  hinjewadi: { name: "Hinjewadi", blurb: "" },
  "kalyani-nagar": { name: "Kalyani Nagar", blurb: "" },
  magarpatta: { name: "Magarpatta", blurb: "" },
  kharadi: { name: "Kharadi", blurb: "" },
  kondhwa: { name: "Kondhwa", blurb: "" },
  "koregaon-park": { name: "Koregaon Park", blurb: "" },
  kothrud: { name: "Kothrud", blurb: "" },
  "pimple-saudagar": { name: "Pimple Saudagar", blurb: "" },
  "pimpri-chinchwad": { name: "Pimpri Chinchwad", blurb: "" },
  ravet: { name: "Ravet", blurb: "" },
  shivajinagar: { name: "Shivajinagar", blurb: "" },
  tathawade: { name: "Tathawade", blurb: "" },
  undri: { name: "Undri", blurb: "" },
  "viman-nagar": { name: "Viman Nagar", blurb: "" },
  wagholi: { name: "Wagholi", blurb: "" },
  wakad: { name: "Wakad", blurb: "" },
  yerawada: { name: "Yerawada", blurb: "" }
};

// These are optional featured links. A link is added only if
// a matching approved property with a valid slug is found.
const FEATURED = {
  undri: {
    match: "Ashirwad Residency",
    label: "1 BHK at Ashirwad Residency"
  },
  kondhwa: {
    match: "Maple Garden",
    label: "Ground-floor shop at Maple Garden"
  },
  bavdhan: {
    match: "Pristine Fontana",
    label: "3 BHK at Pristine Fontana"
  },
  kharadi: {
    match: "Nyati Enthral",
    label: "Office at Nyati Enthral"
  },
  shivajinagar: {
    match: "65",
    label: "Furnished 65-seat office"
  }
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[ch]);
}

function setMeta(html, name, content) {
  const tag = `<meta name="${name}" content="${escapeHtml(content)}">`;
  const pattern = new RegExp(
    `<meta\\s+name=["']${name}["'][^>]*>`,
    "i"
  );

  return pattern.test(html)
    ? html.replace(pattern, tag)
    : html.replace(/<\/head>/i, `  ${tag}\n</head>`);
}

function replaceElementContent(html, id, content) {
  const pattern = new RegExp(
    `(<([a-z][a-z0-9:-]*)\\b[^>]*\\bid=["']${id}["'][^>]*>)[\\s\\S]*?(<\\/\\2\\s*>)`,
    "i"
  );

  return html.replace(
    pattern,
    (match, opening, tag, closing) => opening + content + closing
  );
}

function amount(value) {
  const number = Number(value);

  if (!Number.isFinite(number) || number <= 0) {
    return "Price on request";
  }

  return "₹" + number.toLocaleString("en-IN");
}

function dealPrice(property) {
  const price = amount(property.deal_price);

  return property.deal === "lease" && price !== "Price on request"
    ? price + "/mo"
    : price;
}

function categoryLabel(category) {
  const labels = {
    residential: "Residential",
    commercial: "Commercial",
    other: "Other properties"
  };

  return labels[category] || "Property";
}

function propertyCard(property) {
  if (!property.slug) return "";

  const href = `/property/${encodeURIComponent(property.slug)}`;
  const title = property.title || property.property_name || "Property";
  const area = Number(property.carpet_sqft);
  const areaText = Number.isFinite(area) && area > 0
    ? area.toLocaleString("en-IN") + " sq ft"
    : "";

  const facts = [
    property.property_name,
    property.locality,
    areaText
  ].filter(Boolean).map(escapeHtml).join(" · ");

  return `
    <a class="card" href="${escapeHtml(href)}">
      <span class="cbody">
        <span class="ctop">
          <span class="ctitle">${escapeHtml(title)}</span>
        </span>
        <span class="cmeta">${facts}</span>
        <span class="prices num">
          <b>${escapeHtml(dealPrice(property))}</b>
        </span>
        <span class="cmeta">${escapeHtml(categoryLabel(property.category))}</span>
      </span>
    </a>`;
}

function localityIntro(key, name) {
  const intros = {
    undri: "Explore residential and commercial properties in Undri, Pune, including flats and homes for sale or rent.",
    kondhwa: "Find residential and commercial property options in Kondhwa, Pune, with property prices and details.",
    bavdhan: "Explore flats and other residential and commercial properties in Bavdhan, Pune.",
    kharadi: "Browse residential and commercial properties in Kharadi, Pune, including office spaces and flats.",
    shivajinagar: "Explore residential and commercial properties in Shivajinagar, Pune, with details of available listings."
  };

  return intros[key] ||
    `Explore residential and commercial properties in ${name}, Pune, including properties for sale and rent.`;
}

function featuredLink(key, properties) {
  const feature = FEATURED[key];
  if (!feature) return "";

  const match = properties.find(property => {
    if (!property.slug) return false;

    const text = [
      property.title,
      property.property_name
    ].filter(Boolean).join(" ").toLowerCase();

    return text.includes(feature.match.toLowerCase());
  });

  if (!match) return "";

  return `
    <p class="locality-featured">
      Featured property:
      <a href="/property/${escapeHtml(encodeURIComponent(match.slug))}">
        ${escapeHtml(feature.label)}
      </a>
    </p>`;
}

function renderPropertyLinks(key, properties) {
  if (!properties.length) {
    return '<div class="empty">No live properties in this locality right now.</div>';
  }

  const groups = ["residential", "commercial", "other"];

  const sections = groups.map(category => {
    const rows = properties.filter(p => p.category === category);
    if (!rows.length) return "";

    return `
      <section class="listpane">
        <div class="listhead">
          <span>${escapeHtml(categoryLabel(category))}</span>
          <span>${rows.length} ${rows.length === 1 ? "property" : "properties"}</span>
        </div>
        <div class="cards">
          ${rows.map(propertyCard).join("")}
        </div>
      </section>`;
  }).join("");

  return featuredLink(key, properties) + sections;
}

module.exports = async function handler(req, res) {
  const key = String(req.query.area || "").toLowerCase();
  const area = Object.prototype.hasOwnProperty.call(AREAS, key)
    ? AREAS[key]
    : null;

  if (!area) {
    return res.status(404).send("Page not found");
  }

  const siteUrl = (
    process.env.SITE_URL || "https://www.indoyard.com"
  ).replace(/\/+$/, "");

  const canonical = `${siteUrl}/properties-in-${key}`;

  const title =
    `Properties in ${area.name}, Pune – Flats, Offices & Shops at Discount | Indoyards`;

  const description = (
    `Discounted residential and commercial properties for sale and rent in ${area.name}, Pune. ` +
    `See the normal price next to the Indoyards deal price. ${area.blurb}`
  ).slice(0, 170);

  let html = readFileSync(
    path.join(process.cwd(), "index.html"),
    "utf8"
  );

  html = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtml(title)}</title>`
  );

  html = setMeta(html, "description", description);

  const canonicalTag =
    `<link rel="canonical" href="${escapeHtml(canonical)}">`;

  html = /<link\s+rel=["']canonical["'][^>]*>/i.test(html)
    ? html.replace(/<link\s+rel=["']canonical["'][^>]*>/i, canonicalTag)
    : html.replace(/<\/head>/i, `  ${canonicalTag}\n</head>`);

  const routeScript =
    `<script>window.__LOCALITY_ROUTE__ = ${JSON.stringify(area.name)};</script>`;

  html = html.replace("</head>", `${routeScript}\n</head>`);

  const intro = localityIntro(key, area.name);

  html = replaceElementContent(
    html,
    "loc-h1",
    `Properties in ${escapeHtml(area.name)}, Pune`
  );

  html = replaceElementContent(
    html,
    "loc-intro",
    escapeHtml(intro)
  );

  let properties = [];

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (base && anonKey) {
    try {
      const apiUrl = new URL("/rest/v1/properties", base);

      apiUrl.searchParams.set("select", "*");
      apiUrl.searchParams.set("status", "eq.approved");
      apiUrl.searchParams.set("locality", `eq.${area.name}`);
      apiUrl.searchParams.set("order", "approved_at.desc");
      apiUrl.searchParams.set("limit", "500");

      const response = await fetch(apiUrl, {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`
        }
      });

      if (!response.ok) {
        throw new Error("Could not retrieve locality properties");
      }

      const today = new Date().toISOString().slice(0, 10);

      properties = (await response.json()).filter(property =>
        property.slug &&
        (!property.deal_ends ||
          String(property.deal_ends).slice(0, 10) >= today)
      );

    } catch (error) {
      console.error("Locality property error:", error);
    }
  }

  html = replaceElementContent(
    html,
    "loc-body",
    renderPropertyLinks(key, properties)
  );

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=300");

  return res.status(200).send(html);
};
