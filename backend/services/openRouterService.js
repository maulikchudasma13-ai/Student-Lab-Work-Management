const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const CONNECT_TIMEOUT_MS = 45000;
const STREAM_IDLE_TIMEOUT_MS = 45000;

const LANGUAGE_LABELS = {
  en: "English",
  gu: "Gujarati (ગુજરાતી script where natural, while keeping programming code keywords in English)",
  hi: "Hindi (हिन्दी script where natural, while keeping programming code keywords in English)",
};

const MODE_INSTRUCTIONS = {
  general:
    "Provide structured, clear academic tutoring with concise explanations and practical takeaways.",
  programming:
    "Explain programming concepts clearly (HTML, CSS, JavaScript, React/MERN, Python, DBMS/SQL, PL/SQL, Java, Data Structures) with clean runnable code snippets and edge-case notes.",
  notes:
    "Organize the response as structured study and revision notes with bullet points, key formulas/syntax, and takeaways.",
  mcq:
    "Generate well-structured practice MCQs with 4 options (A–D), mark the correct answer clearly, and explain why the correct option works and others do not.",
  pdf:
    "Ground your response strictly in the provided PDF study-material excerpts. Do not claim to have read pages or content missing from the provided text excerpts.",
  debug:
    "Diagnose the code error step-by-step: explain root cause, show the corrected code, and advise how to prevent it in lab work.",
};

const cleanEnvValue = (val) => {
  const trimmed = String(val || "").trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
};

export const getOpenRouterConfig = () => {
  const apiKey = cleanEnvValue(process.env.OPENROUTER_API_KEY);
  const model = cleanEnvValue(process.env.OPENROUTER_MODEL);
  const appUrl =
    cleanEnvValue(process.env.APP_URL || process.env.CLIENT_URL) ||
    "http://localhost:5173";

  return {
    configured: Boolean(apiKey && model),
    hasApiKey: Boolean(apiKey),
    hasModel: Boolean(model),
    apiKey,
    model,
    appUrl,
  };
};

/**
 * Selects the most relevant chunks from extracted PDF text for a prompt
 * to avoid blindly overflowing context limits on large documents.
 */
export const selectRelevantChunks = (
  chunks = [],
  query = "",
  maxChars = 7000
) => {
  if (!Array.isArray(chunks) || chunks.length === 0) return [];

  const tokens = String(query || "")
    .toLowerCase()
    .split(/[^a-z0-9\u0900-\u097f\u0a80-\u0aff]+/)
    .filter((t) => t.length > 2);

  const scored = chunks.map((chunk, fallbackIdx) => {
    const plainIndex = Number(chunk?.index ?? chunk?._doc?.index ?? fallbackIdx);
    const plainText = String(chunk?.text ?? chunk?._doc?.text ?? "");
    const lower = plainText.toLowerCase();
    let score = plainIndex === 0 ? 1 : 0; // Give slight boost to document intro
    for (const token of tokens) {
      if (lower.includes(token)) {
        score += 2;
      }
    }
    return { index: plainIndex, text: plainText, score };
  });

  scored.sort((a, b) => b.score - a.score || a.index - b.index);

  const selected = [];
  let runningLen = 0;

  for (const item of scored) {
    const pieceLen = (item.text || "").length;
    if (runningLen > 0 && runningLen + pieceLen > maxChars) continue;
    selected.push(item);
    runningLen += pieceLen;
    if (selected.length >= 4) break;
  }

  selected.sort((a, b) => a.index - b.index);
  return selected;
};

export const buildSystemPrompt = ({
  language = "en",
  mode = "general",
  userRole = "student",
  material = null,
  relevantChunks = [],
}) => {
  const langInstruction = LANGUAGE_LABELS[language] || LANGUAGE_LABELS.en;
  const modeInstruction = MODE_INSTRUCTIONS[mode] || MODE_INSTRUCTIONS.general;

  const lines = [
    "You are the AI Study Assistant for a university Student Lab Work Management System.",
    `Target audience role: ${userRole}.`,
    `Required output language: ${langInstruction}. Always respond in this language unless a programming snippet requires English syntax.`,
    `Task mode guidance: ${modeInstruction}`,
    "Academic integrity rule: Help learners understand underlying concepts, logic, debugging steps, notes, and practice questions step by step. Encourage real understanding rather than blind assignment copying.",
    "Accuracy rule: Never fabricate test scores, file contents, or API results you were not given.",
  ];

  if (material) {
    lines.push(
      `\nAttached Study Material Metadata: filename="${material.originalName}", status="${material.extractionStatus}", pages=${material.pageCount || 0}.`
    );

    if (material.extractionStatus !== "ready" || relevantChunks.length === 0) {
      lines.push(
        `CRITICAL DOCUMENT NOTICE: Text could not be extracted from "${material.originalName}" (${material.extractionNote || material.extractionStatus}). Tell the user clearly that the PDF text could not be read and OCR or selectable text is required—do NOT claim to summarize its unseen contents.`
      );
    } else {
      const formattedExcerpts = relevantChunks
        .map((c) => `[Excerpt #${c.index + 1}]\n${c.text}`)
        .join("\n\n");
      lines.push(
        `\nRelevant Extracted PDF Excerpts from "${material.originalName}":\n${formattedExcerpts}`
      );
    }
  }

  return lines.join("\n");
};

const safeParseOpenRouterError = async (response) => {
  let detail = `OpenRouter returned HTTP ${response.status}`;
  try {
    const text = await response.text();
    if (text) {
      const parsed = JSON.parse(text);
      const apiMsg =
        parsed?.error?.message ||
        parsed?.message ||
        parsed?.error?.code ||
        "";
      if (apiMsg && typeof apiMsg === "string") {
        detail = `OpenRouter HTTP ${response.status}: ${apiMsg}`;
      }
    }
  } catch {
    // Keep generic HTTP detail if error body isn't JSON
  }
  return detail;
};

export const requestOpenRouterCompletion = async ({
  messages,
  stream = false,
  signal,
}) => {
  const config = getOpenRouterConfig();

  if (!config.hasApiKey) {
    const error = new Error(
      "OpenRouter API key is not configured in backend .env (OPENROUTER_API_KEY)."
    );
    error.statusCode = 503;
    error.code = "AI_KEY_MISSING";
    throw error;
  }

  if (!config.hasModel) {
    const error = new Error(
      "OpenRouter model is not configured in backend .env (OPENROUTER_MODEL)."
    );
    error.statusCode = 503;
    error.code = "AI_MODEL_MISSING";
    throw error;
  }

  const timeoutController = new AbortController();
  let timeoutId = setTimeout(
    () => timeoutController.abort(),
    CONNECT_TIMEOUT_MS
  );

  const clearTimeoutFn = () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
  };

  const refreshTimeout = () => {
    clearTimeoutFn();
    timeoutId = setTimeout(
      () => timeoutController.abort(),
      STREAM_IDLE_TIMEOUT_MS
    );
  };

  const combinedSignal = signal
    ? AbortSignal.any([signal, timeoutController.signal])
    : timeoutController.signal;

  try {
    const response = await fetch(OPENROUTER_API_URL, {
      method: "POST",
      signal: combinedSignal,
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": config.appUrl,
        "X-Title": "Student Lab Work Management System",
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        stream: Boolean(stream),
        temperature: 0.45,
        max_tokens: 1800,
      }),
    });

    if (!response.ok) {
      clearTimeoutFn();
      const safeDetail = await safeParseOpenRouterError(response);
      const err = new Error(safeDetail);
      err.statusCode = response.status >= 400 ? response.status : 502;
      err.code = "OPENROUTER_HTTP_ERROR";
      throw err;
    }

    return {
      response,
      model: config.model,
      clearTimeout: clearTimeoutFn,
      refreshTimeout,
    };
  } catch (err) {
    clearTimeoutFn();
    if (err.name === "AbortError") {
      const timeoutErr = new Error("OpenRouter request timed out or was cancelled.");
      timeoutErr.statusCode = 504;
      timeoutErr.code = "OPENROUTER_TIMEOUT";
      throw timeoutErr;
    }
    throw err;
  }
};
