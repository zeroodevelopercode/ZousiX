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
function SparkMark() {
  return <svg viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M32 7c8 10 8 17 0 25C24 24 24 17 32 7Z" /><path d="M57 32c-10 8-17 8-25 0 8-8 15-8 25 0Z" /><path d="M32 57c-8-10-8-17 0-25 8 8 8 15 0 25Z" /><path d="M7 32c10-8 17-8 25 0-8 8-15 8-25 0Z" /><path d="M32 25v14M25 32h14" opacity=".7" /></g></svg>;
}
function SidebarIcon({ type }) {
  if (type === "chat") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.5-3A7.5 7.5 0 1 1 20 11.5Z" /></svg>;
  if (type === "projects") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16l-1.2 13H5.2L4 7ZM7 4h10M9 2h6" /></svg>;
  if (type === "code") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5-6 7 6 7m8-14 6 7-6 7m-2-16-4 18" /></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="14" height="16" rx="2.5" /><path d="M8 3h11a2 2 0 0 1 2 2v12" /></svg>;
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

  const sections = [
    { label: "Chat", icon: "chat" },
    { label: "Proyek", icon: "projects" },
    { label: "Code", icon: "code" },
    { label: "Artefak", icon: "files" }
  ];
  const recentChats = [
    "Coba mcp github",
    "Membuat connector eventlabs untuk audio",
    "Mode x1 aktif",
    "Prompt persona x1 pro developer",
    "Aturan kerja file zip",
    "Pengecekan kode JSX dan CSS",
    "Logo WhatsApp Zello cool dan ganas",
    "Halo",
    "Perbaiki animasi loading rocket searah slide",
    "Cara pakai kali terminal"
  ];

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="icon-button menu-button" type="button" aria-label="Buka sidebar" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><MenuIcon /></button>
        <button className="icon-button ghost-button" type="button" aria-label="ZousiX assistant"><GhostIcon /></button>
      </header>

      {menuOpen && (
        <div className="sidebar-layer" onClick={() => setMenuOpen(false)}>
          <aside className="sidebar-panel" onClick={(event) => event.stopPropagation()}>
            <div className="sidebar-brand">ZousiX</div>
            <nav className="sidebar-sections" aria-label="Navigasi utama">
              {sections.map((item, index) => (
                <button className="sidebar-item" style={{ "--item-index": index }} type="button" key={item.label} onClick={() => setMenuOpen(false)}>
                  <SidebarIcon type={item.icon} /><span>{item.label}</span>
                </button>
              ))}
            </nav>
            <div className="sidebar-divider" />
            <div className="recent-heading">Terbaru</div>
            <div className="recent-list">
              {recentChats.map((chat, index) => (
                <button className="recent-item" style={{ "--item-index": index + sections.length }} type="button" key={chat} onClick={() => setMenuOpen(false)}>
                  <SidebarIcon type="chat" /><span>{chat}</span>
                </button>
              ))}
            </div>
            <button className="sidebar-profile" type="button" aria-label="Profil pengguna" onClick={() => setMenuOpen(false)}>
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
          <button className="composer-icon mic-button" type="button" aria-label="Mikrofon"><MicIcon /></button>
        </form>
      </div>
    </main>
  );
}
