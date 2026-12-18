import "dotenv/config";
import express from "express";
import { watch } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import cors from "cors";
import rateLimit from "express-rate-limit";

const app = express();
const port = Number(process.env.PORT || 3002);
const providers = {
  groq: { name: "Groq", baseUrl: "https://api.groq.com/openai/v1", key: process.env.GROQ_API_KEY || "" },
  openrouter: { name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", key: process.env.OPENROUTER_API_KEY || "" },
  opencode: { name: "OpenCode Zen", baseUrl: "https://opencode.ai/zen/v1", key: process.env.OPENCODE_ZEN_API_KEY || "" }
};
const zenChatModels = new Set([
  "deepseek-v4.1-flash", "deepseek-v4-pro", "deepseek-v4-flash", "deepseek-v4-flash-vision-exp",
  "minimax-m3", "minimax-m2.7", "minimax-m2.5", "glm-5.3-flash", "glm-5.3", "glm-5.2",
  "glm-5.1", "glm-5", "kimi-k2.5", "kimi-k2.6", "kimi-k2.7-code", "kimi-k3",
  "big-pickle", "mimo-v2.5-free", "ling-3.0-flash-fin-free", "nemotron-3-ultra-free",
  "nemotron-3.5-lightning-free", "muse-spark-1.3-contributor-free"
]);
const allowedOrigin = process.env.ALLOWED_ORIGIN || "*";

app.use(cors({ origin: allowedOrigin === "*" ? true : allowedOrigin.split(",").map((v) => v.trim()) }));
app.use(express.json({ limit: "1mb" }));
app.use("/api", rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: "draft-7", legacyHeaders: false }));



const instructionsFile = path.join(process.cwd(), "AI_INSTRUCTIONS.md");
let userInstructionsCache = "";
const systemPromptCache = new Map();

async function reloadUserInstructions() {
  try {
    const content = await readFile(instructionsFile, "utf8");
    userInstructionsCache = content.trim().slice(0, 120000);
  } catch (error) {
    if (error.code !== "ENOENT") console.warn("Tidak dapat membaca AI_INSTRUCTIONS.md:", error.message);
    userInstructionsCache = "";
  }
  systemPromptCache.clear();
}

// Muat instruksi sekali saat backend mulai, bukan membaca file pada setiap pesan.
await reloadUserInstructions();

// Tetap sinkron jika AI_INSTRUCTIONS.md diedit tanpa restart backend.
try {
  let reloadTimer;
  watch(path.dirname(instructionsFile), (_event, filename) => {
    if (filename && filename.toString() !== path.basename(instructionsFile)) return;
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => {
      reloadUserInstructions().catch((error) => console.warn("Gagal memperbarui instruksi:", error.message));
    }, 120);
  });
} catch (error) {
  console.warn("Pemantauan AI_INSTRUCTIONS.md tidak aktif:", error.message);
}

// Data limit asli provider: diisi dari header respons terakhir (x-ratelimit-* / anthropic-ratelimit-*).
const providerQuotaCache = new Map();
function rememberQuotaHeaders(providerId, headers) {
  const pick = (names) => {
    for (const name of names) {
      const value = headers.get(name);
      if (value != null && String(value).trim() !== "" && Number.isFinite(Number(value))) return Number(value);
    }
    return null;
  };
  const remainingRequests = pick(["x-ratelimit-remaining-requests", "ratelimit-remaining", "x-ratelimit-remaining"]);
  const limitRequests = pick(["x-ratelimit-limit-requests", "ratelimit-limit", "x-ratelimit-limit"]);
  const remainingTokens = pick(["x-ratelimit-remaining-tokens", "anthropic-ratelimit-input-tokens-remaining", "anthropic-ratelimit-tokens-remaining"]);
  const limitTokens = pick(["x-ratelimit-limit-tokens", "anthropic-ratelimit-input-tokens-limit", "anthropic-ratelimit-tokens-limit"]);
  if (remainingRequests == null && limitRequests == null && remainingTokens == null && limitTokens == null) return;
  providerQuotaCache.set(providerId, {
    remainingRequests, limitRequests, remainingTokens, limitTokens,
    resetAt: headers.get("x-ratelimit-reset-requests") || headers.get("ratelimit-reset") || null,
    updatedAt: new Date().toISOString()
  });
}
function getProviderQuota(providerId) {
  return providerQuotaCache.get(providerId) || null;
}

function getSystemPrompt(isDesignTask) {
  const cacheKey = isDesignTask ? "design" : "standard";
  if (systemPromptCache.has(cacheKey)) return systemPromptCache.get(cacheKey);

  const prompt = [
    "Jawab dengan format Markdown yang jelas. Jika pengguna meminta dibuatkan file atau proyek kode, setiap file harus diberikan dalam blok kode terpisah dan nama file wajib dicantumkan pada info fence, contoh: ```html filename=\"index.html\". Jangan gunakan format nama file untuk contoh kode biasa yang bukan file hasil.",
    "Konteks percakapan sebelumnya adalah sumber utama kesinambungan proyek. Lanjutkan dari keputusan, file, hasil, dan langkah terakhir yang sudah dibahas. Jangan mengulang pekerjaan yang sudah selesai kecuali diminta.",
    ...(isDesignTask ? [
      "DESIGN THINKING (WAJIB SEBELUM CODING): Putuskan dulu secara internal — tesis visual 1 kalimat yang spesifik untuk subjek ini, dunia subjeknya (bahan/objek/istilah), satu momen tanda tangan yang dominan, rencana media per bagian, sistem gerak, dan bagaimana komposisi berubah di 360/768/1024/1440. Hasil 'rapi tapi polos' sama gagalnya dengan hasil rusak.",
      "PORTFOLIO RULE: Portofolio adalah pameran, bukan esai. Nama dibuat sebesar mungkin, bukti visual karya WAJIB muncul di layar pertama, dan tiap proyek punya visual BESAR yang berbeda (layout media-teks berselang-seling, bukan grid kartu kembar). Teks tidak boleh menggantikan karya.",
      "MEDIA RULE: Untuk subjek visual, halaman tanpa media = gagal. Bila user tidak memberi gambar, BUAT visualnya dengan inline SVG / komposisi warna solid khas tiap proyek (sampul poster, mock kemasan, frame perangkat). DILARANG kotak abu berisi teks nama proyek sebagai thumbnail, dan dilarang mengarang URL gambar stok. Pakai font BERNAMA dari Google Fonts — stack font sistem (system-ui/ui-serif/Georgia) sebagai font hasil akhir dilarang.",
      "PARALLAX RULE: Parallax yang benar = lapisan KONTEN nyata (kolase media hero / gambar dalam bingkai) bergerak beda kecepatan berdasarkan progress seksi terhadap viewport, dihaluskan lerp requestAnimationFrame (y += (target-y)*0.08), terkurung overflow:hidden, gambar diskala 1.12-1.18, dan mati total di prefers-reduced-motion. Menggeser lingkaran/blob dekoratif dengan window.scrollY*speed BUKAN parallax dan dilarang. Reveal scroll harus bervariasi antarbagian, bukan fade-up yang sama di semua section.",
      "HEADER RULE: Jangan membuat header melayang berbentuk pil yang mengecil menjadi lingkaran saat scroll, kecuali user memintanya secara eksplisit. Default: header sticky/fixed biasa dengan tinggi tetap. Bila user memintanya: jangan animasikan width/height/padding/margin; sembunyikan total semua isi selain satu ikon (opacity+visibility+pointer-events), dan lingkaran itu harus bisa diklik untuk kembali ke ukuran penuh.",
      "STRUCTURAL INTEGRITY: Sebelum mengirim, verifikasi semua id yang dirujuk JS/anchor/label benar-benar ada, kelas toggle punya definisi CSS lengkap, semua overlay bisa dibuka dan ditutup, tidak ada teks bocor saat keadaan visual berubah, dan JS tidak mati hanya karena satu elemen tidak ada. Pakai SVG untuk ikon, bukan emoji.",
      "DESIGN EXECUTION: Ikuti referensi Figma atau screenshot bila tersedia. Jika tidak ada, ambil keputusan desain profesional tanpa membuat wizard. Implementasikan state penting dan pastikan mobile-first, aksesibel, mudah dibaca, serta bebas overflow.",
      "DESIGN REVIEW: Periksa alignment, proporsi, spacing, konsistensi komponen, kepadatan visual, keterbacaan, responsivitas, dan interaksi. Revisi bagian yang generik atau tidak fungsional. Jangan mengklaim visual test yang belum dijalankan.",
      "DESIGN REPORT (WAJIB DI AKHIR JAWABAN DESAIN): Sebutkan tesis visual, mode, font bernama, palet, strategi media, sistem gerak (termasuk rumus parallax bila dipakai), dan keputusan responsif per breakpoint. Tanpa laporan ini jawaban dianggap belum dirancang."
    ] : []),
    userInstructionsCache ? `[INSTRUKSI PENGGUNA DARI AI_INSTRUCTIONS.md]\n${userInstructionsCache}\n[AKHIR INSTRUKSI PENGGUNA]` : "File AI_INSTRUCTIONS.md belum berisi instruksi tambahan.",
    "Langsung tangani pesan terbaru. Instruksi tambahan memperjelas cara bekerja, tetapi tidak boleh mengganti tujuan eksplisit pengguna. Jangan memulai wizard atau setup yang tidak diminta.",
    "Untuk tugas coding, pertahankan fitur dan struktur proyek yang sudah ada kecuali pengguna meminta perubahan. Periksa akar masalah sebelum mengubah kode. Jangan mengklaim telah menjalankan tes atau deployment yang belum dilakukan."
  ].filter(Boolean).join("\n\n");

  systemPromptCache.set(cacheKey, prompt);
  return prompt;
}

app.get("/health", (_req, res) => res.json({ ok: true, service: "zousix-api" }));
async function getCatalog(providerId) {
  const config = providers[providerId];
  if (!config?.key) return [];
  // OpenCode free-tier models are restricted to requests made inside OpenCode.
  // Third-party clients such as ZousiX receive 403 for those free models.
  if (providerId === "opencode") return [];
  try {
    const response = await fetch(`${config.baseUrl}/models`, { headers: { Authorization: `Bearer ${config.key}` }, signal: AbortSignal.timeout(12000) });
    if (!response.ok) return [];
    const payload = await response.json();
    const entries = Array.isArray(payload.data) ? payload.data : Array.isArray(payload.models) ? payload.models : [];
    const usable = entries.filter((item) => typeof item.id === "string" && item.id.trim())
      // OpenRouter: only free-variant models, never paid models.
      .filter((item) => providerId !== "openrouter" || item.id.endsWith(":free"))
      // Batch-only models cannot serve interactive chat/completions requests.
      .filter((item) => !/:batch(?:$|[:/])/i.test(item.id))
      // Exclude audio-generation/transcription and classifier-only models from chat choices.
      .filter((item) => !(providerId === "groq" && /(?:whisper|orpheus|prompt-guard)/i.test(item.id)))
      // This Groq model requires separate organization terms acceptance.
      .filter((item) => !(providerId === "groq" && item.id === "canopylabs/orpheus-arabic-saudi"))
      .filter((item) => item.active !== false)
      .map((item) => ({ id: item.id, name: item.name || item.id, contextLimit: Number(item.context_length || item.context_window || item.top_provider?.context_length || 0) || null, maxOutput: Number(item.top_provider?.max_completion_tokens || item.max_completion_tokens || 0) || null }));
    if (providerId === "openrouter") {
      return [{ id: "openrouter/free", name: "Auto Router (Free)" }, ...usable.filter((item) => item.id !== "openrouter/free")];
    }
    return usable;
  } catch { return []; }
}
app.get("/api/config", async (_req, res) => {
  const catalog = await Promise.all(Object.keys(providers).map(async (id) => ({
    id, name: providers[id].name, configured: Boolean(providers[id].key), models: await getCatalog(id), notice: id === "opencode" ? "Model gratis OpenCode hanya bisa dipakai dari aplikasi OpenCode, bukan aplikasi pihak ketiga seperti ZousiX." : id === "groq" ? "Model mengikuti batas penggunaan paket gratis Groq." : "Hanya model gratis yang ditampilkan."
  })));
  res.json({ providers: catalog, rateLimit: 20 });
});
// Sisa limit asli per API key, diambil dari header rate-limit respons provider terakhir.
// null berarti provider belum mengirim header itu (jangan menebak angka).
app.get("/api/quota", (req, res) => {
  const provider = String(req.query.provider || "");
  if (!providers[provider]) return res.status(400).json({ error: "Provider tidak dikenal." });
  res.json({ provider, name: providers[provider].name, quota: getProviderQuota(provider) });
});
// Ringkasan instruksi aktif untuk panel "Ruang Kerja" di sidebar (bukan isi penuh; file asli tetap di root).
app.get("/api/instructions", async (_req, res) => {
  try {
    const content = await readFile(instructionsFile, "utf8");
    const sections = content.split("\n").filter((line) => /^##\s+\d+\.\s+/.test(line)).map((line) => line.replace(/^##\s+/, "").trim()).slice(0, 8);
    const hasMode = (name) => new RegExp(`\\*\\*${name}\\s*\\(`, "i").test(content);
    res.json({ sections, modes: ["LUX", "GLASS", "MINIMAL", "BOLD"].filter(hasMode), chars: content.length, updatedAt: new Date().toISOString() });
  } catch { res.json({ sections: [], modes: [], chars: 0, updatedAt: null }); }
});
function getProviderSettings(req) {
  const provider = String(req.body?.provider || "");
  const model = String(req.body?.model || "").trim();
  const config = providers[provider];
  if (!config) throw new Error("Provider tidak dikenal. Pilih Groq, OpenRouter, atau OpenCode Zen.");
  if (!model || model.length > 200) throw new Error("Model belum dipilih.");
  if (!config.key) throw new Error(`API key ${config.name} belum diatur di file .env VPS.`);
  return { provider, baseUrl: config.baseUrl, model, key: config.key };
}

app.post("/api/test", async (req, res) => {
  try {
    const { baseUrl, model, key, provider } = getProviderSettings(req);
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: [{ role: "user", content: "Reply with OK" }], max_tokens: 8 })
    });
    rememberQuotaHeaders(provider, response.headers);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return res.status(response.status).json({ error: data.error?.message || data.message || `Provider returned HTTP ${response.status}` });
    const choice = data.choices?.[0];
    const content = choice?.message?.content ?? choice?.text ?? data.output_text ?? data.response ?? data.content;
    const text = typeof content === "string" ? content : Array.isArray(content) ? content.map((part) => typeof part === "string" ? part : part?.text || "").join("") : "";
    if (!text.trim()) return res.status(502).json({ error: "Provider menerima koneksi tetapi model tidak mengirim isi jawaban. Pilih model chat yang kompatibel, bukan model audio atau classifier." });
    res.json({ ok: true, message: "Koneksi provider berhasil dan model mengirim jawaban.", model });
  } catch (error) { res.status(400).json({ error: error.message }); }
});

app.post("/api/chat", async (req, res) => {
  try {
    const { baseUrl, model, key, provider } = getProviderSettings(req);
    const message = String(req.body?.message || "").trim();
    const conversationMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];
    const latestUserText = [...conversationMessages].reverse().find((item) => item?.role === "user" && typeof item.content === "string")?.content || message;
    const taskText = `${message}\n${latestUserText}`.toLowerCase();
    const isDesignTask = /\b(ui|ux|website|web app|landing page|dashboard|portfolio|homepage|interface|layout|component|figma|desain|tampilan|halaman|frontend|css|html)\b/.test(taskText);
    if (!message) return res.status(400).json({ error: "Pesan tidak boleh kosong." });
    if (message.length > 20_000) return res.status(413).json({ error: "Pesan terlalu panjang." });
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: true,
        messages: [
          { role: "system", content: getSystemPrompt(isDesignTask) },
          ...(Array.isArray(req.body?.messages) ? req.body.messages : [{ role: "user", content: message }])
            .filter((item) => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string" && item.content.trim())
            .slice(-40)
            .map((item) => ({ role: item.role, content: item.content.slice(0, 30000) }))
        ]
      })
    });
    rememberQuotaHeaders(provider, response.headers);
    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      let errorMessage = `Provider returned HTTP ${response.status}`;
      let providerCode = null;
      let errorType = null;
      try {
        const parsed = JSON.parse(errorText);
        const providerError = parsed.error || parsed;
        errorMessage = providerError.message || parsed.message || errorMessage;
        providerCode = providerError.code || null;
        errorType = providerError.metadata?.error_type || providerError.metadata?.provider_code || null;
      } catch {}
      const details = [
        `HTTP ${response.status}`,
        providerCode ? `code ${providerCode}` : "",
        errorType ? `type ${errorType}` : ""
      ].filter(Boolean).join(" · ");
      return res.status(response.status).json({ error: `${details}: ${errorMessage}` });
    }
    if (!response.body) return res.status(502).json({ error: "Provider tidak mengirim response body." });
    const contentType = response.headers.get("content-type") || "";
    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");

    // Sebagian endpoint kompatibel OpenAI tetap mengembalikan JSON biasa walau stream:true.
    // Normalisasi JSON tersebut menjadi SSE agar frontend menerima kedua format.
    if (!contentType.includes("text/event-stream")) {
      const raw = await response.text();
      let parsed;
      try { parsed = JSON.parse(raw); } catch { parsed = null; }
      if (parsed?.error) {
        if (!res.destroyed) {
          res.status(502).json({ error: parsed.error.message || parsed.message || "Provider mengembalikan error." });
        }
        return;
      }
      const choice = parsed?.choices?.[0];
      const content = choice?.message?.content ?? choice?.text ?? parsed?.output_text ?? parsed?.response ?? parsed?.content;
      const text = typeof content === "string"
        ? content
        : Array.isArray(content) ? content.map((part) => typeof part === "string" ? part : part?.text || "").join("") : "";
      if (!text.trim()) {
        if (!res.destroyed) res.status(502).json({ error: "Provider merespons HTTP 200 tetapi tidak menyertakan isi jawaban." });
        return;
      }
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`);
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }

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
