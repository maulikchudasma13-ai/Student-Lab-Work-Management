
import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    // User who will receive this notification
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // User who created this notification (optional)
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },

    type: {
      type: String,
      enum: [
        "practical",
        "submission",
        "marks",
        "feedback",
        "monthly_feedback",
        "deadline",
        "quiz",
        "syllabus",
        "completion",
        "general",
        "system",
      ],
      default: "system",
    },

    // Optional frontend navigation path
    link: {
      type: String,
      trim: true,
      default: "",
    },

    // Optional structured metadata for rich notification rendering and direct deep-linking
    metadata: {
      feedbackFormId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "FeedbackForm",
        default: null,
      },
      facultyName: {
        type: String,
        trim: true,
        default: "",
      },
      subjectName: {
        type: String,
        trim: true,
        default: "",
      },
      subjectCode: {
        type: String,
        trim: true,
        default: "",
      },
      month: {
        type: String,
        trim: true,
        default: "",
      },
      semester: {
        type: String,
        trim: true,
        default: "",
      },
      deadline: {
        type: Date,
        default: null,
      },
    },

    isRead: {
      type: Boolean,
      default: false,
    },

    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Faster notification queries for each user
notificationSchema.index({
  recipient: 1,
  createdAt: -1,
});

notificationSchema.index({
  recipient: 1,
  isRead: 1,
  createdAt: -1,
});

const Notification = mongoose.model(
  "Notification",
  notificationSchema
);

export default Notification;
