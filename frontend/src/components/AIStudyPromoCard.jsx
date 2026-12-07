import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Bot, FileText, Languages, Sparkles } from "lucide-react";
import heroAiImg from "../assets/backgrounds/hero-ai.webp";

const AIStudyPromoCard = ({ role = "student" }) => {
  const navigate = useNavigate();
  const [imgFailed, setImgFailed] = useState(false);
  const targetPath = role === "faculty" ? "/faculty/assistant" : "/student/assistant";

  return (
    <section
      className="ai-promo-banner dashboard-card"
      aria-label="AI Study Assistant"
    >
      {!imgFailed && (
        <img
          src={heroAiImg}
          alt=""
          aria-hidden="true"
          loading="lazy"
          className="ai-promo-bg"
          onError={() => setImgFailed(true)}
        />
      )}
      <div className="ai-promo-overlay" aria-hidden="true" />

      <div className="ai-promo-content">
        <div className="ai-promo-copy">
          <span className="slwm-hero-badge">
            <Sparkles size={13} aria-hidden="true" />
            <span>OpenRouter Powered Tutor</span>
          </span>
          <h2>
            <Bot size={22} aria-hidden="true" />
            AI Study Assistant &amp; PDF Notes Helper
          </h2>
          <p>
            {role === "faculty"
              ? "Draft conceptual examples, sample MCQs, revision notes, or summarize course PDF handouts in English, ગુજરાતી, or हिन्दी."
              : "Understand MERN, Python, DBMS/SQL, PL/SQL, Java & Data Structures step-by-step, debug code errors, generate practice MCQs, and summarize study PDFs."}
          </p>
          <div className="ai-promo-pills">
            <span>
              <FileText size={13} /> PDF Summary &amp; Q&amp;A
            </span>
            <span>
              <Languages size={13} /> English · ગુજરાતી · हिन्दी
            </span>
          </div>
        </div>

        <button
          type="button"
          className="hero-primary-btn"
          onClick={() => navigate(targetPath)}
        >
          <span>Open AI Assistant</span>
          <ArrowRight size={16} />
        </button>
      </div>
    </section>
  );
};

export default AIStudyPromoCard;
