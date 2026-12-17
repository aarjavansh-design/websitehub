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

  function extractTextFromInteractionsData(data) {
    if (!data) return "";
    if (typeof data.output_text === "string" && data.output_text.trim()) {
      return data.output_text.trim();
    }
    const collected = [];
    if (Array.isArray(data.steps)) {
      for (const step of data.steps) {
        if (!step) continue;
        if (step.type === "model_output" || step.type === "output" || step.type === "text") {
          if (typeof step.text === "string") collected.push(step.text);
          if (Array.isArray(step.content)) {
            for (const c of step.content) {
              if (c && typeof c.text === "string") collected.push(c.text);
            }
          }
        } else if (typeof step.text === "string" && step.type !== "thought" && step.type !== "user_input") {
          collected.push(step.text);
        }
      }
    }
    if (Array.isArray(data.outputs)) {
      for (const out of data.outputs) {
        if (!out) continue;
        if (typeof out.text === "string") collected.push(out.text);
        if (out.content && typeof out.content.text === "string") collected.push(out.content.text);
      }
    }
    return collected.join("\n").trim();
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

    const recentTurns = history.slice(-6).filter(item => item && String(item.text || "").trim());
    const formattedInput = recentTurns.length
      ? `${recentTurns.map(t => `${t.role === "user" ? "User" : "Assistant"}: ${String(t.text).trim()}`).join("\n")}\nUser: ${userMessage}`
      : userMessage;

    const modelsToTry = ["gemini-3.5-flash-lite", "gemini-3.6-flash"];
    const errors = [];

    for (const modelName of modelsToTry) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6500);
      try {
        const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: modelName,
            system_instruction: systemInstruction,
            input: formattedInput,
            store: false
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
        const extracted = extractTextFromInteractionsData(data);
        const cleaned = cleanOutputText(extracted);
        if (cleaned) {
          return new Response(
            JSON.stringify({ reply: cleaned, model: modelName }),
            { status: 200, headers: corsHeaders }
          );
        }
        errors.push(`${modelName}: Empty response steps`);
      } catch (err) {
        clearTimeout(timer);
        errors.push(`${modelName}: ${err.name === "AbortError" ? "Timed out" : err.message}`);
      }
    }

    return new Response(
      JSON.stringify({
        error: "API_FAILED",
        reply: cleanOutputText(`Unable to complete AI request right now: ${errors.join(" | ")}`)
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
