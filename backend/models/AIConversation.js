import mongoose from "mongoose";

const aiConversationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
      default: "New Study Chat",
    },

    language: {
      type: String,
      enum: ["en", "gu", "hi"],
      default: "en",
    },

    mode: {
      type: String,
      enum: ["general", "programming", "notes", "mcq", "pdf", "debug"],
      default: "general",
    },

    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AIStudyMaterial",
      default: null,
    },

    lastMessageAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

aiConversationSchema.index({
  userId: 1,
  lastMessageAt: -1,
  updatedAt: -1,
});

const AIConversation = mongoose.model("AIConversation", aiConversationSchema);

export default AIConversation;
