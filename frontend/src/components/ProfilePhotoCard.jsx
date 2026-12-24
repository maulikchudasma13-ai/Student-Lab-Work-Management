import { useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Eye,
  LoaderCircle,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { validateProfilePhotoFile } from "../utils/profilePhoto";
import UserAvatar from "./UserAvatar";
import PhotoPreviewModal from "./PhotoPreviewModal";

/**
 * Reusable circular avatar uploader with client preview, upload progress,
 * replacement, deletion, and enlarged photo modal preview.
 */
const ProfilePhotoCard = ({
  targetUser = null,
  targetUserId = null,
  onPhotoUpdated,
  compact = false,
  title = "Profile Photo",
  subtitle = "JPG, JPEG, PNG, or WEBP up to 2 MB.",
  roleLabel = "",
  metaLine = "",
}) => {
  const { user: currentUser, updateUser } = useAuth();
  const toast = useToast();

  const effectiveUser = targetUser || currentUser;
  const isSelf =
    !targetUserId ||
    String(targetUserId) === String(currentUser?.id || currentUser?._id);

  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [previewModalOpen, setPreviewModalOpen] = useState(false);

  useEffect(() => {
    setSelectedFile(null);
    setLocalPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return "";
    });
    setProgress(0);
    setError("");
    setMessage("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [targetUserId]);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
      }
    };
  }, [localPreviewUrl]);

  const clearPendingSelection = () => {
    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
    }
    setSelectedFile(null);
    setLocalPreviewUrl("");
    setProgress(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const processSelectedFile = (file) => {
    setError("");
    setMessage("");

    if (!file) return;

    const validation = validateProfilePhotoFile(file);
    if (!validation.ok) {
      setError(validation.error);
      toast?.error(validation.error);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
    }
    const objectUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setLocalPreviewUrl(objectUrl);
  };

  const handleFilePick = (event) => {
    processSelectedFile(event.target.files?.[0]);
  };

  const handleDropFile = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    if (uploading || deleting) return;
    processSelectedFile(event.dataTransfer?.files?.[0]);
  };

  const applyServerUserUpdate = (serverUser) => {
    if (!serverUser) return;
    const nextPhoto = serverUser.profilePhoto || "";
    if (isSelf && currentUser) {
      updateUser({
        ...currentUser,
        ...serverUser,
        id: serverUser.id || serverUser._id || currentUser.id,
        profilePhoto: nextPhoto,
      });
    }
    if (onPhotoUpdated) {
      onPhotoUpdated(serverUser);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      const msg = "Please choose an image file before uploading.";
      setError(msg);
      toast?.warning(msg);
      return;
    }

    const validation = validateProfilePhotoFile(selectedFile);
    if (!validation.ok) {
      setError(validation.error);
      toast?.error(validation.error);
      return;
    }

    const formData = new FormData();
    formData.append("photo", selectedFile);

    try {
      setUploading(true);
      setProgress(10);
      setError("");
      setMessage("");

      const endpoint = isSelf
        ? "/users/profile/photo"
        : `/users/${targetUserId}/profile/photo`;
      const method = isSelf ? "post" : "put";

      const response = await api({
        method,
        url: endpoint,
        data: formData,
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const pct = Math.min(
              95,
              Math.round((progressEvent.loaded / progressEvent.total) * 100)
            );
            setProgress(pct);
          }
        },
      });

      setProgress(100);
      applyServerUserUpdate(response.data?.user);
      clearPendingSelection();
      const okMsg =
        response.data?.message || "Profile photo updated successfully.";
      setMessage(okMsg);
      toast?.success(okMsg);
    } catch (err) {
      const errMsg =
        err.response?.data?.message || "Failed to upload profile photo.";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!effectiveUser?.profilePhoto) return;

    const confirmed = window.confirm(
      `Remove profile photo for ${effectiveUser.name || "this account"}?`
    );
    if (!confirmed) return;

    try {
      setDeleting(true);
      setError("");
      setMessage("");

      const endpoint = isSelf
        ? "/users/profile/photo"
        : `/users/${targetUserId}/profile/photo`;
      const response = await api.delete(endpoint);

      clearPendingSelection();
      applyServerUserUpdate(response.data?.user);
      const okMsg =
        response.data?.message || "Profile photo deleted successfully.";
      setMessage(okMsg);
      toast?.success(okMsg);
    } catch (err) {
      const errMsg =
        err.response?.data?.message || "Failed to delete profile photo.";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setDeleting(false);
    }
  };

  const activePhotoSrc = localPreviewUrl || effectiveUser?.profilePhoto || "";
  const hasSavedPhoto = Boolean(effectiveUser?.profilePhoto);

  const actionMarkup = (
    <div className={`slwm-photo-actions${compact ? " is-compact-actions" : ""}`}>
      <button
        type="button"
        className={`view-button${compact ? " slwm-photo-primary-action" : ""}`}
        onClick={() => fileInputRef.current?.click()}
        disabled={uploading || deleting}
      >
        <Camera size={15} aria-hidden="true" />
        <span>{hasSavedPhoto ? "Change Photo" : "Upload Photo"}</span>
      </button>

      {selectedFile && (
        <>
          <button
            type="button"
            className="edit-button"
            onClick={handleUpload}
            disabled={uploading || deleting}
          >
            {uploading ? (
              <>
                <LoaderCircle
                  size={15}
                  className="working-icon-animation"
                  aria-hidden="true"
                />
                <span>Uploading {progress}%</span>
              </>
            ) : (
              <>
                <Upload size={15} aria-hidden="true" />
                <span>Save Photo</span>
              </>
            )}
          </button>
          <button
            type="button"
            className="cancel-button"
            onClick={clearPendingSelection}
            disabled={uploading || deleting}
          >
            <X size={15} aria-hidden="true" />
            <span>Cancel</span>
          </button>
        </>
      )}

      {hasSavedPhoto && !selectedFile && (
        <>
          <button
            type="button"
            className="cancel-button"
            onClick={() => setPreviewModalOpen(true)}
            disabled={uploading || deleting}
          >
            <Eye size={15} aria-hidden="true" />
            <span>Preview</span>
          </button>
          <button
            type="button"
            className="danger-button"
            onClick={handleDelete}
            disabled={uploading || deleting}
          >
            {deleting ? (
              <>
                <LoaderCircle
                  size={15}
                  className="working-icon-animation"
                  aria-hidden="true"
                />
                <span>Deleting...</span>
              </>
            ) : (
              <>
                <Trash2 size={15} aria-hidden="true" />
                <span>Delete Photo</span>
              </>
            )}
          </button>
        </>
      )}
    </div>
  );

  const statusMarkup = (
    <>
      {uploading && (
        <div className="slwm-upload-progress-wrap" aria-label="Upload progress">
          <div
            className="slwm-upload-progress-bar"
            style={{ transform: `scaleX(${Math.max(0, Math.min(100, progress)) / 100})` }}
          />
        </div>
      )}

      {error && (
        <div className="dashboard-error" style={{ marginTop: 10 }}>
          {error}
        </div>
      )}
      {message && (
        <div className="dashboard-success" style={{ marginTop: 10 }}>
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>{message}</span>
        </div>
      )}
    </>
  );

  return (
    <div
      className={`slwm-photo-card${compact ? " is-compact" : ""}${
        dragging ? " is-dragging" : ""
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!uploading && !deleting && !dragging) setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        setDragging(false);
      }}
      onDrop={handleDropFile}
    >
      <div className="slwm-photo-card-row">
        <div className="slwm-photo-avatar-wrap">
          <UserAvatar
            src={activePhotoSrc}
            name={effectiveUser?.name || "User"}
            size={compact ? 64 : 84}
            showCameraBadge
            onClick={() => setPreviewModalOpen(true)}
            ariaLabel="Open larger profile photo preview"
            title="Click to preview photo"
          />
        </div>

        <div className="slwm-photo-card-info">
          <div className="slwm-photo-card-head">
            <strong title={title}>{title}</strong>
            {roleLabel && (
              <span
                className={`slwm-photo-role-pill is-${String(roleLabel).toLowerCase()}`}
              >
                {roleLabel}
              </span>
            )}
            {localPreviewUrl && (
              <span className="status-badge pending">Preview ready</span>
            )}
          </div>
          {subtitle && (
            <small className="slwm-photo-subtitle" title={subtitle}>
              {subtitle}
            </small>
          )}
          {metaLine && (
            <small className="slwm-photo-meta-line" title={metaLine}>
              {metaLine}
            </small>
          )}
          {selectedFile && (
            <div className="slwm-photo-selected-pill">
              <CheckCircle2 size={13} aria-hidden="true" />
              <span>
                {selectedFile.name} · {(selectedFile.size / 1024).toFixed(0)} KB
              </span>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            onChange={handleFilePick}
            style={{ display: "none" }}
            aria-label="Choose profile photo file"
          />

          {!compact && actionMarkup}
          {!compact && statusMarkup}
        </div>
      </div>

      {compact && (
        <div className="slwm-photo-card-footer">
          {actionMarkup}
          {statusMarkup}
        </div>
      )}

      <PhotoPreviewModal
        open={previewModalOpen}
        onClose={() => setPreviewModalOpen(false)}
        user={{
          ...effectiveUser,
          profilePhoto: activePhotoSrc,
        }}
      />
    </div>
  );
};

export default ProfilePhotoCard;
