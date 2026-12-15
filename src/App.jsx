import { useState } from "react";

function MenuIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h11M4 17h16" /></svg>;
}
function GhostIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19V10a7 7 0 0 1 14 0v9l-3-2-4 2-4-2-3 2Z" /><path d="M9 10h.01M15 10h.01" /></svg>;
}
function PlusIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;
}
function MicIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3m-4 0h8" /></svg>;
}
function WaveIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v4m4-7v10m4-13v16m4-12v8m4-10v12m3-8v4" /></svg>;
}
function SparkMark() {
  return <svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="currentColor" strokeWidth="4.5" strokeLinecap="round"><path d="M32 4v56M4 32h56M12.2 12.2l39.6 39.6M51.8 12.2 12.2 51.8M22 6l20 52M6 22l52 20M42 6 22 58M6 42l52-20" /></g></svg>;
}

export default function App() {
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);

  function sendMessage(event) {
    event.preventDefault();
    const text = prompt.trim();
    if (!text) return;
    setMessages((items) => [...items, text]);
    setPrompt("");
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="icon-button menu-button" type="button" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}><MenuIcon /></button>
        <button className="icon-button ghost-button" type="button" aria-label="ZousiX assistant"><GhostIcon /></button>
      </header>

      {menuOpen && (
        <div className="menu-popover">
          <button type="button" onClick={() => { setMessages([]); setMenuOpen(false); }}>Percakapan baru</button>
          <button type="button" onClick={() => setMenuOpen(false)}>Riwayat percakapan</button>
          <button type="button" onClick={() => setMenuOpen(false)}>Pengaturan</button>
        </div>
      )}

      <section className={`conversation ${messages.length ? "has-messages" : "is-empty"}`}>
        {messages.length === 0 ? (
          <div className="welcome">
            <div className="welcome-symbol"><SparkMark /></div>
            <h1>Selamat datang, Z Ell</h1>
          </div>
        ) : (
          <div className="message-list">
            {messages.map((message, index) => <article className="user-message" key={index}>{message}</article>)}
            <p className="connection-note">ZousiX belum terhubung ke penyedia AI.</p>
          </div>
        )}
      </section>

      <div className="composer-dock">
        <button className="composer-plus" type="button" aria-label="Lampiran" aria-expanded={toolsOpen} onClick={() => setToolsOpen((open) => !open)}><PlusIcon /></button>
        {toolsOpen && <div className="tools-popover">Lampiran akan tersedia segera.</div>}
        <form className="composer" onSubmit={sendMessage}>
          <textarea
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                if (prompt.trim()) sendMessage(event);
              }
            }}
            placeholder="Tulis pesan untuk ZousiX..."
            rows={1}
            aria-label="Pesan untuk ZousiX"
          />
          <button className="composer-icon mic-button" type="button" aria-label="Mikrofon"><MicIcon /></button>
          <button className={`voice-button ${prompt.trim() ? "is-send" : ""}`} type="submit" aria-label={prompt.trim() ? "Kirim pesan" : "Voice mode"}>
            {prompt.trim() ? <span className="send-arrow">↑</span> : <WaveIcon />}
          </button>
        </form>
      </div>
    </main>
  );
}
