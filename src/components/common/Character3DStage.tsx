import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ExpressiveMascot, MASCOT_ASSETS } from './ExpressiveMascot';
import type {
  CharacterMoodState,
  ExpressiveMascotId,
} from '../../utils/sectionCharacters';

const MOOD_COLORS: Record<CharacterMoodState, number> = {
  IDLE: 0x0e7c5b,
  LISTENING: 0x38bdf8,
  THINKING: 0xf59e0b,
  SPEAKING: 0xd4a843,
  HAPPY: 0x34d399,
};

type CachedWebGlKind = 'hardware' | 'software' | 'none';
let cachedWebGlKind: CachedWebGlKind | null = null;
const cutoutCanvasCache = new Map<string, HTMLCanvasElement>();

function getWebGlKind(): CachedWebGlKind {
  if (cachedWebGlKind !== null) return cachedWebGlKind;
  if (typeof document === 'undefined') {
    cachedWebGlKind = 'none';
    return cachedWebGlKind;
  }
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) {
      cachedWebGlKind = 'none';
      return cachedWebGlKind;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedWebGlKind = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu)
      ? 'software'
      : 'hardware';
    return cachedWebGlKind;
  } catch {
    cachedWebGlKind = 'none';
    return cachedWebGlKind;
  }
}

function shouldUseCssFallback(stageSize: number): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return true;
  }
  if (document.documentElement.classList.contains('kanz-lite-mode')) {
    return true;
  }
  if (
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return true;
  }
  // On mobile / coarse-pointer viewports or low-memory devices, avoid allocating a WebGL2
  // context + PMREM shaders for floating badges to prevent Android Chrome renderer/GPU crashes.
  const isMobileViewport =
    Boolean(window.matchMedia?.('(max-width: 767px)').matches) ||
    Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const deviceMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const isLowMemory = typeof deviceMem === 'number' && deviceMem <= 4;
  if (isMobileViewport || isLowMemory) {
    return true;
  }
  const glKind = getWebGlKind();
  if (glKind === 'none') return true;
  if (glKind === 'software' && stageSize <= 140) return true;
  return false;
}

/**
 * Flood-fills only outer edge-connected near-white pixels to transparent alpha
 * so white clothing (doctor coat, traditional tunic) stays fully opaque.
 */
function buildCutoutCanvas(cacheKey: string, img: HTMLImageElement): HTMLCanvasElement {
  const existing = cutoutCanvasCache.get(cacheKey);
  if (existing) return existing;

  const maxDim = 224;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round((img.naturalWidth || 224) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || 224) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.drawImage(img, 0, 0, w, h);
  try {
    const imageData = ctx.getImageData(0, 0, w, h);
    const data = imageData.data;
    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;

    const isOuterWhite = (idx: number): boolean => {
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const a = data[p + 3];
      if (a < 20) return true;
      const minC = Math.min(r, g, b);
      const maxC = Math.max(r, g, b);
      return minC >= 224 && maxC - minC <= 24;
    };

    const pushIfWhite = (x: number, y: number) => {
      const idx = y * w + x;
      if (visited[idx]) return;
      if (isOuterWhite(idx)) {
        visited[idx] = 1;
        queue[tail++] = idx;
      }
    };

    for (let x = 0; x < w; x++) {
      pushIfWhite(x, 0);
      pushIfWhite(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      pushIfWhite(0, y);
      pushIfWhite(w - 1, y);
    }

    while (head < tail) {
      const idx = queue[head++];
      data[idx * 4 + 3] = 0;
      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0) pushIfWhite(x - 1, y);
      if (x < w - 1) pushIfWhite(x + 1, y);
      if (y > 0) pushIfWhite(x, y - 1);
      if (y < h - 1) pushIfWhite(x, y + 1);
    }

    // Soften 1px fringe around removed border pixels
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (visited[idx]) continue;
        const p = idx * 4;
        const nearRemoved =
          visited[idx - 1] ||
          visited[idx + 1] ||
          visited[idx - w] ||
          visited[idx + w];
        if (nearRemoved) {
          const avg = (data[p] + data[p + 1] + data[p + 2]) / 3;
          if (avg > 210) {
            data[p + 3] = Math.round(data[p + 3] * 0.45);
          }
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);
  } catch {
    // Keep drawn canvas as-is if CORS blocks pixel reads
  }
  if (cutoutCanvasCache.size >= 16) {
    const firstKey = cutoutCanvasCache.keys().next().value;
    if (firstKey) cutoutCanvasCache.delete(firstKey);
  }
  cutoutCanvasCache.set(cacheKey, canvas);
  return canvas;
}

export interface Character3DStageProps {
  mascotId: ExpressiveMascotId;
  mood?: CharacterMoodState;
  accentHex?: string;
  ringHex?: string;
  size?: number;
  darkSurface?: boolean;
  interactive?: boolean;
  forceCssFallback?: boolean;
  circular?: boolean;
  alt?: string;
  className?: string;
  onClick?: () => void;
}

export const Character3DStage: React.FC<Character3DStageProps> = ({
  mascotId,
  mood = 'IDLE',
  accentHex = '#0E7C5B',
  ringHex = '#D4A843',
  size = 112,
  darkSurface = false,
  interactive = true,
  forceCssFallback = false,
  circular = false,
  alt,
  className = '',
  onClick,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const moodRef = useRef<CharacterMoodState>(mood);
  moodRef.current = mood;

  const [useFallback, setUseFallback] = useState<boolean>(
    () => forceCssFallback || shouldUseCssFallback(size)
  );
  const [cssTilt, setCssTilt] = useState({ rx: 0, ry: 0 });

  useEffect(() => {
    if (forceCssFallback || shouldUseCssFallback(size)) {
      setUseFallback(true);
      return;
    }
    setUseFallback(false);
    if (typeof window === 'undefined' || !containerRef.current) return;

    const host = containerRef.current;
    const isSoftwareGl = getWebGlKind() !== 'hardware';
    let renderer: THREE.WebGLRenderer;

    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: 'default',
      });
    } catch {
      setUseFallback(true);
      return;
    }

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setUseFallback(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(size, size);
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    let envTarget: THREE.WebGLRenderTarget | null = null;
    if (size >= 160 && !isSoftwareGl) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      roomEnv.dispose();
      pmrem.dispose();
    }

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 25);
    camera.position.set(0, 0.52, 4.35);
    camera.lookAt(0, 0.18, 0);

    // Balanced studio lighting
    scene.add(new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 1.25));
    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.45);
    keyLight.position.set(2.5, 4.2, 3.4);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(new THREE.Color(ringHex), 0.75);
    rimLight.position.set(-2.6, 2.0, -2.5);
    scene.add(rimLight);

    const accentColor = new THREE.Color(accentHex);
    const ringColor = new THREE.Color(ringHex);

    // Composite 3D game pedestal group
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const baseGeo = new THREE.CylinderGeometry(1.12, 1.24, 0.18, 28);
    const baseMat = new THREE.MeshStandardMaterial({
      color: darkSurface ? 0x1e293b : 0x121619,
      roughness: 0.62,
      metalness: 0.25,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.94;
    stageGroup.add(baseMesh);

    const collarGeo = new THREE.CylinderGeometry(0.98, 1.08, 0.12, 28);
    const collarMat = new THREE.MeshStandardMaterial({
      color: ringColor,
      roughness: 0.26,
      metalness: 0.85,
    });
    const collarMesh = new THREE.Mesh(collarGeo, collarMat);
    collarMesh.position.y = -0.81;
    stageGroup.add(collarMesh);

    const deckGeo = new THREE.CylinderGeometry(0.96, 0.96, 0.08, 28);
    const deckMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.42,
      metalness: 0.22,
    });
    const deckMesh = new THREE.Mesh(deckGeo, deckMat);
    deckMesh.position.y = -0.73;
    stageGroup.add(deckMesh);

    const haloGeo = new THREE.TorusGeometry(1.06, 0.032, 12, 36);
    const haloMat = new THREE.MeshStandardMaterial({
      color: MOOD_COLORS[moodRef.current],
      emissive: MOOD_COLORS[moodRef.current],
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.6,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.rotation.x = Math.PI / 2;
    haloMesh.position.y = -0.66;
    stageGroup.add(haloMesh);

    // Floating orbital mood orb + subtle halo satellite
    const orbPivot = new THREE.Group();
    orbPivot.position.y = 0.08;
    stageGroup.add(orbPivot);

    const orbGeo = new THREE.SphereGeometry(0.11, 16, 16);
    const orbMat = new THREE.MeshStandardMaterial({
      color: MOOD_COLORS[moodRef.current],
      emissive: MOOD_COLORS[moodRef.current],
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.35,
    });
    const orbMesh = new THREE.Mesh(orbGeo, orbMat);
    orbMesh.position.set(1.06, 0.56, 0.25);
    orbPivot.add(orbMesh);

    const orbRingGeo = new THREE.TorusGeometry(0.17, 0.016, 8, 20);
    const orbRingMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.3,
      metalness: 0.7,
    });
    const orbRing = new THREE.Mesh(orbRingGeo, orbRingMat);
    orbRing.rotation.x = Math.PI / 3;
    orbMesh.add(orbRing);

    // Ambient floating sparkle motes
    const particleCount = 12;
    const particlePos = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const a = (i / particleCount) * Math.PI * 2;
      const r = 1.0 + (i % 3) * 0.22;
      particlePos[i * 3] = Math.cos(a) * r;
      particlePos[i * 3 + 1] = -0.45 + ((i * 37) % 100) / 72;
      particlePos[i * 3 + 2] = Math.sin(a) * r * 0.75;
    }
    const particlesGeo = new THREE.BufferGeometry();
    particlesGeo.setAttribute('position', new THREE.BufferAttribute(particlePos, 3));
    const particlesMat = new THREE.PointsMaterial({
      color: ringColor,
      size: 0.065,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const particles = new THREE.Points(particlesGeo, particlesMat);
    stageGroup.add(particles);

    // Character textured billboard resting flush on top of pedestal
    const charPlaneGeo = new THREE.PlaneGeometry(1.78, 1.78);
    const charPlaneMat = new THREE.MeshBasicMaterial({
      transparent: true,
      alphaTest: 0.04,
      side: THREE.DoubleSide,
      opacity: 0,
    });
    const charMesh = new THREE.Mesh(charPlaneGeo, charPlaneMat);
    charMesh.position.set(0, 0.2, 0.05);
    stageGroup.add(charMesh);

    const shadowGeo = new THREE.CircleGeometry(0.68, 24);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x062c20,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = -0.685;
    stageGroup.add(shadowMesh);

    let charTexture: THREE.CanvasTexture | THREE.Texture | null = null;
    let disposed = false;

    const meta = MASCOT_ASSETS[mascotId];
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (disposed) return;
      const source = meta.blendMultiply ? buildCutoutCanvas(mascotId, img) : img;
      const tex =
        source instanceof HTMLCanvasElement
          ? new THREE.CanvasTexture(source)
          : new THREE.Texture(source);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      charTexture = tex;
      charPlaneMat.map = tex;
      charPlaneMat.opacity = 1;
      charPlaneMat.needsUpdate = true;

      // Preserve aspect ratio
      const natW = img.naturalWidth || 1;
      const natH = img.naturalHeight || 1;
      if (natW > natH) {
        charMesh.scale.set(1.04, Math.max(0.75, natH / natW) * 1.04, 1);
      } else {
        charMesh.scale.set(Math.max(0.75, natW / natH) * 1.04, 1.04, 1);
      }
    };
    img.src = meta.src;

    let visible = true;
    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              visible = entries.some((entry) => entry.isIntersecting);
            },
            { threshold: 0.05 }
          )
        : null;
    observer?.observe(host);

    const startMs = performance.now();
    let prevMs = startMs;
    const targetColor = new THREE.Color(MOOD_COLORS[moodRef.current]);
    let frameId = 0;

    const scheduleNextFrame = () => {
      if (disposed) return;
      if (document.hidden) return;
      if (isSoftwareGl) {
        frameId = window.setTimeout(animate, 120);
      } else {
        frameId = requestAnimationFrame(animate);
      }
    };

    function animate() {
      if (disposed) return;
      if (document.hidden) return;

      const nowMs = performance.now();
      const dt = Math.min((nowMs - prevMs) / 1000, 0.05);
      prevMs = nowMs;
      const elapsed = (nowMs - startMs) / 1000;
      const m = moodRef.current;

      if (visible) {
        targetColor.setHex(MOOD_COLORS[m]);
        haloMat.color.lerp(targetColor, Math.min(1, dt * 6));
        haloMat.emissive.lerp(targetColor, Math.min(1, dt * 6));
        orbMat.color.lerp(targetColor, Math.min(1, dt * 6));
        orbMat.emissive.lerp(targetColor, Math.min(1, dt * 6));

        // Mood-driven glow intensity (SPEAKING/HAPPY brighter, THINKING pulsed)
        const glowTarget =
          m === 'SPEAKING'
            ? 1.35
            : m === 'HAPPY'
              ? 1.2
              : m === 'THINKING'
                ? 0.75 + Math.sin(elapsed * 4.5) * 0.35
                : m === 'LISTENING'
                  ? 0.95
                  : 0.7;
        if ('emissiveIntensity' in haloMat) {
          haloMat.emissiveIntensity +=
            (glowTarget - (haloMat.emissiveIntensity || 0)) * Math.min(1, dt * 5);
        }
        orbMat.emissiveIntensity +=
          (glowTarget * 0.85 - (orbMat.emissiveIntensity || 0)) * Math.min(1, dt * 5);

        const speedMul =
          m === 'SPEAKING'
            ? 2.75
            : m === 'THINKING'
            ? 2.2
            : m === 'LISTENING'
            ? 1.75
            : m === 'HAPPY'
            ? 2.5
            : 1.05;

        const targetRotY = pointerRef.current.x * 0.42 + Math.sin(elapsed * 0.9) * 0.14;
        const targetRotX = pointerRef.current.y * 0.16;
        stageGroup.rotation.y += (targetRotY - stageGroup.rotation.y) * Math.min(1, dt * 6);
        stageGroup.rotation.x += (targetRotX - stageGroup.rotation.x) * Math.min(1, dt * 6);

        const bounceAmp = m === 'SPEAKING' ? 0.082 : m === 'HAPPY' ? 0.1 : 0.042;
        const bob = Math.sin(elapsed * 2.6 * speedMul) * bounceAmp;
        charMesh.position.y = 0.2 + bob;
        // Soft vertical emphasis while speaking (preserves texture aspect)
        if (!charMesh.userData._baseScaleY) {
          charMesh.userData._baseScaleX = charMesh.scale.x;
          charMesh.userData._baseScaleY = charMesh.scale.y;
        }
        const speakPulse =
          m === 'SPEAKING' ? 1 + Math.sin(elapsed * 8.5) * 0.02 : 1;
        charMesh.scale.x = charMesh.userData._baseScaleX * speakPulse;
        charMesh.scale.y = charMesh.userData._baseScaleY * speakPulse;
        charMesh.rotation.z =
          m === 'LISTENING'
            ? Math.sin(elapsed * 3.0) * 0.055
            : Math.sin(elapsed * 1.4) * 0.025;
        shadowMesh.scale.setScalar(1 - bob * 1.15);

        haloMesh.position.y = -0.66 + Math.sin(elapsed * 2.0 * speedMul) * 0.02;
        // Halo breathe
        const haloPulse = 1 + Math.sin(elapsed * (m === 'SPEAKING' ? 5.5 : 2.2)) * (m === 'SPEAKING' ? 0.06 : 0.025);
        haloMesh.scale.setScalar(haloPulse);
        orbPivot.rotation.y += dt * 1.15 * speedMul;
        orbMesh.position.y = 0.52 + Math.sin(elapsed * 3.2) * 0.08;
        orbRing.rotation.z += dt * 2.4 * speedMul;
        particles.rotation.y -= dt * 0.35 * speedMul;
        particlesMat.opacity = 0.55 + Math.sin(elapsed * 1.8) * 0.18;

        renderer.render(scene, camera);
      }

      scheduleNextFrame();
    }

    const handleVisibility = () => {
      if (!document.hidden && !disposed) {
        prevMs = performance.now();
        if (isSoftwareGl) {
          window.clearTimeout(frameId);
        } else {
          cancelAnimationFrame(frameId);
        }
        animate();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    animate();

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      observer?.disconnect();
      if (isSoftwareGl) {
        window.clearTimeout(frameId);
      } else {
        cancelAnimationFrame(frameId);
      }
      charTexture?.dispose();
      baseGeo.dispose();
      baseMat.dispose();
      collarGeo.dispose();
      collarMat.dispose();
      deckGeo.dispose();
      deckMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      orbGeo.dispose();
      orbMat.dispose();
      orbRingGeo.dispose();
      orbRingMat.dispose();
      particlesGeo.dispose();
      particlesMat.dispose();
      charPlaneGeo.dispose();
      charPlaneMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      envTarget?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [mascotId, accentHex, ringHex, size, darkSurface, forceCssFallback]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    pointerRef.current = { x: nx, y: ny };
    if (useFallback) {
      setCssTilt({ rx: -ny * 10, ry: nx * 14 });
    }
  };

  const handlePointerLeave = () => {
    pointerRef.current = { x: 0, y: 0 };
    if (useFallback) {
      setCssTilt({ rx: 0, ry: 0 });
    }
  };

  if (useFallback) {
    if (circular) {
      return (
        <div
          role={onClick ? 'button' : 'img'}
          tabIndex={onClick ? 0 : undefined}
          aria-label={alt || MASCOT_ASSETS[mascotId].altAr}
          onClick={onClick}
          onKeyDown={(e) => {
            if (onClick && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onClick();
            }
          }}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          style={{
            width: size,
            height: size,
            transform: `perspective(420px) rotateX(${cssTilt.rx}deg) rotateY(${cssTilt.ry}deg)`,
            transition: 'transform 180ms ease-out',
          }}
          className={`relative shrink-0 rounded-full overflow-hidden flex items-center justify-center bg-gradient-to-b from-[#F7F6F2] to-white select-none ${
            onClick ? 'cursor-pointer' : ''
          } ${className}`}
        >
          <ExpressiveMascot
            id={mascotId}
            size="sm"
            motion="none"
            darkSurface={darkSurface}
            alt={alt}
            className="!w-full !h-full !p-0 !rounded-full overflow-hidden"
            imageClassName="!w-full !h-full !object-cover !object-top scale-[1.08]"
          />
        </div>
      );
    }

    const fallbackSize = size >= 120 ? 'lg' : size >= 88 ? 'md' : 'sm';
    return (
      <div
        role={onClick ? 'button' : 'img'}
        tabIndex={onClick ? 0 : undefined}
        aria-label={alt || MASCOT_ASSETS[mascotId].altAr}
        onClick={onClick}
        onKeyDown={(e) => {
          if (onClick && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onClick();
          }
        }}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{
          width: size,
          height: size,
          transform: `perspective(420px) rotateX(${cssTilt.rx}deg) rotateY(${cssTilt.ry}deg)`,
          transition: 'transform 180ms ease-out',
        }}
        className={`relative shrink-0 flex flex-col items-center justify-end pb-1 select-none ${
          onClick ? 'cursor-pointer' : ''
        } ${className}`}
      >
        <div
          aria-hidden="true"
          style={{
            background: `linear-gradient(135deg, ${accentHex}, ${ringHex})`,
          }}
          className="absolute bottom-1 w-4/5 h-3.5 rounded-full opacity-90 shadow-md"
        />
        <ExpressiveMascot
          id={mascotId}
          size={fallbackSize}
          darkSurface={darkSurface}
          alt={alt}
          className="relative z-10 -mb-1"
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      role={onClick ? 'button' : 'img'}
      tabIndex={onClick ? 0 : undefined}
      aria-label={alt || MASCOT_ASSETS[mascotId].altAr}
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{ width: size, height: size }}
      className={`relative shrink-0 inline-flex items-center justify-center ${
        circular ? 'rounded-full overflow-hidden' : 'overflow-visible'
      } select-none ${onClick ? 'cursor-pointer' : ''} ${className}`}
    />
  );
};
