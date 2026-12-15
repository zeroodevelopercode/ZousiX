import "dotenv/config";
import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";

const app = express();
const port = Number(process.env.PORT || 3001);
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
    const { baseUrl, model, key } = getProviderSettings({ body: { model: req.body?.model } });
    const message = String(req.body?.message || "").trim();
    if (!message) return res.status(400).json({ error: "Pesan tidak boleh kosong." });
    if (message.length > 20_000) return res.status(413).json({ error: "Pesan terlalu panjang." });
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: [{ role: "user", content: message }], stream: false })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return res.status(response.status).json({ error: data.error?.message || data.message || `Provider returned HTTP ${response.status}` });
    const reply = data.choices?.[0]?.message?.content;
    if (typeof reply !== "string") return res.status(502).json({ error: "Format respons provider tidak dikenali." });
    res.json({ reply, model });
  } catch (error) { res.status(400).json({ error: error.message }); }
});

app.listen(port, "0.0.0.0", () => console.log(`ZousiX API listening on ${port}`));
