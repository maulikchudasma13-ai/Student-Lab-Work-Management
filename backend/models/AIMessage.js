import mongoose from "mongoose";

const aiMessageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AIConversation",
      required: true,
      index: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },

    content: {
      type: String,
      required: true,
      maxlength: 30000,
    },

    language: {
      type: String,
      enum: ["en", "gu", "hi"],
      default: "en",
    },

    model: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

aiMessageSchema.index({ conversationId: 1, createdAt: 1 });

const AIMessage = mongoose.model("AIMessage", aiMessageSchema);

export default AIMessage;
