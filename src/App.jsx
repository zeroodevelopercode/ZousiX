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
function SendIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" /></svg>;
}
function SparkMark() {
  return <svg viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M32 7c8 10 8 17 0 25C24 24 24 17 32 7Z" /><path d="M57 32c-10 8-17 8-25 0 8-8 15-8 25 0Z" /><path d="M32 57c-8-10-8-17 0-25 8 8 8 15 0 25Z" /><path d="M7 32c10-8 17-8 25 0-8 8-15 8-25 0Z" /><path d="M32 25v14M25 32h14" opacity=".7" /></g></svg>;
}
function SidebarIcon({ type }) {
  if (type === "chat") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.5-3A7.5 7.5 0 1 1 20 11.5Z" /></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5-6 7 6 7m8-14 6 7-6 7m-2-16-4 18" /></svg>;
}

export default function App() {
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuClosing, setMenuClosing] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);

  function closeSidebar() {
    setMenuClosing(true);
  }

  function sendMessage(event) {
    event.preventDefault();
    const text = prompt.trim();
    if (!text) return;
    setMessages((items) => [...items, text]);
    setPrompt("");
  }

  const sections = [
    { label: "Chat", icon: "chat" },
    { label: "Code", icon: "code" }
  ];

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="icon-button menu-button" type="button" aria-label="Buka sidebar" aria-expanded={menuOpen} onClick={() => { setMenuClosing(false); setMenuOpen(true); }}><MenuIcon /></button>
        <button className="icon-button ghost-button" type="button" aria-label="ZousiX assistant"><GhostIcon /></button>
      </header>

      {menuOpen && (
        <div className={`sidebar-layer ${menuClosing ? "is-closing" : ""}`} onClick={closeSidebar}>
          <aside className="sidebar-panel" onClick={(event) => event.stopPropagation()} onAnimationEnd={(event) => {
            if (menuClosing && event.target === event.currentTarget) {
              setMenuOpen(false);
              setMenuClosing(false);
            }
          }}>
            <div className="sidebar-brand">ZousiX</div>
            <nav className="sidebar-sections" aria-label="Navigasi utama">
              {sections.map((item, index) => (
                <button className="sidebar-item" style={{ "--item-index": index }} type="button" key={item.label} onClick={closeSidebar}>
                  <SidebarIcon type={item.icon} /><span>{item.label}</span>
                </button>
              ))}
            </nav>
            <button className="sidebar-profile" type="button" aria-label="Profil pengguna" onClick={closeSidebar}>
              <span className="profile-avatar">E</span>
            </button>
          </aside>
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
          <button className="composer-send" type="submit" aria-label="Kirim pesan" disabled={!prompt.trim()}><SendIcon /></button>
        </form>
      </div>
    </main>
  );
}
