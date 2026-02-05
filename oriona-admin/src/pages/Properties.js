import React, { useState, useEffect } from "react";
import { getAssets, admin } from "../api";
import AssetViewerIframe from "../components/AssetViewerIframe";
import "./Assets.css";

const API_BASE = process.env.REACT_APP_API_URL || "http://localhost:3001";

function is3DAsset(p) {
  const url = (p.image_url || p.obj_url || "").toLowerCase();
  return url.endsWith(".obj") || url.endsWith(".glb") || url.endsWith(".gltf");
}

function viewerUrl(p) {
  if (!p.id) return null;
  const format = (p.image_url || p.obj_url || "").toLowerCase();
  const fmt = format.endsWith(".glb") || format.endsWith(".gltf") ? "glb" : "obj";
  return `${API_BASE}/viewer/${encodeURIComponent(p.id)}?format=${fmt}`;
}

function formatMoney(n) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(n) || 0);
}

export default function Properties() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showUpload, setShowUpload] = useState(false);
  const [uploadSubmitting, setUploadSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [largeFileWarning, setLargeFileWarning] = useState(null);
  const LARGE_OBJ_MB = 5;

  const loadProducts = () => {
    setLoading(true);
    setError(null);
    getAssets()
      .then((data) => setProducts(Array.isArray(data) ? data : []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const handleUploadProduct = async (e) => {
    e.preventDefault();
    setUploadError(null);
    setUploadSubmitting(true);
    const form = e.target;
    const formData = new FormData();
    formData.append("name", form.name.value.trim());
    formData.append("description", form.description?.value?.trim() || "No description");
    formData.append("total_value", form.price.value);
    formData.append("apy", form.apy.value);
    formData.append("total_fragments", form.fragments?.value || "1000");
    const file = form.objFile?.files?.[0];
    if (file) {
      formData.append("objFile", file);
      setLargeFileWarning(null);
    }
    try {
      await admin.addAsset(formData);
      setShowUpload(false);
      form.reset();
      loadProducts();
    } catch (err) {
      setUploadError(err.message || "Failed to upload product");
    } finally {
      setUploadSubmitting(false);
    }
  };

  return (
    <div className="assets-page">
      <h1 className="page-title">Properties</h1>
      <p className="page-desc">
        Upload products (3D model .glb or .obj, price, fragments, name, description). They appear on the mobile app marketplace.
      </p>
      <div className="assets-toolbar">
        <button type="button" className="btn-primary" onClick={() => setShowUpload(!showUpload)}>
          {showUpload ? "Cancel" : "Upload product"}
        </button>
        <button type="button" className="btn-secondary" onClick={loadProducts} disabled={loading}>
          Refresh
        </button>
      </div>

      {showUpload && (
        <form onSubmit={handleUploadProduct} className="assets-form add-form">
          <h3>Upload product</h3>
          {uploadError && <div className="form-error">{uploadError}</div>}
          <label>
            <span>Name *</span>
            <input name="name" type="text" required placeholder="e.g. Luxury Villa 3D" />
          </label>
          <label>
            <span>Description</span>
            <input name="description" type="text" placeholder="Short description" />
          </label>
          <label>
            <span>Price *</span>
            <input name="price" type="number" step="0.01" required placeholder="100000" />
          </label>
          <label>
            <span>APY (%) *</span>
            <input name="apy" type="number" step="0.01" required placeholder="12.5" />
          </label>
          <label>
            <span>Fragments</span>
            <input name="fragments" type="number" defaultValue="1000" placeholder="1000" />
          </label>
          <label>
            <span>3D model (.glb or .obj)</span>
            <input
              name="objFile"
              type="file"
              accept=".glb,.gltf,.obj"
              onChange={(e) => {
                const f = e.target?.files?.[0];
                if (!f) {
                  setLargeFileWarning(null);
                  return;
                }
                const isObj = (f.name || "").toLowerCase().endsWith(".obj");
                const mb = f.size / (1024 * 1024);
                if (isObj && mb > LARGE_OBJ_MB) {
                  setLargeFileWarning(
                    `Large OBJ (${mb.toFixed(1)} MB). Consider using .glb for smaller files, or the app will load a preview.`
                  );
                } else {
                  setLargeFileWarning(null);
                }
              }}
            />
            {largeFileWarning && <div className="form-warning">{largeFileWarning}</div>}
          </label>
          <div className="form-actions">
            <button type="submit" disabled={uploadSubmitting}>
              {uploadSubmitting ? "Uploading…" : "Upload product"}
            </button>
          </div>
        </form>
      )}

      {error && <div className="table-error">{error}</div>}
      <div className="assets-grid">
        {loading && products.length === 0 ? (
          <div className="assets-loading">Loading products…</div>
        ) : (
          products.map((p) => (
            <div key={p.id} className="asset-card">
              <div className="asset-name">{p.name}</div>
              {is3DAsset(p) ? (
                <AssetViewerIframe
                  viewerUrl={viewerUrl(p)}
                  width={280}
                  height={200}
                  className="asset-card__viewer"
                />
              ) : (
                <div className="asset-card__no-model">No 3D model</div>
              )}
              <div className="asset-meta">
                <span>ID: {p.id}</span>
                <span>${formatMoney(p.fragment_price)}/fragment</span>
                <span>{formatMoney(p.total_fragments || 0)} fragments</span>
                <span>APY {formatMoney(p.base_yield_percent ?? p.current_yield_percent)}%</span>
              </div>
              {(p.image_url || p.obj_url) && (
                <div className="asset-preview">
                  <a
                    href={viewerUrl(p)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open model
                  </a>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
