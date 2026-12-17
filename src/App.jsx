import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "";
const DEFAULT_MODELS = [];
const MODEL_STORAGE_KEY = "zousix.selectedModel.v1";
const SKILLS = [
  { id: "coding", name: "Coding", detail: "Membuat dan menyusun kode yang rapi." },
  { id: "debugging", name: "Debugging", detail: "Menelusuri penyebab error dan memperbaikinya." },
  { id: "writing", name: "Writing", detail: "Menyusun tulisan yang jelas dan terstruktur." },
  { id: "analysis", name: "Analysis", detail: "Menganalisis masalah secara bertahap." }
];

function MenuIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h11M4 17h16" /></svg>; }
function GhostIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19V10a7 7 0 0 1 14 0v9l-3-2-4 2-4-2-3 2Z" /><path d="M9 10h.01M15 10h.01" /></svg>; }
function UserIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.3" /><path d="M5.5 20a6.5 6.5 0 0 1 13 0" /></svg>; }
const CHAT_STORAGE_KEY = "zousix.conversations.v1";
const ACTIVE_CHAT_KEY = "zousix.activeConversation.v1";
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

function CodeBlockCard({ code, language = "text", onOpen }) {
  const label = String(language || "text").toUpperCase();
  return <button type="button" className="code-block-card code-block-trigger" onClick={() => onOpen({ filename: `snippet.${language === "text" ? "txt" : language}`, language, code })}>
    <span className="code-block-language"><span className="code-block-mark">{"</>"}</span><span><strong>{label}</strong><small>{code.split("\n").length} baris kode · Buka editor</small></span></span>
    <span className="code-block-summary-actions"><span>Buka kode</span><ChevronIcon /></span>
  </button>;
}
function HtmlPreviewCard({ code, filename = "index.html", onOpen }) {
  return <button type="button" className="code-block-card code-block-trigger" onClick={() => onOpen({ filename, language: "html", code })}>
    <span className="code-block-language"><span className="code-block-mark">{"</>"}</span><span><strong>{filename}</strong><small>HTML · {code.split("\n").length} baris · Preview tersedia</small></span></span>
    <span className="code-block-summary-actions"><span>Buka preview</span><ChevronIcon /></span>
  </button>;
}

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
    const language = info.split(/\s+/)[0]?.toLowerCase() || "text";
    if (language === "html" || /\.html?$/i.test(filename)) parts.push({ type: "html", filename: filename || "index.html", code, language });
    else if (filename) parts.push({ type: "file", filename, code, language });
    else parts.push({ type: "code", code, language });
    cursor = pattern.lastIndex;
  }
  if (cursor < content.length) parts.push({ type: "text", value: content.slice(cursor) });
  return <div className="message-content">{parts.map((part, index) => {
    if (part.type === "html") return <HtmlPreviewCard key={index} filename={part.filename} code={part.code} onOpen={onOpenFile} />;
    if (part.type === "file") return <button className="generated-file-card" key={index} type="button" onClick={() => onOpenFile({ filename: part.filename, code: part.code, language: part.language })}><span className="generated-file-icon">{"</>"}</span><span className="generated-file-meta"><strong>{part.filename}</strong><small>{part.language.toUpperCase()} · Buka file</small></span><span className="generated-file-arrow"><RightArrowIcon /></span></button>;
    if (part.type === "code") return <CodeBlockCard key={index} language={part.language} code={part.code} onOpen={onOpenFile} />;
    return <div className="message-prose" key={index}><MarkdownText value={part.value} /></div>;
  })}</div>;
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
function SidebarIcon({ type }) {
  if (type === "chat") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.5-3A7.5 7.5 0 1 1 20 11.5Z" /></svg>;
  if (type === "skills") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2Z" /><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" /></svg>;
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
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [activeSkills, setActiveSkills] = useState(() => { try { return JSON.parse(localStorage.getItem("zousix.activeSkills.v1") || "[]"); } catch { return []; } });
  const [skillCatalog, setSkillCatalog] = useState([]);
  const [skillUrl, setSkillUrl] = useState("");
  const [skillLoading, setSkillLoading] = useState(false);
  const [skillError, setSkillError] = useState("");
  const [availableModels, setAvailableModels] = useState(DEFAULT_MODELS);
  const [model, setModel] = useState(() => localStorage.getItem(MODEL_STORAGE_KEY) || "");
  const [baseUrl, setBaseUrl] = useState("https://bansos.gratis/v1");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [testState, setTestState] = useState("idle");
  const [testMessage, setTestMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [limitOpen, setLimitOpen] = useState(false);
  const [limitSheetHeight, setLimitSheetHeight] = useState(54);
  const limitDragRef = useRef(null);
  const dropdownTimerRef = useRef(null);
  const [fileViewer, setFileViewer] = useState(null);
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [fileSheetHeight, setFileSheetHeight] = useState(88);
  const fileDragRef = useRef(null);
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
  const composerOpen = focused || prompt.length > 0 || toolsOpen || modelOpen;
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
    if (!fileViewer || !sending) return;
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
  function scheduleDropdown(action) {
    window.clearTimeout(dropdownTimerRef.current);
    dropdownTimerRef.current = window.setTimeout(action, 60);
  }
  function openFileViewer(file) {
    scheduleDropdown(() => { setFileViewer({ ...file, view: file.view || "code" }); setFileMenuOpen(false); setFileSheetHeight(54); });
  }
  function closeFileViewer() {
    scheduleDropdown(() => { setFileViewer(null); setFileMenuOpen(false); setFileSheetHeight(88); });
  }
  function closeLimitSheet() { scheduleDropdown(() => setLimitOpen(false)); }
  function handleLimitDragStart(event) {
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    limitDragRef.current = { y: event.clientY, height: limitSheetHeight, delta: 0 };
  }
  function handleLimitDragMove(event) {
    if (!limitDragRef.current) return;
    const delta = limitDragRef.current.y - event.clientY;
    limitDragRef.current.delta = delta;
    setLimitSheetHeight(Math.max(35, Math.min(88, limitDragRef.current.height + delta / Math.max(1, window.innerHeight) * 100)));
  }
  function handleLimitDragEnd() {
    if (!limitDragRef.current) return;
    const { delta } = limitDragRef.current;
    limitDragRef.current = null;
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
    // Swipe down closes the sheet; swipe up expands it. Small drags snap to the nearest stop.
    if (delta < -105) {
      setFileViewer(null);
      setFileMenuOpen(false);
      setFileSheetHeight(88);
      return;
    }
    if (delta > 85) {
      setFileSheetHeight(96);
      return;
    }
    const stops = [60, 88, 96];
    setFileSheetHeight(stops.reduce((best, value) => Math.abs(value - fileSheetHeight) < Math.abs(best - fileSheetHeight) ? value : best, stops[0]));
  }
  async function copyFileCode() {
    const value = fileViewer?.code || "";
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard API tidak tersedia");
      await navigator.clipboard.writeText(value);
    } catch {
      const temporary = document.createElement("textarea");
      temporary.value = value;
      temporary.setAttribute("readonly", "");
      Object.assign(temporary.style, { position: "fixed", opacity: "0", left: "-9999px", top: "0" });
      document.body.appendChild(temporary);
      temporary.select();
      const copied = document.execCommand("copy");
      temporary.remove();
      if (!copied) throw new Error("Gagal menyalin kode");
    }
    setFileMenuOpen(false);
  }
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

  useEffect(() => {
    fetch(`${API_BASE}/api/skills`).then((r) => r.ok ? r.json() : null).then((data) => {
      if (Array.isArray(data?.skills)) { setSkillCatalog(data.skills); setActiveSkills(data.skills.map((skill) => skill.id)); }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    localStorage.setItem("zousix.activeSkills.v1", JSON.stringify(activeSkills));
  }, [activeSkills]);

  async function installSkill(event) {
    event.preventDefault();
    const url = skillUrl.trim();
    if (!url || skillLoading) return;
    setSkillLoading(true);
    setSkillError("");
    try {
      const response = await fetch(`${API_BASE}/api/skills/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Skill gagal dipasang.");
      setSkillCatalog((items) => [...items.filter((item) => item.id !== data.skill.id), data.skill]);
      setActiveSkills((items) => items.includes(data.skill.id) ? items : [...items, data.skill.id]);
      setSkillUrl("");
    } catch (error) {
      setSkillError(error.message || "Tidak dapat memasang skill.");
    } finally {
      setSkillLoading(false);
    }
  }

  function closeSidebar() { setMenuClosing(true); }
  async function testConnection() {
    setTestState("loading"); setTestMessage("");
    try {
      const response = await fetch(`${API_BASE}/api/test`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: selectedModel?.provider, model: selectedModel?.id })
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
    const history = [...messages, { role: "user", content }]
      .filter((item) => (item.role === "user" || item.role === "assistant") && typeof item.content === "string" && item.content.trim())
      .slice(-40);
    setMessages((items) => [...items, { role: "user", content }, { role: "assistant", content: "" }]);
    setPrompt(""); setToolsOpen(false); setModelOpen(false); setSending(true);
    try {
      const response = await fetch(`${API_BASE}/api/chat`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: content, provider: selectedModel?.provider, model: selectedModel?.id, messages: history, skills: activeSkills, isFirstReply: history.length === 1 })
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Permintaan AI gagal.");
      }
      if (!response.body) throw new Error("Browser tidak mendukung respons dari server.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let fullReply = "";
      let streamError = "";
      const publish = (text) => {
        if (typeof text !== "string" || !text) return;
        fullReply += text;
        setMessages((items) => items.map((item, index) => index === items.length - 1 && item.role === "assistant" ? { ...item, content: fullReply } : item));
      };
      const parseSseLine = (line) => {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) return;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === "[DONE]") return;
        try {
          const packet = JSON.parse(payload);
          if (packet.error) {
            streamError = packet.error.message || packet.error || packet.message || "Provider mengembalikan error.";
            return;
          }
          const choice = packet.choices?.[0];
          const content = choice?.delta?.content ?? choice?.message?.content ?? choice?.text ?? packet.output_text ?? packet.response;
          if (typeof content === "string") publish(content);
          else if (Array.isArray(content)) publish(content.map((part) => typeof part === "string" ? part : part?.text || "").join(""));
        } catch {
          // Beberapa provider mengirim potongan event yang belum lengkap.
        }
      };
      while (true) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) parseSseLine(line);
        if (done) break;
      }
      if (buffer.trim()) parseSseLine(buffer);
      if (streamError) throw new Error(streamError);
      if (!fullReply.trim()) throw new Error("Provider merespons tanpa isi jawaban. Coba lagi atau periksa format respons provider.");
    } catch (error) {
      setMessages((items) => items.map((item, index) => index === items.length - 1 && item.role === "assistant" ? { ...item, content: `Gagal menghubungi AI: ${error.message}` } : item));
    } finally { setSending(false); }
  }

  return (
    <main className="app-shell">
      <header className={`topbar${menuOpen ? " is-sidebar-open" : ""}${limitOpen || fileViewer ? " is-dropdown-open" : ""}`}>
        <button className="icon-button menu-button" type="button" aria-label="Buka sidebar" aria-expanded={menuOpen} onClick={() => { setMenuClosing(false); setMenuOpen(true); }}><MenuIcon /></button>
        <div className={`conversation-indicator is-${indicatorMode}`} aria-live="polite">{indicatorMode === "typing" ? <ActivityDots /> : indicatorMode === "saved" ? <span className="indicator-title">{activeTitle}</span> : <span className="indicator-avatar"><SparkMark /></span>}</div>
        <button className="limit-indicator-button" type="button" aria-label="Lihat sisa limit model" aria-expanded={limitOpen} onClick={() => scheduleDropdown(() => setLimitOpen((open) => !open))}><span className="limit-indicator-number">{contextPercent == null ? "—" : `${contextPercent}%`}</span><span className="limit-indicator-track"><i style={{ width: `${contextPercent ?? 0}%` }} /></span></button>
      </header>

      {limitOpen && (
        <div className="limit-sheet-backdrop" onClick={() => setLimitOpen(false)}>
          <section className="limit-sheet" role="dialog" aria-modal="true" aria-label="Informasi limit model" onClick={(event) => event.stopPropagation()}>
            <div className="limit-sheet-handle" role="slider" aria-label="Geser untuk mengubah ukuran panel limit" aria-valuemin={35} aria-valuemax={88} aria-valuenow={Math.round(limitSheetHeight)} onPointerDown={handleLimitDragStart} onPointerMove={handleLimitDragMove} onPointerUp={handleLimitDragEnd} onPointerCancel={handleLimitDragEnd} />
            <div className="limit-sheet-heading">
              <div><span className="limit-sheet-eyebrow">MODEL USAGE</span><h2>Limit model</h2></div>
              <button className="settings-close" type="button" aria-label="Tutup" onClick={closeLimitSheet}>×</button>
            </div>
            <div className="limit-model-name">{selectedModel?.name || "Belum ada model"}<span>{selectedModel?.providerName || "Provider tidak diketahui"}</span></div>
            <div className="limit-ring-wrap">
              <div className="limit-ring" style={{ "--limit-progress": `${contextPercent ?? 0}%` }}>
                <div><strong>{contextPercent == null ? "—" : `${contextPercent}%`}</strong><span>tersisa</span></div>
              </div>
              <div className="limit-ring-caption">Perkiraan sisa konteks percakapan</div>
            </div>
            <div className="limit-stats">
              <div><span>Sisa limit model</span><strong>{formatTokenCount(estimatedContextRemaining)}</strong></div>
              <div><span>Limit tersedia</span><strong>{formatTokenCount(modelContextLimit || null)}</strong></div>
              <div><span>Perkiraan terpakai</span><strong>{formatTokenCount(modelContextLimit ? estimatedContextUsed : null)}</strong></div>
              <div><span>Maks. output</span><strong>{formatTokenCount(selectedModel?.maxOutput || null)}</strong></div>
            </div>
            <p className="limit-sheet-note">Angka ini menunjukkan perkiraan kapasitas konteks model, bukan sisa kuota request atau rate limit provider. Pemakaian dihitung dari teks percakapan dan dapat berbeda dari hitungan token asli.</p>
          </section>
        </div>
      )}

      {menuOpen && (
        <div className={`sidebar-layer ${menuClosing ? "is-closing" : ""}`} onClick={closeSidebar}>
          <aside className="sidebar-panel" onClick={(event) => event.stopPropagation()} onAnimationEnd={(event) => {
            if (menuClosing && event.target === event.currentTarget) { setMenuOpen(false); setMenuClosing(false); }
          }}>
            <div className="sidebar-brand">ZousiX</div>
            <nav className="sidebar-sections" aria-label="Navigasi utama">
              <button className="sidebar-item" style={{ "--item-index": 0 }} type="button" onClick={() => { startNewChat(); closeSidebar(); }}><SidebarIcon type="chat" /><span>Chat baru</span></button>
              <button className="sidebar-item" style={{ "--item-index": 1 }} type="button" onClick={closeSidebar}><SidebarIcon type="code" /><span>Code</span></button>
              <button className="sidebar-item" style={{ "--item-index": 2 }} type="button" onClick={() => { closeSidebar(); setSkillsOpen(true); }}><SidebarIcon type="skills" /><span>Skills</span></button>
            </nav>
            <div className="sidebar-conversations"><div className="sidebar-conversations-heading">Percakapan</div>{conversations.length ? conversations.map((chat) => <button key={chat.id} type="button" className={"sidebar-conversation" + (chat.id === activeConversationId ? " is-active" : "")} onClick={() => openConversation(chat)}><span>{chat.title || "Percakapan baru"}</span></button>) : <p className="sidebar-empty">Belum ada percakapan</p>}</div>
            <button className="sidebar-profile" type="button" aria-label="Profil pengguna" onClick={closeSidebar}><span className="profile-avatar">E</span></button>
          </aside>
        </div>
      )}

      {skillsOpen && (
        <div className="settings-layer" onClick={() => setSkillsOpen(false)}>
          <section className="settings-panel skills-panel" onClick={(event) => event.stopPropagation()}>
            <div className="settings-header"><div><span className="settings-eyebrow">WORKSPACE</span><h2>Skills</h2></div><button className="settings-close" onClick={() => setSkillsOpen(false)} aria-label="Tutup">×</button></div>
            <p className="skills-intro">Skill tersimpan sebagai referensi. ZousiX hanya memakai panduan yang relevan dengan permintaanmu.</p>
            <div className="skills-list">
              {skillCatalog.map((skill) => (
                <div key={skill.id} className="skill-option is-active">
                  <span className="skill-check"><CheckIcon /></span>
                  <span><strong>{skill.name}</strong><small>{skill.description || skill.source || "Skill lokal"}</small></span>
                  <span className="skill-auto-label">REFERENSI</span>
                </div>
              ))}
              {!skillCatalog.length && <p className="sidebar-empty">Memuat daftar skill...</p>}
            </div>
            <form className="skill-import" onSubmit={installSkill}>
              <label htmlFor="skill-url">Pasang skill dari URL GitHub</label>
              <input id="skill-url" type="url" value={skillUrl} onChange={(event) => setSkillUrl(event.target.value)} placeholder="https://github.com/user/repo/tree/main/skills/nama-skill" />
              <button type="submit" disabled={!skillUrl.trim() || skillLoading}>{skillLoading ? "Memasang..." : "Pasang skill"}</button>
              {skillError && <p className="skill-error">{skillError}</p>}
            </form>
          </section>
        </div>
      )}


      {fileViewer && (
        <div className="file-viewer-backdrop" onClick={closeFileViewer}>
          <section className="file-viewer-sheet" style={{ height: `${fileSheetHeight}dvh` }} onClick={(event) => event.stopPropagation()}>
            <div className="file-viewer-toolbar"><button className="file-viewer-more" type="button" aria-label="Menu file" onClick={() => setFileMenuOpen((open) => !open)}>•••</button><span className="file-viewer-handle" role="slider" aria-label="Tarik ke bawah untuk menutup panel kode" aria-valuemin={45} aria-valuemax={96} aria-valuenow={Math.round(fileSheetHeight)} onPointerDown={handleFileDragStart} onPointerMove={handleFileDragMove} onPointerUp={handleFileDragEnd} onPointerCancel={handleFileDragEnd} /><strong className="file-viewer-top-name">{fileViewer.filename}</strong></div>
            {fileMenuOpen && <div className="file-viewer-menu"><button type="button" onClick={copyFileCode}>Copy</button><button type="button" onClick={() => { const blob = new Blob([fileViewer.code], { type: "text/plain;charset=utf-8" }); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = fileViewer.filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); setFileMenuOpen(false); }}>Download</button>{fileViewer.language === "html" && <button type="button" onClick={() => { setFileViewer((current) => ({ ...current, view: current.view === "preview" ? "code" : "preview" })); setFileMenuOpen(false); }}>Preview</button>}</div>}
            {fileViewer.language === "html" && fileViewer.view !== "code" ? <iframe className="file-viewer-preview" title={fileViewer.filename + " preview"} sandbox="allow-scripts allow-forms" srcDoc={fileViewer.code} /> : <pre className="file-viewer-code"><code>{fileViewer.code}</code></pre>}
          </section>
        </div>
      )}
      <section ref={conversationRef} onScroll={(event) => { const el = event.currentTarget; wasAtBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 64; }} className={`conversation ${messages.length ? "has-messages" : "is-empty"}`}>
        {messages.length === 0 ? <div className="welcome"><div className="welcome-symbol"><SparkMark /></div><span className="welcome-skills-loaded">✦ Skills loaded</span><h1>Selamat datang, Z Ell</h1><p className="welcome-greeting">Mau mengerjakan apa hari ini?</p></div> :
          <div className="message-list">{messages.map((message, index) => <article className={message.role === "user" ? "user-message" : "assistant-message"} key={index}>{message.role === "assistant" ? <MessageContent content={message.content} onOpenFile={openFileViewer} /> : message.content}</article>)}{sending && <p className="connection-note">ZousiX sedang berpikir...</p>}</div>}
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
            <span>{selectedModel ? selectedModel.name : "Model belum tersedia"}</span><ChevronIcon />
          </button>
          {modelOpen && (
            <div className="model-popover" role="listbox" aria-label="Daftar model">
              {["groq", "openrouter", "opencode"].map((providerId) => {
                const providerModels = availableModels.filter((item) => item.provider === providerId);
                const providerName = providerModels[0]?.providerName || ({ groq: "Groq", openrouter: "OpenRouter", opencode: "OpenCode Zen" }[providerId]);
                return <div className="model-provider-group" key={providerId}>
                  <div className="model-provider-heading">{providerName}<span>{providerModels.length}</span></div>
                  {providerModels.map((item) => <button key={item.key} type="button" role="option" aria-checked={item.key === model} className="model-option"
                    onClick={() => { setModel(item.key); localStorage.setItem(MODEL_STORAGE_KEY, item.key); setModelOpen(false); }}>
                    <span>{item.name}</span>{item.key === model && <CheckIcon />}
                  </button>)}
                  {!providerModels.length && <div className="model-provider-empty">{providerId === "opencode" ? "Model gratis hanya tersedia di aplikasi OpenCode" : providerId === "openrouter" ? "Tidak ada model gratis yang tersedia" : "Tidak ada model tersedia"}</div>}
                </div>;
              })}
              <div className="model-context-note">Riwayat percakapan ikut dikirim saat model diganti.</div>
            </div>
          )}
        </div>
        <button className="composer-send" type="submit" aria-label="Kirim pesan" disabled={!prompt.trim() || sending || !selectedModel}><SendIcon /></button>
      </form>
    </main>
  );
}
