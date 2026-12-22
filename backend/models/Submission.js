import mongoose from "mongoose";

const submissionSchema = new mongoose.Schema(
  {
    practicalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Practical",
      required: true,
    },

    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    pdfFile: {
      filename: String,
      originalName: String,
      path: String,
      mimetype: String,
      size: Number,
      gridFsFileId: {
        type: mongoose.Schema.Types.ObjectId,
        default: null,
      },
      storageProvider: {
        type: String,
        enum: ["local", "mongodb-gridfs"],
        default: "local",
      },
    },

    zipFile: {
      filename: String,
      originalName: String,
      path: String,
      mimetype: String,
      size: Number,
      gridFsFileId: {
        type: mongoose.Schema.Types.ObjectId,
        default: null,
      },
      storageProvider: {
        type: String,
        enum: ["local", "mongodb-gridfs"],
        default: "local",
      },
    },

    imageFiles: [
      {
        filename: String,
        originalName: String,
        path: String,
        mimetype: String,
        size: Number,
        gridFsFileId: {
          type: mongoose.Schema.Types.ObjectId,
          default: null,
        },
        storageProvider: {
          type: String,
          enum: ["local", "mongodb-gridfs"],
          default: "local",
        },
      },
    ],

    status: {
      type: String,
      enum: ["pending", "submitted", "reviewed"],
      default: "pending",
    },

    submittedAt: {
      type: Date,
    },

    marks: {
      type: Number,
      min: 0,
    },

    feedback: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

// One submission per student for each practical
submissionSchema.index(
  { practicalId: 1, studentId: 1 },
  { unique: true }
);

const Submission = mongoose.model("Submission", submissionSchema);

export default Submission;