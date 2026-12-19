import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "";
const DEFAULT_MODELS = [];
const MODEL_STORAGE_KEY = "zousix.selectedModel.v1";

function MenuIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h11M4 17h16" /></svg>; }
function GhostIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19V10a7 7 0 0 1 14 0v9l-3-2-4 2-4-2-3 2Z" /><path d="M9 10h.01M15 10h.01" /></svg>; }
function UserIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.3" /><path d="M5.5 20a6.5 6.5 0 0 1 13 0" /></svg>; }
const CHAT_STORAGE_KEY = "zousix.conversations.v1";
// Pesan asisten kosong adalah sisa stream yang terputus (mis. halaman di-refresh
// di tengah jawaban). Ia tidak pernah valid sebagai riwayat: tampilannya akan
// selamanya menjadi "Sedang berpikir", jadi dibersihkan setiap kali dimuat.
const sanitizeMessages = (list) => (Array.isArray(list) ? list : []).filter((item) =>
  item && (item.role === "user" || item.role === "assistant") && typeof item.content === "string" &&
  (item.content.trim() !== "" || (item.role === "assistant" && typeof item.jobId === "string" && item.jobId))
);
const ACTIVE_CHAT_KEY = "zousix.activeConversation.v1";
const ACTIVE_JOBS_KEY = "zousix.activeJobs.v1";
function loadActiveJobs() { try { const raw = JSON.parse(localStorage.getItem(ACTIVE_JOBS_KEY) || "{}") || {}; return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}; } catch { return {}; } }
function makeJobId() { return globalThis.crypto?.randomUUID?.() || ("job-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10)); }
function makeChatId() { return globalThis.crypto?.randomUUID?.() || ("chat-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8)); }
function makeChatTitle(value) { const title = String(value || "").trim().replace(/\s+/g, " "); return title.length > 48 ? title.slice(0, 47).trimEnd() + "…" : title; }
function ActivityDots() { return <span className="activity-dots" aria-label="Sedang mengetik"><i /><i /><i /></span>; }
function renderInlineMarkdown(value, prefix = "md") {
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|(?<!\*)\*[^*\n]+\*(?!\*)|(?<!_)_[^_\n]+_(?!_)|~~[^~]+~~|`[^`]+`)/g;
  return String(value).split(pattern).filter((part) => part !== "").map((part, index) => {
    const key = `${prefix}-${index}`;
    if ((part.startsWith("**") && part.endsWith("**")) || (part.startsWith("__") && part.endsWith("__"))) return <strong key={key}>{part.slice(2, -2)}</strong>;
    if ((part.startsWith("*") && part.endsWith("*")) || (part.startsWith("_") && part.endsWith("_"))) return <em key={key}>{part.slice(1, -1)}</em>;
    if (part.startsWith("~~") && part.endsWith("~~")) return <del key={key}>{part.slice(2, -2)}</del>;
    if (part.startsWith("`") && part.endsWith("`")) return <code className="inline-code" key={key}>{part.slice(1, -1)}</code>;
    return part;
  });
}
function MarkdownText({ value }) {
  const lines = String(value).replace(/\r/g, "").split("\n");
  const blocks = [];
  let paragraph = [];
  let list = [];
  let listType = "";
  const isTableRow = (line) => /^\s*\|?.+\|.+\|?\s*$/.test(line) && line.includes("|");
  const isTableDivider = (line) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
  const splitCells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
  const flushParagraph = () => { if (paragraph.length) { blocks.push({ type: "paragraph", lines: paragraph }); paragraph = []; } };
  const flushList = () => { if (list.length) { blocks.push({ type: listType, items: list }); list = []; listType = ""; } };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (isTableRow(line) && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
      flushParagraph(); flushList();
      const headers = splitCells(line);
      i += 1;
      const rows = [];
      while (i + 1 < lines.length && isTableRow(lines[i + 1]) && !isTableDivider(lines[i + 1])) {
        i += 1;
        rows.push(splitCells(lines[i]));
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }
    const heading = line.match(/^\s{0,3}(#{1,3})\s+(.+)$/);
    const bullet = line.match(/^\s*[-*+]\s+(.+)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (!line.trim()) { flushParagraph(); flushList(); continue; }
    if (heading) { flushParagraph(); flushList(); blocks.push({ type: "heading", level: heading[1].length, text: heading[2] }); continue; }
    if (bullet || numbered) {
      flushParagraph();
      const nextType = bullet ? "ul" : "ol";
      if (listType && listType !== nextType) flushList();
      listType = nextType;
      list.push((bullet || numbered)[1]);
      continue;
    }
    flushList();
    paragraph.push(line);
  }
  flushParagraph();
  flushList();
  return <div className="markdown-body">{blocks.map((block, index) => {
    if (block.type === "heading") {
      const Tag = block.level === 1 ? "h3" : block.level === 2 ? "h4" : "h5";
      return <Tag key={index}>{renderInlineMarkdown(block.text, `h${index}`)}</Tag>;
    }
    if (block.type === "ul" || block.type === "ol") {
      const Tag = block.type;
      return <Tag key={index}>{block.items.map((item, itemIndex) => <li key={itemIndex}>{renderInlineMarkdown(item, `l${index}-${itemIndex}`)}</li>)}</Tag>;
    }
    if (block.type === "table") return <div className="markdown-table-wrap" key={index}><table className="markdown-table"><thead><tr>{block.headers.map((cell, cellIndex) => <th key={cellIndex}>{renderInlineMarkdown(cell, `th${index}-${cellIndex}`)}</th>)}</tr></thead><tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{block.headers.map((_, cellIndex) => <td key={cellIndex}>{renderInlineMarkdown(row[cellIndex] || "", `td${index}-${rowIndex}-${cellIndex}`)}</td>)}</tr>)}</tbody></table></div>;
    return <p key={index}>{block.lines.map((line, lineIndex) => <React.Fragment key={lineIndex}>{lineIndex > 0 && <br />}{renderInlineMarkdown(line, `p${index}-${lineIndex}`)}</React.Fragment>)}</p>;
  })}</div>;
}

async function copyText(value) {
  try { await navigator.clipboard.writeText(value); return true; } catch {
    const t = document.createElement("textarea");
    t.value = value; t.style.cssText = "position:fixed;left:-9999px";
    document.body.appendChild(t); t.select();
    const ok = document.execCommand("copy"); t.remove(); return ok;
  }
}
function downloadFile(name, code) {
  const url = URL.createObjectURL(new Blob([code], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function CopyButton({ text, label = "Salin" }) {
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return; const id = setTimeout(() => setDone(false), 1800); return () => clearTimeout(id); }, [done]);
  return <button type="button" className={`zx-copy${done ? " is-done" : ""}`} onClick={async () => setDone(await copyText(text))}>
    <span className="zx-copy-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15V6a2 2 0 0 1 2-2h8" /></svg><CheckIcon /></span>
    <span aria-live="polite">{done ? "Tersalin" : label}</span>
  </button>;
}
function FileCard({ file, live = false, onOpen }) {
  const ext = file.filename.split(".").pop().toUpperCase();
  return <div className="zx-file">
    <button type="button" className="zx-file-open" onClick={() => onOpen(file)}>
      <span className="zx-file-paper" aria-hidden="true">{"</>"}</span>
      <span className="zx-file-meta"><strong>{file.filename}</strong><small>{live ? <span className="zx-file-status"><i />Menulis kode</span> : `Kode · ${ext}`}</small></span>
    </button>
    <button type="button" className="zx-file-download" onClick={() => downloadFile(file.filename, file.code)}>Unduh</button>
  </div>;
}

function MessageContent({ content, live = false, onOpenFile }) {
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
    const language = info.split(/\s+/)[0]?.toLowerCase() || "text";
    if (language === "html" || /\.html?$/i.test(filename)) parts.push({ type: "html", filename: filename || "index.html", code, language });
    else if (filename) parts.push({ type: "file", filename, code, language });
    else parts.push({ type: "code", code, language });
    cursor = pattern.lastIndex;
  }
  if (cursor < content.length) parts.push({ type: "text", value: content.slice(cursor) });
  return <div className="message-content">{parts.map((part, index) => {
    if (part.type === "html" || part.type === "file") return <FileCard key={index} live={live && index === parts.length - 1} file={{ filename: part.filename, code: part.code, language: part.type === "html" ? "html" : part.language }} onOpen={onOpenFile} />;
    if (part.type === "code") return <div className="zx-code" key={index}><div className="zx-code-head"><span>{part.language}</span><CopyButton text={part.code} /></div><pre><code>{part.code}</code></pre></div>;
    return <div className="message-prose" key={index}><MarkdownText value={part.value} /></div>;
  })}</div>;
}
function ThumbUpIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 21v-9H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h3m0 16h9.6a2 2 0 0 0 2-1.6l1.1-6A2 2 0 0 0 17.7 11H14l.7-3.6A2.4 2.4 0 0 0 12.4 5L7 12v9Z" /></svg>; }
function ThumbDownIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(180 12 12)"><path d="M7 21v-9H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h3m0 16h9.6a2 2 0 0 0 2-1.6l1.1-6A2 2 0 0 0 17.7 11H14l.7-3.6A2.4 2.4 0 0 0 12.4 5L7 12v9Z" /></g></svg>; }
const FEEDBACK_KEY = "zousix.feedback.v1";
function loadFeedback() { try { return JSON.parse(localStorage.getItem(FEEDBACK_KEY) || "{}") || {}; } catch { return {}; } }
function AssistantMessage({ content, streaming, messageId, onOpenFile }) {
  const shownRef = useRef(streaming ? 0 : content.length);
  const [shown, setShown] = useState(shownRef.current);
  const [feedback, setFeedback] = useState(() => (messageId ? loadFeedback()[messageId] || "" : ""));
  useEffect(() => {
    if (shownRef.current >= content.length) { if (shown !== content.length) setShown(content.length); return; }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { shownRef.current = content.length; setShown(content.length); return; }
    let raf = 0; let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(64, now - last); last = now;
      const backlog = content.length - shownRef.current;
      if (backlog <= 0) return;
      // Mengalir mengikuti frame: backlog besar mengejar cepat, ekor kecil melambat halus.
      const step = Math.max(1, Math.round(backlog * Math.min(.32, dt / 90)));
      shownRef.current = Math.min(content.length, shownRef.current + step);
      setShown(shownRef.current);
      if (shownRef.current < content.length) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [content]);
  const typing = streaming || shown < content.length;
  const chooseFeedback = (value) => {
    if (!messageId) return;
    const next = feedback === value ? "" : value;
    setFeedback(next);
    try { const all = loadFeedback(); if (next) all[messageId] = next; else delete all[messageId]; localStorage.setItem(FEEDBACK_KEY, JSON.stringify(all)); } catch {}
  };
  return <article className={`assistant-message${typing ? " is-typing" : ""}`}>
    {content ? <MessageContent content={content.slice(0, shown)} live={typing} onOpenFile={onOpenFile} /> : <div className="zx-thinking"><SparkMark /><span>{streaming ? "Sedang menulis jawaban di latar belakang…" : "Belum ada jawaban"}</span></div>}
    {!typing && content && <div className="zx-actions">
      <CopyButton text={content} />
      <button type="button" className={`zx-vote${feedback === "like" ? " is-on" : ""}`} aria-pressed={feedback === "like"} aria-label="Jawaban ini membantu" title="Membantu" onClick={() => chooseFeedback("like")}><ThumbUpIcon /></button>
      <button type="button" className={`zx-vote${feedback === "dislike" ? " is-on" : ""}`} aria-pressed={feedback === "dislike"} aria-label="Jawaban ini kurang membantu" title="Kurang membantu" onClick={() => chooseFeedback("dislike")}><ThumbDownIcon /></button>
    </div>}
  </article>;
}
function PlusIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>; }
function ChevronIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>; }
function RightArrowIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" /></svg>; }
function CheckIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>; }
function prettyModel(id) {
  const upper = new Set(["gpt", "glm"]);
  return id.split("-").map((part) => upper.has(part) ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}
function SendIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" /></svg>; }
function SparkMark() { return <svg viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M32 7c8 10 8 17 0 25C24 24 24 17 32 7Z" /><path d="M57 32c-10 8-17 8-25 0 8-8 15-8 25 0Z" /><path d="M32 57c-8-10-8-17 0-25 8 8 8 15 0 25Z" /><path d="M7 32c10-8 17-8 25 0-8 8-15 8-25 0Z" /><path d="M32 25v14M25 32h14" opacity=".7" /></g></svg>; }
function StarIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.6 2.5 5.1 5.6.7-4.1 3.9 1.1 5.5L12 16.1l-5.1 2.7L8 13.3 3.9 9.4l5.6-.7L12 3.6Z" /></svg>; }
function PinIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l1 7 3 3v2H5v-2l3-3 1-7Z" /><path d="M12 16v5" /></svg>; }
function TrashIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7m5 4v6m4-6v6" /></svg>; }
function SearchIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.8-3.8" /></svg>; }
function McpIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.2" /><circle cx="19" cy="5.5" r="2.2" /><circle cx="19" cy="18.5" r="2.2" /><path d="M7.2 10.8 16.8 6.7M7.2 13.2l9.6 4.1" /></svg>; }
function greetNow() {
  const now = new Date(); const h = now.getHours();
  const part = h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 19 ? "Selamat sore" : "Selamat malam";
  const date = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long" }).format(now);
  return { part, date };
}
function Sidebar({ closing, conversations, activeId, pinnedIds, query, deletedChat, onQueryChange, onTogglePin, onDeleteChat, onUndoDelete, onClose, onFinishClose, onNewChat, onOpenChat, onOpenMcp }) {
  const panelRef = useRef(null);
  const dragRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const greet = greetNow();
  const q = query.trim().toLowerCase();
  const filtered = q ? conversations.filter((chat) => String(chat.title || "").toLowerCase().includes(q)) : conversations;
  const pinned = filtered.filter((chat) => pinnedIds.includes(chat.id));
  const recent = filtered.filter((chat) => !pinnedIds.includes(chat.id));
  const handleDragStart = (event) => { if (event.pointerType === "mouse") return; dragRef.current = { x: event.clientX, y: event.clientY, active: false }; };
  const handleDragMove = (event) => {
    const drag = dragRef.current; const panel = panelRef.current;
    if (!drag || !panel) return;
    const dx = event.clientX - drag.x; const dy = event.clientY - drag.y;
    if (!drag.active) {
      if (Math.abs(dy) > 9 && Math.abs(dy) > Math.abs(dx)) { dragRef.current = null; return; }
      if (dx > -9) return;
      drag.active = true; setDragging(true); panel.setPointerCapture?.(event.pointerId);
    }
    panel.style.transform = `translateX(${Math.min(0, dx)}px)`;
  };
  const handleDragEnd = (event) => {
    const drag = dragRef.current; const panel = panelRef.current;
    dragRef.current = null;
    if (!drag?.active || !panel) return;
    setDragging(false);
    const dx = event.clientX - drag.x;
    panel.style.transform = "";
    if (dx < -70) onClose();
  };
  const renderChat = (chat) => (
    <div key={chat.id} className={"sidebar-chat-row" + (chat.id === activeId ? " is-active" : "")}>
      <button type="button" className="sidebar-chat-open" onClick={() => onOpenChat(chat)}><span>{chat.title || "Percakapan baru"}</span></button>
      <button type="button" className={"sidebar-chat-tool" + (pinnedIds.includes(chat.id) ? " is-on" : "")} aria-label={pinnedIds.includes(chat.id) ? "Lepas sematan" : "Sematkan percakapan"} title={pinnedIds.includes(chat.id) ? "Lepas sematan" : "Sematkan"} onClick={() => onTogglePin(chat.id)}><PinIcon /></button>
      <button type="button" className="sidebar-chat-tool is-danger" aria-label="Hapus percakapan" title="Hapus" onClick={() => onDeleteChat(chat)}><TrashIcon /></button>
    </div>
  );
  return (
    <div className={`sidebar-layer${closing ? " is-closing" : ""}`} onClick={onClose}>
      <aside ref={panelRef} className={`sidebar-panel${dragging ? " is-dragging" : ""}`} role="dialog" aria-modal="true" aria-label="Menu ZousiX"
        onClick={(event) => event.stopPropagation()}
        onAnimationEnd={(event) => { if (closing && event.target === event.currentTarget) onFinishClose(); }}
        onPointerDown={handleDragStart} onPointerMove={handleDragMove} onPointerUp={handleDragEnd} onPointerCancel={handleDragEnd}>
        <div className="sidebar-head">
          <div className="sidebar-greet"><strong>{greet.part}</strong><span>{greet.date}</span></div>
          <div className="sidebar-brand">ZousiX</div>
        </div>
        <nav className="sidebar-sections" aria-label="Navigasi utama">
          <button className="sidebar-item" style={{ "--item-index": 0 }} type="button" onClick={() => { onNewChat(); onClose(); }}><SidebarIcon type="chat" /><span>Chat baru</span></button>
          <button className="sidebar-item" style={{ "--item-index": 1 }} type="button" onClick={onClose}><SidebarIcon type="code" /><span>Code</span></button>
          <button className="sidebar-item" style={{ "--item-index": 2 }} type="button" onClick={onOpenMcp}><SidebarIcon type="mcp" /><span>MCP</span><span className="sidebar-item-badge">Tools</span></button>
        </nav>
        <label className="sidebar-search"><SearchIcon /><input value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="Cari percakapan..." aria-label="Cari percakapan" /></label>
        <div className="sidebar-conversations">
          {pinned.length > 0 && <><div className="sidebar-conversations-heading">Disematkan</div>{pinned.map(renderChat)}</>}
          <div className="sidebar-conversations-heading">Percakapan</div>
          {recent.length ? recent.map(renderChat) : <p className="sidebar-empty">{q ? "Tidak ada percakapan yang cocok dengan pencarian." : "Belum ada percakapan"}</p>}
        </div>
        {deletedChat && <div className="sidebar-undo" role="status"><span>Percakapan dihapus</span><button type="button" onClick={onUndoDelete}>Urungkan</button></div>}
        <button className="sidebar-profile" type="button" aria-label="Profil pengguna" onClick={onClose}><span className="profile-avatar">E</span><span className="sidebar-profile-text"><strong>Z Ell</strong><small>Ruang kerja lokal</small></span></button>
      </aside>
    </div>
  );
}
function SidebarIcon({ type }) {
  if (type === "chat") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.5-3A7.5 7.5 0 1 1 20 11.5Z" /></svg>;
  if (type === "settings") return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.1 1.8-1.7 2.9-2.1-.5a7.8 7.8 0 0 1-1.7 1l-.6 2.1h-3.4l-.6-2.1a7.8 7.8 0 0 1-1.7-1l-2.1.5L5 16.9l1.1-1.8A7.5 7.5 0 0 1 6 13.2l-2-1.1V8.7l2-1.1a7.5 7.5 0 0 1 .6-1.9L5.5 3.9 7.2 1l2.1.5a7.8 7.8 0 0 1 1.7-1L11.6-1h3.4l.6 2.1a7.8 7.8 0 0 1 1.7 1l2.1-.5 1.7 2.9L20 6.3a7.5 7.5 0 0 1 .6 1.9l2 1.1v3.4l-2 1.1a7.5 7.5 0 0 1-1.2 1.2Z" transform="translate(-1 1) scale(.96)" /></svg>;
  if (type === "mcp") return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.2" /><circle cx="19" cy="5.5" r="2.2" /><circle cx="19" cy="18.5" r="2.2" /><path d="M7.2 10.8 16.8 6.7M7.2 13.2l9.6 4.1" /></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5-6 7 6 7m8-14 6 7-6 7m-2-16-4 18" /></svg>;
}

function ProviderMark({ id }) {
  if (id === "github") return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M12 .7a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.5-1.4-1.3-1.7-1.3-1.7-1.1-.8.1-.8.1-.8 1.2.1 1.9 1.3 1.9 1.3 1.1 1.9 2.9 1.3 3.6 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.4-5.5-6 0-1.3.5-2.4 1.2-3.2 0-.3-.5-1.6.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.8 18.3 5 18.3 5c.6 1.6.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.7-5.5 6 .4.3.8.9.8 1.9v2.8c0 .3.2.7.8.6A12 12 0 0 0 12 .7Z"/></svg>;
  if (id === "vercel") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 4 9 16H3l9-16Z"/></svg>;
  if (id === "expo") return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M12 2.6c2.1 3.8 3.6 7.7 4.6 11.1.7 2.5 1.8 4.3 3.5 5.5-2.7.5-5.4.8-8.1.8s-5.4-.3-8.1-.8c1.7-1.2 2.8-3 3.5-5.5C8.4 10.3 9.9 6.4 12 2.6Z"/><path d="M8.7 18.1c1.1-1.3 2.2-3 3.3-5.3 1.1 2.3 2.2 4 3.3 5.3" /></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M12 2.8c2.8 0 5 2 5 4.6 0 .4 0 .7-.1 1 1.8.8 3.1 2.7 3.1 4.9 0 3-2.3 5.3-5.2 5.3-.7 1.5-1.7 2.4-2.8 2.4s-2.1-.9-2.8-2.4C6.4 18.6 4 16.3 4 13.3c0-2.2 1.3-4.1 3.1-4.9-.1-.3-.1-.6-.1-1C7 4.8 9.2 2.8 12 2.8Z"/><circle cx="9.3" cy="10.7" r="1" fill="var(--bg)" stroke="none"/><circle cx="14.7" cy="10.7" r="1" fill="var(--bg)" stroke="none"/><path d="M9.4 14.3c.9.6 1.7.8 2.6.8s1.7-.2 2.6-.8" stroke="var(--bg)" /></svg>;
}

function McpPage({ onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [connectingId, setConnectingId] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    fetch(`${API_BASE}/api/mcp`)
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Backend tidak merespons")))
      .then((payload) => setData(payload))
      .catch((err) => setError(err.message || "Gagal memuat MCP"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);
  const providers = Array.isArray(data?.providers) ? data.providers.filter((provider) => ["expo", "godot-android"].includes(provider.id)) : [];
  const connectedCount = providers.filter((provider) => provider.connected).length;

  const connectProvider = async (provider) => {
    setConnectingId(provider.id);
    setError("");
    try {
      const response = await fetch(`${API_BASE}/api/mcp/connect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: provider.id })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Koneksi provider gagal diperiksa");
      await load();
      if (!payload.connected) setError(payload.message || `${provider.name} belum terhubung. Atur kredensialnya di backend.`);
    } catch (err) {
      setError(err.message || "Koneksi provider gagal diperiksa");
    } finally { setConnectingId(""); }
  };

  return (
    <div className="mcp-layer">
      <section className="mcp-page" role="dialog" aria-modal="true" aria-label="MCP">
        <header className="mcp-topbar">
          <button className="mcp-back" type="button" onClick={onClose} aria-label="Kembali" title="Kembali">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>
          </button>
          <button className="mcp-refresh" type="button" onClick={load} disabled={loading} aria-label="Segarkan status" title="Segarkan status">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 3v5h-5"/></svg>
          </button>
        </header>

        <article className="mcp-tools-card">
          <div className="mcp-tools-heading">
            <span className="mcp-tools-icon"><McpIcon /></span>
            <div>
              <h1>MCP</h1>
              <strong>Expo dan Godot untuk mulai coding.</strong>
            </div>
            <span className="mcp-tools-count">{connectedCount}/{providers.length || 2} aktif</span>
          </div>

          <p className="mcp-tools-description">Status berasal dari pemeriksaan backend, bukan tampilan contoh. Gunakan tombol uji untuk memanggil endpoint resmi atau membaca proyek Godot yang dikonfigurasi.</p>

          {error && <div className="mcp-tools-alert" role="alert"><span>{error}</span><button type="button" onClick={load}>Coba lagi</button></div>}

          <div className="mcp-provider-grid" aria-busy={loading}>
            {loading && !providers.length ? [0, 1].map((item) => <div className="mcp-provider-card is-loading" key={item}><i /><b /><em /></div>) : providers.map((provider) => (
              <article className="mcp-provider-card" key={provider.id}>
                <div className="mcp-provider-main">
                  <span className={`mcp-provider-mark is-${provider.id}`}><ProviderMark id={provider.id} /></span>
                  <div>
                    <h2>{provider.name}</h2>
                    <p>{provider.kind}</p>
                  </div>
                  <span className={`mcp-provider-status${provider.connected ? " is-connected" : ""}`}><i />{provider.connected ? "Terhubung" : "Belum aktif"}</span>
                </div>
                <p className="mcp-provider-detail">{provider.detail || provider.auth}</p>
                {provider.project?.name && <p className="mcp-provider-project">Proyek: {provider.project.name}</p>}
                {provider.tools?.length > 0 && <div className="mcp-provider-capabilities">{provider.tools.slice(0, 8).map((tool) => <span key={tool}>{tool}</span>)}</div>}
                <div className="mcp-provider-capabilities">
                  {(provider.capabilities || []).map((capability) => <span key={capability}>{capability}</span>)}
                </div>
                <div className="mcp-provider-footer">
                  <small>{provider.connected ? "Siap dipakai untuk pekerjaan coding berikutnya." : "Konfigurasi dibaca dari backend saja."}</small>
                  <button type="button" onClick={() => connectProvider(provider)} disabled={connectingId === provider.id}>
                    {connectingId === provider.id ? "Menguji…" : provider.connected ? "Uji koneksi" : "Hubungkan"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}

export default function App() {
  const [prompt, setPrompt] = useState("");
  const [focused, setFocused] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [headerExpanded, setHeaderExpanded] = useState(false);
  const [conversations, setConversations] = useState(() => { try { const saved = JSON.parse(localStorage.getItem(CHAT_STORAGE_KEY) || "[]"); return Array.isArray(saved) ? saved : []; } catch { return []; } });
  const [activeConversationId, setActiveConversationId] = useState(() => localStorage.getItem(ACTIVE_CHAT_KEY) || "");
  const [messages, setMessages] = useState(() => { try { const saved = JSON.parse(localStorage.getItem(CHAT_STORAGE_KEY) || "[]"); const activeId = localStorage.getItem(ACTIVE_CHAT_KEY); return Array.isArray(saved) ? sanitizeMessages(saved.find((chat) => chat.id === activeId)?.messages) : []; } catch { return []; } });
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuClosing, setMenuClosing] = useState(false);
  const [chatQuery, setChatQuery] = useState("");
  const [pinnedIds, setPinnedIds] = useState(() => { try { return JSON.parse(localStorage.getItem("zousix.pinned.v1") || "[]") || []; } catch { return []; } });
  const [deletedChat, setDeletedChat] = useState(null);
  const deleteTimerRef = useRef(null);
  const [atBottom, setAtBottom] = useState(true);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [availableModels, setAvailableModels] = useState(DEFAULT_MODELS);
  const [model, setModel] = useState(() => localStorage.getItem(MODEL_STORAGE_KEY) || "");
  const [baseUrl, setBaseUrl] = useState("https://bansos.gratis/v1");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [providerQuota, setProviderQuota] = useState(null);
  const [limitDragging, setLimitDragging] = useState(false);
  const [fileDragging, setFileDragging] = useState(false);
  const [sending, setSending] = useState(false);
  const [activeJobs, setActiveJobs] = useState(() => loadActiveJobs());
  const [limitOpen, setLimitOpen] = useState(false);
  const [limitSheetHeight, setLimitSheetHeight] = useState(54);
  const limitDragRef = useRef(null);
  const [modelSheetHeight, setModelSheetHeight] = useState(58);
  const [modelDragging, setModelDragging] = useState(false);
  const modelDragRef = useRef(null);
  const modelSheetRef = useRef(null);
  const [mcpOpen, setMcpOpen] = useState(false);
  const dropdownTimerRef = useRef(null);
  const [fileViewer, setFileViewer] = useState(null);
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [fileSheetHeight, setFileSheetHeight] = useState(88);
  const fileDragRef = useRef(null);
  const fileCodeRef = useRef(null);
  const conversationRef = useRef(null);
  const wasAtBottomRef = useRef(true);
  const dockRef = useRef(null);
  const inputRef = useRef(null);
  const sidebarCloseTimerRef = useRef(null);
  const scrolledRef = useRef(false);
  const jobWatchersRef = useRef(new Map());
  const messagesRef = useRef([]);
  const activeConversationIdRef = useRef("");
  const activeJobsRef = useRef(loadActiveJobs());

  // PENTING: tidak ada abort saat tab disembunyikan/ditutup. Backend job harus
  // terus menulis walaupun halaman ditinggalkan; browser hanya menyambung lagi
  // untuk menampilkan hasil terakhir saat user kembali.
  useEffect(() => () => window.clearTimeout(sidebarCloseTimerRef.current), []);

  // Android Chrome dapat menggeser visual viewport saat keyboard terbuka.
  // Kompensasi offsetTop agar header tetap berada di tepi atas area yang benar-benar terlihat.
  useEffect(() => {
    const viewport = window.visualViewport;
    const updateVisibleTop = () => {
      const offset = viewport ? viewport.offsetTop : 0;
      document.documentElement.style.setProperty("--visual-viewport-offset", `${Math.max(0, offset)}px`);
    };
    updateVisibleTop();
    viewport?.addEventListener("resize", updateVisibleTop);
    viewport?.addEventListener("scroll", updateVisibleTop);
    window.addEventListener("scroll", updateVisibleTop, { passive: true });
    window.addEventListener("resize", updateVisibleTop);
    return () => {
      viewport?.removeEventListener("resize", updateVisibleTop);
      viewport?.removeEventListener("scroll", updateVisibleTop);
      window.removeEventListener("scroll", updateVisibleTop);
      window.removeEventListener("resize", updateVisibleTop);
      document.documentElement.style.removeProperty("--visual-viewport-offset");
    };
  }, []);

  // Kartu terbuka saat input fokus, ada teks, atau salah satu menu (+ / model) terbuka.
  // Tertutup = kembali jadi pil kecil.
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => { activeConversationIdRef.current = activeConversationId; }, [activeConversationId]);
  useEffect(() => {
    activeJobsRef.current = activeJobs;
    try { localStorage.setItem(ACTIVE_JOBS_KEY, JSON.stringify(activeJobs)); } catch {}
  }, [activeJobs]);

  useEffect(() => {
    setSending(Object.values(activeJobsRef.current).some((job) => job.conversationId === activeConversationId && ["queued", "running"].includes(job.status)));
  }, [activeJobs, activeConversationId]);

  const composerOpen = focused || prompt.length > 0 || toolsOpen;
  const activeConversation = conversations.find((chat) => chat.id === activeConversationId);
  const selectedModel = availableModels.find((item) => item.key === model) || availableModels[0] || null;
  const activeTitle = activeConversation?.title || makeChatTitle(messages.find((item) => item.role === "user")?.content);
  const indicatorMode = prompt.trim() ? "typing" : sending ? "thinking" : activeConversationId && messages.some((item) => item.role === "assistant") ? "saved" : "idle";
  const modelContextLimit = Number(selectedModel?.contextLimit || 0);
  const estimatedContextUsed = Math.ceil(messages.reduce((total, item) => total + String(item.content || "").length, 0) / 4);
  const estimatedContextRemaining = modelContextLimit ? Math.max(0, modelContextLimit - estimatedContextUsed) : null;
  const contextPercent = modelContextLimit ? Math.max(0, Math.min(100, Math.round((estimatedContextRemaining / modelContextLimit) * 100))) : null;
  const formatTokenCount = (value) => value == null ? "Tidak tersedia" : new Intl.NumberFormat("id-ID").format(value) + " token";

  useEffect(() => {
    if (!fileViewer || !Object.values(activeJobsRef.current).some((job) => job.conversationId === activeConversationIdRef.current && ["queued", "running"].includes(job.status))) return;
    const latest = [...messages].reverse().find((item) => item.role === "assistant")?.content || "";
    const pattern = new RegExp("\\x60{3}([^\\n]*)\\n([\\s\\S]*?)(?:\\x60{3}|$)", "g");
    let match;
    while ((match = pattern.exec(latest)) !== null) {
      const info = match[1].trim();
      const attr = info.match(new RegExp("(?:filename|file)\\s*=\\s*[\"']?([^\"'\\s]+)", "i"));
      const ext = info.match(new RegExp("\\b([\\w.-]+\\.(?:html?|css|js|jsx|ts|tsx|json|py|md|svg))\\b", "i"));
      const filename = (attr || ext)?.[1] || "";
      const code = match[2].replace(/\n$/, "");
      if (filename === fileViewer.filename && code !== fileViewer.code) {
        setFileViewer((current) => current?.filename === filename ? { ...current, code } : current);
        break;
      }
    }
  }, [messages, fileViewer]);


  // Menutup menu lampiran saat tap di luar composer atau menekan Escape.
  // Sheet model BUKAN area luar: sentuhan di daftar model adalah scroll, bukan perintah tutup.
  // Backdrop sendiri yang bertanggung jawab menutup sheet.
  useEffect(() => {
    if (!toolsOpen && !modelOpen) return;
    const close = () => {
      setToolsOpen(false);
      if (modelOpen) closeModelSheet();
    };
    const onPointerDown = (event) => {
      if (event.target instanceof Node && (dockRef.current?.contains(event.target) || modelSheetRef.current?.contains(event.target))) return;
      close();
    };
    const onKey = (event) => { if (event.key === "Escape") close(); };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [toolsOpen, modelOpen]);

  // Autosize anti-lonjak: reset ke 1 baris dulu, lalu baca scrollHeight pada frame yang sama.
  // Tanpa reset ini scrollHeight terbaca dari tinggi animasi sebelumnya dan tiap huruf menaikkan kartu.
  useLayoutEffect(() => {
    const dock = dockRef.current;
    const input = inputRef.current;
    if (!dock || !input) return;
    const lineHeight = Number.parseFloat(getComputedStyle(input).lineHeight) || 23;
    const maxHeight = Math.round(lineHeight * 5);
    if (!composerOpen || !prompt) {
      dock.style.setProperty("--text-h", `${Math.round(lineHeight)}px`);
      input.style.overflowY = "hidden";
      return;
    }
    const previousHeight = input.style.height;
    input.style.height = "auto";
    const fullHeight = input.scrollHeight;
    input.style.height = previousHeight;
    const measured = Math.min(maxHeight, Math.max(lineHeight, fullHeight));
    dock.style.setProperty("--text-h", `${Math.round(measured)}px`);
    input.style.overflowY = fullHeight > maxHeight + 1 ? "auto" : "hidden";
  }, [prompt, composerOpen]);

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

  // Realtime typing: saat file terbuka dan AI masih menulis, kode mengikuti ujung tulisan.
  useEffect(() => {
    if (!fileViewer) return;
    const el = fileCodeRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [fileViewer?.code, fileViewer]);

  const upsertActiveJob = useCallback((job) => {
    if (!job?.id) return;
    setActiveJobs((items) => {
      const previous = items[job.id];
      if (previous && previous.content === job.content && previous.status === job.status && previous.conversationId === job.conversationId) return items;
      return { ...items, [job.id]: job };
    });
  }, []);

  const removeActiveJob = useCallback((jobId) => {
    setActiveJobs((items) => { const next = { ...items }; delete next[jobId]; return next; });
  }, []);

  const applyJobToConversation = useCallback((job) => {
    if (!job?.id || !job.conversationId) return;
    const apply = (list) => {
      let changed = false;
      let next = list.map((item) => {
        if (item?.role === "assistant" && item.jobId === job.id && (item.content !== job.content || item.jobStatus !== job.status)) {
          changed = true;
          return { ...item, content: job.content || "", jobStatus: job.status, jobError: job.error || null };
        }
        return item;
      });
      const hasPlaceholder = next.some((item) => item?.jobId === job.id);
      if (!hasPlaceholder) {
        const userIndex = next.map((item, index) => ({ item, index })).filter(({ item }) => item?.role === "user").at(-1)?.index;
        const assistantMessage = { role: "assistant", content: job.content || "", jobId: job.id, jobStatus: job.status, jobError: job.error || null };
        if (typeof userIndex === "number") { next = [...next.slice(0, userIndex + 1), assistantMessage, ...next.slice(userIndex + 1)]; changed = true; }
      }
      return changed ? next : list;
    };
    const nextConversations = apply(conversations);
    if (job.conversationId === activeConversationIdRef.current) setMessages((items) => apply(items));
    if (nextConversations !== conversations) setConversations(nextConversations);
  }, [conversations]);

  const watchJob = useCallback((jobId, conversationId) => {
    if (!jobId || jobWatchersRef.current.has(jobId)) return;
    const watcher = { closed: false, source: null, timer: 0, pollFallback: null };
    jobWatchersRef.current.set(jobId, watcher);
    const finish = () => {
      watcher.closed = true;
      window.clearTimeout(watcher.timer);
      window.clearInterval(watcher.pollFallback);
      try { watcher.source?.close(); } catch {}
      jobWatchersRef.current.delete(jobId);
    };
    const apply = (job) => {
      if (!job?.id) return;
      upsertActiveJob({ ...job, conversationId: job.conversationId || conversationId, statusUrl: job.statusUrl, streamUrl: job.streamUrl });
      applyJobToConversation({ ...job, conversationId: job.conversationId || conversationId });
      if (["done", "error", "cancelled"].includes(job.status)) {
        removeActiveJob(job.id);
        finish();
        if (job.provider) {
          fetch(`${API_BASE}/api/quota?provider=${encodeURIComponent(job.provider)}`)
            .then((response) => response.ok ? response.json() : null)
            .then((data) => { if (data?.quota) setProviderQuota(data.quota); })
            .catch(() => {});
        }
      }
    };
    const pollOnce = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/chat-jobs/${encodeURIComponent(jobId)}`);
        const data = await response.json().catch(() => ({}));
        if (response.ok && data.job) apply(data.job);
        else if (response.status === 404) { removeActiveJob(jobId); finish(); }
      } catch { /* kembali online nanti; polling berikut mencoba lagi */ }
    };
    const connect = () => {
      if (watcher.closed || typeof window.EventSource === "undefined") { watcher.pollFallback = window.setInterval(pollOnce, 1800); pollOnce(); return; }
      try {
        const source = new EventSource(`${API_BASE}/api/chat-jobs/${encodeURIComponent(jobId)}/stream`);
        watcher.source = source;
        source.addEventListener("snapshot", (event) => { try { apply(JSON.parse(event.data)); } catch {} });
        source.onerror = () => {
          try { source.close(); } catch {}
          if (!watcher.closed && !watcher.pollFallback) {
            watcher.pollFallback = window.setInterval(pollOnce, 1800);
            pollOnce();
          }
        };
      } catch {
        watcher.pollFallback = window.setInterval(pollOnce, 1800);
        pollOnce();
      }
    };
    pollOnce().finally(() => { if (!watcher.closed) connect(); });
  }, [applyJobToConversation, removeActiveJob, upsertActiveJob]);

  useEffect(() => {
    const jobs = loadActiveJobs();
    for (const job of Object.values(jobs)) {
      if (job?.id && job?.conversationId) watchJob(job.id, job.conversationId);
    }
    const refresh = () => { for (const job of Object.values(activeJobsRef.current)) if (job?.id) watchJob(job.id, job.conversationId); };
    const onVisibility = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
      for (const watcher of jobWatchersRef.current.values()) {
        watcher.closed = true;
        window.clearTimeout(watcher.timer);
        window.clearInterval(watcher.pollFallback);
        try { watcher.source?.close(); } catch {}
      }
      jobWatchersRef.current.clear();
    };
  }, [watchJob]);

  function startNewChat() { setActiveConversationId(""); setMessages([]); setPrompt(""); setToolsOpen(false); setModelOpen(false); setFocused(false); }
  function scheduleDropdown(action) { action(); }
  const [closing, setClosing] = useState("");
  function animateOut(name, done) {
    window.clearTimeout(dropdownTimerRef.current);
    setClosing(name);
    dropdownTimerRef.current = window.setTimeout(() => { done(); setClosing(""); }, 240);
  }
  function openFileViewer(file) { window.clearTimeout(dropdownTimerRef.current); setClosing(""); setLimitOpen(false); setFileViewer({ ...file, view: file.language === "html" ? "preview" : "code" }); setFileMenuOpen(false); setFileSheetHeight(88); }
  function closeFileViewer() { animateOut("file", () => { setFileViewer(null); setFileMenuOpen(false); }); }
  function closeLimitSheet() { animateOut("limit", () => setLimitOpen(false)); }
  function closeModelSheet() { animateOut("model", () => setModelOpen(false)); }
  function openModelSheet() {
    window.clearTimeout(dropdownTimerRef.current);
    setClosing("");
    setToolsOpen(false);
    setFocused(false);
    inputRef.current?.blur();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.setTimeout(() => {
      setModelSheetHeight(58);
      setModelOpen(true);
    }, 180);
  }
  function chooseModel(item) {
    setModel(item.key);
    localStorage.setItem(MODEL_STORAGE_KEY, item.key);
    closeModelSheet();
  }
  function handleModelDragStart(event) {
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    modelDragRef.current = { y: event.clientY, height: modelSheetHeight, delta: 0 };
  }
  function handleModelDragMove(event) {
    if (!modelDragRef.current) return;
    const delta = modelDragRef.current.y - event.clientY;
    modelDragRef.current.delta = delta;
    setModelDragging(true);
    setModelSheetHeight(Math.max(34, Math.min(88, modelDragRef.current.height + delta / Math.max(1, window.innerHeight) * 100)));
  }
  function handleModelDragEnd() {
    if (!modelDragRef.current) return;
    const { delta, height } = modelDragRef.current;
    modelDragRef.current = null;
    setModelDragging(false);
    if (delta < -95) { closeModelSheet(); return; }
    if (delta > 75) { setModelSheetHeight(88); return; }
    const stops = [42, 58, 88];
    setModelSheetHeight(stops.reduce((best, value) => Math.abs(value - height) < Math.abs(best - height) ? value : best, stops[0]));
  }
  function handleLimitDragStart(event) {
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    limitDragRef.current = { y: event.clientY, height: limitSheetHeight, delta: 0 };
  }
  function handleLimitDragMove(event) {
    if (!limitDragRef.current) return;
    const delta = limitDragRef.current.y - event.clientY;
    limitDragRef.current.delta = delta;
    setLimitDragging(true);
    setLimitSheetHeight(Math.max(35, Math.min(88, limitDragRef.current.height + delta / Math.max(1, window.innerHeight) * 100)));
  }
  function handleLimitDragEnd() {
    if (!limitDragRef.current) return;
    const { delta } = limitDragRef.current;
    limitDragRef.current = null;
    setLimitDragging(false);
    if (delta < -95) { closeLimitSheet(); return; }
    if (delta > 75) { setLimitSheetHeight(88); return; }
    const stops = [42, 58, 88];
    setLimitSheetHeight(stops.reduce((best, value) => Math.abs(value - limitSheetHeight) < Math.abs(best - limitSheetHeight) ? value : best, stops[0]));
  }
  function handleFileDragStart(event) {
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    fileDragRef.current = { y: event.clientY, height: fileSheetHeight, delta: 0 };
  }
  function handleFileDragMove(event) {
    if (!fileDragRef.current) return;
    const delta = fileDragRef.current.y - event.clientY;
    fileDragRef.current.delta = delta;
    setFileSheetHeight(Math.max(45, Math.min(96, fileDragRef.current.height + delta / Math.max(1, window.innerHeight) * 100)));
  }
  function handleFileDragEnd() {
    if (!fileDragRef.current) return;
    const { delta } = fileDragRef.current;
    fileDragRef.current = null;
    setFileDragging(false);
    // Swipe down closes the sheet; swipe up expands it. Small drags snap to the nearest stop.
    if (delta < -105) {
      closeFileViewer();
      return;
    }
    if (delta > 85) {
      setFileSheetHeight(96);
      return;
    }
    const stops = [60, 88, 96];
    setFileSheetHeight(stops.reduce((best, value) => Math.abs(value - fileSheetHeight) < Math.abs(best - fileSheetHeight) ? value : best, stops[0]));
  }
  function openConversation(chat) { setActiveConversationId(chat.id); setMessages(sanitizeMessages(chat.messages)); setPrompt(""); setToolsOpen(false); setModelOpen(false); setMenuClosing(true); }

  useEffect(() => {
    const box = conversationRef.current;
    const list = box?.firstElementChild;
    if (!list) return;
    const observer = new ResizeObserver(() => { if (wasAtBottomRef.current) box.scrollTop = box.scrollHeight; });
    observer.observe(list);
    return () => observer.disconnect();
  }, [messages.length === 0]);

  useEffect(() => { try { localStorage.setItem("zousix.pinned.v1", JSON.stringify(pinnedIds)); } catch {} }, [pinnedIds]);

  // Ambil sisa limit asli provider saat panel limit dibuka / model berganti.
  useEffect(() => {
    if (!limitOpen || !selectedModel?.provider) return;
    let cancelled = false;
    fetch(`${API_BASE}/api/quota?provider=${encodeURIComponent(selectedModel.provider)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (!cancelled) setProviderQuota(data?.quota || null); })
      .catch(() => { if (!cancelled) setProviderQuota(null); });
    return () => { cancelled = true; };
  }, [limitOpen, selectedModel?.provider]);

  useEffect(() => {
    fetch(`${API_BASE}/api/config`).then((r) => r.ok ? r.json() : null).then((data) => {
      const catalog = Array.isArray(data?.providers)
        ? data.providers.flatMap((provider) => (provider.models || []).map((item) => ({
            id: item.id, name: item.name || prettyModel(item.id), provider: provider.id,
            providerName: provider.name, contextLimit: item.contextLimit || null, maxOutput: item.maxOutput || null, key: `${provider.id}::${item.id}`
          })))
        : [];
      setAvailableModels(catalog);
      const saved = localStorage.getItem(MODEL_STORAGE_KEY);
      setModel(saved && catalog.some((item) => item.key === saved) ? saved : (catalog[0]?.key || ""));
    }).catch(() => {});
  }, []);
  const togglePin = (chatId) => setPinnedIds((ids) => ids.includes(chatId) ? ids.filter((id) => id !== chatId) : [chatId, ...ids]);
  const requestDeleteChat = (chat) => {
    window.clearTimeout(deleteTimerRef.current);
    setDeletedChat(chat);
    setConversations((items) => items.filter((item) => item.id !== chat.id));
    setPinnedIds((ids) => ids.filter((id) => id !== chat.id));
    if (chat.id === activeConversationId) { setActiveConversationId(""); setMessages([]); }
    deleteTimerRef.current = window.setTimeout(() => setDeletedChat(null), 5000);
  };
  const undoDeleteChat = () => {
    if (!deletedChat) return;
    window.clearTimeout(deleteTimerRef.current);
    setConversations((items) => [deletedChat, ...items.filter((item) => item.id !== deletedChat.id)]);
    setDeletedChat(null);
  };
  function closeSidebar() {
    if (menuClosing) return;
    setMenuClosing(true);
    window.clearTimeout(sidebarCloseTimerRef.current);
    sidebarCloseTimerRef.current = window.setTimeout(() => { setMenuOpen(false); setMenuClosing(false); }, 260);
  }
  async function sendMessage(event) {
    event.preventDefault();
    const content = prompt.trim();
    if (!content || sending || !selectedModel) return;
    wasAtBottomRef.current = true;
    const conversationId = activeConversationId || makeChatId();
    if (!activeConversationId) { setActiveConversationId(conversationId); activeConversationIdRef.current = conversationId; }
    const jobId = makeJobId();
    const history = sanitizeMessages([...messages, { role: "user", content }])
      .map((item) => ({ role: item.role, content: item.content }))
      .slice(-40);
    const userMessage = { role: "user", content };
    const assistantPlaceholder = { role: "assistant", content: "", jobId, jobStatus: "queued", jobError: null };
    const initialJob = {
      id: jobId,
      conversationId,
      provider: selectedModel.provider,
      model: selectedModel.id,
      content: "",
      status: "queued",
      error: null,
      statusUrl: `/api/chat-jobs/${encodeURIComponent(jobId)}`,
      streamUrl: `/api/chat-jobs/${encodeURIComponent(jobId)}/stream`
    };
    setMessages((items) => [...items, userMessage, assistantPlaceholder]);
    setConversations((items) => {
      const existing = items.find((chat) => chat.id === conversationId);
      const title = existing?.title || makeChatTitle(content);
      const chat = { id: conversationId, title, messages: [...sanitizeMessages(existing?.messages || messages), userMessage, assistantPlaceholder], updatedAt: Date.now() };
      return [chat, ...items.filter((item) => item.id !== conversationId)];
    });
    setPrompt(""); setToolsOpen(false); setModelOpen(false);
    upsertActiveJob(initialJob);

    try {
      const response = await fetch(`${API_BASE}/api/chat-jobs`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientJobId: jobId,
          conversationId,
          message: content,
          provider: selectedModel.provider,
          model: selectedModel.id,
          messages: history,
          isFirstReply: history.length === 1
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.job) throw new Error(data.error || "Gagal membuat pekerjaan AI di server.");
      upsertActiveJob({ ...data.job, conversationId: data.job.conversationId || conversationId });
      applyJobToConversation({ ...data.job, conversationId: data.job.conversationId || conversationId });
      // Browser kini hanya mengamati job. SSE/EventSource atau polling dapat
      // terputus-putus tanpa membatalkan pekerjaan server.
      watchJob(data.job.id, data.job.conversationId || conversationId);
    } catch (error) {
      const messageText = `Gagal menghubungi AI: ${error.message || "Permintaan gagal."}`;
      const failedJob = { ...initialJob, content: messageText, status: "error", error: error.message || "Permintaan gagal.", completedAt: Date.now() };
      applyJobToConversation(failedJob);
      removeActiveJob(jobId);
    }
  }

  const stopActiveJob = async () => {
    const job = [...Object.values(activeJobsRef.current)].reverse().find((item) => item.conversationId === activeConversationIdRef.current && ["queued", "running"].includes(item.status));
    if (!job?.id) return;
    try {
      const response = await fetch(`${API_BASE}/api/chat-jobs/${encodeURIComponent(job.id)}/cancel`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Dihentikan oleh pengguna." })
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.job) { applyJobToConversation(data.job); removeActiveJob(job.id); }
    } catch {
      removeActiveJob(job.id);
    }
  };

  return (
    <main className="app-shell">
      <header className={`topbar${scrolled && !headerExpanded ? " is-scrolled" : ""}${menuOpen ? " is-sidebar-open" : ""}${limitOpen || fileViewer || mcpOpen ? " is-dropdown-open" : ""}`}>
        <span className="topbar-bg" aria-hidden="true" />
        {scrolled && !headerExpanded && <button className="topbar-restore" type="button" aria-label="Perbesar header — ketuk untuk membuka kembali" aria-expanded={false} title="Ketuk untuk memperbesar header" onClick={() => setHeaderExpanded(true)}><SparkMark /></button>}
        <button className="icon-button menu-button" type="button" aria-label="Buka sidebar" aria-expanded={menuOpen} onClick={() => { setMenuClosing(false); setMenuOpen(true); }}><MenuIcon /></button>
        {scrolled
          ? (headerExpanded
            ? <button className={`conversation-indicator is-toggle is-${indicatorMode}`} type="button" aria-label="Tutup header — ketuk buletan untuk mengecilkan lagi" aria-expanded="true" title="Ketuk untuk mengecilkan header" onClick={() => setHeaderExpanded(false)}>{indicatorMode === "typing" ? <ActivityDots /> : indicatorMode === "saved" ? <span className="indicator-title" key={activeTitle}>{activeTitle}</span> : <span className="indicator-avatar"><SparkMark /></span>}</button>
            : <div className={`conversation-indicator is-${indicatorMode}`} aria-live="polite">{indicatorMode === "typing" ? <ActivityDots /> : indicatorMode === "saved" ? <span className="indicator-title" key={activeTitle}>{activeTitle}</span> : <span className="indicator-avatar"><SparkMark /></span>}</div>)
          : <button className={`conversation-indicator is-toggle is-${indicatorMode}`} type="button" aria-label="Perkecil header — ketuk buletan tengah" aria-expanded="false" title="Ketuk untuk mengecilkan header" onClick={() => { scrolledRef.current = true; setScrolled(true); setHeaderExpanded(false); }}>{indicatorMode === "typing" ? <ActivityDots /> : indicatorMode === "saved" ? <span className="indicator-title" key={activeTitle}>{activeTitle}</span> : <span className="indicator-avatar"><SparkMark /></span>}</button>}
        <button className="limit-indicator-button" type="button" aria-label="Lihat sisa limit model" aria-expanded={limitOpen} onClick={() => scheduleDropdown(() => setLimitOpen((open) => !open))}><span className="limit-indicator-number">{contextPercent == null ? "—" : `${contextPercent}%`}</span><span className="limit-indicator-track"><i style={{ width: `${contextPercent ?? 0}%` }} /></span></button>
      </header>

      {limitOpen && (
        <div className={`limit-sheet-backdrop${closing === "limit" ? " is-closing" : ""}`} onClick={closeLimitSheet}>
          <section className={`limit-sheet${limitDragging ? " is-dragging" : ""}`} style={{ height: `${limitSheetHeight}dvh` }} role="dialog" aria-modal="true" aria-label="Informasi limit model" onClick={(event) => event.stopPropagation()}>
            <div className="limit-sheet-handle" role="slider" aria-label="Geser untuk mengubah ukuran panel limit" aria-valuemin={35} aria-valuemax={88} aria-valuenow={Math.round(limitSheetHeight)} onPointerDown={handleLimitDragStart} onPointerMove={handleLimitDragMove} onPointerUp={handleLimitDragEnd} onPointerCancel={handleLimitDragEnd} />
            <div className="limit-sheet-heading">
              <div><span className="limit-sheet-eyebrow">Sisa konteks</span><h2>Limit model</h2></div>
              <button className="settings-close" type="button" aria-label="Tutup panel limit" onClick={closeLimitSheet}>×</button>
            </div>
            <div className="limit-model-name">{selectedModel?.name || "Belum ada model"}<span>{selectedModel?.providerName || "Provider tidak diketahui"}</span></div>
            <div className="limit-ring-wrap">
              <div className="limit-ring" role="img" aria-label={contextPercent == null ? "Sisa konteks belum tersedia" : `Sisa konteks ${contextPercent} persen`}>
                <svg viewBox="0 0 92 92" aria-hidden="true"><circle className="limit-ring-track" cx="46" cy="46" r="40" /><circle className="limit-ring-value" cx="46" cy="46" r="40" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - (contextPercent ?? 0)} /></svg>
                <div className="limit-ring-label"><strong>{contextPercent == null ? "—" : `${contextPercent}%`}</strong><span>tersisa</span></div>
              </div>
              <div className="limit-ring-caption">Perkiraan sisa konteks percakapan ini</div>
            </div>
            <div className="limit-stats">
              <div><span>Sisa konteks percakapan</span><strong>{formatTokenCount(estimatedContextRemaining)}</strong></div>
              <div><span>Kapasitas konteks model</span><strong>{formatTokenCount(modelContextLimit || null)}</strong></div>
              <div><span>Perkiraan terpakai</span><strong>{formatTokenCount(modelContextLimit ? estimatedContextUsed : null)}</strong></div>
              <div><span>Maks. output</span><strong>{formatTokenCount(selectedModel?.maxOutput || null)}</strong></div>
            </div>
            <div className="limit-provider-box">
              <div className="limit-provider-head"><span>Sisa limit API key</span><strong>{selectedModel?.providerName || "Provider"}</strong></div>
              {providerQuota ? <div className="limit-provider-grid">
                <div><span>Sisa request</span><strong>{providerQuota.remainingRequests == null ? "Tidak dilaporkan" : `${new Intl.NumberFormat("id-ID").format(providerQuota.remainingRequests)}${providerQuota.limitRequests != null ? ` / ${new Intl.NumberFormat("id-ID").format(providerQuota.limitRequests)}` : ""}`}</strong></div>
                <div><span>Sisa token</span><strong>{providerQuota.remainingTokens == null ? "Tidak dilaporkan" : `${new Intl.NumberFormat("id-ID").format(providerQuota.remainingTokens)}${providerQuota.limitTokens != null ? ` / ${new Intl.NumberFormat("id-ID").format(providerQuota.limitTokens)}` : ""}`}</strong></div>
              </div> : <p className="limit-provider-empty">Provider belum mengirim data limit untuk API key ini. Kirim satu pesan dulu, lalu buka panel ini lagi. ZousiX tidak menebak angka kuota.</p>}
            </div>
            <p className="limit-sheet-note">Sisa konteks dihitung dari teks percakapan. Sisa limit API key dibaca dari header rate-limit yang benar-benar dikirim provider pada respons terakhir.</p>
          </section>
        </div>
      )}

      {menuOpen && <Sidebar closing={menuClosing} conversations={conversations} activeId={activeConversationId} pinnedIds={pinnedIds} query={chatQuery} deletedChat={deletedChat} onQueryChange={setChatQuery} onTogglePin={togglePin} onDeleteChat={requestDeleteChat} onUndoDelete={undoDeleteChat} onClose={closeSidebar} onFinishClose={() => { window.clearTimeout(sidebarCloseTimerRef.current); setMenuOpen(false); setMenuClosing(false); setChatQuery(""); }} onNewChat={startNewChat} onOpenChat={openConversation} onOpenMcp={() => { closeSidebar(); window.setTimeout(() => setMcpOpen(true), 180); }} />}

      {mcpOpen && <McpPage onClose={() => setMcpOpen(false)} />}

      {fileViewer && (
        <div className={`file-viewer-backdrop${closing === "file" ? " is-closing" : ""}`} onClick={closeFileViewer}>
          <section className={`file-viewer-sheet${fileDragging ? " is-dragging" : ""}`} style={{ height: `${fileSheetHeight}dvh` }} role="dialog" aria-modal="true" aria-label={`File ${fileViewer.filename}`} onClick={(event) => event.stopPropagation()}>
            <div className="file-viewer-toolbar"><button className="file-viewer-more" type="button" aria-label="Menu file" onClick={() => setFileMenuOpen((open) => !open)}>•••</button><span className="file-viewer-handle" role="slider" aria-label="Tarik ke bawah untuk menutup panel kode" aria-valuemin={45} aria-valuemax={96} aria-valuenow={Math.round(fileSheetHeight)} onPointerDown={handleFileDragStart} onPointerMove={handleFileDragMove} onPointerUp={handleFileDragEnd} onPointerCancel={handleFileDragEnd} /><strong className="file-viewer-top-name">{fileViewer.filename}</strong>{sending && <span className="zx-live-dot" aria-label="AI sedang menulis kode ini">Menulis</span>}</div>
            {fileMenuOpen && <div className="file-viewer-menu"><CopyButton text={fileViewer.code} /><button type="button" onClick={() => { downloadFile(fileViewer.filename, fileViewer.code); setFileMenuOpen(false); }}>Unduh file</button>{fileViewer.language === "html" && <button type="button" onClick={() => { setFileViewer((current) => ({ ...current, view: current.view === "preview" ? "code" : "preview" })); setFileMenuOpen(false); }}>{fileViewer.view === "preview" ? "Lihat kode" : "Lihat preview"}</button>}</div>}
            {fileViewer.language === "html" && fileViewer.view !== "code" ? <iframe className="file-viewer-preview" title={fileViewer.filename + " preview"} sandbox="allow-scripts allow-forms" srcDoc={fileViewer.code} key="live-preview" /> : <pre ref={fileCodeRef} className="file-viewer-code"><code>{fileViewer.code}</code>{sending && <span className="zx-code-caret" aria-hidden="true" />}</pre>}
          </section>
        </div>
      )}
      <section ref={conversationRef} onClick={() => { if (toolsOpen) scheduleDropdown(() => setToolsOpen(false)); }} onScroll={(event) => { const el = event.currentTarget; const nextScrolled = el.scrollTop > 72; if (nextScrolled !== scrolledRef.current) { scrolledRef.current = nextScrolled; setScrolled(nextScrolled); if (!nextScrolled) setHeaderExpanded(false); } wasAtBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 64; setAtBottom(wasAtBottomRef.current); }} className={`conversation ${messages.length ? "has-messages" : "is-empty"}`}>
        {messages.length === 0 ? <div className="welcome"><div className="welcome-symbol"><SparkMark /></div><h1>Mau mengerjakan apa hari ini?</h1></div> :
          <div className="message-list">{messages.map((message, index) => message.role === "user"
            ? <article className="user-message" key={activeConversationId + index}>{message.content}</article>
            : <AssistantMessage key={message.jobId || activeConversationId + index} messageId={`${activeConversationId}:${index}`} content={message.content} streaming={Boolean(message.jobId && ["queued", "running"].includes(message.jobStatus || ""))} onOpenFile={openFileViewer} />)}</div>}
      </section>
      {messages.length > 0 && !atBottom && <button type="button" className="jump-bottom" aria-label="Ke pesan terbaru" onClick={() => { const box = conversationRef.current; if (box) box.scrollTo({ top: box.scrollHeight, behavior: "smooth" }); }}>↓ Terbaru</button>}

      <form
        ref={dockRef}
        className={`composer-dock${composerOpen ? " is-open" : ""}`}
        onSubmit={sendMessage}
        onFocus={() => setFocused(true)}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
        onMouseDown={(event) => { if (event.target.closest("button")) event.preventDefault(); }}
      >
        <div className="composer-card">
        <div className="composer-plus-wrap">
          <button className="composer-plus" type="button" aria-label="Lampiran" aria-expanded={toolsOpen} onClick={() => scheduleDropdown(() => { if (modelOpen) closeModelSheet(); setToolsOpen((open) => !open); })}><PlusIcon /></button>
          {toolsOpen && <div className="tools-popover">Lampiran akan tersedia segera.</div>}
        </div>
        <textarea ref={inputRef} className="composer-input" value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          onPointerDown={() => { setToolsOpen(false); if (modelOpen) closeModelSheet(); }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (prompt.trim()) sendMessage(event); }
          }} placeholder="Tulis pesan untuk ZousiX..." rows={1} aria-label="Pesan untuk ZousiX" />
        <div className="composer-model-wrap">
          <button className="composer-model" type="button" aria-haspopup="dialog" aria-expanded={modelOpen} aria-label="Pilih model" tabIndex={composerOpen ? 0 : -1}
            onClick={openModelSheet}>
            <span>{selectedModel ? selectedModel.name : "Model belum tersedia"}</span><ChevronIcon />
          </button>

        </div>
        {sending
          ? <button className="composer-send is-stop" type="button" aria-label="Berhenti menjawab" title="Berhenti" onClick={stopActiveJob}><span className="composer-stop-square" aria-hidden="true" /></button>
          : <button className="composer-send" type="submit" aria-label="Kirim pesan" disabled={!prompt.trim() || !selectedModel}><SendIcon /></button>}
        </div>
      </form>

      {modelOpen && (
        <div className={`model-sheet-backdrop${closing === "model" ? " is-closing" : ""}`} onClick={closeModelSheet}>
          <section ref={modelSheetRef} className={`model-sheet${modelDragging ? " is-dragging" : ""}`} style={{ height: `${modelSheetHeight}dvh` }} role="dialog" aria-modal="true" aria-label="Pilih model" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
            <div className="model-sheet-handle" role="slider" aria-label="Geser untuk mengubah ukuran panel model" aria-valuemin={34} aria-valuemax={88} aria-valuenow={Math.round(modelSheetHeight)} onPointerDown={handleModelDragStart} onPointerMove={handleModelDragMove} onPointerUp={handleModelDragEnd} onPointerCancel={handleModelDragEnd} />
            <div className="model-sheet-heading">
              <div><span className="model-sheet-eyebrow">Model aktif</span><h2>Pilih model</h2></div>
              <button className="settings-close" type="button" aria-label="Tutup panel model" onClick={closeModelSheet}>×</button>
            </div>
            <div className="model-sheet-current" aria-live="polite">
              <span>{selectedModel ? selectedModel.name : "Model belum tersedia"}</span>
              <small>{selectedModel?.providerName || "Pilih model untuk mulai chat"}</small>
            </div>
            <div className="model-sheet-list" role="listbox" aria-label="Daftar model">
              {[...new Set(availableModels.map((item) => item.provider))].map((providerId) => {
                const providerModels = availableModels.filter((item) => item.provider === providerId);
                const providerName = providerModels[0]?.providerName || ({ groq: "Groq", openrouter: "OpenRouter", opencode: "OpenCode Zen" }[providerId]);
                return <div className="model-provider-group" key={providerId}>
                  <div className="model-provider-heading">{providerName}</div>
                  {providerModels.map((item) => <button key={item.key} type="button" role="option" aria-selected={item.key === selectedModel?.key} aria-checked={item.key === selectedModel?.key} className="model-option" onClick={() => chooseModel(item)}>
                    <span className="zx-model-text"><strong>{item.name}</strong><small>{item.contextLimit ? `Konteks ${formatTokenCount(item.contextLimit)}` : providerName}</small></span>{item.key === selectedModel?.key && <CheckIcon />}
                  </button>)}
                  {!providerModels.length && <div className="model-provider-empty">{providerId === "opencode" ? "Model gratis hanya tersedia di aplikasi OpenCode" : providerId === "openrouter" ? "Tidak ada model gratis yang tersedia" : "Tidak ada model tersedia"}</div>}
                </div>;
              })}
              {!availableModels.length && <p className="model-sheet-empty">Model belum tersedia. Periksa koneksi/backend lalu coba lagi.</p>}
            </div>
            <p className="model-sheet-note">Tarik panel ke bawah untuk menutup. Riwayat percakapan ikut dikirim saat model diganti.</p>
          </section>
        </div>
      )}
    </main>
  );
}
