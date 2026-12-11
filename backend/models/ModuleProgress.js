import mongoose from "mongoose";

const materialProgressSchema = new mongoose.Schema(
  {
    materialId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    openedAt: {
      type: Date,
      default: null,
    },
    lastReadAt: {
      type: Date,
      default: null,
    },
    lastViewedPage: {
      type: Number,
      default: 1,
      min: 1,
    },
    pagesViewed: {
      type: [Number],
      default: [],
    },
    totalPages: {
      type: Number,
      default: 0,
      min: 0,
    },
    activeReadingSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: false }
);

const moduleProgressSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    syllabusId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Syllabus",
      required: true,
      index: true,
    },
    moduleId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["not_started", "in_progress", "completed"],
      default: "not_started",
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    lastAccessedAt: {
      type: Date,
      default: null,
    },
    activeReadingSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    materialProgress: {
      type: [materialProgressSchema],
      default: [],
    },
  },
  { timestamps: true }
);

moduleProgressSchema.index(
  { studentId: 1, syllabusId: 1, moduleId: 1 },
  { unique: true }
);

const ModuleProgress = mongoose.model("ModuleProgress", moduleProgressSchema);

export default ModuleProgress;
