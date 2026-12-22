import axios from "axios";

const PRODUCTION_API_URL = "https://student-lab-backend.onrender.com/api";

const resolveApiBaseURL = () => {
  const rawEnvUrl = String(import.meta.env.VITE_API_URL || "")
    .trim()
    .replace(/^["']|["']$/g, "");

  if (rawEnvUrl) {
    const stripped = rawEnvUrl.replace(/\/+$/, "");
    return stripped.endsWith("/api") ? stripped : `${stripped}/api`;
  }

  if (typeof window !== "undefined") {
    const hostname = window.location.hostname;
    const isLocalNetwork =
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      /^(\d{1,3}\.){3}\d{1,3}$/.test(hostname);

    if (isLocalNetwork) {
      return `http://${hostname}:5000/api`;
    }

    return PRODUCTION_API_URL;
  }

  return "http://localhost:5000/api";
};

const api = axios.create({
  baseURL: resolveApiBaseURL(),
  timeout: 45000,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  // Let browser assign multipart/form-data boundary cleanly for FormData payloads
  if (config.data instanceof FormData) {
    delete config.headers["Content-Type"];
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = String(error?.config?.url || "");
    if (
      status === 401 &&
      !requestUrl.includes("/auth/login") &&
      typeof window !== "undefined"
    ) {
      window.dispatchEvent(new CustomEvent("slwm:unauthorized"));
    }
    return Promise.reject(error);
  }
);

export default api;
