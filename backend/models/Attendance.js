import mongoose from "mongoose";

const attendanceSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      required: true,
    },

    practicalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Practical",
      default: null,
    },

    facultyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    markedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    date: {
      type: String,
      required: true,
      trim: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format"],
    },

    status: {
      type: String,
      enum: ["present", "absent", "late"],
      required: true,
      default: "present",
    },

    remarks: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate attendance records for the same student, subject, and calendar date
attendanceSchema.index(
  { studentId: 1, subjectId: 1, date: 1 },
  { unique: true }
);

attendanceSchema.index({ subjectId: 1, date: -1 });
attendanceSchema.index({ studentId: 1, date: -1 });

const Attendance = mongoose.model("Attendance", attendanceSchema);

export default Attendance;
