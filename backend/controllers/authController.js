import User from "../models/User.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

// Generate JWT Token
const generateToken = (userId, role) => {
  return jwt.sign(
    { id: userId, role },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
};

// STUDENT REGISTRATION (DISABLED - ADMIN / FACULTY ACCOUNT CREATION ONLY)
export const register = async (req, res) => {
  return res.status(403).json({
    message:
      "Direct student registration is disabled. Please contact Admin or Faculty for your login account.",
  });
};

// USER LOGIN (ADMIN / FACULTY / STUDENT)
export const login = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password.trim()
    ) {
      return res.status(400).json({
        message: "Valid email and password are required",
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");

    if (!user) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    const isPasswordCorrect = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordCorrect) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    const token = generateToken(user._id, user.role);

    res.status(200).json({
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        enrollmentNumber: user.enrollmentNumber,
        department: user.department,
        profilePhoto: user.profilePhoto || "",
      },
    });
  } catch (error) {
    res.status(500).json({
      message: "Login failed",
      error: error.message,
    });
  }
};

// GET LOGGED-IN USER PROFILE
export const getCurrentProfile = async (req, res) => {
  return res.status(200).json({
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      enrollmentNumber: req.user.enrollmentNumber || "",
      department: req.user.department || "",
      profilePhoto: req.user.profilePhoto || "",
    },
  });
};

// UPDATE LOGGED-IN USER PROFILE & PASSWORD
export const updateCurrentProfile = async (req, res) => {
  try {
    const { name, department, currentPassword, newPassword } = req.body;

    const user = await User.findById(req.user._id).select("+password");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({ message: "Name cannot be empty" });
      }
      user.name = name.trim();
    }

    if (department !== undefined) {
      user.department = String(department || "").trim();
    }

    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({
          message: "Current password is required to set a new password",
        });
      }

      const matches = await bcrypt.compare(currentPassword, user.password);
      if (!matches) {
        return res.status(401).json({
          message: "Current password is incorrect",
        });
      }

      if (String(newPassword).length < 6) {
        return res.status(400).json({
          message: "New password must contain at least 6 characters",
        });
      }

      user.password = await bcrypt.hash(String(newPassword), 10);
    }

    await user.save();

    return res.status(200).json({
      message: "Profile updated successfully",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        enrollmentNumber: user.enrollmentNumber || "",
        department: user.department || "",
        profilePhoto: user.profilePhoto || "",
      },
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to update profile",
      error: error.message,
    });
  }
};