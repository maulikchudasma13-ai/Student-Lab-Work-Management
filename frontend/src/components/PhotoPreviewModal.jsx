import { X } from "lucide-react";
import { MotionModal } from "./MotionPrimitives";
import UserAvatar from "./UserAvatar";

const PhotoPreviewModal = ({ open, onClose, user }) => {
  if (!user) return null;

  return (
    <MotionModal
      open={Boolean(open)}
      onClose={onClose}
      ariaLabel="Profile Photo Preview"
    >
      <div className="admin-modal-header">
        <div>
          <h2>{user.name || "User"}</h2>
          <p>
            {[user.role?.toUpperCase(), user.enrollmentNumber, user.department]
              .filter(Boolean)
              .join(" · ") || user.email || "Profile Photo"}
          </p>
        </div>
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Close photo preview"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="slwm-photo-preview-stage">
        <UserAvatar
          src={user.profilePhoto}
          name={user.name}
          size={220}
          className="slwm-avatar-preview-xl"
          ariaLabel={`${user.name || "User"} enlarged profile photo`}
        />
        {!user.profilePhoto && (
          <p className="empty-state" style={{ marginTop: 10 }}>
            No custom profile photo uploaded yet. Showing default avatar.
          </p>
        )}
      </div>

      <div className="admin-modal-actions" style={{ marginTop: 16 }}>
        <button type="button" className="cancel-button" onClick={onClose}>
          Close Preview
        </button>
      </div>
    </MotionModal>
  );
};

export default PhotoPreviewModal;
