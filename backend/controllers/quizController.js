
import mongoose from "mongoose";
import Quiz from "../models/Quiz.js";
import QuizAttempt from "../models/QuizAttempt.js";
import Subject from "../models/Subject.js";
import User from "../models/User.js";
import { createNotification } from "./notificationController.js";

// ==========================================
// HELPER: VALIDATE MCQ QUESTIONS
// ==========================================
const validateQuestions = (questions) => {
  if (!Array.isArray(questions) || questions.length === 0) {
    return "At least one MCQ question is required";
  }

  for (let i = 0; i < questions.length; i++) {
    const question = questions[i];

    if (
      typeof question.questionText !== "string" ||
      !question.questionText.trim()
    ) {
      return `Question ${i + 1}: Question text is required`;
    }

    if (
      !Array.isArray(question.options) ||
      question.options.length !== 4 ||
      question.options.some(
        (option) =>
          typeof option !== "string" || !option.trim()
      )
    ) {
      return `Question ${i + 1}: Exactly 4 valid options are required`;
    }

    if (
      !Number.isInteger(question.correctOption) ||
      question.correctOption < 0 ||
      question.correctOption > 3
    ) {
      return `Question ${i + 1}: Correct option must be between 0 and 3`;
    }

    const marks = Number(question.marks ?? 1);

    if (!Number.isFinite(marks) || marks < 1) {
      return `Question ${i + 1}: Marks must be at least 1`;
    }
  }

  return null;
};

// ==========================================
// HELPER: FORMAT QUIZ ATTEMPT DETAILS
// ==========================================
const formatQuizAttempt = (attempt) => {
  const data =
    typeof attempt.toObject === "function"
      ? attempt.toObject()
      : attempt;

  const startedAt = data.startedAt
    ? new Date(data.startedAt)
    : null;

  const submittedAt = data.submittedAt
    ? new Date(data.submittedAt)
    : null;

  let timeTakenSeconds = null;
  let timeTakenFormatted = null;
  let elapsedSeconds = null;
  let elapsedFormatted = null;

  if (
    startedAt &&
    submittedAt &&
    !Number.isNaN(startedAt.getTime()) &&
    !Number.isNaN(submittedAt.getTime())
  ) {
    timeTakenSeconds = Math.max(
      0,
      Math.floor(
        (submittedAt.getTime() - startedAt.getTime()) / 1000
      )
    );

    const minutes = Math.floor(timeTakenSeconds / 60);
    const seconds = timeTakenSeconds % 60;

    timeTakenFormatted = `${minutes} min ${seconds} sec`;
  }

  if (
    data.status === "in_progress" &&
    startedAt &&
    !Number.isNaN(startedAt.getTime())
  ) {
    elapsedSeconds = Math.max(
      0,
      Math.floor((Date.now() - startedAt.getTime()) / 1000)
    );

    const minutes = Math.floor(elapsedSeconds / 60);
    const seconds = elapsedSeconds % 60;

    elapsedFormatted = `${minutes} min ${seconds} sec`;
  }

  const percentage =
    Number.isFinite(data.score) &&
    Number.isFinite(data.totalMarks) &&
    data.totalMarks > 0
      ? Number(
          ((data.score / data.totalMarks) * 100).toFixed(2)
        )
      : null;

  return {
    ...data,
    percentage,
    timeTakenSeconds,
    timeTakenFormatted,
    elapsedSeconds,
    elapsedFormatted,
  };
};

// ==========================================
// HELPER: POST-SUBMISSION ANSWER REVIEW ONLY
// NEVER CALL BEFORE SUBMISSION
// ==========================================
const buildQuestionReview = (quizQuestions = [], attemptAnswers = []) => {
  const answerMap = new Map(
    (Array.isArray(attemptAnswers) ? attemptAnswers : []).map((ans) => [
      String(ans.questionId),
      ans.selectedOption,
    ])
  );

  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  const questionReview = quizQuestions.map((question, idx) => {
    const qId = String(question._id);
    const selected = answerMap.has(qId) ? answerMap.get(qId) : null;
    const isUnanswered = selected === null || selected === undefined;
    const isCorrect = !isUnanswered && selected === question.correctOption;

    if (isUnanswered) {
      unansweredCount += 1;
    } else if (isCorrect) {
      correctCount += 1;
    } else {
      incorrectCount += 1;
    }

    const marks = Number(question.marks ?? 1);
    return {
      questionId: qId,
      questionNumber: idx + 1,
      questionText: question.questionText,
      options: Array.isArray(question.options) ? question.options : [],
      selectedOption: isUnanswered ? null : selected,
      correctOption: question.correctOption,
      isCorrect,
      isUnanswered,
      marks,
      marksAwarded: isCorrect ? marks : 0,
      explanation: question.explanation || "",
    };
  });

  return {
    totalQuestions: quizQuestions.length,
    correctCount,
    incorrectCount,
    unansweredCount,
    questionReview,
  };
};

// ==========================================
// CREATE QUIZ - ADMIN / FACULTY
// ==========================================
export const createQuiz = async (req, res) => {
  try {
    const {
      title,
      description,
      subjectId,
      facultyId,
      assignedStudents,
      durationMinutes,
      questions,
      status,
    } = req.body;

    if (
      typeof title !== "string" ||
      !title.trim() ||
      !subjectId ||
      !durationMinutes ||
      !Array.isArray(assignedStudents)
    ) {
      return res.status(400).json({
        message: "Please provide all required quiz details",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(subjectId)) {
      return res.status(400).json({
        message: "Invalid subject ID",
      });
    }

    const duration = Number(durationMinutes);

    if (
      !Number.isInteger(duration) ||
      duration < 1 ||
      duration > 180
    ) {
      return res.status(400).json({
        message: "Test duration must be between 1 and 180 minutes",
      });
    }

    const questionError = validateQuestions(questions);

    if (questionError) {
      return res.status(400).json({
        message: questionError,
      });
    }

    const subject = await Subject.findById(subjectId);

    if (!subject) {
      return res.status(404).json({
        message: "Subject not found",
      });
    }

    let assignedFaculty;

    if (req.user.role === "faculty") {
      assignedFaculty = req.user._id;

      if (
        subject.facultyId?.toString() !==
        req.user._id.toString()
      ) {
        return res.status(403).json({
          message:
            "You can create quizzes only for your assigned subjects",
        });
      }
    } else if (req.user.role === "admin") {
      if (
        !facultyId ||
        !mongoose.Types.ObjectId.isValid(facultyId)
      ) {
        return res.status(400).json({
          message: "Please select a valid faculty",
        });
      }

      const facultyUser = await User.findOne({
        _id: facultyId,
        role: "faculty",
      });

      if (!facultyUser) {
        return res.status(404).json({
          message: "Faculty not found",
        });
      }

      assignedFaculty = facultyUser._id;
    } else {
      return res.status(403).json({
        message: "You are not allowed to create quizzes",
      });
    }

    if (
      assignedStudents.some(
        (id) => !mongoose.Types.ObjectId.isValid(id)
      )
    ) {
      return res.status(400).json({
        message: "Invalid student ID",
      });
    }

    const uniqueStudents = [
      ...new Set(assignedStudents.map(String)),
    ];

    const validStudents = await User.countDocuments({
      _id: { $in: uniqueStudents },
      role: "student",
    });

    if (validStudents !== uniqueStudents.length) {
      return res.status(400).json({
        message: "One or more assigned students were not found",
      });
    }

    if (
      status !== undefined &&
      !["draft", "published"].includes(status)
    ) {
      return res.status(400).json({
        message: "Invalid quiz status",
      });
    }

    const quizStatus = status || "draft";

    const quiz = await Quiz.create({
      title: title.trim(),
      description: description || "",
      subjectId,
      facultyId: assignedFaculty,
      assignedStudents: uniqueStudents,
      durationMinutes: duration,

      questions: questions.map((question) => ({
        questionText: question.questionText.trim(),
        options: question.options.map((option) => option.trim()),
        correctOption: question.correctOption,
        marks: Number(question.marks ?? 1),
        explanation:
          typeof question.explanation === "string"
            ? question.explanation.trim().slice(0, 500)
            : "",
      })),

      status: quizStatus,
      publishedAt:
        quizStatus === "published" ? new Date() : null,
    });

    return res.status(201).json({
      success: true,
      message: "Quiz created successfully",
      quiz,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to create quiz",
      error: error.message,
    });
  }
};

// ==========================================
// GET QUIZZES BASED ON USER ROLE
// WITH STUDENT ACTIVE ATTEMPT DETAILS
// ==========================================
export const getQuizzes = async (req, res) => {
  try {
    let filter = {};

    if (req.user.role === "faculty") {
      filter.facultyId = req.user._id;
    }

    if (req.user.role === "student") {
      filter.assignedStudents = req.user._id;
      filter.status = "published";
    }

    // Get quizzes
    const quizzes = await Quiz.find(filter)
      .populate("subjectId", "name subjectCode")
      .populate("facultyId", "name email")
      .sort({ createdAt: -1 });

    // Get active attempts for logged-in student
    const activeAttempts =
      req.user.role === "student"
        ? await QuizAttempt.find({
            studentId: req.user._id,
            status: "in_progress",
          }).select("quizId _id deadlineAt")
        : [];

    // Create active attempt map
    const activeAttemptMap = new Map(
      activeAttempts.map((attempt) => [
        attempt.quizId.toString(),
        attempt,
      ])
    );

    // Hide questions and add active attempt details & safe counts
    const safeQuizzes = quizzes.map((quiz) => {
      const item = quiz.toObject();
      item.questionCount = Array.isArray(quiz.questions) ? quiz.questions.length : 0;
      item.totalMarks = Array.isArray(quiz.questions)
        ? quiz.questions.reduce((sum, q) => sum + Number(q.marks || 1), 0)
        : 0;

      delete item.questions;

      const activeAttempt = activeAttemptMap.get(
        quiz._id.toString()
      );

      item.hasActiveAttempt = Boolean(activeAttempt);
      item.activeAttemptId = activeAttempt?._id || null;
      item.deadlineAt = activeAttempt?.deadlineAt || null;

      return item;
    });

    return res.status(200).json({
      success: true,
      count: safeQuizzes.length,
      quizzes: safeQuizzes,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to load quizzes",
      error: error.message,
    });
  }
};

// ==========================================
// PUBLISH / CLOSE QUIZ
// ADMIN: ANY QUIZ
// FACULTY: OWN QUIZZES ONLY
// SEND NOTIFICATION TO ASSIGNED STUDENTS
// ==========================================
export const updateQuizStatus = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        message: "Invalid quiz ID",
      });
    }

    const { status } = req.body;

    if (!["draft", "published", "closed"].includes(status)) {
      return res.status(400).json({
        message: "Invalid quiz status",
      });
    }

    const quiz = await Quiz.findById(req.params.id);

    if (!quiz) {
      return res.status(404).json({
        message: "Quiz not found",
      });
    }

    if (
      req.user.role === "faculty" &&
      quiz.facultyId.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        message: "You cannot update this quiz",
      });
    }

    if (
      req.user.role !== "admin" &&
      req.user.role !== "faculty"
    ) {
      return res.status(403).json({
        message: "You are not allowed to update quiz status",
      });
    }

    const wasPublished = quiz.status === "published";

    if (status === "published") {
      const questionError = validateQuestions(quiz.questions);

      if (questionError) {
        return res.status(400).json({
          message: questionError,
        });
      }

      quiz.publishedAt = quiz.publishedAt || new Date();
    }

    quiz.status = status;

    await quiz.save();

    let notificationsSent = 0;
    let notificationFailures = 0;

    // Notify students when quiz becomes published
    if (
      status === "published" &&
      !wasPublished &&
      quiz.assignedStudents?.length > 0
    ) {
      const notificationResults = await Promise.allSettled(
        quiz.assignedStudents.map((studentId) =>
          createNotification({
            recipient: studentId,
            sender: req.user._id,
            title: "New MCQ Test Available",
            message: `A new MCQ test "${quiz.title}" is available. Duration: ${quiz.durationMinutes} minutes.`,
            type: "quiz",
            link: "/student/quizzes",
          })
        )
      );

      notificationsSent = notificationResults.filter(
        (result) => result.status === "fulfilled"
      ).length;

      notificationFailures =
        notificationResults.length - notificationsSent;
    }

    return res.status(200).json({
      success: true,
      message: `Quiz ${status} successfully`,
      quiz,
      notifications: {
        sent: notificationsSent,
        failed: notificationFailures,
      },
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to update quiz status",
      error: error.message,
    });
  }
};

// ==========================================
// START / RESUME QUIZ - STUDENT
// ==========================================
export const startQuiz = async (req, res) => {
  try {
    const quizId = req.params.id;

    if (!mongoose.Types.ObjectId.isValid(quizId)) {
      return res.status(400).json({
        message: "Invalid quiz ID",
      });
    }

    const quiz = await Quiz.findOne({
      _id: quizId,
      status: "published",
      assignedStudents: req.user._id,
    });

    if (!quiz) {
      return res.status(404).json({
        message:
          "Published quiz not found or you are not assigned",
      });
    }

    // Check existing attempt
    const existingAttempt = await QuizAttempt.findOne({
      quizId: quiz._id,
      studentId: req.user._id,
    });

    // Resume existing attempt
    if (existingAttempt) {
      if (existingAttempt.status === "in_progress") {
        const studentQuestions = quiz.questions.map((question) => ({
          _id: question._id,
          questionText: question.questionText,
          options: question.options,
          marks: question.marks,
        }));

        return res.status(200).json({
          success: true,
          message: "Existing quiz resumed successfully",
          resumed: true,
          attemptId: existingAttempt._id,
          deadlineAt: existingAttempt.deadlineAt,
          durationMinutes: quiz.durationMinutes,
          savedAnswers: existingAttempt.answers,
          quiz: {
            _id: quiz._id,
            title: quiz.title,
            description: quiz.description,
            questions: studentQuestions,
          },
        });
      }

      return res.status(409).json({
        message: "You have already submitted this quiz",
        attemptStatus: existingAttempt.status,
      });
    }

    // Calculate total marks
    const totalMarks = quiz.questions.reduce(
      (total, question) => total + question.marks,
      0
    );

    const startedAt = new Date();

    const deadlineAt = new Date(
      startedAt.getTime() + quiz.durationMinutes * 60 * 1000
    );

    // Create new attempt
    const attempt = await QuizAttempt.create({
      quizId: quiz._id,
      studentId: req.user._id,
      startedAt,
      deadlineAt,
      totalMarks,
      status: "in_progress",
      answers: [],
    });

    // Never send correctOption to Student
    const studentQuestions = quiz.questions.map((question) => ({
      _id: question._id,
      questionText: question.questionText,
      options: question.options,
      marks: question.marks,
    }));

    return res.status(201).json({
      success: true,
      message: "Quiz started successfully",
      resumed: false,
      attemptId: attempt._id,
      startedAt: attempt.startedAt,
      deadlineAt: attempt.deadlineAt,
      durationMinutes: quiz.durationMinutes,

      quiz: {
        _id: quiz._id,
        title: quiz.title,
        description: quiz.description,
        questions: studentQuestions,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "You have already started this quiz",
      });
    }

    return res.status(500).json({
      message: "Failed to start quiz",
      error: error.message,
    });
  }
};

// ==========================================
// STUDENT: SAVE QUIZ PROGRESS
// ==========================================
export const saveQuizProgress = async (req, res) => {
  try {
    const { answers } = req.body;
    const { attemptId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(attemptId)) {
      return res.status(400).json({
        message: "Invalid attempt ID",
      });
    }

    if (!Array.isArray(answers)) {
      return res.status(400).json({
        message: "Answers must be provided as a list",
      });
    }

    const attempt = await QuizAttempt.findOne({
      _id: attemptId,
      studentId: req.user._id,
      status: "in_progress",
    });

    if (!attempt) {
      return res.status(404).json({
        message: "Active quiz attempt not found",
      });
    }

    if (new Date() >= new Date(attempt.deadlineAt)) {
      return res.status(409).json({
        message: "Quiz time has expired",
      });
    }

    const quiz = await Quiz.findById(attempt.quizId);

    if (!quiz) {
      return res.status(404).json({
        message: "Quiz not found",
      });
    }

    const questionMap = new Map(
      quiz.questions.map((question) => [
        question._id.toString(),
        question,
      ])
    );

    const savedAnswers = new Map();

    for (const answer of answers) {
      if (
        !answer.questionId ||
        !mongoose.Types.ObjectId.isValid(answer.questionId) ||
        !Number.isInteger(answer.selectedOption) ||
        answer.selectedOption < 0 ||
        answer.selectedOption > 3
      ) {
        return res.status(400).json({
          message: "Invalid answer data",
        });
      }

      const questionId = answer.questionId.toString();

      if (
        !questionMap.has(questionId) ||
        savedAnswers.has(questionId)
      ) {
        return res.status(400).json({
          message: "Invalid or duplicate question answer",
        });
      }

      savedAnswers.set(questionId, answer.selectedOption);
    }

    // Save answers without calculating marks
    attempt.answers = Array.from(
      savedAnswers,
      ([questionId, selectedOption]) => ({
        questionId,
        selectedOption,
      })
    );

    await attempt.save();

    return res.status(200).json({
      success: true,
      message: "Quiz progress saved successfully",
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to save quiz progress",
      error: error.message,
    });
  }
};

// ==========================================
// SUBMIT QUIZ - STUDENT
// SERVER-SIDE SCORING AND TIMING
// ==========================================
export const submitQuiz = async (req, res) => {
  try {
    const { answers } = req.body;

    if (!Array.isArray(answers)) {
      return res.status(400).json({
        message: "Answers must be provided as a list",
      });
    }

    if (
      !mongoose.Types.ObjectId.isValid(req.params.attemptId)
    ) {
      return res.status(400).json({
        message: "Invalid attempt ID",
      });
    }

    const attempt = await QuizAttempt.findOne({
      _id: req.params.attemptId,
      studentId: req.user._id,
    });

    if (!attempt) {
      return res.status(404).json({
        message: "Quiz attempt not found",
      });
    }

    if (attempt.status !== "in_progress") {
      return res.status(409).json({
        message: "This quiz has already been submitted",
      });
    }

    const quiz = await Quiz.findById(attempt.quizId);

    if (!quiz) {
      return res.status(404).json({
        message: "Quiz not found",
      });
    }

    const questionMap = new Map(
      quiz.questions.map((question) => [
        question._id.toString(),
        question,
      ])
    );

    const savedAnswers = new Map();

    for (const answer of answers) {
      if (
        !answer.questionId ||
        !mongoose.Types.ObjectId.isValid(answer.questionId) ||
        !Number.isInteger(answer.selectedOption) ||
        answer.selectedOption < 0 ||
        answer.selectedOption > 3
      ) {
        return res.status(400).json({
          message: "Invalid answer data",
        });
      }

      const questionKey = answer.questionId.toString();

      if (
        !questionMap.has(questionKey) ||
        savedAnswers.has(questionKey)
      ) {
        return res.status(400).json({
          message: "Invalid or duplicate question answer",
        });
      }

      savedAnswers.set(
        questionKey,
        answer.selectedOption
      );
    }

    // Calculate marks on the server only
    let score = 0;
    const finalAnswers = [];

    for (const question of quiz.questions) {
      const questionId = question._id.toString();
      const selectedOption = savedAnswers.get(questionId);

      if (selectedOption !== undefined) {
        finalAnswers.push({
          questionId: question._id,
          selectedOption,
        });

        if (selectedOption === question.correctOption) {
          score += question.marks;
        }
      }
    }

    const submittedAt = new Date();
    const isLate = submittedAt > attempt.deadlineAt;

    // Calculate actual server-side time taken
    const timeTakenSeconds = Math.max(
      0,
      Math.floor(
        (submittedAt.getTime() -
          attempt.startedAt.getTime()) / 1000
      )
    );

    const minutes = Math.floor(timeTakenSeconds / 60);
    const seconds = timeTakenSeconds % 60;

    const timeTakenFormatted =
      `${minutes} min ${seconds} sec`;

    attempt.answers = finalAnswers;
    attempt.score = score;
    attempt.submittedAt = submittedAt;
    attempt.status = isLate
      ? "auto_submitted"
      : "submitted";

    await attempt.save();

    const percentage =
      attempt.totalMarks > 0
        ? Number(
            ((score / attempt.totalMarks) * 100).toFixed(2)
          )
        : 0;

    // Reveal answer key & explanations strictly AFTER submission
    const reviewSummary = buildQuestionReview(quiz.questions, finalAnswers);

    return res.status(200).json({
      success: true,
      message: isLate
        ? "Quiz time expired. Attempt submitted."
        : "Quiz submitted successfully",

      result: {
        attemptId: attempt._id,
        quizId: quiz._id,
        quizTitle: quiz.title,
        score,
        totalMarks: attempt.totalMarks,
        percentage,

        startedAt: attempt.startedAt,
        submittedAt: attempt.submittedAt,
        deadlineAt: attempt.deadlineAt,

        timeTakenSeconds,
        timeTakenFormatted,

        status: attempt.status,
        totalQuestions: reviewSummary.totalQuestions,
        correctCount: reviewSummary.correctCount,
        incorrectCount: reviewSummary.incorrectCount,
        unansweredCount: reviewSummary.unansweredCount,
        questionReview: reviewSummary.questionReview,
      },
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to submit quiz",
      error: error.message,
    });
  }
};

// ==========================================
// STUDENT: MY QUIZ HISTORY
// ==========================================
export const getMyQuizAttempts = async (req, res) => {
  try {
    const attempts = await QuizAttempt.find({
      studentId: req.user._id,
      status: { $in: ["submitted", "auto_submitted"] },
    })
      .populate({
        path: "quizId",
        select: "title durationMinutes subjectId facultyId questions",
        populate: [
          {
            path: "subjectId",
            select: "name subjectCode",
          },
          {
            path: "facultyId",
            select: "name",
          },
        ],
      })
      .sort({ submittedAt: -1 });

    const enrichedAttempts = attempts.map((attempt) => {
      const formatted = formatQuizAttempt(attempt);
      const quizQuestions = formatted.quizId?.questions || [];
      const reviewSummary = buildQuestionReview(quizQuestions, formatted.answers);

      if (formatted.quizId && typeof formatted.quizId === "object") {
        delete formatted.quizId.questions;
      }

      return {
        ...formatted,
        totalQuestions: reviewSummary.totalQuestions,
        correctCount: reviewSummary.correctCount,
        incorrectCount: reviewSummary.incorrectCount,
        unansweredCount: reviewSummary.unansweredCount,
        questionReview: reviewSummary.questionReview,
      };
    });

    return res.status(200).json({
      success: true,
      count: enrichedAttempts.length,
      attempts: enrichedAttempts,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to load quiz history",
      error: error.message,
    });
  }
};

// ==========================================
// FACULTY / ADMIN: VIEW ONE QUIZ RESULTS
// FACULTY: OWN QUIZ ONLY
// ADMIN: ANY QUIZ
// ==========================================
export const getQuizAttempts = async (req, res) => {
  try {
    if (
      !mongoose.Types.ObjectId.isValid(req.params.id)
    ) {
      return res.status(400).json({
        message: "Invalid quiz ID",
      });
    }

    const quiz = await Quiz.findById(req.params.id);

    if (!quiz) {
      return res.status(404).json({
        message: "Quiz not found",
      });
    }

    if (
      req.user.role === "faculty" &&
      quiz.facultyId.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        message: "You cannot view these quiz results",
      });
    }

    if (
      req.user.role !== "admin" &&
      req.user.role !== "faculty"
    ) {
      return res.status(403).json({
        message: "You are not allowed to view quiz results",
      });
    }

    const attempts = await QuizAttempt.find({
      quizId: quiz._id,
    })
      .populate(
        "studentId",
        "name email enrollmentNumber profilePhoto"
      )
      .populate({
        path: "quizId",
        select: "title durationMinutes",
        populate: [
          {
            path: "subjectId",
            select: "name subjectCode",
          },
          {
            path: "facultyId",
            select: "name email",
          },
        ],
      })
      .sort({ createdAt: -1 });

    const formattedAttempts = attempts.map(formatQuizAttempt);

    return res.status(200).json({
      success: true,
      quizTitle: quiz.title,
      count: formattedAttempts.length,
      attempts: formattedAttempts,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to load quiz results",
      error: error.message,
    });
  }
};

// ==========================================
// ADMIN: VIEW ALL MCQ ATTEMPTS / HISTORY
// ADMIN ONLY
// ==========================================
export const getAllQuizAttempts = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Only admin can view all MCQ history",
      });
    }

    const attempts = await QuizAttempt.find({})
      .populate(
        "studentId",
        "name email enrollmentNumber profilePhoto"
      )
      .populate({
        path: "quizId",
        select:
          "title durationMinutes status subjectId facultyId",
        populate: [
          {
            path: "subjectId",
            select: "name subjectCode",
          },
          {
            path: "facultyId",
            select: "name email",
          },
        ],
      })
      .sort({ createdAt: -1 });

    const formattedAttempts = attempts.map(formatQuizAttempt);

    const totalAttempts = formattedAttempts.length;

    const submittedAttempts = formattedAttempts.filter(
      (attempt) => attempt.status === "submitted"
    ).length;

    const autoSubmittedAttempts = formattedAttempts.filter(
      (attempt) => attempt.status === "auto_submitted"
    ).length;

    const inProgressAttempts = formattedAttempts.filter(
      (attempt) => attempt.status === "in_progress"
    ).length;

    return res.status(200).json({
      success: true,

      summary: {
        totalAttempts,
        submittedAttempts,
        autoSubmittedAttempts,
        inProgressAttempts,
      },

      count: totalAttempts,
      attempts: formattedAttempts,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to load all MCQ history",
      error: error.message,
    });
  }
};

// ==========================================
// PUBLIC: VERIFY MCQ CERTIFICATE
// No login required. Returns certificate-safe fields only.
// ==========================================
export const verifyCertificate = async (req, res) => {
  try {
    const { attemptId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(attemptId)) {
      return res.status(400).json({
        success: false,
        valid: false,
        message: "Invalid certificate ID",
      });
    }

    const attempt = await QuizAttempt.findById(attemptId)
      .select("_id studentId quizId score totalMarks status submittedAt")
      .populate({
        path: "studentId",
        select: "name",
      })
      .populate({
        path: "quizId",
        select: "title subjectId facultyId",
        populate: [
          { path: "subjectId", select: "name subjectCode" },
          { path: "facultyId", select: "name" },
        ],
      });

    if (!attempt || !attempt.studentId || !attempt.quizId) {
      return res.status(404).json({
        success: true,
        valid: false,
        message: "Certificate not found",
      });
    }

    const allowedStatuses = ["submitted", "auto_submitted"];
    if (
      !allowedStatuses.includes(attempt.status) ||
      !attempt.submittedAt
    ) {
      return res.status(200).json({
        success: true,
        valid: false,
        message: "This attempt has not been submitted. No valid certificate exists.",
      });
    }

    const percentage =
      Number.isFinite(attempt.score) &&
      Number.isFinite(attempt.totalMarks) &&
      attempt.totalMarks > 0
        ? Number(((attempt.score / attempt.totalMarks) * 100).toFixed(2))
        : 0;

    // Match the Certificate ID already printed by the current Admin,
    // Faculty, and Student certificate generators.
    const certificateId = `MCQ-${String(attempt._id).slice(-8).toUpperCase()}`;

    return res.status(200).json({
      success: true,
      valid: true,
      message: "Certificate verified successfully",
      certificate: {
        certificateId,
        studentName: attempt.studentId.name || "Student",
        quizTitle: attempt.quizId.title || "MCQ Test",
        subjectName: attempt.quizId.subjectId?.name || "N/A",
        facultyName: attempt.quizId.facultyId?.name || "N/A",
        score: attempt.score ?? 0,
        totalMarks: attempt.totalMarks ?? 0,
        percentage,
        submittedAt: attempt.submittedAt,
        status: attempt.status,
        verificationId: String(attempt._id),
      },
    });
  } catch (error) {
    console.error("Certificate verification error:", error);
    return res.status(500).json({
      success: false,
      valid: false,
      message: "Unable to verify certificate",
    });
  }
};

