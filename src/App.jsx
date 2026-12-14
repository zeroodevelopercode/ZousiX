import { useState } from "react";

const starterPrompts = [
  { icon: "✳", title: "Explore an idea", detail: "Turn a rough thought into a clear plan." },
  { icon: "⌘", title: "Write some code", detail: "Build, explain, or debug something." },
  { icon: "↗", title: "Learn something", detail: "Break a difficult topic into simple steps." },
];

const navItems = [
  { id: "chat", icon: "◉", label: "Chat" },
  { id: "discover", icon: "✧", label: "Discover" },
  { id: "library", icon: "▤", label: "Library" },
  { id: "settings", icon: "⚙", label: "Settings" },
];

const sectionCopy = {
  discover: { eyebrow: "FIND YOUR NEXT SPARK", title: "Discover", detail: "A space for ideas, useful prompts, and new ways to think." },
  library: { eyebrow: "YOUR PERSONAL SPACE", title: "Library", detail: "Saved conversations and things you want to come back to will live here." },
  settings: { eyebrow: "MAKE IT YOURS", title: "Settings", detail: "Personalize your ZousiX workspace. More controls are coming soon." },
};

export default function App() {
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState([]);
  const [activeTab, setActiveTab] = useState("chat");
  const [notice, setNotice] = useState("AI connection is not configured yet.");

  function sendMessage(value = prompt) {
    const text = value.trim();
    if (!text) return;
    setMessages((current) => [...current, { role: "user", content: text }]);
    setPrompt("");
    setNotice("Your message is ready. Connect an AI provider to enable responses.");
  }

  function handleSubmit(event) {
    event.preventDefault();
    sendMessage();
  }

  const activeIndex = navItems.findIndex((item) => item.id === activeTab);

  return (
    <main className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <header className="topbar glass-panel">
        <a className="brand" href="/" aria-label="ZousiX home" onClick={(event) => { event.preventDefault(); setActiveTab("chat"); }}>
          <span className="brand-mark">Z</span>
          <span>ZousiX</span>
        </a>
        <button className="model-pill" type="button" aria-label="Current workspace">
          <span className="status-dot" /> <span>AI workspace</span> <span className="chevron">⌄</span>
        </button>
        <button className="avatar-button" type="button" aria-label="Workspace profile">Z</button>
      </header>

      <section className="main-panel" key={activeTab}>
        {activeTab === "chat" ? (
          <>
            <div className="conversation">
              {messages.length === 0 ? (
                <div className="welcome">
                  <div className="welcome-symbol"><span>✳</span></div>
                  <p className="eyebrow">YOUR AI WORKSPACE</p>
                  <h1>What are we<br /><span>thinking about?</span></h1>
                  <p className="welcome-copy">A little room for big ideas, curious questions, and things worth building.</p>
                  <div className="starter-grid">
                    {starterPrompts.map((item, index) => (
                      <button className="starter-card glass-panel" key={item.title} style={{ "--card-order": index }} onClick={() => setPrompt(item.title + ": ")}>
                        <span className="starter-icon">{item.icon}</span>
                        <strong>{item.title}</strong>
                        <span>{item.detail}</span>
                        <span className="card-arrow">↗</span>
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
                  <div className="connection-note"><span className="status-dot" /> {notice}</div>
                </div>
              )}
            </div>
            <div className="composer-wrap">
              <form className="composer glass-panel" onSubmit={handleSubmit}>
                <textarea
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder="Ask anything, explore an idea..."
                  rows={1}
                  aria-label="Message ZousiX"
                />
                <div className="composer-actions">
                  <span className="composer-hint">↵ <span>Enter to send</span></span>
                  <button className="send-button" type="submit" disabled={!prompt.trim()} aria-label="Send message">↑</button>
                </div>
              </form>
              <p className="disclaimer">ZousiX is a work in progress. AI responses are not connected yet.</p>
            </div>
          </>
        ) : (
          <div className="section-view">
            <div className="section-orb">{navItems[activeIndex].icon}</div>
            <p className="eyebrow">{sectionCopy[activeTab].eyebrow}</p>
            <h1>{sectionCopy[activeTab].title}<span>.</span></h1>
            <p className="welcome-copy">{sectionCopy[activeTab].detail}</p>
            <div className="coming-card glass-panel">
              <span className="coming-icon">✧</span>
              <div><strong>Something thoughtful is taking shape.</strong><p>This section will grow as ZousiX gets its AI foundation.</p></div>
            </div>
          </div>
        )}
      </section>

      <nav className="bubble-nav glass-panel" aria-label="Main navigation" style={{ "--active-index": activeIndex }}>
        <span className="nav-highlight" />
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item ${activeTab === item.id ? "active" : ""}`}
            onClick={() => setActiveTab(item.id)}
            aria-current={activeTab === item.id ? "page" : undefined}
            aria-label={item.label}
          >
            <span className="nav-icon">{item.icon}</span>
            <span className="nav-label">{item.label}</span>
          </button>
        ))}
      </nav>
    </main>
  );
}
