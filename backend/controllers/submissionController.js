import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import Practical from "../models/Practical.js";
import Submission from "../models/Submission.js";
import { createNotification } from "./notificationController.js";
import {
  deleteSubmissionFileAsset,
  getSubmissionGridFsFile,
  uploadSubmissionFileAsset,
} from "../services/submissionFileStorage.js";

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);
const uploadsRootDir = path.resolve(currentDir, "..", "uploads");

const sanitizeDownloadFilename = (name, fallback = "download") => {
  const base = path.basename(String(name || fallback)).replace(/[\r\n"]/g, "_");
  return base || fallback;
};

const cleanupGridFsAssets = async (fileIds = []) => {
  await Promise.allSettled(
    fileIds.filter(Boolean).map((id) => deleteSubmissionFileAsset(id))
  );
};

// Verify actual uploaded file signatures from memory buffer
const hasValidSignature = (buffer, type) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return false;
  }

  const signature = buffer.subarray(0, 8);

  if (type === "pdf") {
    return signature.toString("ascii").startsWith("%PDF-");
  }

  if (type === "jpg" || type === "jpeg") {
    return (
      signature.length >= 3 &&
      signature[0] === 0xff &&
      signature[1] === 0xd8 &&
      signature[2] === 0xff
    );
  }

  if (type === "png") {
    return signature.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
  }

  return false;
};


// STUDENT SUBMISSION

// STUDENT SUBMISSION: PDF + IMAGES
export const createSubmission = async (req, res) => {
  let uploadedGridFsIds = [];
  try {
    const pdfFile = req.files?.pdfFile?.[0];
    const imageFiles = req.files?.imageFiles || [];

    // Validate required files
    if (!pdfFile || imageFiles.length === 0) {
      return res.status(400).json({
        message: "PDF and at least one image are required",
      });
    }

    if (imageFiles.length > 5) {
      return res.status(400).json({
        message: "Maximum 5 images are allowed",
      });
    }

    // PDF size validation
    if (pdfFile.size > 10 * 1024 * 1024) {
      return res.status(400).json({
        message: "PDF file must be smaller than 10 MB",
      });
    }

    // Image size validation
    if (imageFiles.some((file) => file.size > 5 * 1024 * 1024)) {
      return res.status(400).json({
        message: "Each image must be smaller than 5 MB",
      });
    }

    // Verify actual file contents
    const validPDF = hasValidSignature(pdfFile.buffer, "pdf");

    const validImages = imageFiles.map((file) => {
      const extension = path.extname(file.originalname).toLowerCase().slice(1);
      return hasValidSignature(file.buffer, extension);
    });

    if (!validPDF || validImages.some((valid) => !valid)) {
      return res.status(400).json({
        message: "Invalid PDF or image file content",
      });
    }

    const { practicalId } = req.body;

    if (!mongoose.Types.ObjectId.isValid(practicalId)) {
      return res.status(400).json({
        message: "Invalid practical ID",
      });
    }

    const practical = await Practical.findById(practicalId);

    if (!practical || !practical.isActive) {
      return res.status(404).json({
        message: "Practical not found or inactive",
      });
    }

    // Verify student assignment
    const isAssigned = practical.assignedStudents.some(
      (studentId) => studentId.equals(req.user._id)
    );

    if (!isAssigned) {
      return res.status(403).json({
        message: "You are not assigned to this practical",
      });
    }

    // Prevent duplicate submissions
    const existingSubmission = await Submission.findOne({
      practicalId,
      studentId: req.user._id,
    });

    if (existingSubmission) {
      return res.status(409).json({
        message: "You have already submitted this practical",
      });
    }

    // Persist submission PDF and images into MongoDB GridFS (survives Render restarts)
    const pdfExt = path.extname(pdfFile.originalname || ".pdf").toLowerCase() || ".pdf";
    const storedPdfAsset = await uploadSubmissionFileAsset({
      buffer: pdfFile.buffer,
      filename: `${crypto.randomUUID()}${pdfExt}`,
      originalName: pdfFile.originalname,
      mimetype: pdfFile.mimetype,
      practicalId: practical._id,
      studentId: req.user._id,
      fieldname: "pdfFile",
    });
    uploadedGridFsIds.push(storedPdfAsset.gridFsFileId);

    const storedImageAssets = await Promise.all(
      imageFiles.map(async (file) => {
        const imgExt = path.extname(file.originalname || ".png").toLowerCase() || ".png";
        const asset = await uploadSubmissionFileAsset({
          buffer: file.buffer,
          filename: `${crypto.randomUUID()}${imgExt}`,
          originalName: file.originalname,
          mimetype: file.mimetype,
          practicalId: practical._id,
          studentId: req.user._id,
          fieldname: "imageFiles",
        });
        uploadedGridFsIds.push(asset.gridFsFileId);
        return {
          asset,
          file,
        };
      })
    );

    // Save submission in MongoDB
    const submission = await Submission.create({
      practicalId,
      studentId: req.user._id,

      pdfFile: {
        filename: storedPdfAsset.filename,
        originalName: pdfFile.originalname,
        path: "",
        mimetype: pdfFile.mimetype,
        size: pdfFile.size,
        gridFsFileId: storedPdfAsset.gridFsFileId,
        storageProvider: storedPdfAsset.storageProvider,
      },

      imageFiles: storedImageAssets.map(({ asset, file }) => ({
        filename: asset.filename,
        originalName: file.originalname,
        path: "",
        mimetype: file.mimetype,
        size: file.size,
        gridFsFileId: asset.gridFsFileId,
        storageProvider: asset.storageProvider,
      })),

      status: "submitted",
      submittedAt: new Date(),
    });

    // Notify faculty about new submission
    await Promise.allSettled([
      createNotification({
        recipient: practical.facultyId,
        sender: req.user._id,
        title: "New Practical Submission",
        message: `${req.user.name} has submitted "${practical.title}". Please review the submission.`,
        type: "submission",
        link: "/faculty",
      }),
    ]);

    return res.status(201).json({
      message: "Practical submitted successfully",
      submission,
    });
  } catch (error) {
    await cleanupGridFsAssets(uploadedGridFsIds);
    console.error(`[Submission Upload Error] status=${error.code === 11000 ? 409 : 500} reason=${error.message}`);

    return res.status(error.code === 11000 ? 409 : 500).json({
      message:
        error.code === 11000
          ? "Submission already exists"
          : error.message,
    });
  }
};


// STUDENT: VIEW OWN SUBMISSIONS
export const getMySubmissions = async (req, res) => {
  try {
    const submissions = await Submission.find({
      studentId: req.user._id,
    })
      .populate("practicalId", "title dueDate maxMarks")
      .sort({ createdAt: -1 });

    res.status(200).json({
      count: submissions.length,
      submissions,
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

// FACULTY / ADMIN: VIEW PRACTICAL SUBMISSIONS
export const getPracticalSubmissions = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.practicalId)) {
      return res.status(400).json({
        message: "Invalid practical ID",
      });
    }

    const practical = await Practical.findById(
      req.params.practicalId
    );

    if (!practical) {
      console.warn(
        `[Submission 404] route=GET /api/submissions/practical/${req.params.practicalId} reason=practical_not_found`
      );
      return res.status(404).json({
        message: "Practical not found",
      });
    }

    if (
      req.user.role === "faculty" &&
      practical.facultyId.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    const submissions = await Submission.find({
      practicalId: practical._id,
    })
      .populate("studentId", "name email enrollmentNumber profilePhoto")
      .sort({ submittedAt: -1 });

    res.status(200).json({
      count: submissions.length,
      submissions,
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

// FACULTY / ADMIN: GIVE MARKS AND FEEDBACK
export const reviewSubmission = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        message: "Invalid submission ID",
      });
    }

    const { marks, feedback } = req.body;

    const submission = await Submission.findById(
      req.params.id
    ).populate("practicalId");

    if (!submission) {
      return res.status(404).json({
        message: "Submission not found",
      });
    }

    if (!submission.practicalId) {
      return res.status(404).json({
        message: "Associated practical no longer exists",
      });
    }

    if (
      req.user.role === "faculty" &&
      submission.practicalId.facultyId.toString() !==
        req.user._id.toString()
    ) {
      return res.status(403).json({
        message: "You cannot review this submission",
      });
    }

    const practical = submission.practicalId;
    const numericMarks = Number(marks);

    if (
      marks === undefined ||
      !Number.isFinite(numericMarks) ||
      numericMarks < 0 ||
      numericMarks > practical.maxMarks
    ) {
      return res.status(400).json({
        message: `Marks must be between 0 and ${practical.maxMarks}`,
      });
    }

    submission.marks = numericMarks;
    submission.feedback = feedback || "";
    submission.status = "reviewed";

    await submission.save();

    // Notify student after marks and feedback are published
await Promise.allSettled([
  createNotification({
    recipient: submission.studentId,
    sender: req.user._id,
    title: "Practical Reviewed",
    message: `Your practical "${practical.title}" has been reviewed. Marks: ${numericMarks}/${practical.maxMarks}. Feedback: ${feedback || "No feedback provided."}`,
    type: "marks",
    link: "/student",
  }),
]);

    res.status(200).json({
      message: "Submission reviewed successfully",
      submission,
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

// DOWNLOAD SUBMISSION FILE


// DOWNLOAD SUBMISSION FILES: PDF, IMAGE, LEGACY ZIP
export const downloadSubmissionFile = async (req, res) => {
  try {
    const { id, fileType, imageIndex } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid submission ID",
      });
    }

    if (!["pdf", "zip", "image"].includes(fileType)) {
      return res.status(400).json({
        message: "Invalid file type",
      });
    }

    const submission = await Submission.findById(id);

    if (!submission) {
      console.warn(
        `[Submission Download 404] submissionId=${id} fileType=${fileType} reason=submission_not_found`
      );
      return res.status(404).json({
        message: "Submission not found",
      });
    }

    // Student can access only own submission
    if (
      req.user.role === "student" &&
      submission.studentId.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    // Faculty can access only their own practical submissions
    if (req.user.role === "faculty") {
      const practical = await Practical.findById(submission.practicalId);

      if (
        !practical ||
        practical.facultyId.toString() !== req.user._id.toString()
      ) {
        return res.status(403).json({
          message: "Access denied",
        });
      }
    }

    let file;

    if (fileType === "pdf") {
      file = submission.pdfFile;
    } else if (fileType === "zip") {
      // Retain access to old ZIP submissions
      file = submission.zipFile;
    } else if (fileType === "image") {
      if (
        !/^\d+$/.test(String(imageIndex)) ||
        !submission.imageFiles ||
        Number(imageIndex) >= submission.imageFiles.length
      ) {
        console.warn(
          `[Submission Download 404] submissionId=${id} fileType=image imageIndex=${imageIndex} totalImages=${submission.imageFiles?.length || 0} reason=image_index_missing`
        );
        return res.status(404).json({
          message: "Image not found",
        });
      }

      file = submission.imageFiles[Number(imageIndex)];
    }

    if (!file?.gridFsFileId && !file?.filename) {
      console.warn(
        `[Submission Download 404] submissionId=${id} fileType=${fileType} imageIndex=${imageIndex ?? ""} reason=file_metadata_missing`
      );
      return res.status(404).json({
        message: "File not found",
      });
    }

    const downloadName = sanitizeDownloadFilename(
      file.originalName || file.filename,
      fileType === "image" ? "image.png" : `submission.${fileType}`
    );

    // Preferred persistent storage: MongoDB GridFS (survives Render redeploys & restarts)
    if (file.gridFsFileId) {
      const gridFsAsset = await getSubmissionGridFsFile(file.gridFsFileId);
      if (!gridFsAsset) {
        console.warn(
          `[Submission Download 404] submissionId=${id} fileType=${fileType} imageIndex=${imageIndex ?? ""} gridFsFileId=${file.gridFsFileId} reason=gridfs_file_missing`
        );
        return res.status(404).json({
          message: "Uploaded file no longer exists on server",
        });
      }

      const contentType =
        file.mimetype ||
        gridFsAsset.file.contentType ||
        gridFsAsset.file.metadata?.mimetype ||
        "application/octet-stream";

      res.setHeader("Content-Type", contentType);
      if (Number.isFinite(gridFsAsset.file.length)) {
        res.setHeader("Content-Length", String(gridFsAsset.file.length));
      }
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${downloadName}"; filename*=UTF-8''${encodeURIComponent(downloadName)}`
      );

      gridFsAsset.stream.on("error", (streamErr) => {
        console.error(
          `[Submission Stream Error] submissionId=${id} fileType=${fileType}: ${streamErr.message}`
        );
        if (!res.headersSent) {
          res.status(404).json({ message: "File download failed" });
        } else {
          res.end();
        }
      });

      return gridFsAsset.stream.pipe(res);
    }

    // Legacy local disk fallback (for pre-GridFS local uploads still present on disk)
    const safeFilename = path.basename(file.filename);
    const filePath = path.resolve(uploadsRootDir, safeFilename);

    if (!filePath.startsWith(uploadsRootDir + path.sep)) {
      return res.status(400).json({
        message: "Invalid file path",
      });
    }

    try {
      await fs.access(filePath);
    } catch {
      console.warn(
        `[Submission Download 404] submissionId=${id} fileType=${fileType} imageIndex=${imageIndex ?? ""} filename=${safeFilename} reason=local_disk_file_missing`
      );
      return res.status(404).json({
        message: "Uploaded file no longer exists on server",
      });
    }

    return res.download(filePath, downloadName, (error) => {
      if (error) {
        console.error(
          `[Submission Disk Download Error] submissionId=${id} fileType=${fileType}: ${error.message}`
        );
        if (!res.headersSent) {
          res.status(404).json({
            message: "File download failed",
          });
        }
      }
    });
  } catch (error) {
    console.error(
      `[Submission Download Error] submissionId=${req.params?.id}: ${error.message}`
    );
    if (!res.headersSent) {
      res.status(500).json({
        message: error.message,
      });
    }
  }
};
