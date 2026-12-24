import { useEffect, useState } from "react";
import { Camera } from "lucide-react";
import { resolveProfilePhotoUrl } from "../utils/profilePhoto";

const UserAvatar = ({
  src,
  name = "User",
  size = 40,
  className = "",
  onClick,
  ariaLabel,
  title,
  showCameraBadge = false,
}) => {
  const resolvedSrc = resolveProfilePhotoUrl(src);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedSrc]);

  const cleanName = String(name || "User").trim();
  const initial = cleanName ? cleanName[0].toUpperCase() : "U";
  const showImage = Boolean(resolvedSrc) && !imgFailed;

  const avatarStyle = {
    width: size,
    height: size,
    minWidth: size,
    minHeight: size,
    fontSize: Math.max(11, Math.round(size * 0.4)),
  };

  const inner = (
    <>
      {showImage ? (
        <img
          src={resolvedSrc}
          alt={`${cleanName} profile photo`}
          loading="lazy"
          decoding="async"
          width={size}
          height={size}
          className="slwm-avatar-img"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <span className="slwm-avatar-fallback" aria-hidden="true">
          {initial}
        </span>
      )}
      {showCameraBadge && (
        <span className="slwm-avatar-camera-badge" aria-hidden="true">
          <Camera size={Math.max(12, Math.round(size * 0.22))} />
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={`slwm-avatar is-clickable ${className}`.trim()}
        style={avatarStyle}
        onClick={onClick}
        aria-label={ariaLabel || `View ${cleanName} profile photo`}
        title={title || `View ${cleanName} profile photo`}
      >
        {inner}
      </button>
    );
  }

  return (
    <span
      className={`slwm-avatar ${className}`.trim()}
      style={avatarStyle}
      title={title}
      aria-hidden={ariaLabel ? undefined : "true"}
      aria-label={ariaLabel}
    >
      {inner}
    </span>
  );
};

export default UserAvatar;
