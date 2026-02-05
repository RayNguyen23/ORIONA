import React, { useState } from "react";
import { Link } from "react-router-dom";
import { register } from "../api";
import { useTheme } from "../context/ThemeContext";
import "./Login.css";

const ThemeToggle = () => {
  const { theme, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      className="register-theme-toggle"
      onClick={toggleTheme}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      title={theme === "dark" ? "Light mode" : "Dark mode"}
    >
      {theme === "dark" ? "☀" : "☽"}
    </button>
  );
};

export default function Register() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess(false);
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }
    setSubmitting(true);
    try {
      await register(email, password);
      setSuccess(true);
    } catch (err) {
      setError(err.message || "Registration failed");
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="login-page">
        <ThemeToggle />
        <div className="login-card">
          <h1 className="login-title">Account created</h1>
          <p className="login-subtitle">
            Set <code>role = 'ADMIN'</code> for this user in the database, then{" "}
            <Link to="/login" className="login-link">sign in</Link>.
          </p>
          <p className="login-hint">
            e.g. <code>UPDATE users SET role = 'ADMIN' WHERE email = '{email}';</code>
          </p>
          <Link to="/login" className="login-btn link-btn">Back to sign in</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="login-page">
      <ThemeToggle />
      <div className="login-card">
        <h1 className="login-title">Create admin account</h1>
        <p className="login-subtitle">Register a new user, then set role to ADMIN in the database</p>
        <form onSubmit={handleSubmit} className="login-form">
          {error && <div className="login-error">{error}</div>}
          <label>
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@oriona.io"
              required
              autoComplete="email"
            />
          </label>
          <label>
            <span>Password (min 6 characters)</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              minLength={6}
              autoComplete="new-password"
            />
          </label>
          <label>
            <span>Confirm password</span>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              required
              minLength={6}
              autoComplete="new-password"
            />
          </label>
          <button type="submit" disabled={submitting} className="login-btn">
            {submitting ? "Creating…" : "Create account"}
          </button>
        </form>
        <p className="login-footer">
          Already have an account? <Link to="/login" className="login-link">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
