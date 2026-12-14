import { useState } from "react";

const starterPrompts = [
  { icon: "✳", title: "Explore an idea", detail: "Turn a rough thought into a clear plan." },
  { icon: "⌘", title: "Write some code", detail: "Build, explain, or debug something." },
  { icon: "↗", title: "Learn something", detail: "Break a difficult topic into simple steps." },
];

export default function App() {
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState([]);
  const [notice, setNotice] = useState("The AI connection is not configured yet.");

  function sendMessage(value = prompt) {
    const text = value.trim();
    if (!text) return;
    setMessages((current) => [...current, { role: "user", content: text }]);
    setPrompt("");
    setNotice("Your interface is ready. Connect an AI provider to enable responses.");
  }

  function handleSubmit(event) {
    event.preventDefault();
    sendMessage();
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="ZousiX home">
          <span className="brand-mark">Z</span>
          <span>ZousiX</span>
        </a>
        <button className="new-chat" onClick={() => setMessages([])}>
          <span>＋</span> New chat
        </button>
        <div className="side-label">WORKSPACE</div>
        <div className="side-item active"><span>◌</span> Assistant</div>
        <div className="side-bottom">
          <div className="profile-mark">Z</div>
          <div className="profile-copy"><strong>ZousiX</strong><span>Personal workspace</span></div>
          <span className="more">···</span>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <div className="mobile-brand"><span className="brand-mark">Z</span> ZousiX</div>
          <span className="model-label"><span className="status-dot" /> AI workspace <span className="chevron">⌄</span></span>
          <button className="icon-button" aria-label="More options">···</button>
        </header>

        <div className="conversation">
          {messages.length === 0 ? (
            <div className="welcome">
              <div className="welcome-symbol">✳</div>
              <p className="eyebrow">YOUR AI WORKSPACE</p>
              <h1>What are we<br /><span>thinking about?</span></h1>
              <p className="welcome-copy">A fresh space for ideas, questions, and things worth building.</p>
              <div className="starter-grid">
                {starterPrompts.map((item) => (
                  <button className="starter-card" key={item.title} onClick={() => setPrompt(item.title + ": ")}>
                    <span className="starter-icon">{item.icon}</span>
                    <strong>{item.title}</strong>
                    <span>{item.detail}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="message-list">
              {messages.map((message, index) => (
                <article className="message user-message" key={index}>
                  <div className="message-avatar">Z</div>
                  <p>{message.content}</p>
                </article>
              ))}
              <div className="connection-note">{notice}</div>
            </div>
          )}
        </div>

        <div className="composer-wrap">
          <form className="composer" onSubmit={handleSubmit}>
            <textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  sendMessage();
                }
              }}
              placeholder="Message ZousiX..."
              rows={1}
              aria-label="Message ZousiX"
            />
            <div className="composer-actions">
              <span className="composer-hint">Shift + Enter for a new line</span>
              <button className="send-button" type="submit" disabled={!prompt.trim()} aria-label="Send message">↑</button>
            </div>
          </form>
          <p className="disclaimer">ZousiX can make mistakes. Check important information.</p>
        </div>
      </section>
    </main>
  );
}
