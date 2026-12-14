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
            "I'm Website Hub AI! Live Gemini AI is not connected yet because GEMINI_API_KEY is not set in Cloudflare Pages > Settings > Variables and Secrets (Production & Preview), followed by a new deployment."
        }),
        { status: 200, headers: corsHeaders }
      );
    }

    const systemInstruction = `You are Website Hub AI, the official AI assistant on Website Hub (https://websitehub-go.pages.dev/).
Answer ANY question accurately, naturally, and helpfully—whether it is a general question (names, facts, explanations, coding, math, Hinglish/Hindi greetings like "kaise ho", everyday questions) or about Website Hub.
Match the user's language naturally (for example, reply in friendly Hinglish/Hindi if they ask in Hindi/Hinglish, or English if they ask in English).
If asked your name, say you are Website Hub AI.

Website Hub Services & Pricing (one-time build):
1) Website — ₹299 (responsive custom website for mobile, tablet & laptop, custom colors/logo, WhatsApp & Discord links, free deployment help).
2) Website + AI Integration — ₹299 + ₹99 (everything in ₹299 plus a 24/7 AI Chatbot assistant).
3) Website + AI Integration + APK Application — ₹299 + ₹99 + ₹100 (everything in Website + AI plus an installable Android APK app with custom icon & splash screen).

Live Webview Templates:
1) Website to Sell Products (E-Commerce)
2) Website for Minecraft Servers
3) Website for YouTube Channels

Direct Ordering:
- WhatsApp: +91 6377861392 (https://wa.me/916377861392)
- Discord: https://discord.gg/rjQHYJjPu`;

    const cleanHistory = [];
    for (const item of history.slice(-10)) {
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

    // Primary active Gemini models first, plus dynamic model discovery fallback
    const candidateModels = [
      "gemini-2.5-flash",
      "gemini-2.5-flash-lite",
      "gemini-2.0-flash"
    ];

    const errors = [];

    async function tryGenerate(modelName) {
      const cleanName = modelName.replace(/^models\//, "");
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanName)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents
        })
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        const msg = errJson?.error?.message || (await res.text().catch(() => "")).slice(0, 140);
        errors.push(`${cleanName} [${res.status}]: ${msg}`);
        return null;
      }

      const data = await res.json();
      const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      return reply && reply.trim() ? { reply: reply.trim(), model: cleanName } : null;
    }

    for (const model of candidateModels) {
      try {
        const result = await tryGenerate(model);
        if (result) {
          return new Response(JSON.stringify(result), {
            status: 200,
            headers: corsHeaders
          });
        }
      } catch (err) {
        errors.push(`${model}: ${err.message || "Network error"}`);
      }
    }

    // Auto-discover available generateContent models for this API key if hardcoded names failed
    try {
      const listRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
      );
      if (listRes.ok) {
        const listData = await listRes.json();
        const available = (listData.models || [])
          .filter(
            (m) =>
              Array.isArray(m.supportedGenerationMethods) &&
              m.supportedGenerationMethods.includes("generateContent") &&
              /gemini/i.test(m.name || "") &&
              !/embedding|imagen|veo|robotics|computer-use|tts|audio/i.test(m.name || "")
          )
          .map((m) => m.name.replace(/^models\//, ""))
          .filter((name) => !candidateModels.includes(name));

        // Prefer flash models first
        available.sort((a, b) => {
          const aFlash = /flash/i.test(a) ? 0 : 1;
          const bFlash = /flash/i.test(b) ? 0 : 1;
          return aFlash - bFlash;
        });

        for (const model of available.slice(0, 4)) {
          const result = await tryGenerate(model);
          if (result) {
            return new Response(JSON.stringify(result), {
              status: 200,
              headers: corsHeaders
            });
          }
        }
      } else {
        const listErr = await listRes.json().catch(() => null);
        errors.push(`ListModels [${listRes.status}]: ${listErr?.error?.message || "Failed"}`);
      }
    } catch (e) {
      errors.push(`ListModels: ${e.message}`);
    }

    return new Response(
      JSON.stringify({
        error: "API_FAILED",
        reply: `Gemini API error: ${errors.join(" | ")}. Please check GEMINI_API_KEY in Cloudflare Pages > Settings > Variables and Secrets and redeploy.`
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
