import mongoose from "mongoose";

const feedbackQuestionSchema = new mongoose.Schema(
  {
    prompt: {
      type: String,
      required: true,
      trim: true,
      maxlength: 400,
    },
    type: {
      type: String,
      enum: ["rating", "text"],
      default: "rating",
    },
    required: {
      type: Boolean,
      default: true,
    },
  },
  { _id: true }
);

const feedbackFormSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1500,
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
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    month: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    semester: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
    },
    deadline: {
      type: Date,
      required: true,
    },
    isPublished: {
      type: Boolean,
      default: true,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    assignedStudents: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    notifiedStudentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    questions: {
      type: [feedbackQuestionSchema],
      validate: {
        validator: (items) => Array.isArray(items) && items.length > 0,
        message: "At least one feedback question is required.",
      },
    },
  },
  {
    timestamps: true,
  }
);

feedbackFormSchema.index({ assignedStudents: 1, isPublished: 1, createdAt: -1 });
feedbackFormSchema.index({ facultyId: 1, subjectId: 1, createdAt: -1 });

const FeedbackForm = mongoose.model("FeedbackForm", feedbackFormSchema);

export default FeedbackForm;
