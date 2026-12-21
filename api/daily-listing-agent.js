
const LOCALITIES = [
  "Aundh", "Balewadi", "Baner", "Bavdhan", "Hadapsar",
  "Hinjewadi", "Kalyani Nagar", "Kharadi", "Kondhwa",
  "Koregaon Park", "Kothrud", "Pimple Saudagar",
  "Pimpri Chinchwad", "Ravet", "Shivajinagar", "Undri",
  "Viman Nagar", "Wagholi", "Wakad", "Yerawada"
];

const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-6.3-astra";

function responseJson(res, status, data) {
  return res.status(status).json(data);
}

function extractJson(text) {
  const cleaned = String(text || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");

  if (start < 0 || end < start) {
    throw new Error("AI did not return valid JSON");
  }

  return JSON.parse(cleaned.slice(start, end + 1));
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    return responseJson(res, 405, { error: "Method not allowed" });
  }

  const secret = process.env.CRON_SECRET;
  const suppliedSecret = String(
    req.headers.authorization || ""
  ).replace(/^Bearer\s+/i, "") ||
    req.headers["x-cron-secret"];

  if (!secret || suppliedSecret !== secret) {
    return responseJson(res, 401, { error: "Unauthorized" });
  }

  const required = [
    "OPENAI_API_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "NEXT_PUBLIC_SUPABASE_URL",
    "RESEND_API_KEY"
  ];

  const missing = required.filter(key => !process.env[key]);

  if (missing.length) {
    return responseJson(res, 500, {
      error: "Missing environment variables",
      missing
    });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    .replace(/\/+$/, "");

  const headers = {
    apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
    "Content-Type": "application/json"
  };

  try {
    // Ask OpenAI to discover property listing pages.
    const prompt = `
Today is ${new Date().toISOString().slice(0, 10)}.

Research property listing pages in Pune, Maharashtra, India.

Search for individual property listings in these localities:
${LOCALITIES.join(", ")}.

Property types:
- Residential flats
- Commercial properties
- Plots and land
- Independent houses and villas

Search the public web for property pages, including Housing.com,
Magicbricks, 99acres, NoBroker and other relevant sources.

Return up to 20 genuine candidate listing pages.

IMPORTANT:
- Return actual individual listing URLs, not search pages or homepages.
- Do not invent URLs, properties, prices or availability.
- Do not claim a property is available unless the source supports it.
- Do not reproduce descriptions, photographs or contact details.
- These are discovery leads only, not authorised-to-publish listings.
- Use only the 20 localities supplied above.
- Include the original page URL.
- Keep titles short and use the page title where available.
- If locality or category is unclear, use an empty string.

Return JSON only in this format:
{
  "listings": [
    {
      "url": "https://example.com/individual-listing",
      "title": "Short listing page title",
      "locality": "Baner",
      "category": "residential",
      "source": "Housing.com"
    }
  ]
}

Allowed category values: residential, commercial, other.
`;

    const aiResponse = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
        },
        body: JSON.stringify({
          model: OPENAI_MODEL,
          tools: [{
            type: "web_search",
            search_context_size: "medium",
            user_location: {
              type: "approximate",
              country: "IN",
              city: "Pune",
              region: "Maharashtra",
              timezone: "Asia/Kolkata"
            }
          }],
          tool_choice: "required",
          max_tool_calls: 8,
          input: prompt,
          text: {
            format: { type: "json_object" }
          }
        })
      }
    );

    if (!aiResponse.ok) {
      const detail = await aiResponse.text();
      throw new Error(`OpenAI error: ${detail.slice(0, 1200)}`);
    }

    const aiData = await aiResponse.json();
    const message = (aiData.output || []).find(
  item => item.type === "message"
);

const outputText = (message?.content || [])
  .filter(item => item.type === "output_text")
  .map(item => item.text)
  .join("\n");

const result = extractJson(outputText);
    const listings = Array.isArray(result.listings)
      ? result.listings
      : [];

    // Validate candidates and prepare minimal discovery records.
    const allowedLocalities = new Set(
      LOCALITIES.map(x => x.toLowerCase())
    );

    const valid = [];
    const seen = new Set();

    for (const item of listings) {
      try {
        const url = new URL(String(item.url || "").trim());

        if (url.protocol !== "https:") continue;
        if (url.username || url.password) continue;

        const sourceUrl = url.toString();

        if (seen.has(sourceUrl)) continue;
        seen.add(sourceUrl);

        const locality = LOCALITIES.find(
          x => x.toLowerCase() ===
            String(item.locality || "").trim().toLowerCase()
        );

        const category = [
          "residential", "commercial", "other"
        ].includes(item.category)
          ? item.category
          : null;

        if (!locality || !category) continue;

        valid.push({
          source_url: sourceUrl,
          source_name: String(item.source || url.hostname).slice(0, 100),
          locality,
          category,
          title: String(item.title || "Property listing").slice(0, 200),
          status: "discovered"
        });
      } catch {
        // Ignore invalid URLs.
      }
    }

    // Save leads. Existing URLs are left unchanged.
    let saved = 0;

    if (valid.length) {
      const dbResponse = await fetch(
        `${supabaseUrl}/rest/v1/agent_property_leads?on_conflict=source_url`,
        {
          method: "POST",
          headers: {
            ...headers,
            Prefer: "resolution=ignore-duplicates,return=minimal"
          },
          body: JSON.stringify(valid)
        }
      );

      if (!dbResponse.ok) {
        throw new Error(
          `Supabase error: ${(await dbResponse.text()).slice(0, 1000)}`
        );
      }

      // This is the number submitted, not necessarily new inserts.
      saved = valid.length;
    }

    // Send the daily discovery report.
    const localitySummary = LOCALITIES
      .map(area => {
        const count = valid.filter(x => x.locality === area).length;
        return count ? `${area}: ${count}` : null;
      })
      .filter(Boolean);

    const emailBody = `
Indoyards Daily Property Discovery Report

Date: ${new Date().toLocaleString("en-IN", {
  timeZone: "Asia/Kolkata"
})}

New candidate records submitted: ${saved}
Target: 3 published properties
Published properties: 0

Localities found:
${localitySummary.join("\n") || "No matching localities found."}

Candidate listings:
${valid.map((x, i) =>
  `${i + 1}. ${x.title}
Locality: ${x.locality}
Category: ${x.category}
Source: ${x.source_name}
URL: ${x.source_url}`
).join("\n\n") || "No candidates found."}

IMPORTANT:
These are discovery leads only. They have not been verified
for current availability or republication permission.
They have NOT been published on Indoyards.

Indoyards Daily AI Agent
`;

    const from =
      process.env.AGENT_REPORT_FROM ||
      process.env.REQUIREMENT_FROM ||
      "Indoyards <onboarding@resend.dev>";

    const mailResponse = await fetch(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`
        },
        body: JSON.stringify({
          from,
          to: ["info@coderuncle.com"],
          subject: "Indoyards Daily Property Discovery Report",
          text: emailBody
        })
      }
    );

    if (!mailResponse.ok) {
      throw new Error(
        `Resend error: ${(await mailResponse.text()).slice(0, 1000)}`
      );
    }

    return responseJson(res, 200, {
      success: true,
      discovered: listings.length,
      validCandidates: valid.length,
      submittedToDatabase: saved,
      published: 0,
      reportSent: true
    });

  } catch (error) {
    console.error("Indoyards agent error:", error);

    return responseJson(res, 500, {
      success: false,
      error: error.message
    });
  }
};
