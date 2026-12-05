import { useState } from "react";
import { UserPlus } from "lucide-react";
import api from "../api/axios";

const INITIAL_STUDENT_FORM = {
  name: "",
  email: "",
  password: "",
  enrollmentNumber: "",
  department: "",
};

/**
 * Reusable card for Admin and Faculty to create student user accounts.
 */
const CreateStudentCard = ({
  title = "Create Student User",
  subtitle = "Create login credentials so the student can sign in directly.",
  onCreated,
}) => {
  const [form, setForm] = useState(INITIAL_STUDENT_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    try {
      setSubmitting(true);
      const res = await api.post("/users/students", form);
      const createdName = res.data?.student?.name || form.name;

      setForm(INITIAL_STUDENT_FORM);
      setSuccess(`Student user "${createdName}" created successfully.`);

      if (onCreated) {
        await onCreated(res.data?.student);
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to create student user account"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="dashboard-card">
      <h2 style={{ display: "flex", alignItems: "center", gap: "8px" }}>
        <UserPlus size={20} aria-hidden="true" />
        <span>{title}</span>
      </h2>

      {subtitle && <p className="card-subtitle">{subtitle}</p>}

      {error && <div className="dashboard-error">{error}</div>}
      {success && <div className="dashboard-success">{success}</div>}

      <form onSubmit={handleSubmit} className="dashboard-form">
        <label htmlFor="student-create-name">Full Name</label>
        <input
          id="student-create-name"
          type="text"
          placeholder="Enter Student Full Name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          required
        />

        <label htmlFor="student-create-email">Email Address</label>
        <input
          id="student-create-email"
          type="email"
          placeholder="student@university.edu"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          required
        />

        <label htmlFor="student-create-password">Password</label>
        <input
          id="student-create-password"
          type="password"
          placeholder="Minimum 6 characters"
          minLength={6}
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          required
        />

        <label htmlFor="student-create-enrollment">Enrollment Number</label>
        <input
          id="student-create-enrollment"
          type="text"
          placeholder="Example: MCA2026001"
          value={form.enrollmentNumber}
          onChange={(e) =>
            setForm({ ...form, enrollmentNumber: e.target.value })
          }
        />

        <label htmlFor="student-create-department">Department</label>
        <input
          id="student-create-department"
          type="text"
          placeholder="Example: MCA"
          value={form.department}
          onChange={(e) => setForm({ ...form, department: e.target.value })}
        />

        <button type="submit" disabled={submitting}>
          {submitting ? "Creating User..." : "Create Student User"}
        </button>
      </form>
    </section>
  );
};

export default CreateStudentCard;
