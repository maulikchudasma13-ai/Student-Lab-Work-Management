
import mongoose from "mongoose";

// Individual MCQ Question Schema
const questionSchema = new mongoose.Schema(
  {
    questionText: {
      type: String,
      required: true,
      trim: true,
    },

    options: {
      type: [String],
      required: true,
      validate: {
        validator: (options) =>
          Array.isArray(options) &&
          options.length === 4 &&
          options.every((option) => option.trim().length > 0),
        message: "Each question must have exactly 4 non-empty options",
      },
    },

    // Correct option index: 0, 1, 2 or 3
    correctOption: {
      type: Number,
      required: true,
      min: 0,
      max: 3,
    },

    marks: {
      type: Number,
      default: 1,
      min: 1,
    },

    explanation: {
      type: String,
      trim: true,
      default: "",
      maxlength: 500,
    },
  },
  {
    _id: true,
  }
);

// Main Quiz Schema
const quizSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      default: "",
      trim: true,
    },

    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      required: true,
    },

    facultyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    assignedStudents: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    durationMinutes: {
      type: Number,
      required: true,
      min: 1,
      max: 180,
      default: 30,
    },

    questions: {
      type: [questionSchema],
      validate: {
        validator: (questions) =>
          Array.isArray(questions) && questions.length > 0,
        message: "A quiz must contain at least one question",
      },
    },

    status: {
      type: String,
      enum: ["draft", "published", "closed"],
      default: "draft",
    },

    publishedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Database indexes
quizSchema.index({
  facultyId: 1,
  createdAt: -1,
});

quizSchema.index({
  assignedStudents: 1,
  status: 1,
});

const Quiz = mongoose.model("Quiz", quizSchema);

export default Quiz;
