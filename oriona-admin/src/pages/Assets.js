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
  const [deleteAllSubmitting, setDeleteAllSubmitting] = useState(false);
  const [deleteAllError, setDeleteAllError] = useState(null);
  const [priceMovementAsset, setPriceMovementAsset] = useState(null);
  const [priceMovementData, setPriceMovementData] = useState(null);
  const [priceMovementLoading, setPriceMovementLoading] = useState(false);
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

  useEffect(() => {
    loadAssets();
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
      <p className="page-desc">Listed 3D assets</p>
      <div className="assets-toolbar">
        <button type="button" className="btn-primary" onClick={() => setShowAdd(!showAdd)}>
          {showAdd ? "Cancel" : "Add new asset"}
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
            .map((a) => (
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
            ))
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
                    priceMovementData && priceMovementData.length > 0
                      ? priceMovementData[priceMovementData.length - 1].price
                      : null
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
