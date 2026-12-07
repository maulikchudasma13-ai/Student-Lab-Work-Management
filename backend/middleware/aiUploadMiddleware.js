import multer from "multer";
import path from "node:path";
import crypto from "node:crypto";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);

export const aiMaterialsDir = path.join(
  currentDir,
  "..",
  "uploads",
  "ai-materials"
);
fs.mkdirSync(aiMaterialsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, aiMaterialsDir);
  },
  filename: (_req, _file, cb) => {
    cb(null, `${crypto.randomUUID()}.pdf`);
  },
});

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || "").toLowerCase();
  const mime = String(file.mimetype || "").toLowerCase();

  if (ext === ".pdf" && (mime === "application/pdf" || mime === "application/x-pdf")) {
    return cb(null, true);
  }

  return cb(new Error("Only valid PDF files (.pdf) up to 10 MB are allowed"));
};

const aiUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },
});

export default aiUpload;
