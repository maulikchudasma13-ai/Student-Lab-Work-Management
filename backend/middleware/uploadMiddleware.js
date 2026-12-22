import multer from "multer";
import path from "node:path";

// Store uploaded submission buffers in memory so controller validates
// magic bytes and persists files into MongoDB GridFS (survives Render restarts).
const storage = multer.memoryStorage();

const fileFilter = (_req, file, cb) => {
  const extension = path.extname(file.originalname || "").toLowerCase();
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

  return cb(new Error("Only PDF, JPG, JPEG and PNG files are allowed"));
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
