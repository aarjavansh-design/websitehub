export async function onRequestPost(context) {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json"
  };

  function cleanOutputText(text) {
    return String(text || "")
      .replace(/\*+/g, "")
      .replace(/#+\s*/g, "")
      .replace(/`+/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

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

    const rawKey =
      context.env.GEMINI_API_KEY ||
      context.env.GEMINI_API_KEY_1 ||
      context.env.GOOGLE_API_KEY ||
      "";
    const apiKey = String(rawKey).trim();

    if (!apiKey) {
      return new Response(
        JSON.stringify({
          error: "NO_KEY_CONFIGURED",
          reply: "GEMINI_API_KEY is not set in Cloudflare Pages > Settings > Variables and Secrets."
        }),
        { status: 200, headers: corsHeaders }
      );
    }

    const systemInstruction = `You are Website Hub AI, the official AI assistant on Website Hub (websitehub-go.pages.dev).
Give fast, concise, clear, and helpful answers. Match the user's language (Hinglish/Hindi or English).
Important formatting rule: Never use asterisks or hashtags or backticks in your replies. Use plain text, clean line breaks, or simple dashes (-) instead.

Website Hub Services & Pricing (one-time build):
1) Website - ₹299 (responsive custom website for mobile, tablet & laptop, custom colors/logo, WhatsApp & Discord links, free deployment help).
2) Website + AI Integration - ₹299 + ₹99 (everything in ₹299 plus a 24/7 AI Chatbot assistant).
3) Website + AI Integration + APK Application - ₹299 + ₹99 + ₹100 (everything in Website + AI plus an installable Android APK app with custom icon & splash screen).

Templates: Product Store, Minecraft Server, YouTube Channel.
Order via WhatsApp: +91 6377861392 or Discord: discord.gg/rjQHYJjPu`;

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

    const fastModels = ["gemini-2.5-flash-lite", "gemini-2.5-flash"];
    const errors = [];

    for (const modelName of fastModels) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            generationConfig: {
              temperature: 0.4,
              maxOutputTokens: 450
            },
            contents
          })
        });
        clearTimeout(timer);

        if (!res.ok) {
          const errJson = await res.json().catch(() => null);
          const msg = errJson?.error?.message || `HTTP ${res.status}`;
          errors.push(`${modelName} [${res.status}]: ${msg}`);
          if (res.status === 401 || res.status === 403) break;
          continue;
        }

        const data = await res.json();
        const rawReply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        const reply = cleanOutputText(rawReply);
        if (reply) {
          return new Response(
            JSON.stringify({ reply, model: modelName }),
            { status: 200, headers: corsHeaders }
          );
        }
      } catch (err) {
        clearTimeout(timer);
        errors.push(`${modelName}: ${err.name === "AbortError" ? "Timed out" : err.message}`);
      }
    }

    return new Response(
      JSON.stringify({
        error: "API_SLOW_OR_FAILED",
        reply: cleanOutputText(`Response delayed or error: ${errors.join(" | ")}. Please try again.`)
      }),
      { status: 200, headers: corsHeaders }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: "INVALID_REQUEST",
        reply: cleanOutputText(`Request error: ${err.message}`)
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
