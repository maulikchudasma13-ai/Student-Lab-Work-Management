import { Readable } from "node:stream";
import mongoose from "mongoose";

const SUBMISSION_FILES_BUCKET_NAME = "submission_files";

const getSubmissionFilesBucket = () => {
  if (!mongoose.connection?.db) {
    throw new Error("MongoDB connection is not ready for submission file storage.");
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: SUBMISSION_FILES_BUCKET_NAME,
  });
};

export const uploadSubmissionFileAsset = async ({
  buffer,
  filename,
  originalName,
  mimetype,
  practicalId,
  studentId,
  fieldname,
}) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    const err = new Error("Uploaded submission file is empty.");
    err.statusCode = 400;
    throw err;
  }

  const bucket = getSubmissionFilesBucket();
  const cleanOriginalName = String(originalName || filename || "file").slice(0, 180);
  const storedName = String(filename || cleanOriginalName).slice(0, 180);

  const fileId = await new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(storedName, {
      contentType: mimetype || "application/octet-stream",
      metadata: {
        practicalId: String(practicalId || ""),
        studentId: String(studentId || ""),
        fieldname: String(fieldname || ""),
        originalName: cleanOriginalName,
        mimetype: String(mimetype || "application/octet-stream"),
        uploadedAt: new Date().toISOString(),
      },
    });

    Readable.from(buffer)
      .pipe(uploadStream)
      .on("error", reject)
      .on("finish", () => resolve(uploadStream.id));
  });

  return {
    gridFsFileId: fileId,
    filename: storedName,
    storageProvider: "mongodb-gridfs",
  };
};

export const getSubmissionGridFsFile = async (fileId) => {
  if (!mongoose.Types.ObjectId.isValid(String(fileId || ""))) {
    return null;
  }

  const objectId = new mongoose.Types.ObjectId(String(fileId));
  const bucket = getSubmissionFilesBucket();
  const files = await bucket.find({ _id: objectId }).limit(1).toArray();
  if (!files || files.length === 0) {
    return null;
  }

  return {
    file: files[0],
    stream: bucket.openDownloadStream(objectId),
  };
};

export const deleteSubmissionFileAsset = async (fileId) => {
  if (!mongoose.Types.ObjectId.isValid(String(fileId || ""))) {
    return;
  }

  try {
    const bucket = getSubmissionFilesBucket();
    await bucket.delete(new mongoose.Types.ObjectId(String(fileId)));
  } catch {
    // Ignore already-deleted GridFS files cleanly
  }
};
