import React, { useState } from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import "./Layout.css";

const ROUTES = [
  { path: "/", label: "Overview", end: true },
  { path: "/users", label: "Users", end: false },
  { path: "/transactions", label: "Transactions", end: false },
  { path: "/assets", label: "Assets", end: false },
  { path: "/database", label: "Database", end: false },
  { path: "/system", label: "System", end: false },
  { path: "/ai", label: "AI Assistant", end: false },
];

function getPageLabel(pathname) {
  const r = ROUTES.find((x) => (x.end ? pathname === x.path : pathname.startsWith(x.path)));
  return r ? r.label : "Admin";
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const pageLabel = getPageLabel(location.pathname);

  const handleLogout = () => {
    setUserMenuOpen(false);
    logout();
    navigate("/login", { replace: true });
  };

  const closeSidebar = () => setSidebarOpen(false);

  return (
    <div className="admin-layout">
      <button
        type="button"
        className="admin-sidebar-toggle"
        onClick={() => setSidebarOpen((o) => !o)}
        aria-label="Toggle menu"
      >
        <span className="sidebar-toggle-bar" />
        <span className="sidebar-toggle-bar" />
        <span className="sidebar-toggle-bar" />
      </button>

      <div
        className={`admin-sidebar-overlay ${sidebarOpen ? "open" : ""}`}
        onClick={closeSidebar}
        aria-hidden="true"
      />

      <aside className={`admin-sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-brand">
          <span className="brand-mark">◇</span>
          <span className="brand-name">Oriona Admin</span>
        </div>
        <nav className="sidebar-nav" aria-label="Main">
          {ROUTES.map(({ path, label, end }) => (
            <NavLink
              key={path}
              to={path}
              end={end}
              className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
              onClick={closeSidebar}
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span className="sidebar-theme-label">{theme === "dark" ? "Dark" : "Light"}</span>
        </div>
      </aside>

      <div className="admin-viewport">
        <header className="admin-header">
          <nav className="admin-breadcrumb" aria-label="Breadcrumb">
            <NavLink to="/" className="breadcrumb-home">
              Admin
            </NavLink>
            <span className="breadcrumb-sep">/</span>
            <span className="breadcrumb-current">{pageLabel}</span>
          </nav>
          <div className="admin-header-actions">
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Light mode" : "Dark mode"}
            >
              {theme === "dark" ? (
                <span className="theme-icon" aria-hidden>☀</span>
              ) : (
                <span className="theme-icon" aria-hidden>☽</span>
              )}
            </button>
            <div className="user-menu-wrap">
              <button
                type="button"
                className="user-menu-trigger"
                onClick={() => setUserMenuOpen((o) => !o)}
                aria-expanded={userMenuOpen}
                aria-haspopup="true"
                aria-label="User menu"
              >
                <span className="user-avatar">{user?.email?.charAt(0)?.toUpperCase() || "A"}</span>
                <span className="user-email-truncate">{user?.email || ""}</span>
                <span className="user-menu-chevron">▼</span>
              </button>
              {userMenuOpen && (
                <>
                  <div
                    className="user-menu-backdrop"
                    onClick={() => setUserMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="user-menu-dropdown">
                    <div className="user-menu-email" title={user?.email}>
                      {user?.email || ""}
                    </div>
                    <button type="button" className="user-menu-logout" onClick={handleLogout}>
                      Log out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>
        <main className="admin-main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
