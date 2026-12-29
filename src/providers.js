const providers = {
  chatgpt: { label: "ChatGPT", role: "Координатор и аналитик", key: "OPENAI_API_KEY", base: "OPENAI_BASE_URL", model: "OPENAI_MODEL", defaultBase: "https://api.openai.com/v1", defaultModel: "gpt-4.1" },
  grok: { label: "Grok", role: "Независимый критик", key: "XAI_API_KEY", base: "XAI_BASE_URL", model: "XAI_MODEL", defaultBase: "https://api.x.ai/v1", defaultModel: "grok-3" },
  deepseek: { label: "DeepSeek", role: "Технический аналитик", key: "DEEPSEEK_API_KEY", base: "DEEPSEEK_BASE_URL", model: "DEEPSEEK_MODEL", defaultBase: "https://api.deepseek.com/v1", defaultModel: "deepseek-chat" }
};

export function providerStatus() {
  return Object.entries(providers).map(([id, p]) => ({ id, name: p.label, role: p.role, configured: Boolean(process.env[p.key]), model: process.env[p.model] || p.defaultModel }));
}

function describeError(data, fallback) {
  const err = data?.error;
  if (typeof err === "string" && err.trim()) return err;
  if (err && typeof err === "object") {
    const message = err.message || err.detail || err.code;
    if (message) return String(message);
  }
  if (typeof data?.message === "string" && data.message.trim()) return data.message;
  if (typeof data?.detail === "string" && data.detail.trim()) return data.detail;
  const serialized = JSON.stringify(data);
  return serialized && serialized !== "{}" ? serialized.slice(0, 1200) : fallback;
}

export async function askProvider(id, messages, temperature = 0.4) {
  const p = providers[id];
  if (!p) throw new Error("Unknown provider: " + id);
  const key = process.env[p.key];
  if (!key) throw new Error(p.label + ": не задан ключ " + p.key);
  const base = (process.env[p.base] || p.defaultBase).replace(/\/$/, "");
  const model = process.env[p.model] || p.defaultModel;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90000);
  try {
    const response = await fetch(base + "/chat/completions", { method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify({ model, messages, temperature, max_tokens: 1800 }), signal: controller.signal });
    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch { data = { detail: raw.slice(0, 1200) }; }
    if (!response.ok) throw new Error(p.label + ": HTTP " + response.status + " — " + describeError(data, response.statusText));
    const content = data?.choices?.[0]?.message?.content;
    const normalized = Array.isArray(content) ? content.map(part => typeof part === "string" ? part : part?.text || "").join("") : content;
    if (typeof normalized !== "string" || !normalized.trim()) throw new Error(p.label + ": пустой или неподдерживаемый ответ API");
    return { id, name: p.label, model, content: normalized.trim() };
  } finally { clearTimeout(controller); }
}

export async function askPollinations(token, messages, temperature = 0.6) {
  if (typeof token !== "string" || !token.startsWith("sk_")) {
    throw new Error("Pollinations: подключение не подтверждено.");
  }
  const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    const catalogResponse = await fetch("https://gen.pollinations.ai/text/models?free=true", {
      headers: { Authorization: "Bearer " + token }, signal: controller.signal
    });
    const catalogRaw = await catalogResponse.text();
    let catalog;
    try { catalog = JSON.parse(catalogRaw); } catch { catalog = null; }
    if (!catalogResponse.ok) throw new Error("Pollinations: каталог моделей HTTP " + catalogResponse.status);
    const entries = Array.isArray(catalog) ? catalog : Array.isArray(catalog?.data) ? catalog.data : Array.isArray(catalog?.models) ? catalog.models : [];
    const model = entries.map(x => typeof x === "string" ? x : x?.id || x?.name || x?.model).find(Boolean);
    if (!model) throw new Error("Pollinations: сейчас нет доступной бесплатной текстовой модели для этого аккаунта.");
    const response = await fetch("https://gen.pollinations.ai/v1/chat/completions", {
      method: "POST", headers,
      body: JSON.stringify({ model, messages, temperature, max_tokens: 1200 }),
      signal: controller.signal
    });
    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch { data = { detail: raw.slice(0, 1000) }; }
    if (!response.ok) {
      const detail = data?.error?.message || data?.error || data?.message || data?.detail || response.statusText;
      throw new Error("Pollinations: HTTP " + response.status + " — " + String(detail).slice(0, 500));
    }
    const content = data?.choices?.[0]?.message?.content;
    const normalized = Array.isArray(content) ? content.map(x => typeof x === "string" ? x : x?.text || "").join("") : content;
    if (typeof normalized !== "string" || !normalized.trim()) throw new Error("Pollinations: модель вернула пустой ответ.");
    return { id: "pollinations", name: "Подключённая модель", model, content: normalized.trim() };
  } finally { clearTimeout(timeout); }
}

