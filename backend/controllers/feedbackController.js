import mongoose from "mongoose";
import FeedbackForm from "../models/FeedbackForm.js";
import FeedbackResponse from "../models/FeedbackResponse.js";
import Notification from "../models/Notification.js";
import Subject from "../models/Subject.js";
import User from "../models/User.js";
import { createNotification } from "./notificationController.js";

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(String(id || ""));

const formatReadableDate = (dateValue) => {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const validateStudentIds = async (rawIds = []) => {
  if (!Array.isArray(rawIds)) {
    return { error: "assignedStudents must be an array of student IDs." };
  }

  const uniqueIds = Array.from(
    new Set(rawIds.map((id) => String(id || "").trim()).filter(Boolean))
  );

  if (uniqueIds.length === 0) {
    return { ids: [] };
  }

  for (const id of uniqueIds) {
    if (!isValidObjectId(id)) {
      return { error: `Invalid student ID: ${id}` };
    }
  }

  const students = await User.find({
    _id: { $in: uniqueIds },
    role: "student",
  }).select("_id");

  if (students.length !== uniqueIds.length) {
    return { error: "One or more selected recipients are not valid student accounts." };
  }

  return { ids: students.map((st) => st._id) };
};

const normalizeQuestions = (rawQuestions = []) => {
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    return { error: "Please include at least one feedback question." };
  }

  const normalized = [];
  for (let i = 0; i < rawQuestions.length; i += 1) {
    const item = rawQuestions[i] || {};
    const prompt = String(item.prompt || "").trim();
    if (!prompt) {
      return { error: `Question ${i + 1} text cannot be empty.` };
    }
    if (prompt.length > 400) {
      return { error: `Question ${i + 1} cannot exceed 400 characters.` };
    }
    const type = item.type === "text" ? "text" : "rating";
    normalized.push({
      prompt,
      type,
      required: item.required !== false,
    });
  }

  return { questions: normalized };
};

/**
 * Dispatches monthly feedback notifications strictly to assigned students
 * who have not yet been notified for this specific feedback form.
 */
const dispatchFeedbackNotifications = async ({
  form,
  subject,
  faculty,
  senderId,
}) => {
  if (!form || !form.isPublished) return 0;

  const assignedSet = Array.from(
    new Set((form.assignedStudents || []).map((id) => String(id)))
  );
  if (assignedSet.length === 0) return 0;

  const alreadyNotifiedOnForm = new Set(
    (form.notifiedStudentIds || []).map((id) => String(id))
  );

  // Double-check DB Notification records to prevent duplicates across retries/updates
  const existingNotifications = await Notification.find({
    type: "monthly_feedback",
    "metadata.feedbackFormId": form._id,
    recipient: { $in: assignedSet },
  }).select("recipient");

  const alreadyInDb = new Set(
    existingNotifications.map((item) => String(item.recipient))
  );

  const pendingStudentIds = assignedSet.filter(
    (id) => !alreadyNotifiedOnForm.has(id) && !alreadyInDb.has(id)
  );

  if (pendingStudentIds.length === 0) {
    return 0;
  }

  const facultyName = faculty?.name || "Faculty";
  const subjectName = subject?.name || "Subject";
  const subjectCode = subject?.subjectCode || "";
  const formattedDeadline = formatReadableDate(form.deadline);
  const notificationLink = `/student/feedback/${form._id}`;
  const metadata = {
    feedbackFormId: form._id,
    facultyName,
    subjectName,
    subjectCode,
    month: form.month,
    semester: form.semester,
    deadline: form.deadline,
  };

  const messageText = `Faculty: ${facultyName} | Subject: ${subjectName}${
    subjectCode ? ` (${subjectCode})` : ""
  } | Month: ${form.month} | Semester: ${form.semester} | Deadline: ${formattedDeadline}`;

  const results = await Promise.allSettled(
    pendingStudentIds.map((studentId) =>
      createNotification({
        recipient: studentId,
        sender: senderId,
        title: "New Monthly Feedback Available",
        message: messageText,
        type: "monthly_feedback",
        link: notificationLink,
        metadata,
      })
    )
  );

  const succeededIds = [];
  results.forEach((result, idx) => {
    if (result.status === "fulfilled") {
      succeededIds.push(pendingStudentIds[idx]);
    } else {
      console.error(
        "Monthly feedback notification error:",
        result.reason?.message || result.reason
      );
    }
  });

  if (succeededIds.length > 0) {
    const mergedNotified = Array.from(
      new Set([
        ...(form.notifiedStudentIds || []).map((id) => String(id)),
        ...succeededIds,
      ])
    );
    form.notifiedStudentIds = mergedNotified;
    await form.save();
  }

  return succeededIds.length;
};

// =========================================================
// ADMIN ENDPOINTS
// =========================================================

export const createFeedbackForm = async (req, res) => {
  try {
    const {
      title,
      description = "",
      subjectId,
      facultyId,
      month,
      semester,
      deadline,
      assignedStudents = [],
      questions = [],
      isPublished = true,
    } = req.body || {};

    if (!String(title || "").trim()) {
      return res.status(400).json({ message: "Feedback form title is required." });
    }

    if (!isValidObjectId(subjectId)) {
      return res.status(400).json({ message: "Please select a valid subject." });
    }

    const subject = await Subject.findById(subjectId);
    if (!subject) {
      return res.status(404).json({ message: "Selected subject was not found." });
    }

    const targetFacultyId = facultyId || subject.facultyId;
    if (!isValidObjectId(targetFacultyId)) {
      return res.status(400).json({ message: "Please select a valid faculty member." });
    }

    const faculty = await User.findOne({
      _id: targetFacultyId,
      role: "faculty",
    }).select("name department");
    if (!faculty) {
      return res.status(404).json({ message: "Selected faculty account was not found." });
    }

    const cleanMonth = String(month || "").trim();
    if (!cleanMonth) {
      return res.status(400).json({ message: "Feedback month and year are required." });
    }

    const cleanSemester = String(semester || `Semester ${subject.semester}`).trim();
    const parsedDeadline = new Date(deadline);
    if (!deadline || Number.isNaN(parsedDeadline.getTime())) {
      return res.status(400).json({ message: "Please provide a valid submission deadline." });
    }

    const studentValidation = await validateStudentIds(assignedStudents);
    if (studentValidation.error) {
      return res.status(400).json({ message: studentValidation.error });
    }

    if (Boolean(isPublished) && studentValidation.ids.length === 0) {
      return res.status(400).json({
        message: "Select at least one student to publish the feedback form.",
      });
    }

    const questionValidation = normalizeQuestions(questions);
    if (questionValidation.error) {
      return res.status(400).json({ message: questionValidation.error });
    }

    const publishNow = Boolean(isPublished);

    const form = await FeedbackForm.create({
      title: String(title).trim(),
      description: String(description || "").trim(),
      subjectId: subject._id,
      facultyId: faculty._id,
      createdBy: req.user._id,
      month: cleanMonth,
      semester: cleanSemester,
      deadline: parsedDeadline,
      isPublished: publishNow,
      publishedAt: publishNow ? new Date() : null,
      assignedStudents: studentValidation.ids,
      notifiedStudentIds: [],
      questions: questionValidation.questions,
    });

    const notifiedCount = publishNow
      ? await dispatchFeedbackNotifications({
          form,
          subject,
          faculty,
          senderId: req.user._id,
        })
      : 0;

    const populated = await FeedbackForm.findById(form._id)
      .populate("subjectId", "name subjectCode semester department")
      .populate("facultyId", "name email department")
      .populate("assignedStudents", "name enrollmentNumber department");

    return res.status(201).json({
      message: publishNow
        ? `Monthly feedback form published and sent to ${notifiedCount} student(s).`
        : "Monthly feedback form saved as draft.",
      notifiedCount,
      feedbackForm: populated,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const enrichFormsWithResponseStats = async (forms = []) => {
  const formIds = forms.map((f) => f._id);
  const statsRows =
    formIds.length > 0
      ? await FeedbackResponse.aggregate([
          { $match: { feedbackFormId: { $in: formIds } } },
          {
            $group: {
              _id: "$feedbackFormId",
              responseCount: { $sum: 1 },
              avgOverallRating: { $avg: "$overallRating" },
            },
          },
        ])
      : [];

  const statsByFormId = new Map(statsRows.map((row) => [String(row._id), row]));

  return forms.map((form) => {
    const stats = statsByFormId.get(String(form._id));
    return {
      ...form,
      assignedCount: (form.assignedStudents || []).length,
      responseCount: stats?.responseCount || 0,
      averageOverallRating:
        typeof stats?.avgOverallRating === "number"
          ? Number(stats.avgOverallRating.toFixed(2))
          : null,
    };
  });
};

const buildFormResponseAnalytics = async ({
  form,
  includeStudentIdentity = true,
  includeAssignedStudents = true,
}) => {
  let query = FeedbackResponse.find({ feedbackFormId: form._id }).sort({
    submittedAt: -1,
  });
  if (includeStudentIdentity) {
    query = query.populate("studentId", "name enrollmentNumber department");
  }

  const rawResponses = await query.lean();

  const ratingSums = new Map();
  const ratingCounts = new Map();
  let overallTotal = 0;
  let overallCount = 0;

  for (const resp of rawResponses) {
    if (typeof resp.overallRating === "number") {
      overallTotal += resp.overallRating;
      overallCount += 1;
    }
    for (const ans of resp.answers || []) {
      if (ans.type === "rating" && typeof ans.rating === "number") {
        const qKey = String(ans.questionId);
        ratingSums.set(qKey, (ratingSums.get(qKey) || 0) + ans.rating);
        ratingCounts.set(qKey, (ratingCounts.get(qKey) || 0) + 1);
      }
    }
  }

  const questionAnalytics = (form.questions || []).map((q) => {
    const qKey = String(q._id);
    const count = ratingCounts.get(qKey) || 0;
    const sum = ratingSums.get(qKey) || 0;
    return {
      _id: q._id,
      prompt: q.prompt,
      type: q.type,
      averageRating: count > 0 ? Number((sum / count).toFixed(2)) : null,
      ratingCount: count,
    };
  });

  const safeResponses = rawResponses.map((resp, idx) => {
    const base = {
      _id: resp._id,
      respondentLabel: `Student Feedback #${rawResponses.length - idx}`,
      answers: resp.answers || [],
      overallRating: resp.overallRating,
      suggestions: resp.suggestions || "",
      submittedAt: resp.submittedAt,
    };
    if (includeStudentIdentity) {
      base.studentId = resp.studentId;
    }
    return base;
  });

  const safeForm = includeAssignedStudents
    ? form
    : {
        _id: form._id,
        title: form.title,
        description: form.description,
        subjectId: form.subjectId,
        facultyId: form.facultyId,
        month: form.month,
        semester: form.semester,
        deadline: form.deadline,
        publishedAt: form.publishedAt,
        questions: form.questions || [],
      };

  return {
    feedbackForm: safeForm,
    summary: {
      assignedCount: (form.assignedStudents || []).length,
      responseCount: rawResponses.length,
      averageOverallRating:
        overallCount > 0 ? Number((overallTotal / overallCount).toFixed(2)) : null,
    },
    questionAnalytics,
    responses: safeResponses,
  };
};

export const getAdminFeedbackForms = async (_req, res) => {
  try {
    const forms = await FeedbackForm.find()
      .populate("subjectId", "name subjectCode semester department")
      .populate("facultyId", "name email department")
      .populate("assignedStudents", "name enrollmentNumber department")
      .sort({ createdAt: -1 })
      .lean();

    const enriched = await enrichFormsWithResponseStats(forms);
    return res.status(200).json({ feedbackForms: enriched });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const publishOrUpdateFeedbackForm = async (req, res) => {
  try {
    const { formId } = req.params;
    if (!isValidObjectId(formId)) {
      return res.status(400).json({ message: "Invalid feedback form ID." });
    }

    const form = await FeedbackForm.findById(formId);
    if (!form) {
      return res.status(404).json({ message: "Feedback form not found." });
    }

    const { assignedStudents, deadline, isPublished } = req.body || {};

    if (assignedStudents !== undefined) {
      const validation = await validateStudentIds(assignedStudents);
      if (validation.error) {
        return res.status(400).json({ message: validation.error });
      }
      form.assignedStudents = validation.ids;
    }

    if (deadline !== undefined) {
      const nextDeadline = new Date(deadline);
      if (Number.isNaN(nextDeadline.getTime())) {
        return res.status(400).json({ message: "Invalid deadline date." });
      }
      form.deadline = nextDeadline;
    }

    if (isPublished === undefined || isPublished === true) {
      if ((form.assignedStudents || []).length === 0) {
        return res.status(400).json({
          message: "Select at least one student before publishing.",
        });
      }
      form.isPublished = true;
      if (!form.publishedAt) form.publishedAt = new Date();
    } else if (isPublished === false) {
      form.isPublished = false;
    }

    await form.save();

    const [subject, faculty] = await Promise.all([
      Subject.findById(form.subjectId).select("name subjectCode semester department"),
      User.findById(form.facultyId).select("name email department"),
    ]);

    const newlyNotifiedCount = form.isPublished
      ? await dispatchFeedbackNotifications({
          form,
          subject,
          faculty,
          senderId: req.user._id,
        })
      : 0;

    const populated = await FeedbackForm.findById(form._id)
      .populate("subjectId", "name subjectCode semester department")
      .populate("facultyId", "name email department")
      .populate("assignedStudents", "name enrollmentNumber department");

    return res.status(200).json({
      message: form.isPublished
        ? newlyNotifiedCount > 0
          ? `Feedback form published! Sent notification to ${newlyNotifiedCount} new student(s).`
          : "Feedback form updated cleanly (already notified students were skipped)."
        : "Feedback form updated.",
      newlyNotifiedCount,
      feedbackForm: populated,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getFeedbackFormResponses = async (req, res) => {
  try {
    const { formId } = req.params;
    if (!isValidObjectId(formId)) {
      return res.status(400).json({ message: "Invalid feedback form ID." });
    }

    const form = await FeedbackForm.findById(formId)
      .populate("subjectId", "name subjectCode semester department")
      .populate("facultyId", "name email department")
      .lean();

    if (!form) {
      return res.status(404).json({ message: "Feedback form not found." });
    }

    const analytics = await buildFormResponseAnalytics({
      form,
      includeStudentIdentity: true,
    });

    return res.status(200).json(analytics);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// =========================================================
// FACULTY FEEDBACK RESULTS ENDPOINTS (OWN ASSIGNED FORMS ONLY)
// =========================================================

export const getFacultyFeedbackForms = async (req, res) => {
  try {
    const forms = await FeedbackForm.find({
      facultyId: req.user._id,
      isPublished: true,
    })
      .populate("subjectId", "name subjectCode semester department")
      .sort({ publishedAt: -1, createdAt: -1 })
      .lean();

    const enriched = await enrichFormsWithResponseStats(forms);
    const sanitized = enriched.map((form) => ({
      _id: form._id,
      title: form.title,
      description: form.description || "",
      subjectId: form.subjectId,
      month: form.month,
      semester: form.semester,
      deadline: form.deadline,
      publishedAt: form.publishedAt,
      assignedCount: form.assignedCount,
      responseCount: form.responseCount,
      averageOverallRating: form.averageOverallRating,
      questionsCount: (form.questions || []).length,
    }));

    return res.status(200).json({ feedbackForms: sanitized });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getFacultyFeedbackFormResponses = async (req, res) => {
  try {
    const { formId } = req.params;
    if (!isValidObjectId(formId)) {
      return res.status(400).json({ message: "Invalid feedback form ID." });
    }

    const form = await FeedbackForm.findById(formId)
      .populate("subjectId", "name subjectCode semester department")
      .populate("facultyId", "name department")
      .lean();

    if (!form || !form.isPublished) {
      return res.status(404).json({ message: "Feedback form not found." });
    }

    const ownerFacultyId = form.facultyId?._id || form.facultyId;
    if (String(ownerFacultyId) !== String(req.user._id)) {
      return res.status(403).json({
        message: "Access denied. You can only view feedback results assigned to you.",
      });
    }

    const analytics = await buildFormResponseAnalytics({
      form,
      includeStudentIdentity: true,
      includeAssignedStudents: false,
    });

    return res.status(200).json(analytics);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const deleteFeedbackForm = async (req, res) => {
  try {
    const { formId } = req.params;
    if (!isValidObjectId(formId)) {
      return res.status(400).json({ message: "Invalid feedback form ID." });
    }

    const form = await FeedbackForm.findById(formId);
    if (!form) {
      return res.status(404).json({ message: "Feedback form not found." });
    }

    await Promise.all([
      FeedbackResponse.deleteMany({ feedbackFormId: form._id }),
      Notification.deleteMany({
        type: "monthly_feedback",
        "metadata.feedbackFormId": form._id,
      }),
      FeedbackForm.deleteOne({ _id: form._id }),
    ]);

    return res.status(200).json({
      message: "Monthly feedback form and its related responses deleted cleanly.",
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// =========================================================
// STUDENT DIRECT-LINK ENDPOINTS (NOTIFICATION NAVIGATION)
// =========================================================

export const getStudentFeedbackForm = async (req, res) => {
  try {
    const { formId } = req.params;
    if (!isValidObjectId(formId)) {
      return res.status(400).json({ message: "Invalid feedback form ID." });
    }

    const form = await FeedbackForm.findById(formId)
      .populate("subjectId", "name subjectCode semester department")
      .populate("facultyId", "name department")
      .lean();

    if (!form || !form.isPublished) {
      return res.status(404).json({
        message: "This monthly feedback form could not be found or is no longer active.",
      });
    }

    const isAssigned = (form.assignedStudents || []).some(
      (id) => String(id) === String(req.user._id)
    );
    if (!isAssigned) {
      return res.status(403).json({
        message: "Access denied. You are not assigned to this monthly feedback form.",
      });
    }

    const existingResponse = await FeedbackResponse.findOne({
      feedbackFormId: form._id,
      studentId: req.user._id,
    })
      .select("answers overallRating suggestions submittedAt")
      .lean();

    const isExpired = new Date() > new Date(form.deadline);

    // Strip assignedStudents / notifiedStudentIds before sending to student
    const safeForm = {
      _id: form._id,
      title: form.title,
      description: form.description || "",
      month: form.month,
      semester: form.semester,
      deadline: form.deadline,
      publishedAt: form.publishedAt,
      subject: form.subjectId
        ? {
            _id: form.subjectId._id,
            name: form.subjectId.name,
            subjectCode: form.subjectId.subjectCode,
            semester: form.subjectId.semester,
            department: form.subjectId.department,
          }
        : null,
      faculty: form.facultyId
        ? {
            _id: form.facultyId._id,
            name: form.facultyId.name,
            department: form.facultyId.department,
          }
        : null,
      questions: form.questions || [],
    };

    return res.status(200).json({
      feedbackForm: safeForm,
      alreadySubmitted: Boolean(existingResponse),
      isExpired,
      mySubmission: existingResponse || null,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const submitStudentFeedback = async (req, res) => {
  try {
    const { formId } = req.params;
    if (!isValidObjectId(formId)) {
      return res.status(400).json({ message: "Invalid feedback form ID." });
    }

    const form = await FeedbackForm.findById(formId);
    if (!form || !form.isPublished) {
      return res.status(404).json({
        message: "This monthly feedback form could not be found or is no longer active.",
      });
    }

    const isAssigned = (form.assignedStudents || []).some(
      (id) => String(id) === String(req.user._id)
    );
    if (!isAssigned) {
      return res.status(403).json({
        message: "Access denied. You are not assigned to submit this feedback form.",
      });
    }

    if (new Date() > new Date(form.deadline)) {
      return res.status(400).json({
        message: "The submission deadline for this monthly feedback form has passed.",
      });
    }

    const existing = await FeedbackResponse.findOne({
      feedbackFormId: form._id,
      studentId: req.user._id,
    }).select("_id");

    if (existing) {
      return res.status(409).json({
        message: "You have already submitted feedback for this form.",
      });
    }

    const { answers = [], suggestions = "" } = req.body || {};
    if (!Array.isArray(answers)) {
      return res.status(400).json({ message: "Answers payload must be an array." });
    }

    const answerByQuestionId = new Map(
      answers
        .filter((item) => item && item.questionId)
        .map((item) => [String(item.questionId), item])
    );

    const validatedAnswers = [];
    let ratingSum = 0;
    let ratingCount = 0;

    for (const q of form.questions || []) {
      const qKey = String(q._id);
      const submitted = answerByQuestionId.get(qKey) || {};

      if (q.type === "rating") {
        const rawRating = submitted.rating;
        const hasValue =
          rawRating !== undefined && rawRating !== null && rawRating !== "";

        if (q.required && !hasValue) {
          return res.status(400).json({
            message: `Please select a star rating for: "${q.prompt}"`,
          });
        }

        let numericRating = null;
        if (hasValue) {
          numericRating = Number(rawRating);
          if (
            !Number.isInteger(numericRating) ||
            numericRating < 1 ||
            numericRating > 5
          ) {
            return res.status(400).json({
              message: `Rating for "${q.prompt}" must be between 1 and 5 stars.`,
            });
          }
          ratingSum += numericRating;
          ratingCount += 1;
        }

        validatedAnswers.push({
          questionId: q._id,
          prompt: q.prompt,
          type: "rating",
          rating: numericRating,
          textAnswer: "",
        });
      } else {
        const cleanText = String(submitted.textAnswer || "").trim();
        if (q.required && !cleanText) {
          return res.status(400).json({
            message: `Please enter your response for: "${q.prompt}"`,
          });
        }
        if (cleanText.length > 1500) {
          return res.status(400).json({
            message: `Response for "${q.prompt}" cannot exceed 1500 characters.`,
          });
        }

        validatedAnswers.push({
          questionId: q._id,
          prompt: q.prompt,
          type: "text",
          rating: null,
          textAnswer: cleanText,
        });
      }
    }

    const cleanSuggestions = String(suggestions || "").trim();
    if (cleanSuggestions.length > 2000) {
      return res.status(400).json({
        message: "Suggestions cannot exceed 2000 characters.",
      });
    }

    const overallRating =
      ratingCount > 0 ? Number((ratingSum / ratingCount).toFixed(2)) : null;

    const savedResponse = await FeedbackResponse.create({
      feedbackFormId: form._id,
      studentId: req.user._id,
      facultyId: form.facultyId,
      subjectId: form.subjectId,
      answers: validatedAnswers,
      overallRating,
      suggestions: cleanSuggestions,
      submittedAt: new Date(),
    });

    // Update notification status cleanly when submitted
    await Notification.updateMany(
      {
        recipient: req.user._id,
        type: "monthly_feedback",
        isRead: false,
        $or: [
          { "metadata.feedbackFormId": form._id },
          { link: `/student/feedback/${form._id}` },
        ],
      },
      {
        $set: {
          isRead: true,
          readAt: new Date(),
        },
      }
    );

    return res.status(201).json({
      message: "Thank you! Your monthly feedback has been submitted.",
      submission: {
        submittedAt: savedResponse.submittedAt,
        overallRating: savedResponse.overallRating,
        suggestions: savedResponse.suggestions,
        answers: savedResponse.answers,
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        message: "You have already submitted feedback for this form.",
      });
    }
    return res.status(500).json({ message: error.message });
  }
};
