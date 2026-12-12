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
          reply:
            "I'm Website Hub AI! Live Gemini AI is not connected yet because GEMINI_API_KEY is not set in Cloudflare Pages > Settings > Variables and Secrets. In the meantime, ask me about Website Hub packages (₹299, ₹299 + ₹99, ₹299 + ₹99 + ₹100), templates, or ordering via WhatsApp (+91 6377861392) and Discord (discord.gg/rjQHYJjPu)."
        }),
        { status: 200, headers: corsHeaders }
      );
    }

    const systemInstruction = `You are Website Hub AI, the helpful AI assistant on the Website Hub website (https://websitehub-go.pages.dev/).
Answer ANY question accurately and helpfully—whether it is about Website Hub or a general question (like names, definitions, tech, coding, or everyday questions).
When asked about your name, say you are Website Hub AI, the AI assistant for Website Hub.

Website Hub Business Info:
- Packages (one-time build):
  1) Website — ₹299 (responsive custom website for mobile, tablet & laptop, custom colors/logo, WhatsApp & Discord links, free deployment help).
  2) Website + AI Integration — ₹299 + ₹99 (everything in ₹299 plus a 24/7 AI Chatbot assistant).
  3) Website + AI Integration + APK Application — ₹299 + ₹99 + ₹100 (everything in Website + AI plus an installable Android APK app with custom icon & splash screen).
- Live Webview Templates:
  1) Website to Sell Products (E-Commerce)
  2) Website for Minecraft Servers
  3) Website for YouTube Channels
- Ordering:
  - WhatsApp: +91 6377861392 (https://wa.me/916377861392)
  - Discord: https://discord.gg/rjQHYJjPu`;

    const cleanHistory = [];
    for (const item of history.slice(-8)) {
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

    const models = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"];
    let lastError = "Unable to reach Gemini API.";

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
          const errText = await res.text().catch(() => "");
          lastError = `(${model} HTTP ${res.status}): ${errText.slice(0, 120)}`;
          continue;
        }

        const data = await res.json();
        const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (reply && reply.trim()) {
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
      JSON.stringify({
        error: "API_FAILED",
        reply: `Live Gemini request had an issue (${lastError}). Please check that GEMINI_API_KEY in Cloudflare Pages > Settings > Variables and Secrets is a valid Google AI Studio key.`
      }),
      { status: 200, headers: corsHeaders }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: "INVALID_REQUEST",
        reply: `Request error: ${err.message}`
      }),
      { status: 200, headers: corsHeaders }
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
