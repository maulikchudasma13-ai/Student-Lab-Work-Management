import { Readable } from "node:stream";
import mongoose from "mongoose";
import { PDFParse } from "pdf-parse";

const LEARNING_PDF_BUCKET_NAME = "learning_pdfs";

const getLearningPdfBucket = () => {
  if (!mongoose.connection?.db) {
    throw new Error("MongoDB connection is not ready for learning PDF storage.");
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: LEARNING_PDF_BUCKET_NAME,
  });
};

export const validateLearningPdfBuffer = async (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    const err = new Error("Uploaded PDF file is empty.");
    err.statusCode = 400;
    throw err;
  }

  const header = buffer.subarray(0, 5).toString("ascii");
  if (header !== "%PDF-") {
    const err = new Error("Invalid PDF file signature. Please upload a real PDF document.");
    err.statusCode = 400;
    throw err;
  }

  let parser = null;
  let pageCount = 0;
  try {
    parser = new PDFParse({ data: buffer });
    const info = await parser.getInfo({ parsePageInfo: false });
    pageCount = Math.max(0, Number(info?.total || info?.numPages || 0));
    if (pageCount === 0) {
      const parsed = await parser.getText();
      pageCount = Math.max(0, Number(parsed?.total || parsed?.pages?.length || 0));
    }
  } catch (error) {
    const msg = String(error?.message || "");
    if (msg.toLowerCase().includes("password") || error?.name === "PasswordException") {
      const err = new Error("Password-protected PDFs are not supported for inline reading.");
      err.statusCode = 400;
      throw err;
    }
    const err = new Error("Corrupted or unreadable PDF file. Please upload a valid PDF.");
    err.statusCode = 400;
    throw err;
  } finally {
    if (parser && typeof parser.destroy === "function") {
      await parser.destroy().catch(() => {});
    }
  }

  return { pageCount };
};

export const uploadLearningPdfAsset = async ({ buffer, originalName, uploadedBy }) => {
  const { pageCount } = await validateLearningPdfBuffer(buffer);
  const bucket = getLearningPdfBucket();

  const fileId = await new Promise((resolve, reject) => {
    const cleanFilename = String(originalName || "material.pdf").slice(0, 180);
    const uploadStream = bucket.openUploadStream(cleanFilename, {
      contentType: "application/pdf",
      metadata: {
        uploadedBy: String(uploadedBy || ""),
        originalName: cleanFilename,
        pageCount,
      },
    });

    Readable.from(buffer)
      .pipe(uploadStream)
      .on("error", reject)
      .on("finish", () => resolve(uploadStream.id));
  });

  return {
    gridFsFileId: fileId,
    pageCount,
  };
};

export const getLearningPdfFile = async (fileId) => {
  if (!mongoose.Types.ObjectId.isValid(String(fileId || ""))) {
    return null;
  }

  const objectId = new mongoose.Types.ObjectId(String(fileId));
  const bucket = getLearningPdfBucket();
  const files = await bucket.find({ _id: objectId }).limit(1).toArray();
  if (!files || files.length === 0) {
    return null;
  }

  return {
    bucket,
    file: files[0],
  };
};

export const deleteLearningPdfAsset = async (fileId) => {
  if (!mongoose.Types.ObjectId.isValid(String(fileId || ""))) {
    return;
  }
  try {
    const bucket = getLearningPdfBucket();
    await bucket.delete(new mongoose.Types.ObjectId(String(fileId)));
  } catch {
    // ignore already deleted assets
  }
};
