const { readFileSync } = require("node:fs");
const path = require("node:path");

// To add a new area later: add one entry here, one line in vercel.json,
// one line in api/sitemap.js, and the name in CONFIG.LOCALITIES in index.html.
const AREAS = {
  aundh: {
    name: "Aundh",
    blurb: "Aundh is an established west Pune neighbourhood close to Baner, University Road and the Mumbai–Bangalore highway."
  },
  balewadi: {
    name: "Balewadi",
    blurb: "Balewadi sits next to Baner on the Mumbai–Bangalore highway, known for Balewadi High Street and quick access to Hinjewadi."
  },
  baner: {
    name: "Baner",
    blurb: "Baner is one of west Pune's most popular neighbourhoods, close to Balewadi, Aundh and the Mumbai–Bangalore highway."
  },
  bavdhan: {
    name: "Bavdhan",
    blurb: "Bavdhan is a green west Pune locality near Chandni Chowk and the highway, close to Kothrud, Baner and Hinjewadi."
  },
  hadapsar: {
    name: "Hadapsar",
    blurb: "Hadapsar is a large east Pune hub on the Pune–Solapur road, home to Magarpatta City, with apartments, offices and industrial spaces."
  },
  hinjewadi: {
    name: "Hinjewadi",
    blurb: "Hinjewadi is home to the Rajiv Gandhi Infotech Park, with steady demand for homes and workspaces."
  },
  "kalyani-nagar": {
    name: "Kalyani Nagar",
    blurb: "Kalyani Nagar is a premium east Pune neighbourhood near Viman Nagar, Koregaon Park and the airport."
  },
  kharadi: {
    name: "Kharadi",
    blurb: "Kharadi is a fast-growing east Pune IT hub along the Pune–Nagar road, close to EON IT Park and Viman Nagar."
  },
  kondhwa: {
    name: "Kondhwa",
    blurb: "Kondhwa is a large south-east Pune locality near NIBM Road, Undri and Hadapsar, with a wide range of apartments."
  },
  "koregaon-park": {
    name: "Koregaon Park",
    blurb: "Koregaon Park is one of Pune's most upscale neighbourhoods, known for cafes, premium homes and offices, close to Kalyani Nagar."
  },
  kothrud: {
    name: "Kothrud",
    blurb: "Kothrud is a well-established west Pune residential area with good schools, markets and quick access to the city centre."
  },
  "pimpri-chinchwad": {
    name: "Pimpri Chinchwad",
    blurb: "Pimpri Chinchwad is Pune's twin industrial city, with large MIDC areas, established housing and good road and rail links."
  },
  ravet: {
    name: "Ravet",
    blurb: "Ravet is a fast-growing Pimpri Chinchwad locality close to Wakad and Hinjewadi, with newer societies and highway access."
  },
  shivajinagar: {
    name: "Shivajinagar",
    blurb: "Shivajinagar is a central Pune hub with offices, courts, colleges and shopping streets, well connected by road, rail and metro."
  },
  undri: {
    name: "Undri",
    blurb: "Undri is a growing south-east Pune locality near Kondhwa and NIBM Road, with newer societies and a calmer feel."
  },
  "viman-nagar": {
    name: "Viman Nagar",
    blurb: "Viman Nagar is a popular east Pune area next to the airport, close to Kalyani Nagar and Kharadi, with offices and rental homes."
  },
  wagholi: {
    name: "Wagholi",
    blurb: "Wagholi lies on the Pune–Nagar road in east Pune, popular with homebuyers for newer societies and relatively affordable prices."
  },
  wakad: {
    name: "Wakad",
    blurb: "Wakad sits between Hinjewadi and the Mumbai–Bangalore highway, popular with IT professionals and families."
  },
  yerawada: {
    name: "Yerawada",
    blurb: "Yerawada is a well-connected north-east Pune area near the airport, Kalyani Nagar and Viman Nagar, with homes, offices and shops."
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
