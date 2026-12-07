import fs from "node:fs/promises";
import { PDFParse } from "pdf-parse";

const CHUNK_SIZE = 1600;
const CHUNK_OVERLAP = 200;
const MAX_CHUNKS = 60;

export const hasPdfMagicHeader = async (filePath) => {
  const handle = await fs.open(filePath, "r");
  try {
    const buf = Buffer.alloc(8);
    const { bytesRead } = await handle.read(buf, 0, 8, 0);
    if (bytesRead < 5) return false;
    return buf.toString("ascii", 0, 5) === "%PDF-";
  } finally {
    await handle.close();
  }
};

export const chunkExtractedText = (rawText) => {
  const cleaned = String(rawText || "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!cleaned) return [];

  const chunks = [];
  let start = 0;
  let index = 0;

  while (start < cleaned.length && index < MAX_CHUNKS) {
    let end = Math.min(start + CHUNK_SIZE, cleaned.length);
    if (end < cleaned.length) {
      const breakPoint = cleaned.lastIndexOf("\n", end);
      const spacePoint = cleaned.lastIndexOf(" ", end);
      if (breakPoint > start + 600) {
        end = breakPoint;
      } else if (spacePoint > start + 600) {
        end = spacePoint;
      }
    }

    const slice = cleaned.slice(start, end).trim();
    if (slice) {
      chunks.push({ index, text: slice });
      index += 1;
    }

    if (end >= cleaned.length) break;
    start = Math.max(end - CHUNK_OVERLAP, start + 1);
  }

  return chunks;
};

export const extractPdfMaterial = async (filePath) => {
  let parser = null;
  try {
    const buffer = await fs.readFile(filePath);
    parser = new PDFParse({ data: buffer });
    const parsed = await parser.getText();
    const text = String(parsed?.text || "").trim();
    const pageCount = Number(parsed?.total || parsed?.pages?.length || 0);
    const meaningfulChars = text.replace(/\s+/g, "").length;

    if (meaningfulChars < 30) {
      return {
        pageCount,
        extractedTextLength: text.length,
        chunks: [],
        extractionStatus: pageCount > 0 ? "ocr_required" : "empty",
        extractionNote:
          pageCount > 0
            ? "No selectable text could be extracted from this PDF. It appears to be scanned/image-only and requires OCR before AI can read its content."
            : "This PDF file did not contain readable text.",
      };
    }

    const chunks = chunkExtractedText(text);
    const truncated = text.length > CHUNK_SIZE * MAX_CHUNKS;

    return {
      pageCount,
      extractedTextLength: text.length,
      chunks,
      extractionStatus: "ready",
      extractionNote: truncated
        ? `Extracted text from ${pageCount} page(s) and indexed the first ${chunks.length} sections cleanly for AI study assistance.`
        : `Extracted ${chunks.length} study section(s) from ${pageCount} page(s).`,
    };
  } catch (error) {
    return {
      pageCount: 0,
      extractedTextLength: 0,
      chunks: [],
      extractionStatus: "failed",
      extractionNote:
        error?.message?.includes("password") || error?.name === "PasswordException"
          ? "Password-protected PDFs cannot be extracted automatically."
          : "Unable to parse text from this PDF file.",
    };
  } finally {
    if (parser && typeof parser.destroy === "function") {
      try {
        await parser.destroy();
      } catch {
        // ignore cleanup error
      }
    }
  }
};
