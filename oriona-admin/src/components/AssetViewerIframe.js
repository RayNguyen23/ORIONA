import React from "react";
import "./ObjViewer.css";

/**
 * Embeds the server's working 3D viewer (public/index.html) in an iframe.
 * Same code path as server - displays GLB/OBJ reliably.
 * When responsive=true, uses 100% width and aspect-ratio for small screens.
 */
export default function AssetViewerIframe({ viewerUrl, width = 280, height = 200, className = "", responsive = true }) {
  if (!viewerUrl) {
    return (
      <div className={`obj-viewer obj-viewer--error ${responsive ? "obj-viewer--responsive" : ""} ${className}`} style={responsive ? undefined : { width, height }}>
        <span>No model</span>
      </div>
    );
  }

  return (
    <div
      className={`obj-viewer ${responsive ? "obj-viewer--responsive" : ""} ${className}`}
      style={
        responsive
          ? { aspectRatio: width && height ? `${width}/${height}` : "4/3", maxWidth: width || 280, width: "100%" }
          : { width, height }
      }
    >
      <iframe
        src={viewerUrl}
        title="3D model"
        style={{
          width: "100%",
          height: "100%",
          border: "none",
          borderRadius: 8,
          display: "block",
          background: "#0d0d0d",
          position: responsive ? "absolute" : undefined,
          inset: responsive ? 0 : undefined,
        }}
        className="obj-viewer__iframe"
      />
    </div>
  );
}
