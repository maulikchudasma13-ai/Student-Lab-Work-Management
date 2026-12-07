import { useState } from "react";
import { Sparkles } from "lucide-react";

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
    <section
      className={`slwm-hero dashboard-card ${className}`.trim()}
      aria-label={title}
    >
      {image && !imgFailed && (
        <img
          src={image}
          alt=""
          aria-hidden="true"
          className="slwm-hero-bg"
          data-gsap-parallax="hero"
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
    </section>
  );
};

export default HeroBanner;
