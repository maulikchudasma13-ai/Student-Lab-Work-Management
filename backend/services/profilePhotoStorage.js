import { Readable } from "node:stream";
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";
import sharp from "sharp";

const ALLOWED_DECODED_FORMATS = new Set(["jpeg", "png", "webp"]);
const GRIDFS_BUCKET_NAME = "profile_photos";

const isCloudinaryConfigured = () => {
  const hasUrl = Boolean(String(process.env.CLOUDINARY_URL || "").trim());
  const hasKeys = Boolean(
    String(process.env.CLOUDINARY_CLOUD_NAME || "").trim() &&
      String(process.env.CLOUDINARY_API_KEY || "").trim() &&
      String(process.env.CLOUDINARY_API_SECRET || "").trim()
  );
  return hasUrl || hasKeys;
};

const ensureCloudinaryConfigured = () => {
  if (
    String(process.env.CLOUDINARY_CLOUD_NAME || "").trim() &&
    String(process.env.CLOUDINARY_API_KEY || "").trim() &&
    String(process.env.CLOUDINARY_API_SECRET || "").trim()
  ) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME.trim(),
      api_key: process.env.CLOUDINARY_API_KEY.trim(),
      api_secret: process.env.CLOUDINARY_API_SECRET.trim(),
      secure: true,
    });
  } else if (String(process.env.CLOUDINARY_URL || "").trim()) {
    cloudinary.config({ secure: true });
  }
};

export const getProfilePhotoStorageInfo = () => ({
  provider: isCloudinaryConfigured() ? "cloudinary" : "mongodb-gridfs",
  cloudinaryConfigured: isCloudinaryConfigured(),
});

const getGridFsBucket = () => {
  if (!mongoose.connection?.db) {
    throw new Error("MongoDB connection is not ready for image storage.");
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: GRIDFS_BUCKET_NAME,
  });
};

/**
 * Inspect actual decoded pixels/metadata with sharp to reject disguised files,
 * strip EXIF metadata, orient properly, and resize/optimize to a crisp avatar.
 */
export const validateAndOptimizeProfilePhoto = async (rawBuffer) => {
  if (!Buffer.isBuffer(rawBuffer) || rawBuffer.length === 0) {
    const err = new Error("Uploaded profile photo file is empty.");
    err.statusCode = 400;
    throw err;
  }

  let metadata;
  try {
    metadata = await sharp(rawBuffer, { failOn: "error" }).metadata();
  } catch {
    const err = new Error(
      "Invalid or corrupted image file. Only valid JPG, JPEG, PNG, and WEBP images are accepted."
    );
    err.statusCode = 400;
    throw err;
  }

  const decodedFormat = String(metadata?.format || "").toLowerCase();
  if (!ALLOWED_DECODED_FORMATS.has(decodedFormat)) {
    const err = new Error(
      `Unsupported image contents (${decodedFormat || "unknown"}). Allowed: JPG, JPEG, PNG, WEBP.`
    );
    err.statusCode = 400;
    throw err;
  }

  const optimizedBuffer = await sharp(rawBuffer)
    .rotate()
    .resize(400, 400, {
      fit: "cover",
      position: "centre",
      withoutEnlargement: true,
    })
    .webp({ quality: 86 })
    .toBuffer();

  return {
    buffer: optimizedBuffer,
    contentType: "image/webp",
    format: "webp",
  };
};

export const uploadProfilePhotoAsset = async ({ buffer, contentType, userId }) => {
  if (isCloudinaryConfigured()) {
    ensureCloudinaryConfigured();

    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: "slwm/profile-photos",
          resource_type: "image",
          public_id: `user_${String(userId)}_${Date.now()}`,
          overwrite: true,
          format: "webp",
          transformation: [
            { width: 400, height: 400, crop: "fill", gravity: "face" },
          ],
        },
        (error, result) => {
          if (error || !result?.secure_url) {
            return reject(
              new Error(error?.message || "Cloudinary upload failed")
            );
          }
          return resolve({
            url: result.secure_url,
            publicId: result.public_id,
            provider: "cloudinary",
          });
        }
      );

      Readable.from(buffer).pipe(uploadStream);
    });
  }

  // Persistent fallback inside MongoDB GridFS so images survive server/Render restarts
  const bucket = getGridFsBucket();
  const fileId = new mongoose.Types.ObjectId();

  await new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStreamWithId(
      fileId,
      `avatar_${String(userId)}.webp`,
      {
        metadata: {
          userId: String(userId),
          contentType: contentType || "image/webp",
          uploadedAt: new Date().toISOString(),
        },
      }
    );

    uploadStream.on("error", reject);
    uploadStream.on("finish", resolve);
    Readable.from(buffer).pipe(uploadStream);
  });

  return {
    url: `/api/users/profile/photo/asset/${fileId.toString()}`,
    publicId: `gridfs:${fileId.toString()}`,
    provider: "mongodb-gridfs",
  };
};

export const deleteProfilePhotoAsset = async (publicId) => {
  const cleanId = String(publicId || "").trim();
  if (!cleanId) return;

  if (cleanId.startsWith("gridfs:")) {
    const rawId = cleanId.slice("gridfs:".length);
    if (!mongoose.Types.ObjectId.isValid(rawId)) return;
    try {
      const bucket = getGridFsBucket();
      await bucket.delete(new mongoose.Types.ObjectId(rawId));
    } catch {
      // Ignore already-deleted GridFS files cleanly
    }
    return;
  }

  if (isCloudinaryConfigured()) {
    ensureCloudinaryConfigured();
    try {
      await cloudinary.uploader.destroy(cleanId, { resource_type: "image" });
    } catch {
      // Avoid breaking user flow if remote asset was already pruned
    }
  }
};

export const getGridFsPhotoFile = async (fileId) => {
  if (!mongoose.Types.ObjectId.isValid(fileId)) {
    return null;
  }
  const bucket = getGridFsBucket();
  const objectId = new mongoose.Types.ObjectId(fileId);
  const files = await bucket.find({ _id: objectId }).limit(1).toArray();
  if (!files.length) return null;

  return {
    file: files[0],
    stream: bucket.openDownloadStream(objectId),
  };
};
