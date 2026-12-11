import axios from "axios";

const apiHost =
  typeof window !== "undefined" ? window.location.hostname : "localhost";

const rawEnvUrl = String(import.meta.env.VITE_API_URL || "").trim();
const normalizedEnvUrl = rawEnvUrl.replace(/\/+$/, "");

const apiBaseURL = normalizedEnvUrl || `http://${apiHost}:5000/api`;

const api = axios.create({
  baseURL: apiBaseURL,
  timeout: 30000,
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
