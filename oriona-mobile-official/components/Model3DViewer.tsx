import React, { useState, Suspense, useEffect } from 'react';
import { View, StyleSheet, ActivityIndicator, Text, TouchableOpacity, Modal, Dimensions } from 'react-native';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, ContactShadows } from '@react-three/drei';
import { assetImageUrl } from '@/lib/api';
import { Maximize2, X } from 'lucide-react-native';
import * as THREE from 'three';

interface Model3DViewerProps {
  objUrl: string;
  style?: any;
  showFullscreenButton?: boolean;
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Simple, fast OBJ Loader
class FastOBJLoader extends THREE.Loader {
  load(url: string, onLoad: (object: THREE.Group) => void, onProgress?: (progress: ProgressEvent) => void, onError?: (error: ErrorEvent) => void) {
    const scope = this;
    const loader = new THREE.FileLoader(scope.manager);
    loader.setPath(scope.path);
    loader.setRequestHeader(scope.requestHeader);
    loader.setWithCredentials(scope.withCredentials);
    
    loader.load(
      url,
      (data: string | ArrayBuffer) => {
        try {
          const text = typeof data === 'string' ? data : new TextDecoder().decode(data);
          const object = scope.parse(text);
          onLoad(object);
        } catch (e: unknown) {
          if (onError) onError(e as ErrorEvent);
          scope.manager.itemError(url);
        }
      },
      onProgress,
      onError ? (err: unknown) => onError(err as ErrorEvent) : undefined
    );
  }

  parse(text: string): THREE.Group {
    const lines = text.split(/\r?\n/);
    const vertices: number[] = [];
    const faces: number[] = [];
    let vCount = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line || line[0] === '#') continue;
      
      const parts = line.split(/\s+/);
      if (parts[0] === 'v' && parts.length >= 4) {
        const x = parseFloat(parts[1]);
        const y = parseFloat(parts[2]);
        const z = parseFloat(parts[3]);
        if (!isNaN(x) && !isNaN(y) && !isNaN(z)) {
          vertices.push(x, y, z);
          vCount++;
        }
      } else if (parts[0] === 'f' && parts.length >= 4) {
        const faceIndices: number[] = [];
        for (let j = 1; j < parts.length; j++) {
          const idx = parseInt(parts[j].split('/')[0]) - 1;
          if (!isNaN(idx) && idx >= 0 && idx < vCount) {
            faceIndices.push(idx);
          }
        }
        if (faceIndices.length >= 3) {
          for (let j = 1; j < faceIndices.length - 1; j++) {
            faces.push(faceIndices[0], faceIndices[j], faceIndices[j + 1]);
          }
        }
      }
    }

    if (vertices.length === 0) {
      throw new Error('No vertices found');
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    if (faces.length > 0) {
      geometry.setIndex(faces);
    }
    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      color: 0x6366f1,
      metalness: 0.3,
      roughness: 0.7,
    });

    const mesh = new THREE.Mesh(geometry, material);
    const group = new THREE.Group();
    group.add(mesh);

    // Center and scale
    const box = new THREE.Box3().setFromObject(group);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    const scale = maxDim > 0 ? 3 / maxDim : 1;
    group.scale.multiplyScalar(scale);
    group.position.sub(center.multiplyScalar(scale));

    return group;
  }
}

function OBJModel({ url }: { url: string }) {
  const [obj, setObj] = useState<THREE.Group | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const loader = new FastOBJLoader();
    loader.load(
      url,
      (object) => {
        setObj(object);
      },
      undefined,
      (err: any) => {
        setError(err instanceof Error ? err : new Error(err?.message || 'Failed to load model'));
      }
    );
  }, [url]);

  if (error) {
    return (
      <mesh>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="red" />
      </mesh>
    );
  }

  if (!obj) return null;

  return <primitive object={obj} />;
}

function Scene({ objUrl }: { objUrl: string }) {
  return (
    <>
      <PerspectiveCamera makeDefault position={[0, 0, 5]} fov={75} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 5, 5]} intensity={0.8} />
      <directionalLight position={[-5, -5, -5]} intensity={0.3} />
      <Suspense fallback={null}>
        <OBJModel url={objUrl} />
      </Suspense>
      <OrbitControls
        enablePan={false}
        enableZoom={true}
        enableRotate={true}
        minDistance={2}
        maxDistance={10}
        autoRotate
        autoRotateSpeed={0.5}
      />
      <ContactShadows opacity={0.4} scale={10} blur={2} far={4.5} />
    </>
  );
}

export default function Model3DViewer({ objUrl, style, showFullscreenButton = true }: Model3DViewerProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const fullUrl = assetImageUrl(objUrl);

  const onLayout = (event: any) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setDimensions({ width, height });
    }
  };

  const CanvasContent = ({ width, height }: { width: number; height: number }) => {
    if (width === 0 || height === 0) return null;
    
    return (
      <Canvas
        style={{ width, height }}
        gl={{ 
          antialias: true, 
          alpha: false,
          powerPreference: 'high-performance',
        }}
        dpr={[1, 2]}
        onCreated={({ gl }) => {
          gl.setClearColor('#1a1a2e', 1);
        }}
      >
        <Scene objUrl={fullUrl} />
      </Canvas>
    );
  };

  return (
    <>
      <View style={[styles.container, style]} onLayout={onLayout}>
        {dimensions.width > 0 && dimensions.height > 0 ? (
          <Suspense
            fallback={
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#6366f1" />
                <Text style={styles.loadingText}>Loading 3D model...</Text>
              </View>
            }
          >
            <CanvasContent width={dimensions.width} height={dimensions.height} />
          </Suspense>
        ) : (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#6366f1" />
            <Text style={styles.loadingText}>Initializing...</Text>
          </View>
        )}
        {showFullscreenButton && (
          <TouchableOpacity
            style={styles.fullscreenButton}
            onPress={() => setIsFullscreen(true)}
            activeOpacity={0.8}
          >
            <Maximize2 size={20} color="#FFFFFF" />
          </TouchableOpacity>
        )}
      </View>

      <Modal
        visible={isFullscreen}
        animationType="fade"
        transparent={false}
        onRequestClose={() => setIsFullscreen(false)}
      >
        <View style={styles.fullscreenContainer}>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={() => setIsFullscreen(false)}
            activeOpacity={0.8}
          >
            <X size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Suspense
            fallback={
              <View style={styles.fullscreenLoadingContainer}>
                <ActivityIndicator size="large" color="#6366f1" />
                <Text style={styles.fullscreenLoadingText}>Loading 3D model...</Text>
              </View>
            }
          >
            <Canvas
              style={{ width: SCREEN_WIDTH, height: SCREEN_HEIGHT }}
              gl={{ 
                antialias: true, 
                alpha: false,
                powerPreference: 'high-performance',
              }}
              dpr={[1, 2]}
              onCreated={({ gl }) => {
                gl.setClearColor('#000000', 1);
              }}
            >
              <Scene objUrl={fullUrl} />
            </Canvas>
          </Suspense>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
  },
  loadingContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1a1a2e',
    zIndex: 1,
  },
  loadingText: {
    marginTop: 12,
    color: '#fff',
    fontSize: 14,
  },
  fullscreenButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 8,
    padding: 8,
    zIndex: 10,
  },
  fullscreenContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  fullscreenLoadingContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000000',
  },
  fullscreenLoadingText: {
    marginTop: 12,
    color: '#fff',
    fontSize: 14,
  },
  closeButton: {
    position: 'absolute',
    top: 50,
    right: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 8,
    padding: 10,
    zIndex: 10,
  },
});
