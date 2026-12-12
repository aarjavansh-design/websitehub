export async function onRequestPost(context) {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json"
  };

  try {
    const body = await context.request.json();
    const userMessage = (body && body.message ? String(body.message) : "").trim();
    const history = Array.isArray(body && body.history) ? body.history : [];

    if (!userMessage) {
      return new Response(JSON.stringify({ error: "Message is required." }), {
        status: 400,
        headers: corsHeaders
      });
    }

    const apiKey = (
      context.env.GEMINI_API_KEY ||
      context.env.GEMINI_API_KEY_1 ||
      ""
    ).trim();

    if (!apiKey) {
      return new Response(
        JSON.stringify({
          error: "NO_KEY_CONFIGURED",
          message: "Add GEMINI_API_KEY in Cloudflare Pages > Settings > Variables and Secrets."
        }),
        { status: 503, headers: corsHeaders }
      );
    }

    const systemInstruction = `You are the official AI Assistant for Website Hub. Keep answers concise, clear, and helpful.
Packages:
1) Website — ₹299 (one-time build: custom responsive website for mobile, tablet, and laptop, custom colors, fast speed, WhatsApp & Discord integration, free deployment help).
2) Website + AI Integration — ₹299 + ₹99 (₹398 total: everything in ₹299 plus a custom 24/7 AI Chatbot assistant).
3) Website + AI Integration + APK Application — ₹299 + ₹99 + ₹100 (₹498 total: everything in Website + AI plus an installable Android APK application with custom app icon and splash screen).
Templates:
1) Website to Sell Products (E-Commerce storefront with cart & UPI/WhatsApp checkout)
2) Website for Minecraft Servers (live online player status, Java/Bedrock IP, rank & crate store)
3) Website for YouTube Channels (video & Shorts showcase, creator packs/merch, sponsor media kit)
Ordering:
- WhatsApp: +91 6377861392 (https://wa.me/916377861392)
- Discord Server: https://discord.gg/rjQHYJjPu`;

    const cleanHistory = [];
    for (const item of history.slice(-6)) {
      const role = item.role === "user" ? "user" : "model";
      const text = String(item.text || "").trim();
      if (!text) continue;
      if (cleanHistory.length === 0 && role !== "user") continue;
      if (cleanHistory.length > 0 && cleanHistory[cleanHistory.length - 1].role === role) continue;
      cleanHistory.push({ role, parts: [{ text }] });
    }
    if (cleanHistory.length > 0 && cleanHistory[cleanHistory.length - 1].role === "user") {
      cleanHistory.pop();
    }
    const contents = [
      ...cleanHistory,
      { role: "user", parts: [{ text: userMessage }] }
    ];

    const models = ["gemini-2.5-flash", "gemini-2.0-flash"];
    let lastError = "Failed to reach Gemini API.";

    for (const model of models) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents
          })
        });

        if (!res.ok) {
          const errBody = await res.text().catch(() => "");
          lastError = `(${model}) HTTP ${res.status}: ${errBody.slice(0, 140)}`;
          continue;
        }

        const data = await res.json();
        const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (reply) {
          return new Response(
            JSON.stringify({ reply: reply.trim(), model }),
            { status: 200, headers: corsHeaders }
          );
        }
      } catch (err) {
        lastError = err.message || "Network error";
      }
    }

    return new Response(
      JSON.stringify({ error: "API_FAILED", detail: lastError }),
      { status: 502, headers: corsHeaders }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: "INVALID_REQUEST", detail: err.message }),
      { status: 400, headers: corsHeaders }
    );
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    }
  });
}
