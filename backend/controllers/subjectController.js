import mongoose from "mongoose";
import Subject from "../models/Subject.js";
import Practical from "../models/Practical.js";
import Syllabus from "../models/Syllabus.js";
import Quiz from "../models/Quiz.js";
import FeedbackForm from "../models/FeedbackForm.js";
import User from "../models/User.js";

// CREATE SUBJECT
export const createSubject = async (req, res) => {
  try {
    const { name, subjectCode, semester, department, facultyId } = req.body;

    if (!name?.trim() || !subjectCode?.trim() || !semester || !department?.trim()) {
      return res.status(400).json({
        message: "All required fields must be filled",
      });
    }

    const assignedFacultyId = req.user.role === "faculty"
      ? req.user._id
      : facultyId || null;

    if (assignedFacultyId) {
      const faculty = await User.findOne({
        _id: assignedFacultyId,
        role: "faculty",
      });

      if (!faculty) {
        return res.status(400).json({
          message: "Selected faculty was not found",
        });
      }
    }

    const subject = await Subject.create({
      name: name.trim(),
      subjectCode: subjectCode.trim().toUpperCase(),
      semester: Number(semester),
      department: department.trim(),
      facultyId: assignedFacultyId,
    });

    res.status(201).json({
      message: "Subject created successfully",
      subject,
    });
  } catch (error) {
    res.status(error.code === 11000 ? 409 : 500).json({
      message: error.code === 11000
        ? "Subject code already exists"
        : error.message,
    });
  }
};

// GET SUBJECTS
export const getSubjects = async (req, res) => {
  try {
    const filter = req.user.role === "faculty"
      ? { facultyId: req.user._id }
      : {};

    const subjects = await Subject.find(filter)
      .populate("facultyId", "name email")
      .sort({ createdAt: -1 });

    res.status(200).json({
      count: subjects.length,
      subjects,
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

// UPDATE SUBJECT (ADMIN ONLY)
export const updateSubject = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, subjectCode, semester, department, facultyId } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid subject ID" });
    }

    if (!name?.trim() || !subjectCode?.trim() || !semester || !department?.trim()) {
      return res.status(400).json({
        message: "Name, subject code, semester and department are required",
      });
    }

    const semesterNumber = Number(semester);
    if (!Number.isInteger(semesterNumber) || semesterNumber < 1) {
      return res.status(400).json({ message: "Semester must be a positive whole number" });
    }

    let assignedFacultyId = facultyId || null;
    if (assignedFacultyId) {
      if (!mongoose.Types.ObjectId.isValid(assignedFacultyId)) {
        return res.status(400).json({ message: "Invalid faculty ID" });
      }

      const faculty = await User.findOne({ _id: assignedFacultyId, role: "faculty" });
      if (!faculty) {
        return res.status(400).json({ message: "Selected faculty was not found" });
      }
    }

    const subject = await Subject.findByIdAndUpdate(
      id,
      {
        name: name.trim(),
        subjectCode: subjectCode.trim().toUpperCase(),
        semester: semesterNumber,
        department: department.trim(),
        facultyId: assignedFacultyId,
      },
      { new: true, runValidators: true }
    ).populate("facultyId", "name email");

    if (!subject) {
      return res.status(404).json({ message: "Subject not found" });
    }

    res.status(200).json({
      message: "Subject updated successfully",
      subject,
    });
  } catch (error) {
    res.status(error.code === 11000 ? 409 : 500).json({
      message: error.code === 11000
        ? "Subject code already exists"
        : error.message,
    });
  }
};

// DELETE SUBJECT (BLOCKED WHEN PRACTICALS USE IT)
export const deleteSubject = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid subject ID" });
    }

    const subject = await Subject.findById(id);

    if (!subject) {
      return res.status(404).json({
        message: "Subject not found",
      });
    }

    const [practicalCount, syllabusCount, quizCount, feedbackCount] = await Promise.all([
      Practical.countDocuments({ subjectId: subject._id }),
      Syllabus.countDocuments({ subjectId: subject._id }),
      Quiz.countDocuments({ subjectId: subject._id }),
      FeedbackForm.countDocuments({ subjectId: subject._id }),
    ]);

    if (practicalCount > 0) {
      return res.status(409).json({
        message: `This subject is used by ${practicalCount} practical(s). Delete or reassign those practicals before deleting this subject.`,
      });
    }

    if (syllabusCount > 0) {
      return res.status(409).json({
        message: `This subject is used by ${syllabusCount} syllabus/syllabi. Delete or reassign those syllabi before deleting this subject.`,
      });
    }

    if (quizCount > 0) {
      return res.status(409).json({
        message: `This subject is used by ${quizCount} quiz/quizzes. Delete or reassign those quizzes before deleting this subject.`,
      });
    }

    if (feedbackCount > 0) {
      return res.status(409).json({
        message: `This subject is used by ${feedbackCount} monthly feedback form(s). Delete those feedback forms before deleting this subject.`,
      });
    }

    await subject.deleteOne();

    res.status(200).json({
      message: "Subject deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};
