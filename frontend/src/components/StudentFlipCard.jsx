import { useEffect, useRef, useState } from "react";
import { Award, CalendarDays, Eye, RotateCw } from "lucide-react";
import UserAvatar from "./UserAvatar";

/**
 * Interactive 3D Flip Student Card showing profile/course info on the front
 * and real DB-backed marks + attendance metrics on the back face.
 * Animates strictly via GPU transform/opacity (380ms) and respects reduced motion.
 */
const StudentFlipCard = ({
  title,
  subtitle = "",
  metaLine = "",
  avatarSrc = "",
  avatarName = "",
  frontBadge = "",
  practicalText = "No graded practicals",
  mcqText = "No MCQ attempts",
  attendancePctText = "0%",
  attendanceDetail = "0 sessions",
  onPreviewPhoto,
  onViewDetails,
  detailButtonLabel = "Full Details",
}) => {
  const [flipped, setFlipped] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const timerRef = useRef(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const toggleFlip = () => {
    setIsAnimating(true);
    setFlipped((prev) => !prev);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setIsAnimating(false);
    }, 420);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleFlip();
    }
  };

  return (
    <article
      className={`slwm-flip-card-shell${flipped ? " is-flipped" : ""}${
        isAnimating ? " is-animating" : ""
      }`}
    >
      <div className="slwm-flip-card-inner">
        {/* FRONT FACE */}
        <div
          className="slwm-flip-face slwm-flip-front"
          role="button"
          tabIndex={0}
          aria-pressed={flipped}
          aria-label={`${title} — flip card for marks and attendance`}
          onClick={toggleFlip}
          onKeyDown={handleKeyDown}
        >
          <div className="slwm-flip-front-top">
            {avatarName ? (
              <UserAvatar
                src={avatarSrc}
                name={avatarName}
                size={52}
                onClick={
                  onPreviewPhoto
                    ? (e) => {
                        e.stopPropagation();
                        onPreviewPhoto();
                      }
                    : undefined
                }
              />
            ) : null}

            <div className="slwm-flip-meta">
              <div className="slwm-flip-title-line">
                <strong>{title}</strong>
                {frontBadge && <span className="slwm-role-chip">{frontBadge}</span>}
              </div>
              {subtitle && <small>{subtitle}</small>}
              {metaLine && <small>{metaLine}</small>}
            </div>
          </div>

          <div className="slwm-flip-front-footer">
            <span className="slwm-flip-pill">
              <RotateCw size={12} aria-hidden="true" />
              <span>Tap to view Marks &amp; Attendance</span>
            </span>

            {onViewDetails && (
              <button
                type="button"
                className="view-button slwm-flip-mini-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onViewDetails();
                }}
              >
                <Eye size={13} aria-hidden="true" />
                <span>Details</span>
              </button>
            )}
          </div>
        </div>

        {/* BACK FACE (MARKS & ATTENDANCE) */}
        <div
          className="slwm-flip-face slwm-flip-back"
          role="button"
          tabIndex={0}
          aria-pressed={flipped}
          aria-label={`${title} metrics — flip back to profile`}
          onClick={toggleFlip}
          onKeyDown={handleKeyDown}
        >
          <div className="slwm-flip-back-head">
            <strong>{title}</strong>
            <span className="slwm-flip-back-hint">
              <RotateCw size={12} aria-hidden="true" />
              <span>Front</span>
            </span>
          </div>

          <div className="slwm-flip-metrics-grid">
            <div className="slwm-flip-metric-box">
              <span className="slwm-flip-metric-label">
                <Award size={12} aria-hidden="true" /> Marks &amp; Scores
              </span>
              <strong>{practicalText}</strong>
              <small>{mcqText}</small>
            </div>

            <div className="slwm-flip-metric-box">
              <span className="slwm-flip-metric-label">
                <CalendarDays size={12} aria-hidden="true" /> Attendance
              </span>
              <strong>{attendancePctText}</strong>
              <small>{attendanceDetail}</small>
            </div>
          </div>

          {(onViewDetails || onPreviewPhoto) && (
            <div className="slwm-flip-back-actions">
              {onViewDetails && (
                <button
                  type="button"
                  className="view-button slwm-flip-mini-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onViewDetails();
                  }}
                >
                  <Eye size={13} aria-hidden="true" />
                  <span>{detailButtonLabel}</span>
                </button>
              )}
              {onPreviewPhoto && (
                <button
                  type="button"
                  className="cancel-button slwm-flip-mini-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPreviewPhoto();
                  }}
                >
                  <span>Photo</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
};

export default StudentFlipCard;
