import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { login as apiLogin, getMe } from "../api";

const AuthContext = createContext(null);

const INACTIVITY_MS = 15 * 60 * 1000; // 15 min — highest security: auto logout

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const inactivityTimerRef = useRef(null);

  const logout = useCallback(() => {
    localStorage.removeItem("oriona_admin_token");
    setUser(null);
    if (inactivityTimerRef.current) {
      clearTimeout(inactivityTimerRef.current);
      inactivityTimerRef.current = null;
    }
  }, []);

  const resetInactivityTimer = useCallback(() => {
    if (!user) return;
    if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
    inactivityTimerRef.current = setTimeout(logout, INACTIVITY_MS);
  }, [user, logout]);

  const loadUser = useCallback(async () => {
    const token = localStorage.getItem("oriona_admin_token");
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const u = await getMe();
      if (u && u.role === "ADMIN") {
        setUser(u);
      } else {
        logout();
      }
    } catch {
      logout();
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  // Global 401: any API call returning 401 triggers logout
  useEffect(() => {
    const handler = () => logout();
    window.addEventListener("oriona:unauthorized", handler);
    return () => window.removeEventListener("oriona:unauthorized", handler);
  }, [logout]);

  // Inactivity: logout after 15 min with no activity (mouse, key, touch, scroll)
  useEffect(() => {
    if (!user) return;
    const events = ["mousedown", "keydown", "touchstart", "scroll"];
    events.forEach((e) => window.addEventListener(e, resetInactivityTimer));
    resetInactivityTimer();
    return () => {
      events.forEach((e) => window.removeEventListener(e, resetInactivityTimer));
      if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
    };
  }, [user, resetInactivityTimer]);

  const login = async (email, password) => {
    const data = await apiLogin(email, password);
    const token = data.token || data.data?.token;
    const u = data.data?.user || data.user;
    if (!token || !u) throw new Error("Invalid login response");
    if (u.role !== "ADMIN") {
      throw new Error("Access denied. Admin role required.");
    }
    localStorage.setItem("oriona_admin_token", token);
    setUser({ ...u, role: u.role });
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
