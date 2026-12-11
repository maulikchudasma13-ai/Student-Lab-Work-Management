import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  Bot,
  Check,
  Copy,
  FileText,
  FileUp,
  History,
  Languages,
  LoaderCircle,
  MessageSquarePlus,
  Paperclip,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  User as UserIcon,
  X,
  AlertTriangle,
  ArrowLeft,
} from "lucide-react";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import DashboardHeader from "../components/DashboardHeader";
import HeroBanner from "../components/HeroBanner";
import heroAiImg from "../assets/backgrounds/hero-ai.webp";
import "../styles/ai-assistant.css";

const QUICK_STARTERS = [
  {
    label: "Explain MERN Stack Flow",
    mode: "programming",
    prompt:
      "Explain how React, Express.js, MongoDB, and Mongoose communicate in a MERN stack lab project using simple step-by-step architecture.",
  },
  {
    label: "DBMS Joins & Normalization",
    mode: "notes",
    prompt:
      "Create concise revision notes on SQL INNER JOIN, LEFT JOIN, and 1NF/2NF/3NF normalization with clear table examples.",
  },
  {
    label: "Java OOP Concepts",
    mode: "programming",
    prompt:
      "Explain Encapsulation, Inheritance, Polymorphism, and Abstraction in Java with concise practical code snippets.",
  },
  {
    label: "Practice MCQs (Data Structures)",
    mode: "mcq",
    prompt:
      "Generate 5 conceptual MCQ questions on Stack, Queue, and Binary Trees with 4 options each, the correct answer, and brief explanations.",
  },
  {
    label: "Debug JS / Python Error",
    mode: "debug",
    prompt:
      "What causes 'Cannot read properties of undefined' in React or 'IndexError' in Python, and how do I debug both systematically?",
  },
  {
    label: "7-Day Lab Study Plan",
    mode: "general",
    prompt:
      "Build a structured 7-day study plan to prepare for HTML/CSS/JS, Python, DBMS/PL-SQL, and Data Structures lab exams.",
  },
];

const renderInlinePieces = (text) =>
  String(text || "")
    .split(/(`[^`]+`|\*\*[^*]+\*\*)/g)
    .map((piece, pIdx) => {
      if (piece.startsWith("`") && piece.endsWith("`")) {
        return (
          <code className="ai-inline-code" key={pIdx}>
            {piece.slice(1, -1)}
          </code>
        );
      }
      if (piece.startsWith("**") && piece.endsWith("**")) {
        return <strong key={pIdx}>{piece.slice(2, -2)}</strong>;
      }
      return piece;
    });

const renderFormattedMessage = (content, copiedKey, onCopyCode) => {
  const parts = String(content || "").split(/(```[\s\S]*?```)/g);
  return parts.map((segment, index) => {
    if (segment.startsWith("```") && segment.endsWith("```")) {
      const inner = segment.slice(3, -3);
      const firstNewline = inner.indexOf("\n");
      const lang =
        firstNewline > -1 ? inner.slice(0, firstNewline).trim() : "code";
      const codeBody =
        firstNewline > -1 ? inner.slice(firstNewline + 1) : inner;
      const codeKey = `code-${index}`;

      return (
        <div className="ai-code-block" key={codeKey}>
          <div className="ai-code-head">
            <span>{lang || "code"}</span>
            <button
              type="button"
              className="ai-msg-action-btn"
              onClick={() => onCopyCode(codeBody, codeKey)}
            >
              {copiedKey === codeKey ? <Check size={12} /> : <Copy size={12} />}
              <span>{copiedKey === codeKey ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <pre data-lenis-prevent>
            <code>{codeBody}</code>
          </pre>
        </div>
      );
    }

    const lines = segment.split(/\r?\n/);
    const blocks = [];
    let listBuffer = null;

    const flushList = (keySuffix) => {
      if (!listBuffer) return;
      const ListTag = listBuffer.ordered ? "ol" : "ul";
      blocks.push(
        <ListTag className="ai-msg-list" key={`list-${index}-${keySuffix}`}>
          {listBuffer.items.map((itemText, itemIdx) => (
            <li key={itemIdx}>{renderInlinePieces(itemText)}</li>
          ))}
        </ListTag>
      );
      listBuffer = null;
    };

    lines.forEach((rawLine, lIdx) => {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        flushList(lIdx);
        blocks.push(<div key={`sp-${lIdx}`} style={{ height: 6 }} />);
        return;
      }

      const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
      if (headingMatch) {
        flushList(lIdx);
        blocks.push(
          <h4 className="ai-msg-heading" key={`hd-${lIdx}`}>
            {renderInlinePieces(headingMatch[1])}
          </h4>
        );
        return;
      }

      const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
      if (ulMatch) {
        if (!listBuffer || listBuffer.ordered) {
          flushList(lIdx);
          listBuffer = { ordered: false, items: [] };
        }
        listBuffer.items.push(ulMatch[1]);
        return;
      }

      const olMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
      if (olMatch) {
        if (!listBuffer || !listBuffer.ordered) {
          flushList(lIdx);
          listBuffer = { ordered: true, items: [] };
        }
        listBuffer.items.push(olMatch[1]);
        return;
      }

      flushList(lIdx);
      blocks.push(
        <p key={`p-${lIdx}`} style={{ margin: "3px 0" }}>
          {renderInlinePieces(rawLine)}
        </p>
      );
    });

    flushList("end");
    return <div key={`txt-${index}`}>{blocks}</div>;
  });
};

const AIStudyAssistant = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const role = String(user?.role || "student").toLowerCase();

  const [aiStatus, setAiStatus] = useState({
    configured: false,
    hasApiKey: false,
    hasModel: false,
    model: null,
  });
  const [conversations, setConversations] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1 });
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messages, setMessages] = useState([]);

  const [materials, setMaterials] = useState([]);
  const [selectedMaterialId, setSelectedMaterialId] = useState("");

  const [language, setLanguage] = useState("en");
  const [mode, setMode] = useState("general");
  const [promptInput, setPromptInput] = useState("");

  const [loadingInit, setLoadingInit] = useState(true);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [streamingDraft, setStreamingDraft] = useState("");
  const [errorBanner, setErrorBanner] = useState("");
  const [lastFailedRequest, setLastFailedRequest] = useState(null);
  const [copiedId, setCopiedId] = useState("");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const abortRef = useRef(null);

  const selectedMaterial = materials.find((m) => m._id === selectedMaterialId) || null;

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages.length, streamingDraft, scrollToBottom]);

  const loadWorkspace = useCallback(async (page = 1, appendHistory = false) => {
    try {
      const [statusRes, convRes, matRes] = await Promise.all([
        api.get("/ai/status"),
        api.get(`/ai/conversations?page=${page}&limit=20`),
        api.get("/ai/materials"),
      ]);

      setAiStatus(statusRes.data);
      const list = convRes.data.conversations || [];
      setConversations((prev) => (appendHistory ? [...prev, ...list] : list));
      setPagination(convRes.data.pagination || { page: 1, totalPages: 1 });
      setMaterials(matRes.data.materials || []);
    } catch (err) {
      setErrorBanner(
        err.response?.data?.message || "Unable to load AI Study Assistant workspace."
      );
    } finally {
      setLoadingInit(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace(1, false);
    return () => {
      abortRef.current?.abort();
    };
  }, [loadWorkspace]);

  const openConversation = async (convId) => {
    setErrorBanner("");
    setMobileSidebarOpen(false);
    try {
      const res = await api.get(`/ai/conversations/${convId}`);
      const conv = res.data.conversation;
      setActiveConversationId(conv._id);
      setMessages(res.data.messages || []);
      setLanguage(conv.language || "en");
      setMode(conv.mode || "general");
      setSelectedMaterialId(conv.documentId?._id || "");
    } catch (err) {
      setErrorBanner(
        err.response?.data?.message || "Unable to load selected conversation."
      );
    }
  };

  const handleNewChat = () => {
    abortRef.current?.abort();
    setStreaming(false);
    setStreamingDraft("");
    setActiveConversationId(null);
    setMessages([]);
    setErrorBanner("");
    setMobileSidebarOpen(false);
  };

  const handleDeleteConversation = async (convId, event) => {
    event?.stopPropagation();
    try {
      await api.delete(`/ai/conversations/${convId}`);
      setConversations((prev) => prev.filter((c) => c._id !== convId));
      if (activeConversationId === convId) {
        handleNewChat();
      }
    } catch (err) {
      setErrorBanner(
        err.response?.data?.message || "Failed to delete conversation."
      );
    }
  };

  const handleClearChat = async () => {
    if (activeConversationId) {
      await handleDeleteConversation(activeConversationId);
    } else {
      handleNewChat();
    }
  };

  const uploadPdfFile = async (file) => {
    if (!file) return;
    const isPdf =
      String(file.type || "").toLowerCase() === "application/pdf" ||
      String(file.name || "").toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setErrorBanner("Only PDF files (.pdf) up to 10 MB can be attached.");
      return;
    }

    setErrorBanner("");
    setUploadingPdf(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await api.post("/ai/materials/upload", formData);

      const mat = res.data.material;
      setMaterials((prev) => [mat, ...prev]);
      setSelectedMaterialId(mat._id);
      if (mode === "general") setMode("pdf");
      setMobileSidebarOpen(false);

      if (mat.extractionStatus !== "ready") {
        setErrorBanner(
          `${mat.originalName}: ${mat.extractionNote || "OCR required before AI can read scanned text."}`
        );
      }
    } catch (err) {
      setErrorBanner(
        err.response?.data?.message || "Unable to upload study PDF."
      );
    } finally {
      setUploadingPdf(false);
    }
  };

  const handlePdfUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    await uploadPdfFile(file);
  };

  const handleComposerDrop = async (event) => {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      await uploadPdfFile(file);
    }
  };

  const handleDeleteMaterial = async (matId, event) => {
    event?.stopPropagation();
    try {
      await api.delete(`/ai/materials/${matId}`);
      setMaterials((prev) => prev.filter((m) => m._id !== matId));
      if (selectedMaterialId === matId) {
        setSelectedMaterialId("");
      }
    } catch (err) {
      setErrorBanner(
        err.response?.data?.message || "Unable to remove study PDF."
      );
    }
  };

  const copyText = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId(""), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  const sendMessage = async ({
    overridePrompt,
    overrideMode,
    regenerate = false,
  } = {}) => {
    const trimmed = String(overridePrompt ?? promptInput).trim();
    if (!regenerate && !trimmed) return;
    if (streaming) return;

    setErrorBanner("");
    setLastFailedRequest(null);
    const effectiveMode = overrideMode || mode;
    if (overrideMode) setMode(overrideMode);
    if (!regenerate && !overridePrompt) setPromptInput("");

    const token = localStorage.getItem("token");
    const controller = new AbortController();
    abortRef.current = controller;

    setStreaming(true);
    setStreamingDraft("");

    let optimisticId = null;
    if (!regenerate) {
      optimisticId = `temp-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          _id: optimisticId,
          role: "user",
          content: trimmed,
          createdAt: new Date().toISOString(),
        },
      ]);
    } else {
      setMessages((prev) => {
        const copy = [...prev];
        if (copy.length > 0 && copy[copy.length - 1].role === "assistant") {
          copy.pop();
        }
        return copy;
      });
    }

    try {
      const response = await fetch(`${api.defaults.baseURL}/ai/chat`, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: trimmed,
          conversationId: activeConversationId,
          documentId: selectedMaterialId || null,
          language,
          mode: effectiveMode,
          stream: true,
          regenerate,
        }),
      });

      const contentType = response.headers.get("content-type") || "";
      if (!response.ok || !contentType.includes("text/event-stream")) {
        let detail = `AI request failed with HTTP ${response.status}`;
        try {
          const errJson = await response.json();
          if (errJson?.message) detail = `HTTP ${response.status}: ${errJson.message}`;
        } catch {
          // ignore non-json
        }
        throw new Error(detail);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let accumulated = "";

      const processSseEvent = (rawEvent) => {
        const dataLines = rawEvent
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trim());
        if (!dataLines.length) return;
        const payload = JSON.parse(dataLines.join("\n"));

        if (payload.type === "meta") {
          setActiveConversationId(payload.conversationId);
          if (payload.userMessage && optimisticId) {
            setMessages((prev) =>
              prev.map((m) => (m._id === optimisticId ? payload.userMessage : m))
            );
          }
        } else if (payload.type === "delta") {
          accumulated += payload.content || "";
          setStreamingDraft(accumulated);
        } else if (payload.type === "done") {
          setStreamingDraft("");
          if (payload.assistantMessage) {
            setMessages((prev) => [...prev, payload.assistantMessage]);
          }
          loadWorkspace(1, false);
        } else if (payload.type === "error") {
          throw new Error(
            payload.status
              ? `HTTP ${payload.status}: ${payload.message}`
              : payload.message || "AI streaming failed"
          );
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() || "";

        for (const rawEvent of events) {
          processSseEvent(rawEvent);
        }
      }

      if (buffer.trim()) {
        processSseEvent(buffer.trim());
      }
    } catch (err) {
      setStreamingDraft("");
      if (optimisticId) {
        setMessages((prev) => prev.filter((m) => m._id !== optimisticId));
        if (!overridePrompt) setPromptInput(trimmed);
      }
      if (err.name === "AbortError") {
        setErrorBanner("Generation stopped.");
      } else {
        setLastFailedRequest({
          overridePrompt: trimmed,
          overrideMode: effectiveMode,
          regenerate,
        });
        setErrorBanner(err.message || "AI request failed. Please retry.");
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const stopGeneration = () => {
    abortRef.current?.abort();
  };

  const canRegenerate =
    !streaming &&
    Boolean(activeConversationId) &&
    messages.some((m) => m.role === "user");

  return (
    <div className="dashboard-page ai-workspace-page">
      <DashboardHeader
        role={role}
        title="Student Lab Management"
        subtitle="AI Study Assistant"
        user={user}
        onLogout={logout}
      />

      <main className="dashboard-content">
        <HeroBanner
          image={heroAiImg}
          badge={role === "faculty" ? "Faculty AI Co-Pilot" : "AI Learning Tutor"}
          title="AI Study Assistant & PDF Tutor"
          subtitle="Master HTML/CSS/JS, React, MERN, Python, DBMS/SQL, PL/SQL, Java, and Data Structures in English, ગુજરાતી, or हिन्दी — plus summarize uploaded PDF study notes safely."
          actions={
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <button
                type="button"
                className="hero-ghost-btn"
                onClick={() => navigate(`/${role}`)}
              >
                <ArrowLeft size={16} />
                <span>Back to Dashboard</span>
              </button>
              <span className="ai-status-pill">
                <span className={`ai-status-dot${aiStatus.configured ? " is-ready" : ""}`} />
                {aiStatus.configured
                  ? `OpenRouter Ready · ${aiStatus.model}`
                  : !aiStatus.hasApiKey
                    ? "OpenRouter Key Not Set in backend/.env"
                    : "OPENROUTER_MODEL Not Set in backend/.env"}
              </span>
            </div>
          }
        />

        {!loadingInit && !aiStatus.configured && (
          <div className="dashboard-error" role="status" style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>OpenRouter backend setup needed for live chat:</strong> Add{" "}
              <code>OPENROUTER_API_KEY</code> and a verified <code>OPENROUTER_MODEL</code>{" "}
              (such as <code>google/gemma-4-31b-it:free</code> or <code>openrouter/free</code>) to{" "}
              <code>backend/.env</code> and restart the backend server. Chat history &amp; PDF uploads still work cleanly right now.
            </div>
          </div>
        )}

        <AnimatePresence>
          {errorBanner && (
            <motion.div
              className="dashboard-error"
              role="alert"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}
            >
              <span>{errorBanner}</span>
              <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                {(lastFailedRequest || canRegenerate) && (
                  <button
                    type="button"
                    className="view-button"
                    onClick={() => {
                      if (lastFailedRequest) {
                        sendMessage(lastFailedRequest);
                      } else {
                        sendMessage({ regenerate: true });
                      }
                    }}
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                )}
                <button
                  type="button"
                  className="ai-icon-action"
                  onClick={() => {
                    setErrorBanner("");
                    setLastFailedRequest(null);
                  }}
                  aria-label="Dismiss error"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div
          className={`ai-sidebar-backdrop${mobileSidebarOpen ? " is-open" : ""}`}
          onClick={() => setMobileSidebarOpen(false)}
        />

        <div className="ai-layout-shell">
          {/* SIDEBAR: NEW CHAT, CHAT HISTORY (FIRST), PDF LIBRARY */}
          <aside
            className={`ai-sidebar-panel${mobileSidebarOpen ? " is-open" : ""}`}
            aria-label="AI Study History and PDF Materials"
          >
            <div className="ai-sidebar-header">
              <button
                type="button"
                className="ai-new-chat-btn"
                onClick={handleNewChat}
              >
                <MessageSquarePlus size={17} />
                <span>New Study Chat</span>
              </button>
              {mobileSidebarOpen && (
                <button
                  type="button"
                  className="ai-icon-action"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-label="Close sidebar"
                >
                  <X size={18} />
                </button>
              )}
            </div>

            {/* CHAT HISTORY */}
            <div className="ai-sidebar-section" style={{ flex: 1 }}>
              <div className="ai-sidebar-section-title">
                <span>Chat History ({conversations.length})</span>
                <History size={14} />
              </div>

              <div className="ai-scroll-list ai-history-scroll" data-lenis-prevent>
                {conversations.length === 0 ? (
                  <small style={{ color: "var(--color-text-secondary)" }}>
                    Your past AI study sessions will appear here automatically.
                  </small>
                ) : (
                  conversations.map((conv) => (
                    <div
                      key={conv._id}
                      role="button"
                      tabIndex={0}
                      className={`ai-list-item${
                        activeConversationId === conv._id ? " is-active" : ""
                      }`}
                      onClick={() => openConversation(conv._id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openConversation(conv._id);
                        }
                      }}
                    >
                      <div className="ai-list-item-main">
                        <span className="ai-list-item-title">{conv.title}</span>
                        <span className="ai-list-item-meta">
                          <span>{String(conv.language || "en").toUpperCase()}</span>
                          {conv.documentId?.originalName && (
                            <span>· PDF</span>
                          )}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="ai-icon-action"
                        aria-label={`Delete conversation ${conv.title}`}
                        onClick={(e) => handleDeleteConversation(conv._id, e)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))
                )}

                {pagination.page < pagination.totalPages && (
                  <button
                    type="button"
                    className="ai-toolbar-btn"
                    onClick={() => loadWorkspace(pagination.page + 1, true)}
                  >
                    Load older chats
                  </button>
                )}
              </div>
            </div>

            {/* STUDY PDF LIBRARY */}
            <div className="ai-sidebar-section ai-sidebar-materials-box">
              <div className="ai-sidebar-section-title">
                <span>PDF Study Notes ({materials.length})</span>
                <button
                  type="button"
                  className="ai-upload-trigger"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingPdf}
                >
                  {uploadingPdf ? (
                    <LoaderCircle size={13} className="working-icon-animation" />
                  ) : (
                    <FileUp size={13} />
                  )}
                  <span>{uploadingPdf ? "Uploading..." : "Upload"}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  hidden
                  onChange={handlePdfUpload}
                />
              </div>

              <div className="ai-scroll-list" data-lenis-prevent>
                {materials.length === 0 ? (
                  <small style={{ color: "var(--color-text-secondary)" }}>
                    Attach a study PDF below in chat or upload it here (max 10 MB).
                  </small>
                ) : (
                  materials.map((mat) => {
                    const isSelected = selectedMaterialId === mat._id;
                    return (
                      <div
                        key={mat._id}
                        role="button"
                        tabIndex={0}
                        className={`ai-list-item${isSelected ? " is-active" : ""}`}
                        onClick={() =>
                          setSelectedMaterialId(isSelected ? "" : mat._id)
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedMaterialId(isSelected ? "" : mat._id);
                          }
                        }}
                      >
                        <FileText size={16} color="#2563eb" style={{ flexShrink: 0 }} />
                        <div className="ai-list-item-main">
                          <span className="ai-list-item-title" title={mat.originalName}>
                            {mat.originalName}
                          </span>
                          <span className="ai-list-item-meta">
                            <span>{mat.pageCount || 0}p</span>
                            <span
                              className={`ai-doc-badge ${
                                mat.extractionStatus === "ready" ? "is-ready" : "is-warn"
                              }`}
                            >
                              {mat.extractionStatus === "ready"
                                ? "Ready"
                                : mat.extractionStatus === "ocr_required"
                                  ? "OCR Needed"
                                  : "Unreadable"}
                            </span>
                          </span>
                        </div>
                        <button
                          type="button"
                          className="ai-icon-action"
                          aria-label={`Delete ${mat.originalName}`}
                          onClick={(e) => handleDeleteMaterial(mat._id, e)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </aside>

          {/* MAIN CHAT CONSOLE */}
          <section
            className="ai-chat-card"
            aria-label="AI Study Chat Console"
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleComposerDrop}
          >
            <div className="ai-chat-toolbar">
              <div className="ai-toolbar-group">
                <button
                  type="button"
                  className="ai-toolbar-btn ai-mobile-sidebar-btn"
                  onClick={() => setMobileSidebarOpen(true)}
                >
                  <History size={15} />
                  <span>Chats &amp; PDFs</span>
                </button>

                <label htmlFor="ai-mode-select" style={{ fontSize: 12, fontWeight: 600 }}>
                  Mode
                </label>
                <select
                  id="ai-mode-select"
                  className="ai-select-control"
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                >
                  <option value="general">Study Tutor</option>
                  <option value="programming">Code &amp; Labs</option>
                  <option value="notes">Study Notes</option>
                  <option value="mcq">MCQ Generator</option>
                  <option value="debug">Debug Errors</option>
                  <option value="pdf">PDF Assistant</option>
                </select>

                <label
                  htmlFor="ai-language-select"
                  style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 600 }}
                >
                  <Languages size={14} /> Language
                </label>
                <select
                  id="ai-language-select"
                  className="ai-select-control"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                >
                  <option value="en">English</option>
                  <option value="gu">ગુજરાતી (Gujarati)</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                </select>
              </div>

              <div className="ai-toolbar-group">
                {canRegenerate && (
                  <button
                    type="button"
                    className="ai-toolbar-btn"
                    onClick={() => sendMessage({ regenerate: true })}
                  >
                    <RefreshCw size={14} />
                    <span>Regenerate</span>
                  </button>
                )}
                <button
                  type="button"
                  className="ai-toolbar-btn"
                  onClick={handleClearChat}
                  disabled={streaming}
                >
                  <Trash2 size={14} />
                  <span>Clear Chat</span>
                </button>
              </div>
            </div>

            <div className="ai-messages-viewport" data-lenis-prevent>
              <div className="ai-messages-inner">
                {messages.length === 0 && !streamingDraft ? (
                  <div className="ai-empty-stage">
                    <div className="ai-empty-orb" aria-hidden="true">
                      <Sparkles size={26} />
                    </div>
                    <h3>What can I help you learn today?</h3>
                    <p>
                      Ask anything about HTML/CSS/JS, React/MERN, Python, DBMS/SQL,
                      PL/SQL, Java, or Data Structures — or upload a PDF directly in
                      the message bar below to summarize, create notes, or practice MCQs.
                    </p>

                    <div className="ai-starter-grid">
                      {QUICK_STARTERS.map((starter) => (
                        <button
                          key={starter.label}
                          type="button"
                          className="ai-starter-chip"
                          onClick={() =>
                            sendMessage({
                              overridePrompt: starter.prompt,
                              overrideMode: starter.mode,
                            })
                          }
                        >
                          <strong>{starter.label}</strong>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    {messages.map((msg, idx) => {
                      const isUserMsg = msg.role === "user";
                      const isLastAssistant =
                        !isUserMsg && idx === messages.length - 1;
                      const msgKey = msg._id || `msg-${idx}`;

                      return (
                        <div
                          key={msgKey}
                          className={`ai-msg-row${isUserMsg ? " is-user" : ""}`}
                        >
                          <div className={`ai-msg-avatar ${isUserMsg ? "is-user" : "is-ai"}`}>
                            {isUserMsg ? <UserIcon size={16} /> : <Bot size={17} />}
                          </div>
                          <div className="ai-msg-bubble">
                            {isUserMsg ? (
                              <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{msg.content}</p>
                            ) : (
                              renderFormattedMessage(
                                msg.content,
                                copiedId,
                                copyText
                              )
                            )}

                            {!isUserMsg && (
                              <div className="ai-msg-actions">
                                <button
                                  type="button"
                                  className="ai-msg-action-btn"
                                  onClick={() => copyText(msg.content, msgKey)}
                                >
                                  {copiedId === msgKey ? <Check size={12} /> : <Copy size={12} />}
                                  <span>{copiedId === msgKey ? "Copied" : "Copy Response"}</span>
                                </button>
                                {isLastAssistant && canRegenerate && (
                                  <button
                                    type="button"
                                    className="ai-msg-action-btn"
                                    onClick={() => sendMessage({ regenerate: true })}
                                  >
                                    <RefreshCw size={12} />
                                    <span>Regenerate</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {(streaming || streamingDraft) && (
                      <div className="ai-msg-row">
                        <div className="ai-msg-avatar is-ai">
                          <Bot size={17} />
                        </div>
                        <div className="ai-msg-bubble">
                          {streamingDraft ? (
                            renderFormattedMessage(streamingDraft, copiedId, copyText)
                          ) : (
                            <div className="ai-typing-row">
                              <div className="ai-typing-dots">
                                <span />
                                <span />
                                <span />
                              </div>
                              <span>Thinking...</span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}
                <div ref={messagesEndRef} />
              </div>
            </div>

            <form
              className="ai-composer"
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
            >
              <div
                className={`ai-chatgpt-composer-shell${dragActive ? " is-drag-over" : ""}`}
              >
                {selectedMaterial && (
                  <div className="ai-attached-doc-bar">
                    <div className="ai-attached-doc-info">
                      <Paperclip size={14} color="#0d9488" />
                      <strong>{selectedMaterial.originalName}</strong>
                      <span
                        className={`ai-doc-badge ${
                          selectedMaterial.extractionStatus === "ready"
                            ? "is-ready"
                            : "is-warn"
                        }`}
                      >
                        {selectedMaterial.extractionStatus === "ready"
                          ? `${selectedMaterial.pageCount} page(s) ready`
                          : "OCR Required"}
                      </span>
                    </div>

                    {selectedMaterial.extractionStatus === "ready" && (
                      <div className="ai-pdf-actions-strip">
                        {[
                          { label: "Summarize PDF", prompt: "Summarize the key concepts from this uploaded PDF clearly." },
                          { label: "Important Questions", prompt: "List important exam and viva questions covered in this PDF." },
                          { label: "Generate MCQs", prompt: "Create 5 multiple-choice questions with answers and explanations based strictly on this PDF.", m: "mcq" },
                          { label: "Revision Notes", prompt: "Generate structured bullet-point revision notes from this PDF.", m: "notes" },
                        ].map((action) => (
                          <button
                            key={action.label}
                            type="button"
                            className="ai-pdf-pill-btn"
                            onClick={() =>
                              sendMessage({
                                overridePrompt: action.prompt,
                                overrideMode: action.m || "pdf",
                              })
                            }
                          >
                            {action.label}
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      className="ai-icon-action"
                      onClick={() => setSelectedMaterialId("")}
                      aria-label="Detach study PDF"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}

                <textarea
                  className="ai-composer-textarea"
                  placeholder={
                    dragActive
                      ? "Drop your study PDF here to attach..."
                      : "Message AI Study Assistant... (Upload or drop PDF below · Enter to send)"
                  }
                  value={promptInput}
                  maxLength={4000}
                  rows={2}
                  onChange={(e) => setPromptInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                />

                <div className="ai-composer-footer-bar">
                  <div className="ai-composer-tools-left">
                    <button
                      type="button"
                      className="ai-composer-attach-btn"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingPdf || streaming}
                      title="Upload PDF study notes (max 10 MB)"
                    >
                      {uploadingPdf ? (
                        <LoaderCircle size={15} className="working-icon-animation" />
                      ) : (
                        <Plus size={15} />
                      )}
                      <Paperclip size={14} aria-hidden="true" />
                      <span>{uploadingPdf ? "Uploading PDF..." : "Upload PDF"}</span>
                    </button>

                    {materials.length > 0 && (
                      <select
                        aria-label="Attach saved study PDF"
                        className="ai-composer-doc-select"
                        value={selectedMaterialId}
                        onChange={(e) => {
                          setSelectedMaterialId(e.target.value);
                          if (e.target.value && mode === "general") setMode("pdf");
                        }}
                      >
                        <option value="">Attach saved PDF ({materials.length})...</option>
                        {materials.map((mat) => (
                          <option key={mat._id} value={mat._id}>
                            {mat.originalName} ({mat.pageCount || 0}p)
                          </option>
                        ))}
                      </select>
                    )}

                    <span className="ai-char-count">{promptInput.length}/4000</span>
                  </div>

                  {streaming ? (
                    <button
                      type="button"
                      className="ai-send-btn ai-stop-btn"
                      onClick={stopGeneration}
                    >
                      <Square size={14} />
                      <span>Stop</span>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="ai-send-btn"
                      disabled={!promptInput.trim()}
                    >
                      <Send size={15} />
                      <span>Send</span>
                    </button>
                  )}
                </div>
              </div>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
};

export default AIStudyAssistant;
