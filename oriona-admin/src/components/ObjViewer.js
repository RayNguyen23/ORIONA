import React, { useRef, useEffect, useState } from "react";
import * as THREE from "three";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import "./ObjViewer.css";

/**
 * Displays a 3D OBJ model from the preview API URL.
 * Use so admins can verify uploaded OBJ files work.
 */
export default function ObjViewer({ previewUrl, width = 280, height = 200, className = "" }) {
  const containerRef = useRef(null);
  const [status, setStatus] = useState("loading"); // loading | ok | error
  const [errorMessage, setErrorMessage] = useState(null);

  useEffect(() => {
    if (!previewUrl) {
      setStatus("error");
      setErrorMessage("No preview URL");
      return;
    }

    let renderer = null;
    let controls = null;
    let scene = null;
    let camera = null;
    let animationId = null;

    const cleanup = () => {
      if (animationId != null) cancelAnimationFrame(animationId);
      controls?.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
      if (containerRef.current && renderer?.domElement) {
        try {
          containerRef.current.removeChild(renderer.domElement);
        } catch (_) {}
      }
    };

    const init = async () => {
      const container = containerRef.current;
      if (!container) return;

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x1a1a2e);

      camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000);
      camera.position.set(2, 2, 2);

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      container.appendChild(renderer.domElement);

      // Lights
      const ambient = new THREE.AmbientLight(0x404040, 1.2);
      scene.add(ambient);
      const dir = new THREE.DirectionalLight(0xffffff, 0.8);
      dir.position.set(2, 3, 2);
      scene.add(dir);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.05;
      controls.screenSpacePanning = true;

      try {
        const res = await fetch(previewUrl);
        if (!res.ok) throw new Error(`Failed to load OBJ: ${res.status}`);
        const text = await res.text();
        if (!text || !text.trim()) throw new Error("Empty OBJ content");

        const loader = new OBJLoader();
        const group = loader.parse(text);
        if (!group) throw new Error("Parse returned nothing");

        scene.add(group);

        // Center and scale to fit
        const box = new THREE.Box3().setFromObject(group);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const scale = 1.5 / maxDim;
        group.position.sub(center);
        group.scale.multiplyScalar(scale);

        setStatus("ok");
      } catch (err) {
        setStatus("error");
        setErrorMessage(err.message || "Failed to load model");
      }

      const animate = () => {
        animationId = requestAnimationFrame(animate);
        controls?.update();
        renderer?.render(scene, camera);
      };
      animationId = requestAnimationFrame(animate);
    };

    init();
    return cleanup;
  }, [previewUrl, width, height]);

  if (!previewUrl) {
    return (
      <div className={`obj-viewer obj-viewer--error ${className}`} style={{ width, height }}>
        <span>No OBJ</span>
      </div>
    );
  }

  return (
    <div className={`obj-viewer ${className}`} style={{ width, height }}>
      <div ref={containerRef} className="obj-viewer__canvas-wrap" style={{ width, height }} />
      {status === "loading" && (
        <div className="obj-viewer__overlay">
          <span>Loading 3D…</span>
        </div>
      )}
      {status === "error" && (
        <div className="obj-viewer__overlay obj-viewer__overlay--error">
          <span>{errorMessage || "Load failed"}</span>
        </div>
      )}
    </div>
  );
}
