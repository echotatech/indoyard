
function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;"
  })[c]);
}

// Same slugs as api/locality.js.
const AREA_SLUGS = [
  "aundh", "balewadi", "baner", "bavdhan", "hadapsar",
  "hinjewadi", "kalyani-nagar", "magarpatta", "kharadi", "kondhwa", "koregaon-park",
  "kothrud", "pimple-saudagar", "pimpri-chinchwad", "ravet", "shivajinagar","tathawade",
  "undri", "viman-nagar", "wagholi", "wakad", "yerawada"
];

// Published blog articles and their structured-data modification dates.
const BLOG_ARTICLES = [
  { slug: "7-12-extract-online-pune", lastmod: "2026-12-18", slash: true },
  { slug: "brokerage-charges-for-rent-in-pune", lastmod: "2026-12-14" },
  { slug: "check-occupancy-certificate-pune", lastmod: "2026-12-17", slash: true },
  { slug: "deemed-conveyance-maharashtra-pune", lastmod: "2026-12-22", slash: true },
  { slug: "how-to-download-index-ii-online-pune", lastmod: "2026-12-21", slash: true },
  { slug: "how-to-negotiate-rent-in-pune", lastmod: "2026-12-11" },
  { slug: "leave-and-licence-agreement-clauses-pune", lastmod: "2026-12-26" },
  { slug: "msedcl-name-change-online-pune", lastmod: "2026-12-24" },
  { slug: "pmc-property-tax-40-percent-rebate-pt3", lastmod: "2026-12-16", slash: true },
  { slug: "ready-reckoner-rate-pune-2026-27", lastmod: "2026-12-23" },
  { slug: "ready-to-move-vs-under-construction-flat-pune", lastmod: "2026-12-15" },
  { slug: "security-deposit-for-rent-in-pune", lastmod: "2026-12-08" },
  { slug: "society-maintenance-charges-pune", lastmod: "2026-12-28" },
  { slug: "society-transfer-charges-pune", lastmod: "2026-12-09" },
  { slug: "tenant-police-verification-pune", lastmod: "2026-12-10" }
];

module.exports = async function handler(req, res) {
  const site = (process.env.SITE_URL || "https://www.indoyard.com")
    .replace(/\/+$/, "");

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const urls = [
    { loc: `${site}/`, priority: "1.0" },

    ...AREA_SLUGS.map(a => ({
      loc: `${site}/properties-in-${a}`,
      priority: "0.9"
    })),

    { loc: `${site}/blog`, priority: "0.8" },
    { loc: `${site}/about`, priority: "0.5" },
    { loc: `${site}/contact`, priority: "0.5" },

    ...BLOG_ARTICLES.map(a => ({
      loc: `${site}/blog/${a.slug}${a.slash ? "/" : ""}`,
      lastmod: a.lastmod,
      priority: "0.7"
    }))
  ];

  try {
    if (base && key) {
      const u = new URL("/rest/v1/properties", base);

      u.searchParams.set("select", "slug,approved_at,deal_ends");
      u.searchParams.set("status", "eq.approved");
      u.searchParams.set("slug", "not.is.null");
      u.searchParams.set("limit", "1000");

      const r = await fetch(u, {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`
        }
      });

      if (r.ok) {
        const today = new Date().toISOString().slice(0, 10);
        const properties = await r.json();

        properties
          .filter(p =>
            p.slug &&
            (!p.deal_ends || String(p.deal_ends).slice(0, 10) >= today)
          )
          .forEach(p => urls.push({
            loc: `${site}/property/${encodeURIComponent(p.slug)}`,
            lastmod: p.approved_at
              ? String(p.approved_at).slice(0, 10)
              : null,
            priority: "0.7"
          }));
      } else {
        console.error("Sitemap property fetch failed:", r.status);
      }
    }
  } catch (e) {
    console.error("Sitemap error:", e);
  }

  // Remove duplicate URLs.
  const uniqueUrls = [
    ...new Map(urls.map(item => [item.loc, item])).values()
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${uniqueUrls.map(x => `  <url>
    <loc>${esc(x.loc)}</loc>${x.lastmod ? `
    <lastmod>${esc(x.lastmod)}</lastmod>` : ""}
    <priority>${x.priority}</priority>
  </url>`).join("\n")}
</urlset>`;

  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=3600");

  return res.status(200).send(xml);
};
