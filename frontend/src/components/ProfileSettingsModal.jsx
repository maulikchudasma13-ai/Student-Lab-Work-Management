import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BadgeCheck, Lock, Save, Settings, User as UserIcon, X } from "lucide-react";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { MotionModal } from "./MotionPrimitives";
import ProfilePhotoCard from "./ProfilePhotoCard";

const ProfileSettingsModal = ({ open, onClose }) => {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    department: "",
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (open && user) {
      setForm({
        name: user.name || "",
        department: user.department || "",
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
      setError("");
      setSuccess("");
    }
  }, [open, user]);

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!form.name.trim()) {
      const msg = "Display name is required.";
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
        const msg = "New password and confirmation do not match.";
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
      }
      setForm((prev) => ({
        ...prev,
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      }));
      const okMsg = "Profile updated successfully.";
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

  const role = String(user?.role || "student").toLowerCase();

  return (
    <MotionModal
      open={open}
      onClose={saving ? undefined : onClose}
      ariaLabel="Account Profile & Settings"
    >
      <div className="admin-modal-header">
        <div>
          <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Settings size={20} aria-hidden="true" />
            <span>Profile &amp; Settings</span>
          </h2>
          <p>Update your personal details and account password.</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            <span className={`header-role-tag ${role}`}>
              {role.toUpperCase()}
            </span>
            <span className="status-badge reviewed">
              <BadgeCheck size={13} aria-hidden="true" />
              <span>Active</span>
            </span>
            <button
              type="button"
              className="view-button"
              style={{ minHeight: 28, padding: "4px 10px", fontSize: 12 }}
              onClick={() => {
                onClose?.();
                navigate("/profile");
              }}
            >
              Open Full Profile Page
            </button>
          </div>
        </div>
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          disabled={saving}
          aria-label="Close settings modal"
          title="Close"
        >
          <X size={18} />
        </button>
      </div>

      {error && <div className="dashboard-error">{error}</div>}
      {success && <div className="dashboard-success">{success}</div>}

      <div style={{ marginBottom: 16 }}>
        <ProfilePhotoCard
          compact
          title="Profile Photo"
          subtitle="JPG, JPEG, PNG, or WEBP up to 2 MB."
        />
      </div>

      <form onSubmit={handleSave} className="dashboard-form">
        <label htmlFor="settings-email">
          <UserIcon size={14} aria-hidden="true" />
          <span>Email Address (Read-only)</span>
        </label>
        <input
          id="settings-email"
          type="email"
          value={user?.email || ""}
          disabled
          readOnly
        />

        {user?.enrollmentNumber && (
          <>
            <label htmlFor="settings-enrollment">Enrollment Number</label>
            <input
              id="settings-enrollment"
              type="text"
              value={user.enrollmentNumber}
              disabled
              readOnly
            />
          </>
        )}

        <label htmlFor="settings-name">Full Name</label>
        <input
          id="settings-name"
          type="text"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          required
        />

        <label htmlFor="settings-dept">Department</label>
        <input
          id="settings-dept"
          type="text"
          placeholder="Example: MCA"
          value={form.department}
          onChange={(e) => setForm({ ...form, department: e.target.value })}
        />

        <div
          style={{
            marginTop: 6,
            paddingTop: 12,
            borderTop: "1px solid var(--color-border)",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <strong
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: 13.5,
            }}
          >
            <Lock size={14} aria-hidden="true" />
            <span>Change Password (Optional)</span>
          </strong>

          <label htmlFor="settings-current-password">Current Password</label>
          <input
            id="settings-current-password"
            type="password"
            placeholder="Enter current password"
            value={form.currentPassword}
            onChange={(e) =>
              setForm({ ...form, currentPassword: e.target.value })
            }
            autoComplete="current-password"
          />

          <label htmlFor="settings-new-password">New Password</label>
          <input
            id="settings-new-password"
            type="password"
            placeholder="Minimum 6 characters"
            value={form.newPassword}
            onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
            minLength={form.newPassword ? 6 : undefined}
            autoComplete="new-password"
          />

          <label htmlFor="settings-confirm-password">Confirm New Password</label>
          <input
            id="settings-confirm-password"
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
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button type="submit" className="edit-button" disabled={saving}>
            <Save size={15} />
            <span>{saving ? "Saving..." : "Save Changes"}</span>
          </button>
        </div>
      </form>
    </MotionModal>
  );
};

export default ProfileSettingsModal;
