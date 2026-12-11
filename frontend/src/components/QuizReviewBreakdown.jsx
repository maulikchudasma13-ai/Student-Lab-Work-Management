import { CheckCircle2, HelpCircle, XCircle } from "lucide-react";

const QuizReviewBreakdown = ({ attempt }) => {
  if (!attempt) return null;

  const reviewItems = Array.isArray(attempt.questionReview)
    ? attempt.questionReview
    : [];

  const totalQuestions = attempt.totalQuestions ?? reviewItems.length;
  const correctCount =
    attempt.correctCount ??
    reviewItems.filter((item) => item.isCorrect).length;
  const unansweredCount =
    attempt.unansweredCount ??
    reviewItems.filter((item) => item.isUnanswered).length;
  const incorrectCount =
    attempt.incorrectCount ??
    Math.max(0, totalQuestions - correctCount - unansweredCount);

  return (
    <div>
      <div className="quiz-review-summary-grid">
        <div className="quiz-review-stat">
          <small>Final Score</small>
          <strong>
            {attempt.score ?? 0} / {attempt.totalMarks ?? 0}
          </strong>
        </div>
        <div className="quiz-review-stat">
          <small>Percentage</small>
          <strong>{attempt.percentage ?? 0}%</strong>
        </div>
        <div className="quiz-review-stat">
          <small>Correct Answers</small>
          <strong style={{ color: "#10b981" }}>{correctCount}</strong>
        </div>
        <div className="quiz-review-stat">
          <small>Incorrect Answers</small>
          <strong style={{ color: "#ef4444" }}>{incorrectCount}</strong>
        </div>
        <div className="quiz-review-stat">
          <small>Unanswered</small>
          <strong style={{ color: "#f59e0b" }}>{unansweredCount}</strong>
        </div>
      </div>

      {reviewItems.length === 0 ? (
        <p className="empty-state">
          Question-level breakdown is not available for this archived attempt.
        </p>
      ) : (
        <div className="quiz-review-list">
          {reviewItems.map((item) => {
            const cardClass = item.isCorrect
              ? "is-correct"
              : item.isUnanswered
                ? ""
                : "is-incorrect";

            return (
              <div
                key={item.questionId || item.questionNumber}
                className={`quiz-review-card ${cardClass}`.trim()}
              >
                <div className="quiz-review-card-head">
                  <div>
                    <strong>
                      Q{item.questionNumber}. {item.questionText}
                    </strong>
                    <div style={{ marginTop: 4, fontSize: 12.5, color: "var(--color-muted)" }}>
                      Marks Earned: <strong>{item.marksAwarded}</strong> / {item.marks}
                    </div>
                  </div>
                  <span
                    className={`status-badge ${
                      item.isCorrect
                        ? "reviewed"
                        : item.isUnanswered
                          ? "pending"
                          : "danger-badge"
                    }`}
                  >
                    {item.isCorrect ? (
                      <>
                        <CheckCircle2 size={13} aria-hidden="true" />
                        <span>Correct</span>
                      </>
                    ) : item.isUnanswered ? (
                      <>
                        <HelpCircle size={13} aria-hidden="true" />
                        <span>Unanswered</span>
                      </>
                    ) : (
                      <>
                        <XCircle size={13} aria-hidden="true" />
                        <span>Incorrect</span>
                      </>
                    )}
                  </span>
                </div>

                <div className="quiz-review-options">
                  {(item.options || []).map((optText, optIdx) => {
                    const isCorrectOpt = optIdx === item.correctOption;
                    const isSelectedOpt = optIdx === item.selectedOption;
                    const optionClass = isCorrectOpt
                      ? "is-correct-answer"
                      : isSelectedOpt && !isCorrectOpt
                        ? "is-wrong-selected"
                        : "";

                    return (
                      <div
                        key={optIdx}
                        className={`quiz-review-option ${optionClass}`.trim()}
                      >
                        <span>
                          <strong>{String.fromCharCode(65 + optIdx)}.</strong>{" "}
                          {optText}
                        </span>
                        <small style={{ fontWeight: 700, flexShrink: 0 }}>
                          {isCorrectOpt && isSelectedOpt
                            ? "Your Answer (Correct)"
                            : isCorrectOpt
                              ? "Correct Answer"
                              : isSelectedOpt
                                ? "Your Answer"
                                : ""}
                        </small>
                      </div>
                    );
                  })}
                </div>

                <div
                  style={{
                    marginTop: 8,
                    fontSize: 12.5,
                    color: "var(--color-muted)",
                    display: "flex",
                    gap: 14,
                    flexWrap: "wrap",
                  }}
                >
                  <span>
                    Selected:{" "}
                    <strong>
                      {item.selectedOption !== null && item.selectedOption !== undefined
                        ? `Option ${String.fromCharCode(65 + item.selectedOption)}`
                        : "Not answered"}
                    </strong>
                  </span>
                  <span>
                    Correct Answer:{" "}
                    <strong>
                      Option {String.fromCharCode(65 + Number(item.correctOption || 0))}
                    </strong>
                  </span>
                </div>

                {item.explanation && (
                  <div className="quiz-review-explanation">
                    <strong>Explanation:</strong> {item.explanation}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default QuizReviewBreakdown;
