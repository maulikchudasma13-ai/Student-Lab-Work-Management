import { useState } from "react";
import { Sparkles } from "lucide-react";
import { motion } from "motion/react";

const HeroBanner = ({
  image,
  badge,
  title,
  subtitle,
  actions,
  metrics = [],
  className = "",
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <motion.section
      className={`slwm-hero ${className}`.trim()}
      aria-label={title}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
    >
      {image && !imgFailed && (
        <img
          src={image}
          alt=""
          aria-hidden="true"
          width="1280"
          height="720"
          decoding="async"
          className="slwm-hero-bg"
          onError={() => setImgFailed(true)}
        />
      )}
      <div className="slwm-hero-overlay" aria-hidden="true" />

      <div className="slwm-hero-inner">
        <div className="slwm-hero-copy">
          {badge && (
            <span className="slwm-hero-badge">
              <Sparkles size={13} aria-hidden="true" />
              <span>{badge}</span>
            </span>
          )}
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
          {actions && <div className="slwm-hero-actions">{actions}</div>}
        </div>

        {metrics.length > 0 && (
          <div className="slwm-hero-metrics">
            {metrics.map((item) => (
              <div key={item.label} className="slwm-hero-metric">
                <strong>{item.value}</strong>
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.section>
  );
};

export default HeroBanner;
