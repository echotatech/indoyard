const { readFileSync } = require("node:fs");
const path = require("node:path");

// To add a new area later: add one entry here, one line in vercel.json,
// one line in api/sitemap.js, and the name in CONFIG.LOCALITIES in index.html.
const AREAS = {
  aundh: {
    name: "Aundh",
    blurb: ""
  },
  balewadi: {
    name: "Balewadi",
    blurb: ""
  },
  baner: {
    name: "Baner",
    blurb: ""
  },
  bavdhan: {
    name: "Bavdhan",
    blurb: ""
  },
  hadapsar: {
    name: "Hadapsar",
    blurb: ""
  },
  hinjewadi: {
    name: "Hinjewadi",
    blurb: ""
  },
  "kalyani-nagar": {
    name: "Kalyani Nagar",
    blurb: ""
  },
  kharadi: {
    name: "Kharadi",
    blurb: ""
  },
  kondhwa: {
    name: "Kondhwa",
    blurb: ""
  },
  "koregaon-park": {
    name: "Koregaon Park",
    blurb: ""
  },
  kothrud: {
    name: "Kothrud",
    blurb: ""
  },
  "pimpri-chinchwad": {
    name: "Pimpri Chinchwad",
    blurb: ""
  },
  ravet: {
    name: "Ravet",
    blurb: ""
  },
  shivajinagar: {
    name: "Shivajinagar",
    blurb: ""
  },
  undri: {
    name: "Undri",
    blurb: ""
  },
  "viman-nagar": {
    name: "Viman Nagar",
    blurb: ""
  },
  wagholi: {
    name: "Wagholi",
    blurb: ""
  },
  wakad: {
    name: "Wakad",
    blurb: ""
  },
  yerawada: {
    name: "Yerawada",
    blurb: ""
  }
};

function escapeHtml(v) {
  return String(v ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}

function setMeta(html, name, content) {
  const tag = `<meta name="${name}" content="${escapeHtml(content)}">`;
  const pattern = new RegExp(`<meta\\s+name=["']${name}["'][^>]*>`, "i");
  return pattern.test(html)
    ? html.replace(pattern, tag)
    : html.replace(/<\/head>/i, `  ${tag}\n</head>`);
}

function setPropertyMeta(html, property, content) {
  const tag = `<meta property="${property}" content="${escapeHtml(content)}">`;
  const pattern = new RegExp(
    `<meta\\s+property=["']${property}["'][^>]*>`,
    "i"
  );

  return pattern.test(html)
    ? html.replace(pattern, tag)
    : html.replace(/<\/head>/i, `  ${tag}\n</head>`);
}


module.exports = async function handler(req, res) {
  const key = String(req.query.area || "").toLowerCase();
  const area = Object.prototype.hasOwnProperty.call(AREAS, key) ? AREAS[key] : null;

  if (!area) return res.status(404).send("Page not found");

  const siteUrl = (process.env.SITE_URL || "https://www.indoyard.com").replace(/\/+$/, "");
  const canonical = `${siteUrl}/properties-in-${key}`;

  const title = `Properties in ${area.name}, Pune – Flats, Offices & Shops at Discount | Indoyards`;
  const description =
    `Discounted residential and commercial properties for sale and rent in ${area.name}, Pune. ` +
    `See the normal price next to the Indoyards deal price. ${area.blurb}`.slice(0, 170);

  let html = readFileSync(path.join(process.cwd(), "index.html"), "utf8");

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  html = setMeta(html, "description", description.slice(0, 170));
  html = setMeta(
  html,
  "twitter:title",
  `Properties in ${area.name}, Pune | Indoyards`
);

html = setMeta(
  html,
  "twitter:description",
  description.slice(0, 170)
);
  html = setPropertyMeta(html, "og:title", `Properties in ${area.name}, Pune | Indoyards`);
  html = setPropertyMeta(html, "og:description", description.slice(0, 170));
  html = setPropertyMeta(html, "og:url", canonical);
  html = setPropertyMeta(html, "og:type", "website");
 

const localityH1 = `Properties in ${area.name}, Pune`;

html = html.replace(
  /(<h1\b[^>]*\bid=["']listTitle["'][^>]*>)[\s\S]*?(<\/h1>)/i,
  `$1${escapeHtml(localityH1)}$2`
);

  const canonicalTag = `<link rel="canonical" href="${escapeHtml(canonical)}">`;
  html = /<link\s+rel=["']canonical["'][^>]*>/i.test(html)
    ? html.replace(/<link\s+rel=["']canonical["'][^>]*>/i, canonicalTag)
    : html.replace(/<\/head>/i, `  ${canonicalTag}\n</head>`);

  const routeScript =
    `<script>window.__LOCALITY_ROUTE__ = ${JSON.stringify(area.name)};</script>`;
  html = html.replace("</head>", `${routeScript}\n</head>`);

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=300");
  return res.status(200).send(html);
};
