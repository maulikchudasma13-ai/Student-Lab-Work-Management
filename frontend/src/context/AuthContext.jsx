import { createContext, useCallback, useContext, useEffect, useState } from "react";
import api from "../api/axios";

const AuthContext = createContext(null);
const VALID_ROLES = new Set(["admin", "faculty", "student"]);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const token = localStorage.getItem("token");
      const parsed = JSON.parse(localStorage.getItem("user"));
      if (!token || !parsed || !VALID_ROLES.has(parsed.role)) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  const saveAuth = useCallback((data) => {
    if (data?.token && data?.user && VALID_ROLES.has(data.user.role)) {
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      setUser(data.user);
    }
  }, []);

  const updateUser = useCallback((nextUser) => {
    if (!nextUser || !VALID_ROLES.has(nextUser.role)) return;
    localStorage.setItem("user", JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) return null;
    const response = await api.get("/auth/me");
    if (response.data?.user && VALID_ROLES.has(response.data.user.role)) {
      updateUser(response.data.user);
      return response.data.user;
    }
    return null;
  }, [updateUser]);

  const login = useCallback(
    async (credentials) => {
      const response = await api.post("/auth/login", credentials);
      const nextUser = response.data?.user;
      if (!response.data?.token || !nextUser || !VALID_ROLES.has(nextUser.role)) {
        throw new Error("Invalid login response from server.");
      }
      saveAuth(response.data);
      return nextUser;
    },
    [saveAuth]
  );

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      logout();
    };
    window.addEventListener("slwm:unauthorized", handleUnauthorized);
    return () => {
      window.removeEventListener("slwm:unauthorized", handleUnauthorized);
    };
  }, [logout]);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) return;
    refreshProfile().catch(() => {});
  }, [refreshProfile]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        login,
        logout,
        updateUser,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  return useContext(AuthContext);
};
