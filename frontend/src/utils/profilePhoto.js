import api from "../api/axios";

export const MAX_PROFILE_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/pjpeg",
  "image/png",
  "image/x-png",
  "image/webp",
]);

const ALLOWED_IMAGE_EXT = /\.(jpg|jpeg|png|webp)$/i;

export const resolveProfilePhotoUrl = (rawUrl) => {
  const clean = String(rawUrl || "").trim();
  if (!clean) return "";
  if (
    clean.startsWith("http://") ||
    clean.startsWith("https://") ||
    clean.startsWith("blob:") ||
    clean.startsWith("data:")
  ) {
    return clean;
  }

  const base = String(api?.defaults?.baseURL || "").replace(/\/api\/?$/, "");
  if (clean.startsWith("/")) {
    return `${base}${clean}`;
  }
  return `${base}/${clean}`;
};

export const validateProfilePhotoFile = (file) => {
  if (!file) {
    return { ok: false, error: "Please select an image file first." };
  }

  if (file.size === 0) {
    return { ok: false, error: "Selected image file is empty." };
  }

  if (file.size > MAX_PROFILE_PHOTO_BYTES) {
    return {
      ok: false,
      error: "Profile photo size must be 2 MB or smaller.",
    };
  }

  const mime = String(file.mimetype || file.type || "").toLowerCase();
  const hasValidExt = ALLOWED_IMAGE_EXT.test(file.name || "");
  const hasValidMime = ALLOWED_IMAGE_MIMES.has(mime);

  if (!hasValidExt || (mime && !hasValidMime)) {
    return {
      ok: false,
      error: "Unsupported image format. Only JPG, JPEG, PNG, and WEBP are allowed.",
    };
  }

  return { ok: true };
};
