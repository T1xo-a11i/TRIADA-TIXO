const providers = {
  chatgpt: { label: "ChatGPT", role: "Координатор и аналитик", key: "OPENAI_API_KEY", base: "OPENAI_BASE_URL", model: "OPENAI_MODEL", defaultBase: "https://api.openai.com/v1", defaultModel: "gpt-4.1" },
  grok: { label: "Grok", role: "Независимый критик", key: "XAI_API_KEY", base: "XAI_BASE_URL", model: "XAI_MODEL", defaultBase: "https://api.x.ai/v1", defaultModel: "grok-3" },
  deepseek: { label: "DeepSeek", role: "Технический аналитик", key: "DEEPSEEK_API_KEY", base: "DEEPSEEK_BASE_URL", model: "DEEPSEEK_MODEL", defaultBase: "https://api.deepseek.com/v1", defaultModel: "deepseek-chat" }
};

export function providerStatus() {
  return Object.entries(providers).map(([id, p]) => ({ id, name: p.label, role: p.role, configured: Boolean(process.env[p.key]), model: process.env[p.model] || p.defaultModel }));
}

export async function askProvider(id, messages, temperature = 0.4) {
  const p = providers[id];
  if (!p) throw new Error("Unknown provider: " + id);
  const key = process.env[p.key];
  if (!key) throw new Error(p.label + ": не задан ключ " + p.key);
  const base = (process.env[p.base] || p.defaultBase).replace(/\\/$/, "");
  const model = process.env[p.model] || p.defaultModel;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90000);
  try {
    const response = await fetch(base + "/chat/completions", { method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify({ model, messages, temperature, max_tokens: 1800 }), signal: controller.signal });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(p.label + ": HTTP " + response.status + " — " + (data?.error?.message || data?.message || response.statusText));
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) throw new Error(p.label + ": пустой ответ");
    return { id, name: p.label, model, content: content.trim() };
  } finally { clearTimeout(timeout); }
}
