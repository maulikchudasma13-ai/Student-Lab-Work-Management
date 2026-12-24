import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Bot, FileText, Languages } from "lucide-react";
import { motion } from "motion/react";
import heroAiImg from "../assets/backgrounds/hero-ai.webp";

const AIStudyPromoCard = ({ role = "student" }) => {
  const navigate = useNavigate();
  const [imgFailed, setImgFailed] = useState(false);
  const targetPath = role === "faculty" ? "/faculty/assistant" : "/student/assistant";

  return (
    <motion.section
      className="ai-promo-banner"
      aria-label="AI Study Assistant"
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
    >
      {!imgFailed && (
        <img
          src={heroAiImg}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          width="1280"
          height="480"
          className="ai-promo-bg"
          onError={() => setImgFailed(true)}
        />
      )}
      <div className="ai-promo-overlay" aria-hidden="true" />

      <div className="ai-promo-content">
        <div className="ai-promo-copy">
          <h2>
            <Bot size={22} aria-hidden="true" />
            <span>AI Study Assistant &amp; PDF Notes Helper</span>
          </h2>
          <p>
            {role === "faculty"
              ? "Draft conceptual examples, sample MCQs, revision notes, or summarize course PDF handouts in English, ગુજરાતી, or हिन्दी."
              : "Understand MERN, Python, DBMS/SQL, PL/SQL, Java & Data Structures step-by-step, debug code errors, generate practice MCQs, and summarize study PDFs."}
          </p>
          <div className="ai-promo-pills">
            <span>
              <FileText size={13} aria-hidden="true" /> PDF Summary &amp; Q&amp;A
            </span>
            <span>
              <Languages size={13} aria-hidden="true" /> English · ગુજરાતી · हिन्दी
            </span>
          </div>
        </div>

        <motion.button
          type="button"
          className="hero-primary-btn"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => navigate(targetPath)}
        >
          <span>Open AI Assistant</span>
          <ArrowRight size={16} aria-hidden="true" />
        </motion.button>
      </div>
    </motion.section>
  );
};

export default AIStudyPromoCard;
