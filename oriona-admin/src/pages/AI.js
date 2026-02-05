import React, { useState } from "react";
import { admin } from "../api";
import "./Dashboard.css";

const SUGGESTIONS = [
  "How many users signed up today?",
  "Summarize platform revenue and user vault.",
  "List assets and their current prices.",
  "How many transactions in the last 24 hours?",
  "Set bot target for asset 1 to $10 for 60 minutes.",
  "Add $500 budget to user 1.",
];

export default function AI() {
  const [prompt, setPrompt] = useState("");
  const [reply, setReply] = useState("");
  const [context, setContext] = useState(null);
  const [executedActions, setExecutedActions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) return;
    setError(null);
    setReply("");
    setContext(null);
    setExecutedActions([]);
    setLoading(true);
    try {
      const result = await admin.aiQuery(trimmed);
      setReply(result.reply || "");
      setContext(result.context || null);
      setExecutedActions(Array.isArray(result.executed_actions) ? result.executed_actions : []);
    } catch (err) {
      let msg = err.message || "AI query failed";
      if (err.retryAfter != null) msg += ` Try again in ${Math.ceil(err.retryAfter)} seconds.`;
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const fillSuggestion = (text) => {
    setPrompt(text);
    setError(null);
  };

  return (
    <div className="dashboard-page">
      <h1 className="page-title">AI Assistant</h1>
      <p className="page-desc">
        Use Gemini to automate admin tasks: ask questions, get summaries, or run safe actions (set bot target, stop bot, add budget, manage user). Set GEMINI_API_KEY on the server to enable.
      </p>

      <form onSubmit={handleSubmit} className="ai-form">
        <label className="ai-label">
          <span>Question or task</span>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g. How many users signed up today? Summarize platform revenue. Suggest a bot target for asset 1."
            rows={4}
            className="ai-textarea"
            disabled={loading}
          />
        </label>
        <div className="ai-actions">
          <button type="submit" className="dashboard-export-btn" disabled={loading || !prompt.trim()}>
            {loading ? "Asking…" : "Ask AI"}
          </button>
        </div>
      </form>

      {error && (
        <div className="dashboard-error ai-error">
          {error}
        </div>
      )}

      {reply && (
        <div className="chart-block ai-reply-block">
          <h2 className="chart-title">Reply</h2>
          <div className="ai-reply-text">{reply}</div>
          {executedActions.length > 0 && (
            <div className="ai-executed-actions">
              <h3 className="ai-executed-title">Executed actions</h3>
              <ul className="ai-executed-list">
                {executedActions.map((a, i) => (
                  <li key={i} className={a.success ? "ai-action-ok" : "ai-action-fail"}>
                    <span className="ai-action-name">{a.name}</span>
                    {a.args && Object.keys(a.args).length > 0 && (
                      <span className="ai-action-args"> ({JSON.stringify(a.args)})</span>
                    )}
                    {a.message != null && (
                      <span className="ai-action-msg"> — {a.message}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {context && (
            <p className="ai-context-hint">
              Context used: {context.totalUsers ?? "—"} users, revenue ${context.platformRevenue ?? "—"}, {context.assetsCount ?? 0} assets.
            </p>
          )}
        </div>
      )}

      <div className="chart-block ai-suggestions">
        <h2 className="chart-title">Suggestions</h2>
        <p className="page-desc" style={{ marginBottom: "0.75rem" }}>
          Click to fill the question box:
        </p>
        <ul className="ai-suggestions-list">
          {SUGGESTIONS.map((text, i) => (
            <li key={i}>
              <button
                type="button"
                className="ai-suggestion-btn"
                onClick={() => fillSuggestion(text)}
                disabled={loading}
              >
                {text}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
