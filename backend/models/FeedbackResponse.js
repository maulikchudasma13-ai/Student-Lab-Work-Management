import mongoose from "mongoose";

const feedbackAnswerSchema = new mongoose.Schema(
  {
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    prompt: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ["rating", "text"],
      required: true,
    },
    rating: {
      type: Number,
      min: 1,
      max: 5,
      default: null,
    },
    textAnswer: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1500,
    },
  },
  { _id: false }
);

const feedbackResponseSchema = new mongoose.Schema(
  {
    feedbackFormId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FeedbackForm",
      required: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    facultyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      required: true,
    },
    answers: {
      type: [feedbackAnswerSchema],
      default: [],
    },
    overallRating: {
      type: Number,
      min: 1,
      max: 5,
      default: null,
    },
    suggestions: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2000,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Strictly prevent duplicate responses from the same student for the same feedback form
feedbackResponseSchema.index({ feedbackFormId: 1, studentId: 1 }, { unique: true });
feedbackResponseSchema.index({ facultyId: 1, createdAt: -1 });

const FeedbackResponse = mongoose.model("FeedbackResponse", feedbackResponseSchema);

export default FeedbackResponse;
