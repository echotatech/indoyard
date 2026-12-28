const { readFileSync } = require("node:fs");
const path = require("node:path");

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

function setPropertyMeta(html, property, content) {
  const tag = `<meta property="${property}" content="${escapeHtml(content)}">`;
  const pattern = new RegExp(
    `<meta\\b(?=[^>]*\\bproperty=["']${property}["'])[^>]*>`,
    "i"
  );

  return pattern.test(html)
    ? html.replace(pattern, tag)
    : html.replace(/<\/head>/i, `  ${tag}\n</head>`);
}

function removeSample(value) {
  return String(value ?? "")
    .replace(/\bsample\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function replaceElementContent(html, id, content) {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  const pattern = new RegExp(
    `(<([a-z][a-z0-9:-]*)\\b(?=[^>]*\\bid=["']${escapedId}["'])[^>]*>)[\\s\\S]*?(</\\2>)`,
    "i"
  );

  return html.replace(
    pattern,
    (match, openingTag, tagName, closingTag) =>
      `${openingTag}${content}${closingTag}`
  );
}

function formatPropertyPrice(value) {
  const amount = Number(value);

  if (!Number.isFinite(amount) || amount <= 0) {
    return "Price on request";
  }

  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}


// Old URLs redirect to these new rental URLs.
const REDIRECTS = {
  "2-bhk-1250-sq-ft-flat-apartment-for-rent-in-kanchan-gauri-kothrud-for-sale-in-ko-c7d294":
    "2-bhk-flat-for-rent-kanchan-gauri-kothrud",

  "2600-sq-ft-hotel-restaurant-for-rent-in-viman-nagar-pune-for-sale-in-viman-nagar-4fdaad":
    "hotel-restaurant-for-rent-viman-nagar-pune"
};

// SEO details for the two migrated properties.
const SEO_OVERRIDES = {
  "2-bhk-flat-for-rent-kanchan-gauri-kothrud": {
    heading: "2 BHK Flat for Rent in Kanchan Gauri, Kothrud",
    title: "2 BHK Flat for Rent in Kanchan Gauri, Kothrud | Indoyards",
    description:
      "Explore this Kothrud 2 BHK rental in Kanchan Gauri. View verified carpet area, monthly rent and availability."
  },

  "hotel-restaurant-for-rent-viman-nagar-pune": {
    heading: "Hotel and Restaurant for Rent in Viman Nagar, Pune",
    title: "Hotel and Restaurant for Rent in Viman Nagar, Pune | Indoyards",
    description:
      "Explore a hotel and restaurant space for rent in Viman Nagar, Pune. View verified carpet area, monthly rent and availability."
  }
};

module.exports = async function handler(req, res) {
  const slug = String(req.query.slug || "");

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return res.status(400).send("Invalid property URL");
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const siteUrl = (
    process.env.SITE_URL || "https://www.indoyard.com"
  ).replace(/\/+$/, "");

  if (!supabaseUrl || !anonKey) {
    return res.status(500).send("Server configuration is incomplete");
  }

  try {
    async function getProperty(propertySlug) {
      const apiUrl = new URL("/rest/v1/properties", supabaseUrl);
      apiUrl.searchParams.set("select", "*");
      apiUrl.searchParams.set("slug", `eq.${propertySlug}`);
      apiUrl.searchParams.set("status", "eq.approved");
      apiUrl.searchParams.set("limit", "1");

      const response = await fetch(apiUrl, {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`
        }
      });

      if (!response.ok) {
        throw new Error("Could not retrieve property");
      }

      const properties = await response.json();
      return properties[0] || null;
    }

    // Redirect only when the new approved property record exists.
    // Until then, the old URL continues serving its existing record.
    const newSlug = REDIRECTS[slug];

    if (newSlug) {
      const newProperty = await getProperty(newSlug);

      if (newProperty) {
        return res.redirect(
          308,
          `${siteUrl}/property/${newSlug}`
        );
      }
    }

    const property = await getProperty(slug);

    if (!property) {
      return res.status(404).send("Property not found");
    }

    if (
      property.deal_ends &&
      new Date(`${String(property.deal_ends).slice(0, 10)}T23:59:59`)
        < new Date()
    ) {
      return res.status(404).send("Property is no longer available");
    }

    const seoOverride = SEO_OVERRIDES[slug];

    const propertyName = removeSample(
      property.title || property.property_name || "Property"
    );

    const propertyHeading = seoOverride
      ? seoOverride.heading
      : removeSample(
          `${propertyName} in ${property.locality || "Pune"}, Pune`
        );

    const fallbackTitle = `${propertyHeading} | Indoyards`;

    const title = seoOverride
      ? seoOverride.title
      : removeSample(property.seo_title || fallbackTitle);

    const description = seoOverride
      ? seoOverride.description
      : removeSample(
          property.seo_description ||
          `${propertyHeading}. View pricing, amenities and property details on Indoyards.`
        ).slice(0, 170);

    const canonical = `${siteUrl}/property/${slug}`;

    const htmlPath = path.join(process.cwd(), "index.html");
    let html = readFileSync(htmlPath, "utf8");

    html = html.replace(
      /<title>[\s\S]*?<\/title>/i,
      `<title>${escapeHtml(title)}</title>`
    );

    html = setMeta(html, "description", description);

    // Open Graph tags
    html = setPropertyMeta(html, "og:title", title);
    html = setPropertyMeta(html, "og:description", description);
    html = setPropertyMeta(html, "og:url", canonical);
    html = setPropertyMeta(html, "og:type", "website");

    // Twitter tags
    html = setMeta(html, "twitter:card", "summary_large_image");
    html = setMeta(html, "twitter:title", title);
    html = setMeta(html, "twitter:description", description);
    html = setMeta(html, "twitter:url", canonical);

    // Remove meta keywords from property pages
    html = html.replace(
      /<meta\b(?=[^>]*\bname=["']keywords["'])[^>]*>\s*/gi,
      ""
    );

    // Set property-specific H1
    html = html.replace(
      /(<h1\b[^>]*>)[\s\S]*?(<\/h1>)/i,
      (match, openingTag, closingTag) =>
        `${openingTag}${escapeHtml(propertyHeading)}${closingTag}`
    );
    
// Add property information directly to the initial HTML.
// This makes the details readable even before JavaScript loads.
const locality = removeSample(property.locality || "");
const localitySlug = locality
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");

const supportedLocalities = new Set([
  "aundh", "balewadi", "baner", "bavdhan", "hadapsar",
  "hinjewadi", "kalyani-nagar", "kharadi", "kondhwa",
  "koregaon-park", "kothrud", "pimple-saudagar",
  "pimpri-chinchwad", "ravet", "shivajinagar", "undri",
  "viman-nagar", "wagholi", "wakad", "yerawada"
]);

const dealPrice = formatPropertyPrice(property.deal_price);
const normalPrice = formatPropertyPrice(property.normal_price);
const priceLabel =
  property.deal === "lease" ? `${dealPrice} / month` : dealPrice;

const carpetArea = Number(property.carpet_sqft);
const areaHtml =
  Number.isFinite(carpetArea) && carpetArea > 0
    ? `<p><strong>Carpet area:</strong> ${carpetArea.toLocaleString("en-IN")} sq ft</p>`
    : "";

const description = String(property.description || "").trim();
const descriptionHtml = description
  ? escapeHtml(description).replace(/\r?\n/g, "<br>")
  : "Contact us to learn more about this property.";

const propertyNameHtml = escapeHtml(propertyName);
const localityHtml = escapeHtml(locality);

const localityLink = supportedLocalities.has(localitySlug)
  ? `<p><a href="/properties-in-${escapeHtml(localitySlug)}">View more properties in ${localityHtml}, Pune</a></p>`
  : "";

const serverPropertyContent = `
  <div class="server-property-content">
    <h2>${propertyNameHtml}</h2>
    <p><strong>Location:</strong> ${localityHtml}, Pune</p>
    <p><strong>Price:</strong> ${escapeHtml(priceLabel)}</p>
    ${areaHtml}
    <p><strong>Regular price:</strong> ${escapeHtml(normalPrice)}</p>
    <h3>About this property</h3>
    <p>${descriptionHtml}</p>
    ${localityLink}
  </div>
`;

html = replaceElementContent(html, "detail", serverPropertyContent);


    // Set self-referencing canonical URL
    const canonicalTag =
      `<link rel="canonical" href="${escapeHtml(canonical)}">`;

    if (/<link\s+rel=["']canonical["'][^>]*>/i.test(html)) {
      html = html.replace(
        /<link\s+rel=["']canonical["'][^>]*>/i,
        canonicalTag
      );
    } else {
      html = html.replace(
        /<\/head>/i,
        `  ${canonicalTag}\n</head>`
      );
    }

    // Let the existing frontend display this property.
    const routeScript =
      `<script>window.__PROPERTY_ROUTE_SLUG__ = ${JSON.stringify(slug)};</script>`;

    html = html.replace("</head>", `${routeScript}\n</head>`);

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=60");

    return res.status(200).send(html);

  } catch (error) {
    console.error("Property route error:", error);
    return res.status(500).send("Unable to load property");
  }
};
