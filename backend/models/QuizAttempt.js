import mongoose from "mongoose";

// Student's selected answers
const answerSchema = new mongoose.Schema(
  {
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

    // Selected option index: 0, 1, 2 or 3
    selectedOption: {
      type: Number,
      min: 0,
      max: 3,
      required: true,
    },
  },
  {
    _id: false,
  }
);

// Main Quiz Attempt Schema
const quizAttemptSchema = new mongoose.Schema(
  {
    quizId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Quiz",
      required: true,
    },

    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    answers: {
      type: [answerSchema],
      default: [],
    },

    startedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },

    deadlineAt: {
      type: Date,
      required: true,
    },

    submittedAt: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: ["in_progress", "submitted", "auto_submitted"],
      default: "in_progress",
    },

    score: {
      type: Number,
      default: null,
      min: 0,
    },

    totalMarks: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  {
    timestamps: true,
  }
);

// One attempt per student per quiz
quizAttemptSchema.index(
  {
    quizId: 1,
    studentId: 1,
  },
  {
    unique: true,
  }
);

// Faster student history queries
quizAttemptSchema.index({
  studentId: 1,
  createdAt: -1,
});

const QuizAttempt = mongoose.model(
  "QuizAttempt",
  quizAttemptSchema
);

export default QuizAttempt;