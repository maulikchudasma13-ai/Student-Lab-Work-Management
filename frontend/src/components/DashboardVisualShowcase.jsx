import { useState } from "react";
import { Code2, Laptop, Monitor } from "lucide-react";
import { motion } from "motion/react";
import labImg from "../assets/backgrounds/hero-faculty.webp";
import studentsImg from "../assets/backgrounds/auth-hero.webp";
import codingImg from "../assets/backgrounds/hero-student.webp";

const SHOWCASE_ITEMS = [
  {
    id: "cs-lab",
    image: labImg,
    badge: "CS Laboratory",
    title: "Modern Computer Science Lab",
    description:
      "Structured lab environments built for practical assignments, code reviews, and guided coursework evaluation.",
    alt: "Modern computer science laboratory with collaborative workstations and dual displays",
    Icon: Monitor,
  },
  {
    id: "students-collab",
    image: studentsImg,
    badge: "Active Learning",
    title: "Students Working on Computers",
    description:
      "Seamless digital submission workflows, live instructor feedback, and transparent performance tracking.",
    alt: "Student smiling while working on laboratory programming coursework on a laptop",
    Icon: Laptop,
  },
  {
    id: "coding-edu",
    image: codingImg,
    badge: "Coding & MCQs",
    title: "Programming & Coding Education",
    description:
      "Interactive MCQ skill assessments, QR-verified completion certificates, and guided AI study tutoring.",
    alt: "Modern programming workstation displaying clean code modules and study notes",
    Icon: Code2,
  },
];

const VisualCard = ({ item, index }) => {
  const [failed, setFailed] = useState(false);
  const { Icon } = item;

  return (
    <motion.article
      className="visual-showcase-item"
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.3, delay: Math.min(index * 0.06, 0.14), ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="visual-media-frame">
        {!failed ? (
          <img
            src={item.image}
            alt={item.alt}
            loading="lazy"
            decoding="async"
            width="640"
            height="400"
            className="visual-media-img"
            onError={() => setFailed(true)}
          />
        ) : (
          <div className="visual-media-fallback">
            <Icon size={28} aria-hidden="true" />
            <span>{item.title}</span>
          </div>
        )}
        <span className="visual-media-tag">
          <Icon size={12} aria-hidden="true" />
          <span>{item.badge}</span>
        </span>
      </div>

      <div className="visual-showcase-body">
        <h3>{item.title}</h3>
        <p>{item.description}</p>
      </div>
    </motion.article>
  );
};

const DashboardVisualShowcase = ({
  title = "Smart Campus & Learning Environments",
  subtitle = "Explore digital laboratories, collaborative student workspaces, and coding modules.",
}) => (
  <section
    className="dashboard-card visual-showcase-card"
    aria-label={title}
  >
    <div className="section-title-row">
      <div>
        <h2>{title}</h2>
        <p className="card-subtitle" style={{ marginBottom: 0 }}>
          {subtitle}
        </p>
      </div>
    </div>

    <div className="dashboard-visual-grid">
      {SHOWCASE_ITEMS.map((item, idx) => (
        <VisualCard key={item.id} item={item} index={idx} />
      ))}
    </div>
  </section>
);

export default DashboardVisualShowcase;
