import mongoose from "mongoose";

const readingSessionSchema = new mongoose.Schema(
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
    materialId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    sessionToken: {
      type: String,
      required: true,
      unique: true,
    },
    startedAt: {
      type: Date,
      required: true,
    },
    lastHeartbeatAt: {
      type: Date,
      required: true,
    },
    endedAt: {
      type: Date,
      default: null,
    },
    activeDurationSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastViewedPage: {
      type: Number,
      default: 1,
      min: 1,
    },
    pagesViewed: {
      type: [Number],
      default: [1],
    },
    sessionStatus: {
      type: String,
      enum: ["active", "paused", "completed", "idle_timeout"],
      default: "active",
      index: true,
    },
  },
  { timestamps: true }
);

readingSessionSchema.index({
  studentId: 1,
  syllabusId: 1,
  moduleId: 1,
  materialId: 1,
});
readingSessionSchema.index({ studentId: 1, sessionStatus: 1, startedAt: -1 });

const ReadingSession = mongoose.model("ReadingSession", readingSessionSchema);

export default ReadingSession;
