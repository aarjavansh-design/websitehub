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

    // Read your 2 Gemini API keys from Cloudflare Pages Environment Secrets
    const apiKeys = [
      context.env.GEMINI_API_KEY_1,
      context.env.GEMINI_API_KEY_2
    ].map((k) => (k || "").trim()).filter(Boolean);

    if (apiKeys.length === 0) {
      return new Response(
        JSON.stringify({
          error: "NO_KEYS_CONFIGURED",
          message: "Add GEMINI_API_KEY_1 and GEMINI_API_KEY_2 in Cloudflare Pages > Settings > Variables and Secrets."
        }),
        { status: 503, headers: corsHeaders }
      );
    }

    const systemInstruction = `You are the official AI Assistant for Website Hub. Keep answers concise, clear, and helpful.
Packages:
1) Website — ₹899 (one-time build: custom responsive website for mobile, tablet, and laptop, custom colors, fast speed, WhatsApp & Discord integration, free deployment help).
2) Website + AI Integration — ₹1,199 (one-time build: everything in ₹899 plus a custom 24/7 AI Chatbot assistant).
Templates:
1) Website to Sell Products (E-Commerce storefront with cart & UPI/WhatsApp checkout)
2) Website for Minecraft Servers (live online player status, Java/Bedrock IP, rank & crate store)
3) Website for YouTube Channels (video & Shorts showcase, creator packs/merch, sponsor media kit)
Ordering:
- WhatsApp: +91 6377861392 (https://wa.me/916377861392)
- Discord Server: https://discord.gg/rjQHYJjPu`;

    const contents = [
      ...history.slice(-6).map((item) => ({
        role: item.role === "user" ? "user" : "model",
        parts: [{ text: String(item.text || "") }]
      })),
      { role: "user", parts: [{ text: userMessage }] }
    ];

    let lastError = "Failed to reach Gemini API.";

    // Try Key #1 first, automatically failover to Key #2 if needed
    for (let i = 0; i < apiKeys.length; i++) {
      const key = apiKeys[i];
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`;
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents
          })
        });

        if (!res.ok) {
          lastError = `Key #${i + 1} HTTP ${res.status}`;
          continue;
        }

        const data = await res.json();
        const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (reply) {
          return new Response(
            JSON.stringify({ reply: reply.trim(), keyUsed: i + 1 }),
            { status: 200, headers: corsHeaders }
          );
        }
      } catch (err) {
        lastError = err.message || "Network error";
      }
    }

    return new Response(
      JSON.stringify({ error: "ALL_KEYS_FAILED", detail: lastError }),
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
