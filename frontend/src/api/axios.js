import axios from "axios";

// Use the current host so the same frontend can call the backend from
// localhost on the laptop or from the laptop's LAN IP on a phone.
const apiHost = typeof window !== "undefined" ? window.location.hostname : "localhost";
const apiBaseURL = import.meta.env.VITE_API_URL || `http://${apiHost}:5000/api`;

const api = axios.create({
  baseURL: apiBaseURL,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default api;
