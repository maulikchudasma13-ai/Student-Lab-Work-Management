import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  BadgeCheck,
  BookOpen,
  Building2,
  ClipboardList,
  Lock,
  Mail,
  Save,
  ShieldCheck,
  User as UserIcon,
  X,
} from "lucide-react";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DashboardHeader from "../components/DashboardHeader";
import HeroBanner from "../components/HeroBanner";
import ThemeToggle from "../components/ThemeToggle";
import ProfilePhotoCard from "../components/ProfilePhotoCard";
import UserAvatar from "../components/UserAvatar";
import heroAdminImg from "../assets/backgrounds/hero-admin.webp";
import heroFacultyImg from "../assets/backgrounds/hero-faculty.webp";
import heroStudentImg from "../assets/backgrounds/hero-student.webp";

const HERO_BY_ROLE = {
  admin: heroAdminImg,
  faculty: heroFacultyImg,
  student: heroStudentImg,
};

const ProfilePage = () => {
  const { user, logout, updateUser, refreshProfile } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const role = String(user?.role || "student").toLowerCase();

  const [form, setForm] = useState({
    name: user?.name || "",
    department: user?.department || "",
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const [saving, setSaving] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [deptStats, setDeptStats] = useState({
    subjectsCount: 0,
    practicalsCount: 0,
  });

  const syncFormWithUser = useCallback((sourceUser) => {
    if (!sourceUser) return;
    setForm({
      name: sourceUser.name || "",
      department: sourceUser.department || "",
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    });
  }, []);

  useEffect(() => {
    let mounted = true;
    const loadProfileData = async () => {
      try {
        setLoadingProfile(true);
        const latest = await refreshProfile();
        if (mounted && latest) {
          syncFormWithUser(latest);
        }

        const [subjectRes, practicalRes] = await Promise.allSettled([
          api.get("/subjects"),
          api.get("/practicals"),
        ]);

        if (!mounted) return;
        const subjectsList =
          subjectRes.status === "fulfilled"
            ? subjectRes.value.data?.subjects || []
            : [];
        const practicalsList =
          practicalRes.status === "fulfilled"
            ? practicalRes.value.data?.practicals || []
            : [];

        const userDept = String(
          latest?.department || user?.department || ""
        )
          .trim()
          .toLowerCase();

        const deptSubjects = userDept
          ? subjectsList.filter(
              (sub) => String(sub.department || "").trim().toLowerCase() === userDept
            )
          : subjectsList;

        setDeptStats({
          subjectsCount: deptSubjects.length,
          practicalsCount: practicalsList.length,
        });
      } catch {
        // Keep cached user context if refresh fails
      } finally {
        if (mounted) setLoadingProfile(false);
      }
    };

    loadProfileData();
    return () => {
      mounted = false;
    };
  }, [refreshProfile, syncFormWithUser, user?.department]);

  const handleCancel = () => {
    syncFormWithUser(user);
    setError("");
    setSuccess("");
    toast?.info("Unsaved profile edits were reset.");
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!form.name.trim()) {
      const msg = "Full name is required.";
      setError(msg);
      toast?.error(msg);
      return;
    }

    if (form.newPassword || form.confirmPassword) {
      if (!form.currentPassword) {
        const msg = "Please enter your current password to set a new password.";
        setError(msg);
        toast?.error(msg);
        return;
      }
      if (form.newPassword.length < 6) {
        const msg = "New password must contain at least 6 characters.";
        setError(msg);
        toast?.error(msg);
        return;
      }
      if (form.newPassword !== form.confirmPassword) {
        const msg = "New password and confirmation password do not match.";
        setError(msg);
        toast?.error(msg);
        return;
      }
    }

    try {
      setSaving(true);
      const payload = {
        name: form.name.trim(),
        department: form.department.trim(),
        ...(form.newPassword
          ? {
              currentPassword: form.currentPassword,
              newPassword: form.newPassword,
            }
          : {}),
      };

      const response = await api.patch("/auth/profile", payload);
      if (response.data?.user) {
        updateUser(response.data.user);
        syncFormWithUser(response.data.user);
      }
      const okMsg = response.data?.message || "Profile updated successfully.";
      setSuccess(okMsg);
      toast?.success(okMsg);
    } catch (err) {
      const errMsg =
        err.response?.data?.message || "Unable to update profile settings.";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setSaving(false);
    }
  };

  const displayName = user?.name || "User";

  return (
    <div className="dashboard-page">
      <DashboardHeader
        role={role}
        title="Student Lab Management"
        subtitle="Profile & Settings"
        user={user}
        onLogout={logout}
      />

      <main id="dashboard-overview" className="dashboard-content">
        <HeroBanner
          image={HERO_BY_ROLE[role] || heroStudentImg}
          badge="Personal Account & Preferences"
          title="Profile & Settings"
          subtitle="Review your verified account information, department details, appearance theme, and account password settings."
          actions={
            <button
              type="button"
              className="hero-ghost-btn"
              onClick={() => navigate(`/${role}`)}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to {role.charAt(0).toUpperCase() + role.slice(1)} Dashboard</span>
            </button>
          }
          metrics={[
            { label: "Role", value: role.toUpperCase() },
            { label: "Status", value: "Active" },
          ]}
        />

        {error && <div className="dashboard-error">{error}</div>}
        {success && <div className="dashboard-success">{success}</div>}

        <div className="dashboard-grid">
          {/* PROFILE OVERVIEW & DEPARTMENT CARD */}
          <section className="dashboard-card">
            <div className="profile-summary-head">
              <UserAvatar
                src={user?.profilePhoto}
                name={displayName}
                size={68}
              />
              <div>
                <h2 style={{ margin: 0 }}>{displayName}</h2>
                <p style={{ margin: "4px 0 8px" }}>{user?.email || "N/A"}</p>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <span className={`header-role-tag ${role}`}>
                    {role.toUpperCase()}
                  </span>
                  <span className="status-badge reviewed">
                    <BadgeCheck size={13} aria-hidden="true" />
                    <span>Account Active</span>
                  </span>
                </div>
              </div>
            </div>

            <div style={{ marginTop: 18 }}>
              <ProfilePhotoCard
                title="My Profile Photo"
                subtitle="Upload, preview, replace, or delete your account photo (JPG, JPEG, PNG, WEBP · max 2 MB)."
              />
            </div>

            <div className="detail-grid" style={{ marginTop: 18 }}>
              <div className="detail-field-card">
                <small>
                  <Mail size={13} aria-hidden="true" /> Email Address
                </small>
                <strong>{user?.email || "N/A"}</strong>
              </div>

              <div className="detail-field-card">
                <small>
                  <ShieldCheck size={13} aria-hidden="true" /> Access Role
                </small>
                <strong style={{ textTransform: "capitalize" }}>{role}</strong>
              </div>

              {user?.enrollmentNumber && (
                <div className="detail-field-card">
                  <small>
                    <UserIcon size={13} aria-hidden="true" /> Enrollment Number
                  </small>
                  <strong>{user.enrollmentNumber}</strong>
                </div>
              )}

              <div className="detail-field-card">
                <small>
                  <Building2 size={13} aria-hidden="true" /> Department
                </small>
                <strong>{user?.department || "Not assigned"}</strong>
              </div>
            </div>

            <div className="department-info-banner" style={{ marginTop: 18 }}>
              <div className="department-info-title">
                <Building2 size={18} aria-hidden="true" />
                <div>
                  <strong>
                    Department: {user?.department || "General Academic Department"}
                  </strong>
                  <small>
                    Authorized academic scope synced with your account profile.
                  </small>
                </div>
              </div>

              <div className="department-info-metrics">
                <span>
                  <BookOpen size={14} aria-hidden="true" />
                  {deptStats.subjectsCount} Subject(s)
                </span>
                <span>
                  <ClipboardList size={14} aria-hidden="true" />
                  {deptStats.practicalsCount} Practical(s)
                </span>
              </div>
            </div>

            <div className="profile-appearance-box">
              <div>
                <strong>Display Theme Preference</strong>
                <small>Switch cleanly between Light and Dark workspace modes.</small>
              </div>
              <ThemeToggle />
            </div>
          </section>

          {/* PROFILE UPDATE & SECURITY FORM */}
          <section className="dashboard-card">
            <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <UserIcon size={20} className="section-title-icon" aria-hidden="true" />
              <span>Edit Profile &amp; Security</span>
            </h2>
            <p className="card-subtitle">
              {loadingProfile
                ? "Refreshing profile details..."
                : "Update your display name, department, or account password."}
            </p>

            <form onSubmit={handleSave} className="dashboard-form">
              <label htmlFor="profile-page-name">Full Name</label>
              <input
                id="profile-page-name"
                type="text"
                placeholder="Enter your full name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />

              <label htmlFor="profile-page-department">Department</label>
              <input
                id="profile-page-department"
                type="text"
                placeholder="Example: MCA"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
              />

              <label htmlFor="profile-page-email">Email Address (Read-only)</label>
              <input
                id="profile-page-email"
                type="email"
                value={user?.email || ""}
                disabled
                readOnly
              />

              {user?.enrollmentNumber && (
                <>
                  <label htmlFor="profile-page-enrollment">
                    Enrollment Number (Read-only)
                  </label>
                  <input
                    id="profile-page-enrollment"
                    type="text"
                    value={user.enrollmentNumber}
                    disabled
                    readOnly
                  />
                </>
              )}

              <div className="profile-password-divider">
                <strong>
                  <Lock size={14} aria-hidden="true" />
                  <span>Change Password (Optional)</span>
                </strong>

                <label htmlFor="profile-page-current-pw">Current Password</label>
                <input
                  id="profile-page-current-pw"
                  type="password"
                  placeholder="Enter current password"
                  value={form.currentPassword}
                  onChange={(e) =>
                    setForm({ ...form, currentPassword: e.target.value })
                  }
                  autoComplete="current-password"
                />

                <label htmlFor="profile-page-new-pw">New Password</label>
                <input
                  id="profile-page-new-pw"
                  type="password"
                  placeholder="Minimum 6 characters"
                  value={form.newPassword}
                  onChange={(e) =>
                    setForm({ ...form, newPassword: e.target.value })
                  }
                  autoComplete="new-password"
                />

                <label htmlFor="profile-page-confirm-pw">
                  Confirm New Password
                </label>
                <input
                  id="profile-page-confirm-pw"
                  type="password"
                  placeholder="Re-enter new password"
                  value={form.confirmPassword}
                  onChange={(e) =>
                    setForm({ ...form, confirmPassword: e.target.value })
                  }
                  autoComplete="new-password"
                />
              </div>

              <div className="admin-modal-actions">
                <button
                  type="button"
                  className="cancel-button"
                  onClick={handleCancel}
                  disabled={saving}
                >
                  <X size={15} aria-hidden="true" />
                  <span>Cancel</span>
                </button>
                <button type="submit" className="edit-button" disabled={saving}>
                  <Save size={15} aria-hidden="true" />
                  <span>{saving ? "Saving..." : "Save Changes"}</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
};

export default ProfilePage;
