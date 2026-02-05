import React, { useState, useEffect, useCallback } from "react";
import { admin } from "../api";
import "./Table.css";

function formatMoney(n) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(n) || 0);
}

export default function Users() {
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0 });
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actioning, setActioning] = useState(null);
  const [addBudgetUser, setAddBudgetUser] = useState(null);
  const [addBudgetAmount, setAddBudgetAmount] = useState("");
  const [addBudgetSubmitting, setAddBudgetSubmitting] = useState(false);
  const [addBudgetError, setAddBudgetError] = useState(null);
  const [detailUser, setDetailUser] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    const params = { page: pagination.page, limit: pagination.limit };
    if (search) params.search = search;
    if (roleFilter) params.role = roleFilter;
    if (statusFilter) params.status = statusFilter;
    admin
      .listUsers(params)
      .then((res) => {
        setUsers(res.users || []);
        setPagination((p) => ({ ...p, total: res.pagination?.total ?? 0 }));
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [pagination.page, pagination.limit, search, roleFilter, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(t);
  }, [searchInput]);
  useEffect(() => {
    setPagination((p) => ({ ...p, page: 1 }));
  }, [search, roleFilter, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleManage = async (userId, action) => {
    setActioning(userId);
    try {
      await admin.manageUser(userId, action);
      load();
    } catch (err) {
      alert(err.message || "Action failed");
    } finally {
      setActioning(null);
    }
  };

  const openAddBudget = (u) => {
    setAddBudgetUser(u);
    setAddBudgetAmount("");
    setAddBudgetError(null);
  };

  const closeAddBudget = () => {
    setAddBudgetUser(null);
    setAddBudgetAmount("");
    setAddBudgetError(null);
  };

  const handleAddBudget = async (e) => {
    e.preventDefault();
    const amount = parseFloat(addBudgetAmount);
    if (!addBudgetUser || !Number.isFinite(amount) || amount <= 0) {
      setAddBudgetError("Enter a valid positive amount.");
      return;
    }
    setAddBudgetError(null);
    setAddBudgetSubmitting(true);
    try {
      await admin.addBudget(addBudgetUser.id, amount);
      load();
      closeAddBudget();
    } catch (err) {
      setAddBudgetError(err.message || "Failed to add budget");
    } finally {
      setAddBudgetSubmitting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(pagination.total / pagination.limit));

  return (
    <div className="table-page">
      <h1 className="page-title">Users</h1>
      <p className="page-desc">Manage Oriona mobile users</p>
      <div className="table-toolbar">
        <input
          type="search"
          placeholder="Search by email…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (setSearch(searchInput.trim()), load())}
          className="table-search"
        />
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="table-select table-filter"
          title="Filter by role"
        >
          <option value="">All roles</option>
          <option value="USER">USER</option>
          <option value="ADMIN">ADMIN</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="table-select table-filter"
          title="Filter by status"
        >
          <option value="">All status</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="BANNED">BANNED</option>
        </select>
        <button type="button" onClick={load} className="table-refresh" disabled={loading}>
          Refresh
        </button>
      </div>
      {error && <div className="table-error">{error}</div>}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Email</th>
              <th>Balance</th>
              <th>Earnings</th>
              <th>Role</th>
              <th>Status</th>
              <th>Joined</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && users.length === 0 ? (
              <tr>
                <td colSpan={8} className="table-loading">Loading…</td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id} className="table-row-clickable" onClick={() => setDetailUser(u)}>
                  <td>{u.id}</td>
                  <td>{u.email}</td>
                  <td>${formatMoney(u.balance)}</td>
                  <td>${formatMoney(u.earnings)}</td>
                  <td><span className={`badge badge-${u.role}`}>{u.role}</span></td>
                  <td><span className={`badge badge-${u.status}`}>{u.status}</span></td>
                  <td>{u.created_at ? new Date(u.created_at).toLocaleString() : "—"}</td>
                  <td className="actions-cell" onClick={(e) => e.stopPropagation()}>
                    {u.status === "BANNED" ? (
                      <button
                        type="button"
                        className="btn-sm btn-activate"
                        disabled={actioning === u.id}
                        onClick={() => handleManage(u.id, "ACTIVE")}
                      >
                        Activate
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn-sm btn-add-budget"
                          disabled={actioning === u.id}
                          onClick={() => openAddBudget(u)}
                          title="Add money to this user's account"
                        >
                          Add budget
                        </button>
                        <button
                          type="button"
                          className="btn-sm btn-reset"
                          disabled={actioning === u.id || u.role === "ADMIN"}
                          onClick={() => handleManage(u.id, "RESET")}
                          title="Reset balance & portfolio"
                        >
                          Reset
                        </button>
                        <button
                          type="button"
                          className="btn-sm btn-ban"
                          disabled={actioning === u.id || u.role === "ADMIN"}
                          onClick={() => handleManage(u.id, "BAN")}
                        >
                          Ban
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {addBudgetUser && (
        <div className="add-budget-overlay" onClick={closeAddBudget} aria-hidden="true">
          <div className="add-budget-widget" onClick={(e) => e.stopPropagation()}>
            <div className="add-budget-header">
              <h3>Add budget</h3>
              <button type="button" className="add-budget-close" onClick={closeAddBudget} aria-label="Close">
                ×
              </button>
            </div>
            <p className="add-budget-user">
              User: <strong>{addBudgetUser.email}</strong> (ID: {addBudgetUser.id}) · Current balance: ${formatMoney(addBudgetUser.balance)}
            </p>
            <form onSubmit={handleAddBudget} className="add-budget-form">
              {addBudgetError && <div className="add-budget-error">{addBudgetError}</div>}
              <label>
                <span>Amount (USD)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="e.g. 100"
                  value={addBudgetAmount}
                  onChange={(e) => setAddBudgetAmount(e.target.value)}
                  autoFocus
                />
              </label>
              <div className="add-budget-actions">
                <button type="button" className="btn-cancel" onClick={closeAddBudget}>
                  Cancel
                </button>
                <button type="submit" className="btn-submit" disabled={addBudgetSubmitting}>
                  {addBudgetSubmitting ? "Adding…" : "Add"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detailUser && (
        <div className="add-budget-overlay" onClick={() => setDetailUser(null)} aria-hidden="true">
          <div className="add-budget-widget user-detail-widget" onClick={(e) => e.stopPropagation()}>
            <div className="add-budget-header">
              <h3>User details</h3>
              <button type="button" className="add-budget-close" onClick={() => setDetailUser(null)} aria-label="Close">×</button>
            </div>
            <dl className="user-detail-dl">
              <dt>ID</dt><dd>{detailUser.id}</dd>
              <dt>Email</dt><dd>{detailUser.email}</dd>
              <dt>Balance</dt><dd>${formatMoney(detailUser.balance)}</dd>
              <dt>Earnings</dt><dd>${formatMoney(detailUser.earnings)}</dd>
              <dt>Role</dt><dd><span className={`badge badge-${detailUser.role}`}>{detailUser.role}</span></dd>
              <dt>Status</dt><dd><span className={`badge badge-${detailUser.status}`}>{detailUser.status}</span></dd>
              <dt>Joined</dt><dd>{detailUser.created_at ? new Date(detailUser.created_at).toLocaleString() : "—"}</dd>
            </dl>
            <p className="user-detail-hint">View transactions for this user in <strong>Transactions</strong> (filter by User ID: {detailUser.id}).</p>
            <div className="add-budget-actions">
              <button type="button" className="btn-cancel" onClick={() => setDetailUser(null)}>Close</button>
              <button type="button" className="btn-submit" onClick={() => { openAddBudget(detailUser); setDetailUser(null); }}>Add budget</button>
            </div>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="table-pagination">
          <button
            type="button"
            disabled={pagination.page <= 1 || loading}
            onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
          >
            Previous
          </button>
          <span>
            Page {pagination.page} of {totalPages} ({pagination.total} total)
          </span>
          <button
            type="button"
            disabled={pagination.page >= totalPages || loading}
            onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
