
import express from "express";

import {
  getMyNotifications,
  getUnreadCount,
  markNotificationAsRead,
  markAllAsRead,
} from "../controllers/notificationController.js";

import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

// All notification routes require login
router.use(protect);

// Get logged-in user's notifications
router.get("/", getMyNotifications);

// Get unread notification count
router.get("/unread-count", getUnreadCount);

// Mark all notifications as read
router.patch("/read-all", markAllAsRead);

// Mark one notification as read
router.patch("/:id/read", markNotificationAsRead);

export default router;
