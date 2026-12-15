import "dotenv/config";
import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";

const app = express();
const port = Number(process.env.PORT || 3002);
const providerBaseUrl = (process.env.AI_BASE_URL || "https://bansos.gratis/v1").replace(/\/+$/, "");
const providerKey = process.env.AI_API_KEY || "";
const defaultModel = process.env.AI_MODEL || "claude-opus-5.5";
const allowedOrigin = process.env.ALLOWED_ORIGIN || "*";

app.use(cors({ origin: allowedOrigin === "*" ? true : allowedOrigin.split(",").map((v) => v.trim()) }));
app.use(express.json({ limit: "1mb" }));
app.use("/api", rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: "draft-7", legacyHeaders: false }));

const models = [
  "claude-fable-5.2", "claude-opus-5.5", "gpt-6.2-astra", "gpt-6.2-sol",
  "gemini-4-carbon", "deepseek-v4.1-flash-1017", "qwen4-max", "glm-5.4", "kimi-k3.1-pro", "minimax-m4"
];

app.get("/health", (_req, res) => res.json({ ok: true, service: "zousix-api" }));
app.get("/api/config", (_req, res) => res.json({ provider: "BANSOS.GRATIS", baseUrl: providerBaseUrl, model: defaultModel, models, rateLimit: 20 }));

function getProviderSettings(req) {
  const baseUrl = String(req.body?.baseUrl || providerBaseUrl).replace(/\/+$/, "");
  const model = String(req.body?.model || defaultModel);
  const key = String(req.body?.apiKey || providerKey);
  if (!/^https:\/\//i.test(baseUrl)) throw new Error("Base URL harus menggunakan HTTPS.");
  if (!models.includes(model)) throw new Error("Model tidak terdaftar.");
  if (!key) throw new Error("API key belum diatur. Masukkan key saat tes atau simpan AI_API_KEY di backend.");
  return { baseUrl, model, key };
}

app.post("/api/test", async (req, res) => {
  try {
    const { baseUrl, model, key } = getProviderSettings(req);
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: [{ role: "user", content: "Reply with OK" }], max_tokens: 8 })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return res.status(response.status).json({ error: data.error?.message || data.message || `Provider returned HTTP ${response.status}` });
    res.json({ ok: true, message: "Koneksi provider berhasil.", model });
  } catch (error) { res.status(400).json({ error: error.message }); }
});

app.post("/api/chat", async (req, res) => {
  try {
    const { baseUrl, model, key } = getProviderSettings({ body: { ...req.body, model: req.body?.model } });
    const message = String(req.body?.message || "").trim();
    const selectedSkills = Array.isArray(req.body?.skills) ? req.body.skills.filter((skill) => ["coding", "debugging", "writing", "analysis"].includes(skill)) : [];
    if (!message) return res.status(400).json({ error: "Pesan tidak boleh kosong." });
    if (message.length > 20_000) return res.status(413).json({ error: "Pesan terlalu panjang." });
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: true,
        messages: [
          { role: "system", content: [
            "Jawab dengan format Markdown yang jelas. Jika pengguna meminta dibuatkan file atau proyek kode, setiap file harus diberikan dalam blok kode terpisah dan nama file wajib dicantumkan pada info fence, contoh: ```html filename=\"index.html\". Jangan gunakan format nama file untuk contoh kode biasa yang bukan file hasil.",
            selectedSkills.includes("coding") ? "Skill Coding aktif: prioritaskan kode yang rapi, konsisten, dan siap diterapkan." : "",
            selectedSkills.includes("debugging") ? "Skill Debugging aktif: telusuri akar masalah, jelaskan penyebab, lalu berikan perbaikan yang terarah." : "",
            selectedSkills.includes("writing") ? "Skill Writing aktif: gunakan struktur tulisan yang jelas dan sesuaikan gaya dengan tujuan." : "",
            selectedSkills.includes("analysis") ? "Skill Analysis aktif: uraikan masalah secara logis dan periksa asumsi sebelum menyimpulkan." : ""
          ].filter(Boolean).join("\\n\\n") },
          { role: "user", content: message }
        ]
      })
    });
    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      let errorMessage = `Provider returned HTTP ${response.status}`;
      try { const parsed = JSON.parse(errorText); errorMessage = parsed.error?.message || parsed.message || errorMessage; } catch {}
      return res.status(response.status).json({ error: errorMessage });
    }
    if (!response.body) return res.status(502).json({ error: "Provider tidak menyediakan streaming." });
    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    const reader = response.body.getReader();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (res.destroyed) { await reader.cancel(); break; }
        res.write(Buffer.from(value));
      }
      if (!res.destroyed) res.end();
    } finally {
      reader.releaseLock();
    }
  } catch (error) {
    if (!res.headersSent) res.status(400).json({ error: error.message });
    else if (!res.destroyed) res.end();
  }
});

app.listen(port, "0.0.0.0", () => console.log(`ZousiX API listening on ${port}`));
