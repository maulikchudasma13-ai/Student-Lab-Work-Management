import path from "node:path";
import multer from "multer";

export const MAX_LEARNING_PDF_BYTES = 15 * 1024 * 1024; // 15 MB strict limit

const uploadLearningPdfMulter = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_LEARNING_PDF_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const mime = String(file.mimetype || "").toLowerCase();
    const validMime = mime === "application/pdf" || mime === "application/x-pdf";

    if (ext !== ".pdf" || !validMime) {
      return cb(
        new Error("Only valid PDF files (.pdf) up to 15 MB are allowed.")
      );
    }

    return cb(null, true);
  },
});

export const handleLearningPdfUpload = (req, res, next) => {
  const uploader = uploadLearningPdfMulter.single("pdf");

  uploader(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          message: "PDF file must be 15 MB or smaller.",
        });
      }

      return res.status(400).json({
        message: err.message || "Invalid PDF upload.",
      });
    }

    return next();
  });
};
