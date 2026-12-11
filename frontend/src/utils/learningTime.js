import api from "../api/axios";

export const formatHMS = (rawSeconds) => {
  const total = Math.max(0, Math.floor(Number(rawSeconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return [hours, minutes, seconds]
    .map((val) => String(val).padStart(2, "0"))
    .join(":");
};

export const formatReadableDuration = (rawSeconds) => {
  const total = Math.max(0, Math.floor(Number(rawSeconds) || 0));
  if (total === 0) return "0m 0s";
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
};

export const sendKeepaliveSessionEnd = (sessionToken, payload) => {
  if (!sessionToken || typeof window === "undefined") return;
  const token = localStorage.getItem("token");
  if (!token) return;

  const base = String(api?.defaults?.baseURL || "").replace(/\/+$/, "");
  const url = `${base}/learning/sessions/${encodeURIComponent(sessionToken)}/end`;

  try {
    window.fetch(url, {
      method: "POST",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload || {}),
    }).catch(() => {});
  } catch {
    // ignore unload network abort errors
  }
};
