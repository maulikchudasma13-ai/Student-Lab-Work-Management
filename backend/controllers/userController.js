
import mongoose from "mongoose";
import User from "../models/User.js";
import Subject from "../models/Subject.js";
import Practical from "../models/Practical.js";
import Submission from "../models/Submission.js";
import bcrypt from "bcryptjs";

// Shared user account creation helper for faculty and student roles
const createManagedUser = async ({
  name,
  email,
  password,
  role,
  department,
  enrollmentNumber,
}) => {
  if (!name?.trim() || !email?.trim() || !password) {
    return { status: 400, message: "Name, email and password are required" };
  }

  if (password.length < 6) {
    return {
      status: 400,
      message: "Password must contain at least 6 characters",
    };
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existingUser = await User.findOne({ email: normalizedEmail });

  if (existingUser) {
    return { status: 409, message: "Email already exists" };
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    password: hashedPassword,
    role,
    department: department?.trim() || "",
    ...(enrollmentNumber !== undefined
      ? { enrollmentNumber: enrollmentNumber.trim() }
      : {}),
  });

  return { user };
};

// CREATE FACULTY
export const createFaculty = async (req, res) => {
  try {
    const { name, email, password, department } = req.body;

    if (!name?.trim() || !email?.trim() || !password || !department?.trim()) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const result = await createManagedUser({
      name,
      email,
      password,
      role: "faculty",
      department,
    });

    if (!result.user) {
      return res.status(result.status).json({ message: result.message });
    }

    const faculty = result.user;

    res.status(201).json({
      message: "Faculty created successfully",
      faculty: {
        id: faculty._id,
        name: faculty.name,
        email: faculty.email,
        department: faculty.department,
        role: faculty.role,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// CREATE STUDENT (ADMIN & FACULTY)
export const createStudent = async (req, res) => {
  try {
    const { name, email, password, enrollmentNumber, department } = req.body;

    const result = await createManagedUser({
      name,
      email,
      password,
      role: "student",
      department,
      enrollmentNumber,
    });

    if (!result.user) {
      return res.status(result.status).json({ message: result.message });
    }

    const student = result.user;

    res.status(201).json({
      message: "Student created successfully",
      student: {
        id: student._id,
        name: student.name,
        email: student.email,
        enrollmentNumber: student.enrollmentNumber || "",
        department: student.department || "",
        role: student.role,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET ALL USERS
export const getAllUsers = async (req, res) => {
  try {
    const filter = {};

    if (req.query.role) {
      if (!["admin", "faculty", "student"].includes(req.query.role)) {
        return res.status(400).json({ message: "Invalid user role" });
      }

      filter.role = req.query.role;
    }

    const users = await User.find(filter)
      .select("-password")
      .sort({ createdAt: -1 });

    res.status(200).json({
      count: users.length,
      users,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET ALL STUDENTS
export const getStudents = async (req, res) => {
  try {
    const students = await User.find({ role: "student" })
      .select("name email enrollmentNumber department")
      .sort({ name: 1 });

    res.status(200).json({
      count: students.length,
      students,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// UPDATE FACULTY
export const updateFaculty = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, department, password } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid faculty ID" });
    }

    const faculty = await User.findOne({ _id: id, role: "faculty" });

    if (!faculty) {
      return res.status(404).json({ message: "Faculty not found" });
    }

    if (name !== undefined) {
      if (!name.trim()) {
        return res.status(400).json({ message: "Name cannot be empty" });
      }
      faculty.name = name.trim();
    }

    if (email !== undefined) {
      if (!email.trim()) {
        return res.status(400).json({ message: "Email cannot be empty" });
      }

      const normalizedEmail = email.trim().toLowerCase();
      const existingUser = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: id },
      });

      if (existingUser) {
        return res.status(409).json({
          message: "Email already belongs to another user",
        });
      }

      faculty.email = normalizedEmail;
    }

    if (department !== undefined) {
      if (!department.trim()) {
        return res.status(400).json({
          message: "Department cannot be empty",
        });
      }
      faculty.department = department.trim();
    }

    if (password) {
      if (password.length < 6) {
        return res.status(400).json({
          message: "Password must contain at least 6 characters",
        });
      }
      faculty.password = await bcrypt.hash(password, 10);
    }

    await faculty.save();

    res.status(200).json({
      message: "Faculty updated successfully",
      faculty: {
        id: faculty._id,
        name: faculty.name,
        email: faculty.email,
        department: faculty.department,
        role: faculty.role,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE FACULTY
export const deleteFaculty = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid faculty ID" });
    }

    const faculty = await User.findOne({ _id: id, role: "faculty" });

    if (!faculty) {
      return res.status(404).json({ message: "Faculty not found" });
    }

    const [subjectCount, practicalCount] = await Promise.all([
      Subject.countDocuments({ facultyId: id }),
      Practical.countDocuments({ facultyId: id }),
    ]);

    if (subjectCount > 0 || practicalCount > 0) {
      return res.status(409).json({
        message:
          "This faculty has assigned subjects or practicals. Reassign or remove them before deleting.",
      });
    }

    await User.deleteOne({ _id: id, role: "faculty" });

    res.status(200).json({ message: "Faculty deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// UPDATE STUDENT
export const updateStudent = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      email,
      enrollmentNumber,
      department,
      password,
    } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid student ID" });
    }

    const student = await User.findOne({ _id: id, role: "student" });

    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    if (name !== undefined) {
      if (!name.trim()) {
        return res.status(400).json({ message: "Name cannot be empty" });
      }
      student.name = name.trim();
    }

    if (email !== undefined) {
      if (!email.trim()) {
        return res.status(400).json({ message: "Email cannot be empty" });
      }

      const normalizedEmail = email.trim().toLowerCase();

      const existingUser = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: id },
      });

      if (existingUser) {
        return res.status(409).json({
          message: "Email already belongs to another user",
        });
      }

      student.email = normalizedEmail;
    }

    if (enrollmentNumber !== undefined) {
      student.enrollmentNumber = enrollmentNumber.trim();
    }

    if (department !== undefined) {
      student.department = department.trim();
    }

    if (password) {
      if (password.length < 6) {
        return res.status(400).json({
          message: "Password must contain at least 6 characters",
        });
      }

      student.password = await bcrypt.hash(password, 10);
    }

    await student.save();

    res.status(200).json({
      message: "Student updated successfully",
      student: {
        id: student._id,
        name: student.name,
        email: student.email,
        enrollmentNumber: student.enrollmentNumber,
        department: student.department,
        role: student.role,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE STUDENT
export const deleteStudent = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid student ID" });
    }

    const student = await User.findOne({ _id: id, role: "student" });

    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    // Preserve academic submission history
    const submissionCount = await Submission.countDocuments({
      studentId: id,
    });

    if (submissionCount > 0) {
      return res.status(409).json({
        message:
          "This student has submission records. Student cannot be deleted because academic history must be preserved.",
      });
    }

    // Remove student from practical assignment lists
    await Practical.updateMany(
      { assignedStudents: id },
      { $pull: { assignedStudents: id } }
    );

    await User.deleteOne({ _id: id, role: "student" });

    res.status(200).json({
      message: "Student deleted successfully",
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
