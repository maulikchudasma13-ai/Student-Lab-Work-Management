
import mongoose from "mongoose";
import Notification from "../models/Notification.js";

// ==========================================
// Create Notification (Internal Backend Use)
// ==========================================
export const createNotification = async ({
  recipient,
  sender = null,
  title,
  message,
  type = "system",
  link = "",
  metadata = undefined,
}) => {
  if (!recipient || !title || !message) {
    throw new Error("Recipient, title and message are required");
  }

  return await Notification.create({
    recipient,
    sender,
    title,
    message,
    type,
    link,
    ...(metadata ? { metadata } : {}),
  });
};

// ==========================================
// Get Logged-in User Notifications
// ==========================================
export const getMyNotifications = async (req, res) => {
  try {
    const pageNumber = Number.parseInt(req.query.page, 10);
    const limitNumber = Number.parseInt(req.query.limit, 10);

    const page =
      Number.isInteger(pageNumber) && pageNumber > 0
        ? pageNumber
        : 1;

    const limit =
      Number.isInteger(limitNumber) && limitNumber > 0
        ? Math.min(limitNumber, 50)
        : 20;

    const skip = (page - 1) * limit;

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find({ recipient: req.user._id })
        .populate("sender", "name role")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),

      Notification.countDocuments({
        recipient: req.user._id,
      }),

      Notification.countDocuments({
        recipient: req.user._id,
        isRead: false,
      }),
    ]);

    res.status(200).json({
      success: true,
      notifications,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
      unreadCount,
    });
  } catch (error) {
    console.error(`[Notifications Error] getMyNotifications: ${error.message}`);
    res.status(500).json({
      message: "Failed to fetch notifications",
      error: error.message,
    });
  }
};

// ==========================================
// Get Unread Notification Count
// ==========================================
export const getUnreadCount = async (req, res) => {
  try {
    const unreadCount = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false,
    });

    res.status(200).json({
      success: true,
      unreadCount,
    });
  } catch (error) {
    console.error(`[Notifications Error] getUnreadCount: ${error.message}`);
    res.status(500).json({
      message: "Failed to get unread count",
      error: error.message,
    });
  }
};

// ==========================================
// Mark One Notification as Read
// ==========================================
export const markNotificationAsRead = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid notification ID",
      });
    }

    // Only the notification owner can update it
    const notification = await Notification.findOne({
      _id: id,
      recipient: req.user._id,
    });

    if (!notification) {
      console.warn(`[Notification 404] notificationId=${id} reason=not_found_or_not_owner`);
      return res.status(404).json({
        message: "Notification not found",
      });
    }

    if (!notification.isRead) {
      notification.isRead = true;
      notification.readAt = new Date();
      await notification.save();
    }

    res.status(200).json({
      success: true,
      message: "Notification marked as read",
      notification,
    });
  } catch (error) {
    console.error(`[Notifications Error] markNotificationAsRead: ${error.message}`);
    res.status(500).json({
      message: "Failed to update notification",
      error: error.message,
    });
  }
};

// ==========================================
// Mark All Notifications as Read
// ==========================================
export const markAllAsRead = async (req, res) => {
  try {
    const result = await Notification.updateMany(
      {
        recipient: req.user._id,
        isRead: false,
      },
      {
        $set: {
          isRead: true,
          readAt: new Date(),
        },
      }
    );

    res.status(200).json({
      success: true,
      message: "All notifications marked as read",
      updatedCount: result.modifiedCount,
    });
  } catch (error) {
    console.error(`[Notifications Error] markAllAsRead: ${error.message}`);
    res.status(500).json({
      message: "Failed to mark all notifications as read",
      error: error.message,
    });
  }
};
