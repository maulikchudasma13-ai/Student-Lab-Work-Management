import mongoose from "mongoose";

const chunkSchema = new mongoose.Schema(
  {
    index: {
      type: Number,
      required: true,
    },
    text: {
      type: String,
      required: true,
    },
  },
  { _id: false }
);

const aiStudyMaterialSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },

    storedFilename: {
      type: String,
      required: true,
    },

    fileSize: {
      type: Number,
      required: true,
      min: 0,
    },

    pageCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    extractedTextLength: {
      type: Number,
      default: 0,
      min: 0,
    },

    chunks: {
      type: [chunkSchema],
      default: [],
    },

    extractionStatus: {
      type: String,
      enum: ["ready", "ocr_required", "empty", "failed"],
      required: true,
    },

    extractionNote: {
      type: String,
      default: "",
      maxlength: 600,
    },
  },
  {
    timestamps: true,
  }
);

aiStudyMaterialSchema.index({ userId: 1, createdAt: -1 });

const AIStudyMaterial = mongoose.model(
  "AIStudyMaterial",
  aiStudyMaterialSchema
);

export default AIStudyMaterial;
