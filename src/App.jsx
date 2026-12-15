import { useEffect, useLayoutEffect, useRef, useState } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "";
const MODELS = [
  "claude-fable-5.2", "claude-opus-5.5", "gpt-6.2-astra", "gpt-6.2-sol",
  "gemini-4-carbon", "deepseek-v4.1-flash-1017", "qwen4-max", "glm-5.4", "kimi-k3.1-pro", "minimax-m4"
];

function MenuIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h11M4 17h16" /></svg>; }
function GhostIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19V10a7 7 0 0 1 14 0v9l-3-2-4 2-4-2-3 2Z" /><path d="M9 10h.01M15 10h.01" /></svg>; }
function UserIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.3" /><path d="M5.5 20a6.5 6.5 0 0 1 13 0" /></svg>; }
const CHAT_STORAGE_KEY = "zousix.conversations.v1";
const ACTIVE_CHAT_KEY = "zousix.activeConversation.v1";
function makeChatId() { return globalThis.crypto?.randomUUID?.() || ("chat-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8)); }
function makeChatTitle(value) { const title = String(value || "").trim().replace(/\s+/g, " "); return title.length > 48 ? title.slice(0, 47).trimEnd() + "…" : title; }
function ActivityDots() { return <span className="activity-dots" aria-label="Sedang mengetik"><i /><i /><i /></span>; }
function MessageContent({ content, onOpenFile }) {
  const parts = [];
  const pattern = new RegExp("\\x60{3}([^\\n]*)\\n([\\s\\S]*?)(?:\\x60{3}|$)", "g");
  let cursor = 0;
  let match;
  while ((match = pattern.exec(content)) !== null) {
    if (match.index > cursor) parts.push({ type: "text", value: content.slice(cursor, match.index) });
    const info = match[1].trim();
    const code = match[2].replace(/\n$/, "");
    const byAttribute = info.match(new RegExp("(?:filename|file)\\s*=\\s*[\"']?([^\"'\\s]+)", "i"));
    const byExtension = info.match(new RegExp("\\b([\\w.-]+\\.(?:html?|css|js|jsx|ts|tsx|json|py|md|svg))\\b", "i"));
    const filename = (byAttribute || byExtension)?.[1] || "";
    if (filename) parts.push({ type: "file", filename, code, language: info.split(/\s+/)[0] || "text" });
    else parts.push({ type: "code", code, language: info.split(/\s+/)[0] || "text" });
    cursor = pattern.lastIndex;
  }
  if (cursor < content.length) parts.push({ type: "text", value: content.slice(cursor) });
  return <div className="message-content">{parts.map((part, index) => {
    if (part.type === "file") return <button className="generated-file-card" key={index} type="button" onClick={() => onOpenFile({ filename: part.filename, code: part.code, language: part.language })}><span className="generated-file-icon">{"</>"}</span><span className="generated-file-meta"><strong>{part.filename}</strong><small>{part.language.toUpperCase()} · Buka file</small></span><span className="generated-file-arrow">↗</span></button>;
    if (part.type === "code") return <pre className="message-code" key={index}><code>{part.code}</code></pre>;
    return <span className="message-prose" key={index}>{part.value}</span>;
  })}</div>;
}
function PlusIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>; }
function ChevronIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>; }
function CheckIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>; }
function prettyModel(id) {
  const upper = new Set(["gpt", "glm"]);
  return id.split("-").map((part) => upper.has(part) ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}
function SendIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" /></svg>; }
function SparkMark() { return <svg viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M32 7c8 10 8 17 0 25C24 24 24 17 32 7Z" /><path d="M57 32c-10 8-17 8-25 0 8-8 15-8 25 0Z" /><path d="M32 57c-8-10-8-17 0-25 8 8 8 15 0 25Z" /><path d="M7 32c10-8 17-8 25 0-8 8-15 8-25 0Z" /><path d="M32 25v14M25 32h14" opacity=".7" /></g></svg>; }
function SidebarIcon({ type }) {
  if (type === "chat") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.5-3A7.5 7.5 0 1 1 20 11.5Z" /></svg>;
  if (type === "settings") return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.1 1.8-1.7 2.9-2.1-.5a7.8 7.8 0 0 1-1.7 1l-.6 2.1h-3.4l-.6-2.1a7.8 7.8 0 0 1-1.7-1l-2.1.5L5 16.9l1.1-1.8A7.5 7.5 0 0 1 6 13.2l-2-1.1V8.7l2-1.1a7.5 7.5 0 0 1 .6-1.9L5.5 3.9 7.2 1l2.1.5a7.8 7.8 0 0 1 1.7-1L11.6-1h3.4l.6 2.1a7.8 7.8 0 0 1 1.7 1l2.1-.5 1.7 2.9L20 6.3a7.5 7.5 0 0 1 .6 1.9l2 1.1v3.4l-2 1.1a7.5 7.5 0 0 1-1.2 1.2Z" transform="translate(-1 1) scale(.96)" /></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5-6 7 6 7m8-14 6 7-6 7m-2-16-4 18" /></svg>;
}

export default function App() {
  const [prompt, setPrompt] = useState("");
  const [focused, setFocused] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [viewportW, setViewportW] = useState(() => document.documentElement.clientWidth);
  const [conversations, setConversations] = useState(() => { try { const saved = JSON.parse(localStorage.getItem(CHAT_STORAGE_KEY) || "[]"); return Array.isArray(saved) ? saved : []; } catch { return []; } });
  const [activeConversationId, setActiveConversationId] = useState(() => localStorage.getItem(ACTIVE_CHAT_KEY) || "");
  const [messages, setMessages] = useState(() => { try { const saved = JSON.parse(localStorage.getItem(CHAT_STORAGE_KEY) || "[]"); const activeId = localStorage.getItem(ACTIVE_CHAT_KEY); return Array.isArray(saved) ? (saved.find((chat) => chat.id === activeId)?.messages || []) : []; } catch { return []; } });
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuClosing, setMenuClosing] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [model, setModel] = useState("claude-opus-5.5");
  const [baseUrl, setBaseUrl] = useState("https://bansos.gratis/v1");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [testState, setTestState] = useState("idle");
  const [testMessage, setTestMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [fileViewer, setFileViewer] = useState(null);
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const conversationRef = useRef(null);
  const wasAtBottomRef = useRef(true);
  const dockRef = useRef(null);
  const inputRef = useRef(null);
  const probeRef = useRef(null);

  // Lebar viewport dipantau supaya tahap composer dihitung ulang saat rotasi / resize.
  useEffect(() => {
    const onResize = () => setViewportW(document.documentElement.clientWidth);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      probeRef.current?.remove();
      probeRef.current = null;
    };
  }, []);

  // Kartu terbuka saat input fokus, ada teks, atau salah satu menu (+ / model) terbuka.
  // Tertutup = kembali jadi pil kecil.
  const composerOpen = focused || prompt.length > 0 || toolsOpen || modelOpen;
  const activeConversation = conversations.find((chat) => chat.id === activeConversationId);
  const activeTitle = activeConversation?.title || makeChatTitle(messages.find((item) => item.role === "user")?.content);
  const indicatorMode = prompt.trim() ? "typing" : sending ? "thinking" : activeConversationId && messages.some((item) => item.role === "assistant") ? "saved" : "idle";

  useEffect(() => {
    if (!fileViewer || !sending) return;
    const latest = [...messages].reverse().find((item) => item.role === "assistant")?.content || "";
    const pattern = new RegExp("\\x60{3}([^\\n]*)\\n([\\s\\S]*?)(?:\\x60{3}|$)", "g");
    let match;
    while ((match = pattern.exec(latest)) !== null) {
      const info = match[1].trim();
      const attr = info.match(new RegExp("(?:filename|file)\\s*=\\s*[\"']?([^\"'\\s]+)", "i"));
      const ext = info.match(new RegExp("\\b([\\w.-]+\\.(?:html?|css|js|jsx|ts|tsx|json|py|md|svg))\\b", "i"));
      const filename = (attr || ext)?.[1] || "";
      const code = match[2].replace(/\\n$/, "");
      if (filename === fileViewer.filename && code !== fileViewer.code) {
        setFileViewer((current) => current?.filename === filename ? { ...current, code } : current);
        break;
      }
    }
  }, [messages, sending, fileViewer]);


  // Menutup menu saat tap di luar composer atau menekan Escape.
  useEffect(() => {
    if (!toolsOpen && !modelOpen) return;
    const close = () => { setToolsOpen(false); setModelOpen(false); };
    const onPointerDown = (event) => { if (!dockRef.current?.contains(event.target)) close(); };
    const onKey = (event) => { if (event.key === "Escape") close(); };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [toolsOpen, modelOpen]);

  // Tinggi area teks saat kartu terbuka (min 1 baris, maks 5 baris), dikirim ke CSS
  // lewat --text-h supaya tinggi kartu beranimasi halus tiap baris bertambah.
  // Lebar teks selalu sama (tidak tergantung keadaan) -> tidak ada wrap ulang / lonjakan.
  // Semua ukuran dibaca dari CSS variables .composer-dock, jadi CSS dan JS tidak selisih.
  useLayoutEffect(() => {
    const dock = dockRef.current;
    const input = inputRef.current;
    if (!dock || !input) return;

    const inputStyle = getComputedStyle(input);
    const oneLine = Number.parseFloat(inputStyle.lineHeight) || 22;

    if (!prompt) {
      dock.style.setProperty("--text-h", `${Math.round(oneLine)}px`);
      input.style.overflowY = "hidden";
      input.scrollTop = 0;
      return;
    }

    const cs = getComputedStyle(dock);
    const v = (name) => Number.parseFloat(cs.getPropertyValue(name)) || 0;
    const vw = document.documentElement.clientWidth;
    const border = 2;
    const safety = 2; // sedikit lebih sempit dari aslinya supaya tidak telat pindah baris
    const width = vw - 2 * v("--side1") - 2 * v("--pad1") - 2 * v("--tx2") - border - safety;

    // satu probe dipakai ulang (tidak dibuat/dibuang tiap ketikan)
    let probe = probeRef.current;
    if (!probe) {
      probe = document.createElement("textarea");
      probe.setAttribute("aria-hidden", "true");
      probe.tabIndex = -1;
      Object.assign(probe.style, {
        position: "fixed", left: "-10000px", top: "0", visibility: "hidden",
        display: "block", height: "auto", minHeight: "0", maxHeight: "none",
        padding: "0", border: "0", boxSizing: "content-box", overflow: "hidden",
        whiteSpace: "pre-wrap", overflowWrap: "break-word"
      });
      document.body.appendChild(probe);
      probeRef.current = probe;
    }
    Object.assign(probe.style, {
      fontFamily: inputStyle.fontFamily, fontSize: inputStyle.fontSize,
      fontWeight: inputStyle.fontWeight, letterSpacing: inputStyle.letterSpacing,
      lineHeight: inputStyle.lineHeight, width: `${Math.max(40, width)}px`
    });
    probe.value = prompt;
    const rawH = probe.scrollHeight;

    const maxText = Math.round(oneLine * 5);
    const textH = Math.min(maxText, Math.max(oneLine, rawH));
    dock.style.setProperty("--text-h", `${Math.round(textH)}px`);

    const scrolls = rawH > maxText + 1;
    input.style.overflowY = scrolls ? "auto" : "hidden";
    // saat tinggi sedang beranimasi, jangan biarkan teks "terdorong" ke atas
    if (!scrolls) input.scrollTop = 0;
  }, [prompt, viewportW]);

  useEffect(() => {
    if (activeConversationId && messages.length) {
      const firstUserMessage = messages.find((item) => item.role === "user")?.content || "Percakapan baru";
      const title = makeChatTitle(firstUserMessage);
      setConversations((items) => {
        const existing = items.find((chat) => chat.id === activeConversationId);
        const nextChat = { id: activeConversationId, title: existing?.title || title, messages, updatedAt: Date.now() };
        return [nextChat, ...items.filter((chat) => chat.id !== activeConversationId)];
      });
    }
  }, [messages, activeConversationId]);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(conversations));
      if (activeConversationId) localStorage.setItem(ACTIVE_CHAT_KEY, activeConversationId);
      else localStorage.removeItem(ACTIVE_CHAT_KEY);
    } catch (error) { console.warn("Tidak dapat menyimpan percakapan lokal:", error); }
  }, [conversations, activeConversationId]);

  function startNewChat() { setActiveConversationId(""); setMessages([]); setPrompt(""); setToolsOpen(false); setModelOpen(false); setFocused(false); }
  function openConversation(chat) { setActiveConversationId(chat.id); setMessages(Array.isArray(chat.messages) ? chat.messages : []); setPrompt(""); setToolsOpen(false); setModelOpen(false); setMenuClosing(true); }

  useEffect(() => {
    const container = conversationRef.current;
    if (!container || !wasAtBottomRef.current) return;
    requestAnimationFrame(() => {
      container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
    });
  }, [messages, sending]);

  useEffect(() => {
    fetch(`${API_BASE}/api/config`).then((r) => r.ok ? r.json() : null).then((data) => {
      if (data?.model && MODELS.includes(data.model)) setModel(data.model);
      if (data?.baseUrl) setBaseUrl(data.baseUrl);
    }).catch(() => {});
  }, []);

  function closeSidebar() { setMenuClosing(true); }
  async function testConnection() {
    setTestState("loading"); setTestMessage("");
    try {
      const response = await fetch(`${API_BASE}/api/test`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseUrl, model, apiKey: apiKey || undefined })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Tes koneksi gagal.");
      setTestState("success"); setTestMessage(data.message || "Koneksi berhasil.");
    } catch (error) {
      setTestState("error"); setTestMessage(error.message || "Backend belum tersedia.");
    }
  }
  async function sendMessage(event) {
    event.preventDefault();
    const content = prompt.trim();
    if (!content || sending) return;
    if (!activeConversationId) setActiveConversationId(makeChatId());
    setMessages((items) => [...items, { role: "user", content }, { role: "assistant", content: "" }]);
    setPrompt(""); setToolsOpen(false); setModelOpen(false); setSending(true);
    try {
      const response = await fetch(`${API_BASE}/api/chat`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: content, model, baseUrl })
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Permintaan AI gagal.");
      }
      if (!response.body) throw new Error("Browser tidak mendukung streaming respons.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let fullReply = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const payload = trimmed.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          try {
            const packet = JSON.parse(payload);
            const delta = packet.choices?.[0]?.delta?.content;
            if (typeof delta === "string" && delta) {
              fullReply += delta;
              setMessages((items) => items.map((item, index) => index === items.length - 1 && item.role === "assistant" ? { ...item, content: fullReply } : item));
            }
          } catch { /* abaikan potongan SSE yang belum lengkap */ }
        }
      }
      if (!fullReply) throw new Error("Provider tidak mengirim isi jawaban.");
    } catch (error) {
      setMessages((items) => items.map((item, index) => index === items.length - 1 && item.role === "assistant" ? { ...item, content: `Gagal menghubungi AI: ${error.message}` } : item));
    } finally { setSending(false); }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="icon-button menu-button" type="button" aria-label="Buka sidebar" aria-expanded={menuOpen} onClick={() => { setMenuClosing(false); setMenuOpen(true); }}><MenuIcon /></button>
        <div className={`conversation-indicator is-${indicatorMode}`} aria-live="polite">{indicatorMode === "typing" ? <ActivityDots /> : indicatorMode === "saved" ? <span className="indicator-title">{activeTitle}</span> : <span className="indicator-avatar"><UserIcon /></span>}</div>
        <button className="icon-button ghost-button" type="button" aria-label="ZousiX assistant"><GhostIcon /></button>
      </header>

      {menuOpen && (
        <div className={`sidebar-layer ${menuClosing ? "is-closing" : ""}`} onClick={closeSidebar}>
          <aside className="sidebar-panel" onClick={(event) => event.stopPropagation()} onAnimationEnd={(event) => {
            if (menuClosing && event.target === event.currentTarget) { setMenuOpen(false); setMenuClosing(false); }
          }}>
            <div className="sidebar-brand">ZousiX</div>
            <nav className="sidebar-sections" aria-label="Navigasi utama">
              <button className="sidebar-item" style={{ "--item-index": 0 }} type="button" onClick={() => { startNewChat(); closeSidebar(); }}><SidebarIcon type="chat" /><span>Chat baru</span></button>
              <button className="sidebar-item" style={{ "--item-index": 1 }} type="button" onClick={closeSidebar}><SidebarIcon type="code" /><span>Code</span></button>
              <button className="sidebar-item" style={{ "--item-index": 2 }} type="button" onClick={() => { closeSidebar(); setSettingsOpen(true); }}><SidebarIcon type="settings" /><span>AI Configuration</span></button>
            </nav>
            <div className="sidebar-conversations"><div className="sidebar-conversations-heading">Percakapan</div>{conversations.length ? conversations.map((chat) => <button key={chat.id} type="button" className={"sidebar-conversation" + (chat.id === activeConversationId ? " is-active" : "")} onClick={() => openConversation(chat)}><span>{chat.title || "Percakapan baru"}</span></button>) : <p className="sidebar-empty">Belum ada percakapan</p>}</div>
            <button className="sidebar-profile" type="button" aria-label="Profil pengguna" onClick={closeSidebar}><span className="profile-avatar">E</span></button>
          </aside>
        </div>
      )}

      {settingsOpen && (
        <div className="settings-layer" onClick={() => setSettingsOpen(false)}>
          <section className="settings-panel" onClick={(event) => event.stopPropagation()}>
            <div className="settings-header"><div><span className="settings-eyebrow">PREFERENCES</span><h2>AI Configuration</h2></div><button className="settings-close" onClick={() => setSettingsOpen(false)} aria-label="Tutup">×</button></div>
            <div className="settings-field"><label>Provider</label><div className="settings-static">BANSOS.GRATIS <span>OpenAI-compatible</span></div></div>
            <div className="settings-field"><label>Base URL</label><input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://bansos.gratis/v1" /></div>
            <div className="settings-field"><label>API Key <span className="field-hint">Disimpan hanya di sesi ini saat tes</span></label><div className="key-input"><input type={showKey ? "text" : "password"} value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="Masukkan API key" autoComplete="off" /><button type="button" onClick={() => setShowKey((v) => !v)}>{showKey ? "Sembunyikan" : "Lihat"}</button></div></div>
            <div className="settings-field"><label>Default model</label><select value={model} onChange={(e) => setModel(e.target.value)}>{MODELS.map((item) => <option key={item} value={item}>{item}</option>)}</select></div>
            <div className="settings-info"><span>20 RPM</span><span>10 model tersedia</span></div>
            <button className="test-connection" type="button" onClick={testConnection} disabled={testState === "loading"}>{testState === "loading" ? "Menguji koneksi..." : "Test Connection"}</button>
            {testMessage && <p className={`test-result ${testState}`}>{testMessage}</p>}
            <p className="settings-footnote">API key tidak disimpan di browser. Untuk chat normal, simpan key sebagai secret di backend.</p>
          </section>
        </div>
      )}


      {fileViewer && (
        <div className="file-viewer-backdrop" onClick={() => { setFileViewer(null); setFileMenuOpen(false); }}>
          <section className="file-viewer-sheet" onClick={(event) => event.stopPropagation()}>
            <div className="file-viewer-toolbar"><span className="file-viewer-handle" /><button className="file-viewer-more" type="button" aria-label="Menu file" onClick={() => setFileMenuOpen((open) => !open)}>•••</button><button className="file-viewer-close" type="button" aria-label="Tutup file" onClick={() => { setFileViewer(null); setFileMenuOpen(false); }}>×</button></div>
            {fileMenuOpen && <div className="file-viewer-menu"><button type="button" onClick={() => { navigator.clipboard?.writeText(fileViewer.code); setFileMenuOpen(false); }}>Salin kode</button><button type="button" onClick={() => { const blob = new Blob([fileViewer.code], { type: "text/plain;charset=utf-8" }); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = fileViewer.filename; link.click(); URL.revokeObjectURL(url); setFileMenuOpen(false); }}>Download kode</button></div>}
            <div className="file-viewer-heading"><strong>{fileViewer.filename}</strong><span>{fileViewer.language.toUpperCase()}</span></div>
            <pre className="file-viewer-code"><code>{fileViewer.code}</code></pre>
          </section>
        </div>
      )}
      <section ref={conversationRef} onScroll={(event) => { const el = event.currentTarget; wasAtBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 64; }} className={`conversation ${messages.length ? "has-messages" : "is-empty"}`}>
        {messages.length === 0 ? <div className="welcome"><div className="welcome-symbol"><SparkMark /></div><h1>Selamat datang, Z Ell</h1></div> :
          <div className="message-list">{messages.map((message, index) => <article className={message.role === "user" ? "user-message" : "assistant-message"} key={index}>{message.role === "assistant" ? <MessageContent content={message.content} onOpenFile={(file) => { setFileViewer(file); setFileMenuOpen(false); }} /> : message.content}</article>)}{sending && <p className="connection-note">ZousiX sedang berpikir...</p>}</div>}
      </section>

      <form
        ref={dockRef}
        className={`composer-dock${composerOpen ? " is-open" : ""}`}
        onSubmit={sendMessage}
        onFocus={() => setFocused(true)}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
        onMouseDown={(event) => { if (event.target.closest("button")) event.preventDefault(); }}
      >
        <div className="composer-plus-wrap">
          <button className="composer-plus" type="button" aria-label="Lampiran" aria-expanded={toolsOpen} onClick={() => { setModelOpen(false); setToolsOpen((open) => !open); }}><PlusIcon /></button>
          {toolsOpen && <div className="tools-popover">Lampiran akan tersedia segera.</div>}
        </div>
        <textarea ref={inputRef} className="composer-input" value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          onPointerDown={() => { setToolsOpen(false); setModelOpen(false); }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (prompt.trim()) sendMessage(event); }
          }} placeholder="Tulis pesan untuk ZousiX..." rows={1} aria-label="Pesan untuk ZousiX" />
        <div className="composer-model-wrap">
          <button className="composer-model" type="button" aria-haspopup="listbox" aria-expanded={modelOpen} aria-label="Pilih model" tabIndex={composerOpen ? 0 : -1}
            onClick={() => { setToolsOpen(false); setModelOpen((open) => !open); }}>
            <span>{prettyModel(model)}</span><ChevronIcon />
          </button>
          {modelOpen && (
            <div className="model-popover" role="listbox" aria-label="Daftar model">
              {MODELS.map((item) => (
                <button key={item} type="button" role="option" aria-checked={item === model} className="model-option"
                  onClick={() => { setModel(item); setModelOpen(false); }}>
                  <span>{prettyModel(item)}</span>{item === model && <CheckIcon />}
                </button>
              ))}
            </div>
          )}
        </div>
        <button className="composer-send" type="submit" aria-label="Kirim pesan" disabled={!prompt.trim() || sending}><SendIcon /></button>
      </form>
    </main>
  );
}
