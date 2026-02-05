import React, { useRef, useEffect, useState } from "react";
import * as THREE from "three";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import "./ObjViewer.css";

/**
 * Displays a 3D model (GLB/GLTF or OBJ) from the preview API URL.
 * format: 'glb' | 'obj' - required so we fetch and parse correctly (preview URL has no extension).
 */
export default function ModelViewer({ modelUrl, format, width = 280, height = 200, className = "" }) {
  const containerRef = useRef(null);
  const [status, setStatus] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);

  const isGlb = format === "glb";

  useEffect(() => {
    if (!modelUrl) {
      setStatus("error");
      setErrorMessage("No model URL");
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

    const centerAndScale = (object) => {
      const box = new THREE.Box3().setFromObject(object);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const scale = 1.5 / maxDim;
      object.position.sub(center);
      object.scale.multiplyScalar(scale);
    };

    const init = async () => {
      const container = containerRef.current;
      if (!container) return;

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0d0d0d);

      camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
      camera.position.set(2, 2, 2);

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      container.appendChild(renderer.domElement);

      // Match server public/index.html: ambient + directional for GLB
      const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
      scene.add(ambientLight);
      const directionalLight = new THREE.DirectionalLight(0xffffff, 1.5);
      directionalLight.position.set(5, 10, 7.5);
      scene.add(directionalLight);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.05;
      controls.screenSpacePanning = true;

      try {
        if (isGlb) {
          // Same as server public/index.html: GLTFLoader.load(url) for GLB
          const loader = new GLTFLoader();
          await new Promise((resolve, reject) => {
            loader.load(
              modelUrl,
              (gltf) => {
                const model = gltf.scene;
                scene.add(model);
                centerAndScale(model);
                setStatus("ok");
                resolve();
              },
              undefined,
              (err) => reject(err instanceof Error ? err : new Error(err?.message || "Load failed"))
            );
          });
        } else {
          const res = await fetch(modelUrl);
          if (!res.ok) throw new Error(`Load failed: ${res.status} ${res.statusText}`);
          const text = await res.text();
          if (!text || !text.trim()) throw new Error("Empty model content");
          const loader = new OBJLoader();
          const group = loader.parse(text);
          if (!group) throw new Error("Parse returned nothing");
          scene.add(group);
          centerAndScale(group);
          setStatus("ok");
        }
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
  }, [modelUrl, format, width, height]);

  if (!modelUrl) {
    return (
      <div className={`obj-viewer obj-viewer--error ${className}`} style={{ width, height }}>
        <span>No model</span>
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
