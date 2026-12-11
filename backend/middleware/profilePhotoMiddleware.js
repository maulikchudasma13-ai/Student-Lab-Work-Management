import path from "node:path";
import multer from "multer";

export const MAX_PROFILE_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB strict limit

const ALLOWED_IMAGE_MIMES = {
  ".jpg": new Set(["image/jpeg", "image/jpg", "image/pjpeg"]),
  ".jpeg": new Set(["image/jpeg", "image/jpg", "image/pjpeg"]),
  ".png": new Set(["image/png", "image/x-png"]),
  ".webp": new Set(["image/webp"]),
};

const uploadProfilePhotoMulter = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PROFILE_PHOTO_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const mime = String(file.mimetype || "").toLowerCase();

    if (!ALLOWED_IMAGE_MIMES[ext] || !ALLOWED_IMAGE_MIMES[ext].has(mime)) {
      return cb(
        new Error(
          "Unsupported image format. Only JPG, JPEG, PNG, and WEBP images are allowed."
        )
      );
    }

    return cb(null, true);
  },
});

export const handleProfilePhotoUpload = (req, res, next) => {
  const uploader = uploadProfilePhotoMulter.single("photo");

  uploader(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          message: "Profile photo must be 2 MB or smaller.",
        });
      }

      return res.status(400).json({
        message: err.message || "Invalid profile photo upload.",
      });
    }

    return next();
  });
};
