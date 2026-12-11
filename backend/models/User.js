import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      select: false,
    },

    role: {
      type: String,
      enum: ["admin", "faculty", "student"],
      default: "student",
      required: true,
    },

    enrollmentNumber: {
      type: String,
      trim: true,
    },

    department: {
      type: String,
      trim: true,
    },

    profilePhoto: {
      type: String,
      trim: true,
      default: "",
    },

    profilePhotoPublicId: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

const User = mongoose.model("User", userSchema);

export default User;