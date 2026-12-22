import fs from "node:fs/promises";
import mongoose from "mongoose";
import Practical from "../models/Practical.js";
import Submission from "../models/Submission.js";
import Subject from "../models/Subject.js";
import User from "../models/User.js";
import { createNotification } from "./notificationController.js";
import { deleteSubmissionFileAsset } from "../services/submissionFileStorage.js";

// CREATE PRACTICAL
export const createPractical = async (req, res) => {
  try {
    const {
      title,
      description,
      subjectId,
      facultyId,
      assignedStudents,
      dueDate,
      maxMarks,
    } = req.body;

    if (!title?.trim() || !description?.trim() || !subjectId || !dueDate) {
      return res.status(400).json({
        message: "Please fill all required fields",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(subjectId)) {
      return res.status(400).json({ message: "Invalid subject ID" });
    }

    const subject = await Subject.findById(subjectId);

    if (!subject) {
      return res.status(404).json({
        message: "Subject not found",
      });
    }

    if (
      req.user.role === "faculty" &&
      subject.facultyId?.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        message: "You can create practicals only for your assigned subjects",
      });
    }

    const assignedFaculty =
      req.user.role === "faculty" ? req.user._id : facultyId;

    if (!assignedFaculty || !mongoose.Types.ObjectId.isValid(assignedFaculty)) {
      return res.status(400).json({
        message: "Valid faculty ID is required",
      });
    }

    if (req.user.role === "admin") {
      const facultyUser = await User.findOne({
        _id: assignedFaculty,
        role: "faculty",
      });
      if (!facultyUser) {
        return res.status(400).json({ message: "Selected faculty was not found" });
      }
    }

    const studentsToAssign = Array.isArray(assignedStudents)
      ? [...new Set(assignedStudents.map(String))]
      : [];
    if (studentsToAssign.some((studentId) => !mongoose.Types.ObjectId.isValid(studentId))) {
      return res.status(400).json({ message: "One or more student IDs are invalid" });
    }

    const validStudentCount = await User.countDocuments({
      _id: { $in: studentsToAssign },
      role: "student",
    });

    if (validStudentCount !== studentsToAssign.length) {
      return res.status(400).json({ message: "One or more selected students were not found" });
    }

    const parsedDueDate = new Date(dueDate);
    const parsedMaxMarks = Number(maxMarks || 10);

    if (Number.isNaN(parsedDueDate.getTime())) {
      return res.status(400).json({ message: "Please provide a valid due date" });
    }

    if (!Number.isFinite(parsedMaxMarks) || parsedMaxMarks < 1) {
      return res.status(400).json({ message: "Maximum marks must be at least 1" });
    }

    const practical = await Practical.create({
      title: title.trim(),
      description: description.trim(),
      subjectId,
      facultyId: assignedFaculty,
      assignedStudents: studentsToAssign,
      dueDate: parsedDueDate,
      maxMarks: parsedMaxMarks,
    });

    // Send notification to all assigned students
if (studentsToAssign.length > 0) {
  await Promise.allSettled(
    studentsToAssign.map((studentId) =>
      createNotification({
        recipient: studentId,
        sender: req.user._id,
        title: "New Practical Assigned",
        message: `A new practical "${practical.title}" has been assigned to you. Due date: ${parsedDueDate.toLocaleString()}`,
        type: "practical",
        link: "/student",
      })
    )
  );
}

    res.status(201).json({
      message: "Practical created successfully",
      practical,
    });

  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

// GET ALL PRACTICALS
export const getPracticals = async (req, res) => {
  try {
    let filter = {};

    if (req.user.role === "faculty") {
      filter.facultyId = req.user._id;
    }

    if (req.user.role === "student") {
      filter.assignedStudents = req.user._id;
    }

    const practicals = await Practical.find(filter)
      .populate("subjectId", "name subjectCode semester")
      .populate("facultyId", "name email")
      .sort({ createdAt: -1 });

    res.status(200).json({
      count: practicals.length,
      practicals,
    });

  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

// UPDATE PRACTICAL
export const updatePractical = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid practical ID" });
    }

    const practical = await Practical.findById(req.params.id);

    if (!practical) {
      return res.status(404).json({
        message: "Practical not found",
      });
    }

    if (
      req.user.role === "faculty" &&
      practical.facultyId.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        message: "You cannot update this practical",
      });
    }

    const allowedFields = [
      "title",
      "description",
      "subjectId",
      "assignedStudents",
      "dueDate",
      "maxMarks",
      "isActive",
    ];

    if (req.body.subjectId !== undefined) {
      if (!mongoose.Types.ObjectId.isValid(req.body.subjectId)) {
        return res.status(400).json({ message: "Invalid subject ID" });
      }

      const subject = await Subject.findById(req.body.subjectId);
      if (!subject) {
        return res.status(404).json({ message: "Subject not found" });
      }

      if (
        req.user.role === "faculty" &&
        subject.facultyId?.toString() !== req.user._id.toString()
      ) {
        return res.status(403).json({
          message: "You can select only your assigned subjects",
        });
      }
    }

    let newlyAddedStudents = [];
    if (req.body.assignedStudents !== undefined) {
      if (!Array.isArray(req.body.assignedStudents)) {
        return res.status(400).json({ message: "Assigned students must be a list" });
      }

      const uniqueStudentIds = [...new Set(req.body.assignedStudents.map(String))];

      if (uniqueStudentIds.some((studentId) => !mongoose.Types.ObjectId.isValid(studentId))) {
        return res.status(400).json({ message: "One or more student IDs are invalid" });
      }

      const validStudentCount = await User.countDocuments({
        _id: { $in: uniqueStudentIds },
        role: "student",
      });

      if (validStudentCount !== uniqueStudentIds.length) {
        return res.status(400).json({ message: "One or more selected students were not found" });
      }

      const previousIds = new Set((practical.assignedStudents || []).map(String));
      newlyAddedStudents = uniqueStudentIds.filter((id) => !previousIds.has(id));
      req.body.assignedStudents = uniqueStudentIds;
    }

    if (req.body.dueDate !== undefined && Number.isNaN(new Date(req.body.dueDate).getTime())) {
      return res.status(400).json({ message: "Please provide a valid due date" });
    }

    if (req.body.maxMarks !== undefined) {
      const marks = Number(req.body.maxMarks);
      if (!Number.isFinite(marks) || marks < 1) {
        return res.status(400).json({ message: "Maximum marks must be at least 1" });
      }
      req.body.maxMarks = marks;
    }

    if (req.body.title !== undefined && !req.body.title.trim()) {
      return res.status(400).json({ message: "Practical title cannot be empty" });
    }

    if (req.body.description !== undefined && !req.body.description.trim()) {
      return res.status(400).json({ message: "Practical description cannot be empty" });
    }

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        practical[field] = req.body[field];
      }
    });

    await practical.save();

    if (newlyAddedStudents.length > 0) {
      await Promise.allSettled(
        newlyAddedStudents.map((studentId) =>
          createNotification({
            recipient: studentId,
            sender: req.user._id,
            title: "Practical Assigned",
            message: `You have been assigned to practical "${practical.title}". Due date: ${practical.dueDate.toLocaleString()}`,
            type: "practical",
            link: "/student",
          })
        )
      );
    }

    res.status(200).json({
      message: "Practical updated successfully",
      practical,
    });

  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

// DELETE PRACTICAL
export const deletePractical = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid practical ID" });
    }

    const practical = await Practical.findById(req.params.id);

    if (!practical) {
      return res.status(404).json({
        message: "Practical not found",
      });
    }

    if (
      req.user.role === "faculty" &&
      practical.facultyId.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        message: "You cannot delete this practical",
      });
    }

    const linkedSubmissions = await Submission.find({ practicalId: practical._id });
    const filePathsToDelete = linkedSubmissions
      .flatMap((sub) => [
        sub.pdfFile?.path,
        sub.zipFile?.path,
        ...(sub.imageFiles || []).map((img) => img?.path),
      ])
      .filter(Boolean);
    const gridFsIdsToDelete = linkedSubmissions
      .flatMap((sub) => [
        sub.pdfFile?.gridFsFileId,
        sub.zipFile?.gridFsFileId,
        ...(sub.imageFiles || []).map((img) => img?.gridFsFileId),
      ])
      .filter(Boolean);

    await Promise.allSettled([
      ...filePathsToDelete.map((p) => fs.unlink(p)),
      ...gridFsIdsToDelete.map((id) => deleteSubmissionFileAsset(id)),
    ]);
    await Submission.deleteMany({ practicalId: practical._id });
    await practical.deleteOne();

    res.status(200).json({
      message: "Practical deleted successfully",
    });

  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};
