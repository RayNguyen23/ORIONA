import React, { useState, useEffect } from "react";
import { getAssets, admin } from "../api";
import AssetViewerIframe from "../components/AssetViewerIframe";
import TradingViewChart from "../components/TradingViewChart";
import "./Assets.css";

const API_BASE = process.env.REACT_APP_API_URL || "http://localhost:3001";

function is3DAsset(a) {
  const url = (a.image_url || a.obj_url || "").toLowerCase();
  return url.endsWith(".obj") || url.endsWith(".glb") || url.endsWith(".gltf");
}

function viewerUrl(a) {
  if (!a.id) return null;
  const format = (a.image_url || a.obj_url || "").toLowerCase();
  const fmt = format.endsWith(".glb") || format.endsWith(".gltf") ? "glb" : "obj";
  return `${API_BASE}/viewer/${encodeURIComponent(a.id)}?format=${fmt}`;
}

function formatMoney(n) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(n) || 0);
}

/** Fragment/asset price with 4 decimals (e.g. 0.5876, 0.5789) */
function formatPrice(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "0.0000";
  return v.toFixed(4);
}

export default function Assets() {
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addError, setAddError] = useState(null);
  const [botTarget, setBotTarget] = useState({ assetId: "", targetPrice: "", durationMinutes: "60" });
  const [botSubmitting, setBotSubmitting] = useState(false);
  const [botError, setBotError] = useState(null);
  const [deleteAllSubmitting, setDeleteAllSubmitting] = useState(false);
  const [deleteAllError, setDeleteAllError] = useState(null);
  const [botsStatus, setBotsStatus] = useState([]);
  const [priceMovementAsset, setPriceMovementAsset] = useState(null);
  const [priceMovementData, setPriceMovementData] = useState(null);
  const [priceMovementLoading, setPriceMovementLoading] = useState(false);
  const [showPriceMatrix, setShowPriceMatrix] = useState(false);
  const [priceMatrixAssetId, setPriceMatrixAssetId] = useState("");
  const [priceMatrixJson, setPriceMatrixJson] = useState("");
  const [priceMatrixSubmitting, setPriceMatrixSubmitting] = useState(false);
  const [priceMatrixError, setPriceMatrixError] = useState(null);
  const [sortBy, setSortBy] = useState("name");
  const [sortDir, setSortDir] = useState("asc");

  const loadAssets = () => {
    setLoading(true);
    setError(null);
    getAssets()
      .then((data) => setAssets(Array.isArray(data) ? data : []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  const loadBotsStatus = () => {
    admin.botsStatus().then((data) => setBotsStatus(data.bots || [])).catch(() => setBotsStatus([]));
  };

  useEffect(() => {
    loadAssets();
  }, []);

  useEffect(() => {
    loadBotsStatus();
    const t = setInterval(loadBotsStatus, 15000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!priceMovementAsset) {
      setPriceMovementData(null);
      return;
    }
    setPriceMovementLoading(true);
    setPriceMovementData(null);
    admin
      .getAssetDetails(priceMovementAsset.id)
      .then((res) => {
        const hist = (res && res.price_history) || [];
        setPriceMovementData(
          hist.map((h) => ({
            price: Number(h.price) || 0,
            timestamp: h.timestamp != null ? h.timestamp : h.created_at,
          }))
        );
      })
      .catch(() => setPriceMovementData([]))
      .finally(() => setPriceMovementLoading(false));
  }, [priceMovementAsset]);

  const handleAddAsset = async (e) => {
    e.preventDefault();
    setAddError(null);
    setAddSubmitting(true);
    const form = e.target;
    const formData = new FormData();
    formData.append("name", form.name.value.trim());
    formData.append("description", form.description?.value?.trim() || "No description");
    formData.append("total_value", form.total_value.value);
    formData.append("apy", form.apy.value);
    formData.append("total_fragments", form.total_fragments?.value || "1000");
    const file = form.objFile?.files?.[0];
    if (file) formData.append("objFile", file);
    try {
      await admin.addAsset(formData);
      setShowAdd(false);
      form.reset();
      loadAssets();
    } catch (err) {
      setAddError(err.message || "Failed to add asset");
    } finally {
      setAddSubmitting(false);
    }
  };

  const handleSetBotTarget = async (e) => {
    e.preventDefault();
    setBotError(null);
    setBotSubmitting(true);
    try {
      await admin.setBotTarget(
        Number(botTarget.assetId),
        Number(botTarget.targetPrice),
        Number(botTarget.durationMinutes) || 60,
      );
      setBotTarget({ assetId: "", targetPrice: "", durationMinutes: "60" });
      loadBotsStatus();
    } catch (err) {
      setBotError(err.message || "Failed to set bot target");
    } finally {
      setBotSubmitting(false);
    }
  };

  const handleSetPriceMatrix = async (e) => {
    e.preventDefault();
    setPriceMatrixError(null);
    setPriceMatrixSubmitting(true);
    try {
      const assetId = priceMatrixAssetId.trim();
      if (!assetId) {
        setPriceMatrixError("Please select an asset");
        return;
      }
      let matrix;
      try {
        matrix = JSON.parse(priceMatrixJson.trim());
      } catch (err) {
        setPriceMatrixError("Invalid JSON: " + (err.message || "parse error"));
        return;
      }
      if (!Array.isArray(matrix) || matrix.length === 0) {
        setPriceMatrixError('JSON must be a non-empty array, e.g. [{ "id": 0, "target_price": 0.5, "duration_minutes": 12 }, ...]');
        return;
      }
      const normalized = matrix.map((row) => ({
        id: Number(row.id) ?? 0,
        target_price: parseFloat(row.target_price ?? row.targetPrice ?? row["target price"]),
        duration_minutes: Math.max(1, Number(row.duration_minutes ?? row.durationMinutes) || 1),
      })).filter((r) => Number.isFinite(r.target_price));
      if (normalized.length === 0) {
        setPriceMatrixError('Each item must have numeric id, target_price, and duration_minutes');
        return;
      }
      await admin.setPriceMatrix(Number(assetId), normalized);
      setShowPriceMatrix(false);
      setPriceMatrixAssetId("");
      setPriceMatrixJson("");
      loadBotsStatus();
    } catch (err) {
      setPriceMatrixError(err.message || "Failed to set price matrix");
    } finally {
      setPriceMatrixSubmitting(false);
    }
  };

  const handleDeleteAllAssets = async () => {
    if (!window.confirm("Delete ALL assets? Portfolios, price history, and related data will be removed. This cannot be undone.")) return;
    setDeleteAllError(null);
    setDeleteAllSubmitting(true);
    try {
      const data = await admin.deleteAllAssets();
      const count = data?.deletedCount ?? 0;
      loadAssets();
      window.alert(count ? `Deleted ${count} asset(s).` : "No assets to delete.");
    } catch (err) {
      setDeleteAllError(err.message || "Failed to delete assets");
    } finally {
      setDeleteAllSubmitting(false);
    }
  };

  return (
    <div className="assets-page">
      <h1 className="page-title">Assets</h1>
      <p className="page-desc">Listed 3D assets and Ghost Protocol (bot) targets</p>
      <div className="assets-toolbar">
        <button type="button" className="btn-primary" onClick={() => setShowAdd(!showAdd)}>
          {showAdd ? "Cancel" : "Add new asset"}
        </button>
        <button
          type="button"
          className="btn-primary"
          onClick={() => setShowPriceMatrix(!showPriceMatrix)}
        >
          {showPriceMatrix ? "Cancel" : "Add price matrix"}
        </button>
        <button type="button" className="btn-secondary" onClick={loadAssets} disabled={loading}>
          Refresh
        </button>
        <button
          type="button"
          className="btn-danger"
          onClick={handleDeleteAllAssets}
          disabled={deleteAllSubmitting || loading}
        >
          {deleteAllSubmitting ? "Deleting…" : "Delete all assets"}
        </button>
      </div>
      {deleteAllError && <div className="table-error">{deleteAllError}</div>}

      {showAdd && (
        <form onSubmit={handleAddAsset} className="assets-form add-form">
          <h3>List new asset</h3>
          {addError && <div className="form-error">{addError}</div>}
          <label>
            <span>Name *</span>
            <input name="name" type="text" required placeholder="e.g. Luxury Villa 3D" />
          </label>
          <label>
            <span>Description</span>
            <input name="description" type="text" placeholder="Short description" />
          </label>
          <label>
            <span>Total value *</span>
            <input name="total_value" type="number" step="0.01" required placeholder="100000" />
          </label>
          <label>
            <span>APY (%) *</span>
            <input name="apy" type="number" step="0.01" required placeholder="12.5" />
          </label>
          <label>
            <span>Total fragments</span>
            <input name="total_fragments" type="number" defaultValue="1000" placeholder="1000" />
          </label>
          <label>
            <span>3D model (.glb or .obj)</span>
            <input name="objFile" type="file" accept=".glb,.gltf,.obj" />
          </label>
          <div className="form-actions">
            <button type="submit" disabled={addSubmitting}>
              {addSubmitting ? "Adding…" : "List asset"}
            </button>
          </div>
        </form>
      )}

      {showPriceMatrix && (
        <div className="price-matrix-widget">
          <h3>Add price matrix</h3>
          <p className="price-matrix-desc">
            Drive market price through a sequence of segments. Each item has <code>id</code>, <code>target_price</code>, and <code>duration_minutes</code>. Select asset and paste JSON.
          </p>
          <form onSubmit={handleSetPriceMatrix} className="assets-form price-matrix-form">
            {priceMatrixError && <div className="form-error">{priceMatrixError}</div>}
            <label>
              <span>Asset</span>
              <select
                value={priceMatrixAssetId}
                onChange={(e) => setPriceMatrixAssetId(e.target.value)}
                required
              >
                <option value="">— Select asset —</option>
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    #{a.id} {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Price matrix JSON</span>
              <textarea
                value={priceMatrixJson}
                onChange={(e) => setPriceMatrixJson(e.target.value)}
                placeholder={[
                  '[',
                  '  { "id": 0, "target_price": 0.5082, "duration_minutes": 12 },',
                  '  { "id": 1, "target_price": 0.5341, "duration_minutes": 15 },',
                  '  ...',
                  ']',
                ].join('\n')}
                rows={8}
                className="price-matrix-json"
                spellCheck={false}
              />
            </label>
            <div className="form-actions">
              <button type="submit" disabled={priceMatrixSubmitting}>
                {priceMatrixSubmitting ? "Setting…" : "Set price matrix"}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bot-target-section">
        <h3>Ghost Protocol — set bot target</h3>
        <form onSubmit={handleSetBotTarget} className="assets-form bot-form">
          {botError && <div className="form-error">{botError}</div>}
          <label>
            <span>Asset ID</span>
            <input
              type="number"
              value={botTarget.assetId}
              onChange={(e) => setBotTarget((p) => ({ ...p, assetId: e.target.value }))}
              placeholder="1"
              required
            />
          </label>
          <label>
            <span>Target price</span>
            <input
              type="number"
              step="0.0001"
              value={botTarget.targetPrice}
              onChange={(e) => setBotTarget((p) => ({ ...p, targetPrice: e.target.value }))}
              placeholder="0.8000"
              required
            />
          </label>
          <label>
            <span>Duration (minutes)</span>
            <input
              type="number"
              value={botTarget.durationMinutes}
              onChange={(e) => setBotTarget((p) => ({ ...p, durationMinutes: e.target.value }))}
              placeholder="60"
            />
          </label>
          <button type="submit" disabled={botSubmitting}>
            {botSubmitting ? "Setting…" : "Set target"}
          </button>
        </form>
      </div>

      {error && <div className="table-error">{error}</div>}
      <div className="assets-grid">
        {loading && assets.length === 0 ? (
          <div className="assets-loading">Loading assets…</div>
        ) : (
          [...assets]
            .sort((a, b) => {
              const key = sortBy;
              const va = key === "name" ? (a.name || "").toLowerCase() : Number(a[key]) || 0;
              const vb = key === "name" ? (b.name || "").toLowerCase() : Number(b[key]) || 0;
              if (key === "name") return sortDir === "asc" ? va.localeCompare(vb) : vb.localeCompare(va);
              return sortDir === "asc" ? va - vb : vb - va;
            })
            .map((a) => {
            const bot = botsStatus.find((b) => Number(b.assetId) === Number(a.id));
            return (
              <div key={a.id} className="asset-card">
                <div className="asset-name">{a.name}</div>
                {is3DAsset(a) ? (
                  <AssetViewerIframe
                    viewerUrl={viewerUrl(a)}
                    width={280}
                    height={200}
                    responsive
                    className="asset-card__viewer"
                  />
                ) : (
                  <div className="asset-card__no-model">No 3D model</div>
                )}
                {bot != null && (
                  <div className={`asset-bot-progress ${bot.completedAt ? "asset-bot-completed" : ""}`}>
                    {bot.completedAt ? (
                      <div className="asset-bot-mission-complete">
                        <span className="asset-bot-mission-title">Mission complete</span>
                        <span className="asset-bot-mission-detail">
                          Target ${formatPrice(bot.targetPrice)} at {bot.targetEndTime || bot.completedAt ? new Date(bot.targetEndTime || bot.completedAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "medium" }) : ""}
                        </span>
                      </div>
                    ) : (
                      <>
                        <div className="asset-bot-progress-label">
                          <span>Bot target</span>
                          <span>{bot.percentToTarget}%</span>
                        </div>
                        <div className="asset-bot-progress-track">
                          <div
                            className="asset-bot-progress-fill"
                            style={{ width: `${Math.min(100, bot.percentToTarget)}%` }}
                          />
                        </div>
                        <div className="asset-bot-progress-meta">
                          ${formatPrice(bot.currentPrice)} → ${formatPrice(bot.targetPrice)}
                        </div>
                      </>
                    )}
                  </div>
                )}
                <div className="asset-meta">
                  <span>ID: {a.id}</span>
                  <span>${formatMoney(a.fragment_price)}/fragment</span>
                  <span>{formatMoney(a.total_fragments || 0)} fragments</span>
                  <span>APY {formatMoney(a.base_yield_percent || a.current_yield_percent)}%</span>
                </div>
                <div className="asset-card-actions">
                  <button
                    type="button"
                    className="btn-price-movement"
                    onClick={() => setPriceMovementAsset({ id: a.id, name: a.name })}
                  >
                    Price movement
                  </button>
                  {(a.image_url || a.obj_url) && (
                    <a
                      href={viewerUrl(a)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="asset-open-model"
                    >
                      Open model
                    </a>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {priceMovementAsset && (
        <div className="price-movement-modal-overlay" onClick={() => setPriceMovementAsset(null)}>
          <div className="price-movement-modal" onClick={(e) => e.stopPropagation()}>
            <div className="price-movement-modal-header">
              <h3>Price movement — {priceMovementAsset.name}</h3>
              <button type="button" className="price-movement-modal-close" onClick={() => setPriceMovementAsset(null)} aria-label="Close">
                ×
              </button>
            </div>
            <div className="price-movement-modal-body">
              {priceMovementLoading ? (
                <div className="price-movement-loading">Loading price history…</div>
              ) : (
                <TradingViewChart
                  data={(priceMovementData || []).map((h) => ({
                    price: Number(h.price) || 0,
                    timestamp: h.timestamp != null ? h.timestamp : h.created_at,
                  }))}
                  currentPrice={
                    priceMovementAsset && Array.isArray(botsStatus)
                      ? (botsStatus.find((b) => Number(b.assetId) === Number(priceMovementAsset.id))?.currentPrice ?? null)
                      : (priceMovementData && priceMovementData.length > 0 ? priceMovementData[priceMovementData.length - 1].price : null)
                  }
                  height={320}
                  className="price-movement-modal-chart"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
