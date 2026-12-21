
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const {
      name = "",
      phone = "",
      title = "",
      page = "",
      website = ""
    } = req.body || {};

    // Honeypot: silently accept bot submissions without sending email.
    if (website) {
      return res.status(200).json({ success: true });
    }

    const cleanName = String(name).trim().slice(0, 80);
    const cleanPhone = String(phone).replace(/\D/g, "");
    const cleanTitle = String(title).trim().slice(0, 180);
    const cleanPage = String(page).trim().slice(0, 500);

    if (cleanName.length < 2) {
      return res.status(400).json({ error: "Enter your name." });
    }

    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      return res.status(400).json({ error: "Enter a valid 10-digit WhatsApp number." });
    }

    if (cleanTitle.length < 2) {
      return res.status(400).json({ error: "Invalid property title." });
    }

    let listingUrl;

    try {
      listingUrl = new URL(cleanPage);
    } catch {
      return res.status(400).json({ error: "Invalid listing URL." });
    }

    if (
      !["www.indoyard.com", "indoyard.com"].includes(listingUrl.hostname) ||
      !listingUrl.pathname.startsWith("/property/")
    ) {
      return res.status(400).json({ error: "Invalid listing page." });
    }

    const apiKey = process.env.RESEND_API_KEY;

    if (!apiKey) {
      console.error("RESEND_API_KEY is missing.");
      return res.status(500).json({ error: "Email service is not configured." });
    }

    const to = process.env.REQUIREMENT_TO || "mindzita247@gmail.com";
    const from = process.env.REQUIREMENT_FROM || "Indoyards <onboarding@resend.dev>";

    const safe = value =>
      value.replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[char]));

    const email = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `New Property Enquiry – ${cleanTitle}`,
        html: `
          <h2>New Property Listing Enquiry</h2>
          <p><strong>Name:</strong> ${safe(cleanName)}</p>
          <p><strong>WhatsApp Number:</strong> +91 ${safe(cleanPhone)}</p>
          <p><strong>Property Listing:</strong> ${safe(cleanTitle)}</p>
          <p><strong>Listing URL:</strong>
            <a href="${safe(listingUrl.href)}">${safe(listingUrl.href)}</a>
          </p>
          <hr>
          <p>Received through the Indoyards property enquiry popup.</p>
        `,
        text: [
          "New Property Listing Enquiry",
          "",
          `Name: ${cleanName}`,
          `WhatsApp Number: +91 ${cleanPhone}`,
          `Property Listing: ${cleanTitle}`,
          `Listing URL: ${listingUrl.href}`
        ].join("\n")
      })
    });

    if (!email.ok) {
      const detail = await email.text();
      console.error("Resend error:", detail);
      return res.status(502).json({ error: "Email could not be sent." });
    }

    return res.status(200).json({ success: true });

  } catch (error) {
    console.error("Listing enquiry error:", error);
    return res.status(500).json({ error: "Something went wrong." });
  }
}
