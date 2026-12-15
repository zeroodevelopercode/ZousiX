import { useEffect, useRef, useState } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "";
const MODELS = [
  "claude-fable-5.2", "claude-opus-5.5", "gpt-6.2-astra", "gpt-6.2-sol",
  "gemini-4-carbon", "deepseek-v4.1-flash-1017", "qwen4-max", "glm-5.4", "kimi-k3.1-pro", "minimax-m4"
];

function MenuIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h11M4 17h16" /></svg>; }
function GhostIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19V10a7 7 0 0 1 14 0v9l-3-2-4 2-4-2-3 2Z" /><path d="M9 10h.01M15 10h.01" /></svg>; }
function PlusIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>; }
function SendIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" /></svg>; }
function SparkMark() { return <svg viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M32 7c8 10 8 17 0 25C24 24 24 17 32 7Z" /><path d="M57 32c-10 8-17 8-25 0 8-8 15-8 25 0Z" /><path d="M32 57c-8-10-8-17 0-25 8 8 8 15 0 25Z" /><path d="M7 32c10-8 17-8 25 0-8 8-15 8-25 0Z" /><path d="M32 25v14M25 32h14" opacity=".7" /></g></svg>; }
function SidebarIcon({ type }) {
  if (type === "chat") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.5-3A7.5 7.5 0 1 1 20 11.5Z" /></svg>;
  if (type === "settings") return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.1 1.8-1.7 2.9-2.1-.5a7.8 7.8 0 0 1-1.7 1l-.6 2.1h-3.4l-.6-2.1a7.8 7.8 0 0 1-1.7-1l-2.1.5L5 16.9l1.1-1.8A7.5 7.5 0 0 1 6 13.2l-2-1.1V8.7l2-1.1a7.5 7.5 0 0 1 .6-1.9L5.5 3.9 7.2 1l2.1.5a7.8 7.8 0 0 1 1.7-1L11.6-1h3.4l.6 2.1a7.8 7.8 0 0 1 1.7 1l2.1-.5 1.7 2.9L20 6.3a7.5 7.5 0 0 1 .6 1.9l2 1.1v3.4l-2 1.1a7.5 7.5 0 0 1-1.2 1.2Z" transform="translate(-1 1) scale(.96)" /></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5-6 7 6 7m8-14 6 7-6 7m-2-16-4 18" /></svg>;
}

export default function App() {
  const [prompt, setPrompt] = useState("");
  const [composerStage, setComposerStage] = useState(0);
  const [messages, setMessages] = useState([]);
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
  const conversationRef = useRef(null);
  const wasAtBottomRef = useRef(true);

  useEffect(() => {
    const input = document.querySelector(".composer-input");
    const dock = document.querySelector(".composer-dock");
    if (!input || !dock) return;

    if (!prompt) {
      input.style.height = "";
      setComposerStage(0);
      return;
    }

    const viewport = window.innerWidth;
    const baseHeight = viewport <= 390 ? 46 : viewport <= 700 ? 50 : 54;
    const baseGap = viewport <= 390 ? 7 : viewport <= 700 ? 9 : 11;
    const dockWidth = dock.getBoundingClientRect().width;
    const initialInputPadding = viewport <= 390 ? 26 : viewport <= 700 ? 30 : 38;
    const initialTextWidth = dockWidth - baseHeight * 2 - baseGap * 2 - initialInputPadding;
    const stageMargins = viewport <= 390 ? 16 : viewport <= 700 ? 20 : 24;
    const stageCardPadding = viewport <= 390 ? 12 : viewport <= 700 ? 14 : 14;
    const stageInputPadding = viewport <= 390 ? 108 : viewport <= 700 ? 116 : 128;
    const wideTextWidth = Math.max(120, viewport - stageMargins - stageCardPadding - stageInputPadding);

    const styles = window.getComputedStyle(input);
    const measure = (width) => {
      const probe = document.createElement("textarea");
      probe.value = prompt;
      Object.assign(probe.style, {
        position: "fixed", left: "-10000px", top: "0", visibility: "hidden",
        display: "block", width: `${width}px`, height: "auto",
        minHeight: "0", maxHeight: "none", padding: "0",
        border: "0", boxSizing: "content-box", overflow: "hidden",
        whiteSpace: "pre-wrap", overflowWrap: "break-word",
        fontFamily: styles.fontFamily, fontSize: styles.fontSize,
        fontWeight: styles.fontWeight, letterSpacing: styles.letterSpacing,
        lineHeight: styles.lineHeight
      });
      document.body.appendChild(probe);
      const height = probe.scrollHeight;
      probe.remove();
      return height;
    };

    const oneLine = Number.parseFloat(styles.lineHeight) || 21;
    const initialOverflow = measure(initialTextWidth) > oneLine + 1;
    const wideOverflow = measure(wideTextWidth) > oneLine + 1;
    const nextStage = composerStage === 0
      ? (initialOverflow ? (wideOverflow ? 2 : 1) : 0)
      : composerStage === 1
        ? (wideOverflow ? 2 : (initialOverflow ? 1 : 0))
        : (wideOverflow ? 2 : (initialOverflow ? 1 : 0));

    if (nextStage !== composerStage) setComposerStage(nextStage);

    input.style.height = "auto";
    if (nextStage === 2) {
      const probeHeight = measure(wideTextWidth);
      input.style.height = `${Math.min(120, Math.max(2 * oneLine, probeHeight))}px`;
    } else {
      input.style.height = "";
    }
  }, [prompt, composerStage]);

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
    setMessages((items) => [...items, { role: "user", content }]);
    setPrompt(""); setComposerStage(0); setSending(true);
    try {
      const response = await fetch(`${API_BASE}/api/chat`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: content, model, baseUrl })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Permintaan AI gagal.");
      setMessages((items) => [...items, { role: "assistant", content: data.reply }]);
    } catch (error) {
      setMessages((items) => [...items, { role: "assistant", content: `Gagal menghubungi AI: ${error.message}` }]);
    } finally { setSending(false); }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="icon-button menu-button" type="button" aria-label="Buka sidebar" aria-expanded={menuOpen} onClick={() => { setMenuClosing(false); setMenuOpen(true); }}><MenuIcon /></button>
        <button className="icon-button ghost-button" type="button" aria-label="ZousiX assistant"><GhostIcon /></button>
      </header>

      {menuOpen && (
        <div className={`sidebar-layer ${menuClosing ? "is-closing" : ""}`} onClick={closeSidebar}>
          <aside className="sidebar-panel" onClick={(event) => event.stopPropagation()} onAnimationEnd={(event) => {
            if (menuClosing && event.target === event.currentTarget) { setMenuOpen(false); setMenuClosing(false); }
          }}>
            <div className="sidebar-brand">ZousiX</div>
            <nav className="sidebar-sections" aria-label="Navigasi utama">
              <button className="sidebar-item" style={{ "--item-index": 0 }} type="button" onClick={closeSidebar}><SidebarIcon type="chat" /><span>Chat</span></button>
              <button className="sidebar-item" style={{ "--item-index": 1 }} type="button" onClick={closeSidebar}><SidebarIcon type="code" /><span>Code</span></button>
              <button className="sidebar-item" style={{ "--item-index": 2 }} type="button" onClick={() => { closeSidebar(); setSettingsOpen(true); }}><SidebarIcon type="settings" /><span>AI Configuration</span></button>
            </nav>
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

      <section ref={conversationRef} onScroll={(event) => { const el = event.currentTarget; wasAtBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 64; }} className={`conversation ${messages.length ? "has-messages" : "is-empty"}`}>
        {messages.length === 0 ? <div className="welcome"><div className="welcome-symbol"><SparkMark /></div><h1>Selamat datang, Z Ell</h1></div> :
          <div className="message-list">{messages.map((message, index) => <article className={message.role === "user" ? "user-message" : "assistant-message"} key={index}>{message.content}</article>)}{sending && <p className="connection-note">ZousiX sedang berpikir...</p>}</div>}
      </section>

      <form className={`composer-dock composer-stage-${composerStage}`} onSubmit={sendMessage}>
        <div className="composer-plus-wrap">
          <button className="composer-plus" type="button" aria-label="Lampiran" aria-expanded={toolsOpen} onClick={() => setToolsOpen((open) => !open)}><PlusIcon /></button>
          {toolsOpen && <div className="tools-popover">Lampiran akan tersedia segera.</div>}
        </div>
        <textarea className="composer-input" value={prompt} onChange={(event) => setPrompt(event.target.value)} onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); if (prompt.trim()) sendMessage(event); }
        }} placeholder="Tulis pesan untuk ZousiX..." rows={1} aria-label="Pesan untuk ZousiX" />
        <button className="composer-send" type="submit" aria-label="Kirim pesan" disabled={!prompt.trim() || sending}><SendIcon /></button>
      </form>
    </main>
  );
}
