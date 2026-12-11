import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import AIConversation from "../models/AIConversation.js";
import AIMessage from "../models/AIMessage.js";
import AIStudyMaterial from "../models/AIStudyMaterial.js";
import { aiMaterialsDir } from "../middleware/aiUploadMiddleware.js";
import { extractPdfMaterial, hasPdfMagicHeader } from "../utils/pdfExtractor.js";
import {
  buildSystemPrompt,
  getOpenRouterConfig,
  requestOpenRouterCompletion,
  selectRelevantChunks,
} from "../services/openRouterService.js";

const VALID_LANGUAGES = new Set(["en", "gu", "hi"]);
const VALID_MODES = new Set([
  "general",
  "programming",
  "notes",
  "mcq",
  "pdf",
  "debug",
]);

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(String(id || ""));

const deriveConversationTitle = (text, materialName) => {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length > 0) {
    return clean.length > 56 ? `${clean.slice(0, 56)}…` : clean;
  }
  if (materialName) {
    return `PDF: ${materialName}`.slice(0, 80);
  }
  return "New Study Chat";
};

const safeUnlink = async (filePath) => {
  try {
    await fs.unlink(filePath);
  } catch {
    // ignore missing file cleanup
  }
};

export const getAIStatus = async (_req, res) => {
  const config = getOpenRouterConfig();
  return res.status(200).json({
    configured: config.configured,
    hasApiKey: config.hasApiKey,
    hasModel: config.hasModel,
    model: config.hasModel ? config.model : null,
    languages: [
      { code: "en", label: "English" },
      { code: "gu", label: "ગુજરાતી (Gujarati)" },
      { code: "hi", label: "हिन्दी (Hindi)" },
    ],
    modes: [
      { id: "general", label: "Study Tutor" },
      { id: "programming", label: "Code & Labs" },
      { id: "notes", label: "Study Notes" },
      { id: "mcq", label: "MCQ Generator" },
      { id: "debug", label: "Debug Errors" },
      { id: "pdf", label: "PDF Assistant" },
    ],
  });
};

export const listConversations = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const filter = { userId: req.user._id };
    const [conversations, total] = await Promise.all([
      AIConversation.find(filter)
        .sort({ lastMessageAt: -1, updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("documentId", "originalName pageCount extractionStatus extractionNote"),
      AIConversation.countDocuments(filter),
    ]);

    return res.status(200).json({
      conversations,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    return res.status(500).json({
      message: "Unable to load AI chat history",
      error: error.message,
    });
  }
};

export const getConversation = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid conversation ID" });
    }

    const conversation = await AIConversation.findOne({
      _id: id,
      userId: req.user._id,
    }).populate(
      "documentId",
      "originalName pageCount extractionStatus extractionNote fileSize createdAt"
    );

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    const messages = await AIMessage.find({
      conversationId: conversation._id,
      userId: req.user._id,
    }).sort({ createdAt: 1 });

    return res.status(200).json({
      conversation,
      messages,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Unable to load conversation",
      error: error.message,
    });
  }
};

export const deleteConversation = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid conversation ID" });
    }

    const conversation = await AIConversation.findOneAndDelete({
      _id: id,
      userId: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    await AIMessage.deleteMany({
      conversationId: conversation._id,
      userId: req.user._id,
    });

    return res.status(200).json({ message: "Conversation deleted" });
  } catch (error) {
    return res.status(500).json({
      message: "Unable to delete conversation",
      error: error.message,
    });
  }
};

export const listMaterials = async (req, res) => {
  try {
    const materials = await AIStudyMaterial.find({ userId: req.user._id })
      .select("-chunks")
      .sort({ createdAt: -1 })
      .limit(40);

    return res.status(200).json({ materials });
  } catch (error) {
    return res.status(500).json({
      message: "Unable to load study materials",
      error: error.message,
    });
  }
};

export const uploadMaterial = async (req, res) => {
  const uploadedFile = req.file;
  if (!uploadedFile) {
    return res.status(400).json({ message: "Please select a PDF file to upload" });
  }

  try {
    const validPdf = await hasPdfMagicHeader(uploadedFile.path);
    if (!validPdf) {
      await safeUnlink(uploadedFile.path);
      return res.status(400).json({
        message: "Invalid PDF file content. Uploaded file does not start with a valid PDF header.",
      });
    }

    const extraction = await extractPdfMaterial(uploadedFile.path);

    const material = await AIStudyMaterial.create({
      userId: req.user._id,
      originalName: uploadedFile.originalname,
      storedFilename: uploadedFile.filename,
      fileSize: uploadedFile.size,
      pageCount: extraction.pageCount,
      extractedTextLength: extraction.extractedTextLength,
      chunks: extraction.chunks,
      extractionStatus: extraction.extractionStatus,
      extractionNote: extraction.extractionNote,
    });

    return res.status(201).json({
      message:
        extraction.extractionStatus === "ready"
          ? "Study PDF processed and ready for AI assistance."
          : extraction.extractionNote,
      material: {
        _id: material._id,
        originalName: material.originalName,
        fileSize: material.fileSize,
        pageCount: material.pageCount,
        extractedTextLength: material.extractedTextLength,
        chunkCount: material.chunks.length,
        extractionStatus: material.extractionStatus,
        extractionNote: material.extractionNote,
        createdAt: material.createdAt,
      },
    });
  } catch (error) {
    await safeUnlink(uploadedFile.path);
    return res.status(500).json({
      message: "Failed to process uploaded study PDF",
      error: error.message,
    });
  }
};

export const deleteMaterial = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid material ID" });
    }

    const material = await AIStudyMaterial.findOneAndDelete({
      _id: id,
      userId: req.user._id,
    });

    if (!material) {
      return res.status(404).json({ message: "Study material not found" });
    }

    const diskPath = path.join(aiMaterialsDir, material.storedFilename);
    await safeUnlink(diskPath);

    await AIConversation.updateMany(
      { userId: req.user._id, documentId: material._id },
      { $set: { documentId: null } }
    );

    return res.status(200).json({ message: "Study material removed" });
  } catch (error) {
    return res.status(500).json({
      message: "Unable to remove study material",
      error: error.message,
    });
  }
};

export const chatWithAI = async (req, res) => {
  const streamRequested = Boolean(req.body?.stream);
  const regenerate = Boolean(req.body?.regenerate);
  const rawMessage = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  const conversationId = req.body?.conversationId || null;
  const requestedDocumentId = req.body?.documentId;
  const language = VALID_LANGUAGES.has(req.body?.language)
    ? req.body.language
    : "en";
  const mode = VALID_MODES.has(req.body?.mode) ? req.body.mode : "general";

  if (!regenerate && !rawMessage) {
    return res.status(400).json({ message: "Message cannot be empty" });
  }

  if (rawMessage.length > 4000) {
    return res.status(400).json({
      message: "Message exceeds the 4000-character limit",
    });
  }

  if (conversationId && !isValidObjectId(conversationId)) {
    return res.status(400).json({ message: "Invalid conversation ID" });
  }

  if (requestedDocumentId && !isValidObjectId(requestedDocumentId)) {
    return res.status(400).json({ message: "Invalid study material ID" });
  }

  const config = getOpenRouterConfig();
  if (!config.hasApiKey) {
    return res.status(503).json({
      code: "AI_KEY_MISSING",
      message:
        "OpenRouter API key is not configured in backend .env (OPENROUTER_API_KEY). Add your OpenRouter key in backend/.env and restart the server.",
    });
  }

  if (!config.hasModel) {
    return res.status(503).json({
      code: "AI_MODEL_MISSING",
      message:
        "OpenRouter model is not configured in backend .env (OPENROUTER_MODEL). Select a verified model and add it to backend/.env.",
    });
  }

  let conversation = null;
  let material = null;
  let promptForModel = rawMessage;
  let existingMessages = [];

  try {
    if (conversationId) {
      conversation = await AIConversation.findOne({
        _id: conversationId,
        userId: req.user._id,
      });
      if (!conversation) {
        return res.status(404).json({ message: "Conversation not found" });
      }
      existingMessages = await AIMessage.find({
        conversationId: conversation._id,
        userId: req.user._id,
      })
        .sort({ createdAt: 1 })
        .limit(40);
    }

    if (regenerate) {
      if (!conversation || existingMessages.length === 0) {
        return res.status(400).json({
          message: "No previous message found in this conversation to regenerate",
        });
      }

      const lastMsg = existingMessages[existingMessages.length - 1];
      if (lastMsg.role === "assistant") {
        existingMessages.pop();
        await AIMessage.deleteOne({ _id: lastMsg._id, userId: req.user._id });
      }

      const latestUserMsg = [...existingMessages]
        .reverse()
        .find((m) => m.role === "user");
      if (!latestUserMsg) {
        return res.status(400).json({
          message: "No user prompt found to regenerate a reply",
        });
      }
      promptForModel = latestUserMsg.content;
    }

    const effectiveDocId =
      requestedDocumentId !== undefined
        ? requestedDocumentId
        : conversation?.documentId || null;

    if (effectiveDocId) {
      material = await AIStudyMaterial.findOne({
        _id: effectiveDocId,
        userId: req.user._id,
      }).lean();
      if (!material) {
        return res.status(404).json({ message: "Selected PDF study material not found" });
      }
    }

    const relevantChunks =
      material && material.extractionStatus === "ready"
        ? selectRelevantChunks(material.chunks, promptForModel)
        : [];

    const systemPrompt = buildSystemPrompt({
      language,
      mode: material && mode === "general" ? "pdf" : mode,
      userRole: req.user.role,
      material,
      relevantChunks,
    });

    const contextWindow = existingMessages
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content }));

    const modelMessages = [
      { role: "system", content: systemPrompt },
      ...contextWindow,
      ...(!regenerate ? [{ role: "user", content: promptForModel }] : []),
    ];

    const abortController = new AbortController();
    let clientDisconnected = false;
    res.on("close", () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
        abortController.abort();
      }
    });

    const {
      response: orResponse,
      model,
      clearTimeout: stopTimeout,
      refreshTimeout,
    } = await requestOpenRouterCompletion({
      messages: modelMessages,
      stream: streamRequested,
      signal: abortController.signal,
    });

    if (!conversation) {
      conversation = await AIConversation.create({
        userId: req.user._id,
        title: deriveConversationTitle(promptForModel, material?.originalName),
        language,
        mode,
        documentId: material?._id || null,
        lastMessageAt: new Date(),
      });
    } else {
      conversation.language = language;
      conversation.mode = mode;
      if (requestedDocumentId !== undefined) {
        conversation.documentId = material?._id || null;
      }
      conversation.lastMessageAt = new Date();
      await conversation.save();
    }

    let savedUserMsg = null;
    if (!regenerate) {
      savedUserMsg = await AIMessage.create({
        conversationId: conversation._id,
        userId: req.user._id,
        role: "user",
        content: promptForModel,
        language,
      });
    }

    if (streamRequested) {
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      const writeEvent = (payload) => {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify(payload)}\n\n`);
        }
      };

      writeEvent({
        type: "meta",
        conversationId: conversation._id,
        title: conversation.title,
        userMessage: savedUserMsg,
        model,
      });

      let fullReply = "";
      let sseBuffer = "";
      const decoder = new TextDecoder();

      const processLine = (line) => {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith("data:")) return;
        const payloadStr = trimmed.slice(5).trim();
        if (payloadStr === "[DONE]") return;

        try {
          const parsed = JSON.parse(payloadStr);
          const streamErr = parsed?.error || parsed?.choices?.[0]?.error;
          if (streamErr) {
            throw new Error(
              streamErr.message || "OpenRouter streaming error"
            );
          }
          const delta = parsed?.choices?.[0]?.delta?.content;
          if (typeof delta === "string" && delta.length > 0) {
            fullReply += delta;
            writeEvent({ type: "delta", content: delta });
          }
        } catch (parseErr) {
          if (parseErr.message?.includes("OpenRouter streaming error") || parseErr.message) {
            // Only propagate explicit API error objects, ignore partial JSON noise
            if (payloadStr.includes('"error"')) {
              throw parseErr;
            }
          }
        }
      };

      try {
        for await (const rawChunk of orResponse.body) {
          if (clientDisconnected) break;
          refreshTimeout?.();
          sseBuffer += decoder.decode(rawChunk, { stream: true });
          const lines = sseBuffer.split(/\r?\n/);
          sseBuffer = lines.pop() || "";

          for (const line of lines) {
            processLine(line);
          }
        }

        if (!clientDisconnected && sseBuffer.trim()) {
          processLine(sseBuffer);
        }
      } finally {
        stopTimeout();
      }

      if (clientDisconnected) {
        return res.end();
      }

      if (!fullReply.trim()) {
        writeEvent({
          type: "error",
          status: 502,
          message: "OpenRouter completed without returning any message text.",
        });
        return res.end();
      }

      const savedAssistantMsg = await AIMessage.create({
        conversationId: conversation._id,
        userId: req.user._id,
        role: "assistant",
        content: fullReply.trim(),
        language,
        model,
      });

      conversation.lastMessageAt = new Date();
      await conversation.save();

      writeEvent({
        type: "done",
        conversationId: conversation._id,
        assistantMessage: savedAssistantMsg,
      });
      return res.end();
    }

    // Non-streaming JSON mode
    let data;
    try {
      data = await orResponse.json();
    } finally {
      stopTimeout();
    }

    const assistantText = String(
      data?.choices?.[0]?.message?.content || ""
    ).trim();

    if (!assistantText) {
      return res.status(502).json({
        code: "EMPTY_MODEL_RESPONSE",
        message: "OpenRouter returned an empty response.",
      });
    }

    const savedAssistantMsg = await AIMessage.create({
      conversationId: conversation._id,
      userId: req.user._id,
      role: "assistant",
      content: assistantText,
      language,
      model,
    });

    conversation.lastMessageAt = new Date();
    await conversation.save();

    return res.status(200).json({
      conversation,
      userMessage: savedUserMsg,
      assistantMessage: savedAssistantMsg,
      model,
    });
  } catch (error) {
    const status = error.statusCode || 500;
    console.error(`[AI Chat Error] HTTP ${status}: ${error.message}`);

    if (res.headersSent) {
      if (!res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({
            type: "error",
            status,
            message: error.message || "AI request failed",
          })}\n\n`
        );
        return res.end();
      }
      return undefined;
    }

    return res.status(status).json({
      code: error.code || "AI_REQUEST_FAILED",
      message: error.message || "Unable to complete AI request",
    });
  }
};
