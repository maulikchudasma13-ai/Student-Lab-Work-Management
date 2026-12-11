
import multer from "multer";
import path from "node:path";
import crypto from "node:crypto";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);

// Automatically create uploads folder
const uploadDir = path.join(currentDir, "..", "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },

  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomUUID()}${extension}`);
  },
});

const fileFilter = (req, file, cb) => {
  const extension = path.extname(file.originalname).toLowerCase();

  const mime = String(file.mimetype || "").toLowerCase();

  if (
    file.fieldname === "pdfFile" &&
    extension === ".pdf" &&
    (mime === "application/pdf" || mime === "application/x-pdf")
  ) {
    return cb(null, true);
  }

  const allowedImages = {
    ".jpg": new Set(["image/jpeg", "image/jpg", "image/pjpeg"]),
    ".jpeg": new Set(["image/jpeg", "image/jpg", "image/pjpeg"]),
    ".png": new Set(["image/png", "image/x-png"]),
  };

  if (
    file.fieldname === "imageFiles" &&
    allowedImages[extension]?.has(mime)
  ) {
    return cb(null, true);
  }

  cb(new Error("Only PDF, JPG, JPEG and PNG files are allowed"));
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 6,
  },
});

export default upload;
