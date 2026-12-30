import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  AlertCircle,
  Box,
  ChevronDown,
  ChevronUp,
  Eye,
  Loader2,
  RefreshCcw,
  RotateCw,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { ProductVariant } from '../types/platform';
import {
  buildProduct3DCameraPose,
  isSafe3DModelUrl,
  Product3DCameraPreset,
  resolveVariantScaleFactor,
} from '../utils/product3dShowcase';
import { isVariantAvailable, resolveProductVariant } from '../utils/productVariants';

export interface ThreeDProductModelViewerProps {
  productTitle: string;
  productPrice: number;
  category: string;
  model3dUrl?: string;
  productImage?: string;
  storeName?: string;
  variants?: ProductVariant[];
  initialVariantId?: string;
  isService?: boolean;
  inStock?: boolean;
  ctaLabel?: string;
  formatPrice?: (amount: number) => string;
  onClose: () => void;
  onAddToCart?: (variant?: ProductVariant) => void;
}

function createRadialShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.24)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

function disposeObject3DResources(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const mat of mats) {
      const record = mat as unknown as Record<string, unknown>;
      for (const value of Object.values(record)) {
        if (value && typeof value === 'object' && 'isTexture' in value) {
          (value as THREE.Texture).dispose();
        }
      }
      mat.dispose();
    }
  });
}

export const ThreeDProductModelViewer: React.FC<ThreeDProductModelViewerProps> = ({
  productTitle,
  productPrice,
  category,
  model3dUrl,
  productImage,
  variants,
  initialVariantId,
  inStock = true,
  ctaLabel,
  formatPrice,
  onClose,
  onAddToCart,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const validModelUrl = useMemo(
    () => (isSafe3DModelUrl(model3dUrl) ? model3dUrl!.trim() : ''),
    [model3dUrl]
  );

  const normalizedVariants = useMemo(
    () => (Array.isArray(variants) ? variants : []),
    [variants]
  );

  const pickViewerVariant = (preferredId?: string) => {
    if (normalizedVariants.length === 0) return undefined;
    return (
      resolveProductVariant({ variants: normalizedVariants }, preferredId) ||
      normalizedVariants.find((v) => isVariantAvailable(v, inStock)) ||
      normalizedVariants[0]
    );
  };

  const [selectedVariantId, setSelectedVariantId] = useState<string>(() => {
    const resolved = pickViewerVariant(initialVariantId);
    return resolved?.id || '';
  });

  useEffect(() => {
    if (normalizedVariants.length > 0) {
      const resolved = pickViewerVariant(initialVariantId);
      setSelectedVariantId(resolved?.id || '');
    } else {
      setSelectedVariantId('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productTitle, initialVariantId]);

  const activeVariant = useMemo(
    () =>
      resolveProductVariant({ variants: normalizedVariants }, selectedVariantId) ||
      normalizedVariants.find((v) => isVariantAvailable(v, inStock)) ||
      normalizedVariants[0],
    [normalizedVariants, selectedVariantId, inStock]
  );

  const activePrice = activeVariant ? activeVariant.price : productPrice;
  const formattedActivePrice = useMemo(
    () => (formatPrice ? formatPrice(activePrice) : `${activePrice.toLocaleString('ar-YE')} ر.ي`),
    [activePrice, formatPrice]
  );

  const targetScale = useMemo(
    () => resolveVariantScaleFactor(normalizedVariants, activeVariant?.id),
    [normalizedVariants, activeVariant?.id]
  );

  const [autoRotate, setAutoRotate] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<Product3DCameraPreset>('angle');
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [loadState, setLoadState] = useState<'idle' | 'loading' | 'loaded' | 'error'>(() =>
    validModelUrl ? 'loading' : 'error'
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const targetScaleRef = useRef(targetScale);
  const autoRotateRef = useRef(autoRotate);
  const desiredCameraRef = useRef<{
    active: boolean;
    position: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    position: new THREE.Vector3(...buildProduct3DCameraPose('angle').position),
    target: new THREE.Vector3(...buildProduct3DCameraPose('angle').target),
  });
  const requestRenderRef = useRef<() => void>(() => {});

  useEffect(() => {
    targetScaleRef.current = targetScale;
    requestRenderRef.current();
  }, [targetScale]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    requestRenderRef.current();
  }, [autoRotate]);

  const applyCameraPreset = (preset: Product3DCameraPreset) => {
    setCameraPreset(preset);
    const pose = buildProduct3DCameraPose(preset);
    desiredCameraRef.current.position.set(...pose.position);
    desiredCameraRef.current.target.set(...pose.target);
    desiredCameraRef.current.active = true;
    requestRenderRef.current();
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container || !validModelUrl) {
      setLoadState('error');
      return;
    }

    setLoadState('loading');

    const glProbe = document.createElement('canvas').getContext('webgl2');
    const isSoftwareGl = (() => {
      if (!glProbe) return true;
      const ext = glProbe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : glProbe.RENDERER;
      const gpu = String(glProbe.getParameter(param));
      glProbe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = Math.max(300, container.clientWidth || 640);
    const height = Math.max(260, container.clientHeight || 420);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1218);
    scene.fog = new THREE.FogExp2(0x0b1218, 0.08);

    const initialPose = buildProduct3DCameraPose('angle');
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
    camera.position.set(...initialPose.position);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'default',
      });
    } catch {
      setLoadState('error');
      return;
    }

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setLoadState('error');
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initialPose.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 1.8;
    controls.maxDistance = 8.0;
    controls.minPolarAngle = 0.18;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.autoRotate = false;
    controls.autoRotateSpeed = 1.8;
    controls.update();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnvironment = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnvironment, 0.04);
    scene.environment = envTarget.texture;
    roomEnvironment.dispose();
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1c1917, 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.85);
    keyLight.position.set(3.8, 5.4, 3.6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -2.5;
    keyLight.shadow.camera.right = 2.5;
    keyLight.shadow.camera.top = 2.5;
    keyLight.shadow.camera.bottom = -2.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x34d399, 0.8);
    rimLight.position.set(-3.5, 2.8, -3.2);
    scene.add(rimLight);

    const stageY = -0.68;
    const floorGeo = new THREE.CircleGeometry(24, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0d151e,
      roughness: 0.9,
      metalness: 0.1,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = stageY;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const shadowTex = createRadialShadowTexture();
    const contactShadowGeo = new THREE.PlaneGeometry(2.6, 2.6);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = stageY + 0.02;
    scene.add(contactShadow);

    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.72,
    });
    const plinthBase = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.38, 0.12, 48), plinthMat);
    plinthBase.position.y = stageY + 0.08;
    plinthBase.receiveShadow = true;
    scene.add(plinthBase);

    const productRoot = new THREE.Group();
    productRoot.position.y = stageY + 0.14;
    scene.add(productRoot);

    let loadedModelRoot: THREE.Object3D | null = null;
    let lastTickMs = performance.now();
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const glCtx = renderer.getContext() as WebGL2RenderingContext;
      if (!glCtx || typeof glCtx.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = glCtx.fenceSync(glCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
      glCtx.flush();
      const startedAt = performance.now();
      const poll = () => {
        if (disposed) {
          if (sync) glCtx.deleteSync(sync);
          return;
        }
        const state = sync && glCtx.getSyncParameter(sync, glCtx.SYNC_STATUS);
        if (state === glCtx.UNSIGNALED && performance.now() - startedAt < 250) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) glCtx.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const nowMs = performance.now();
        const delta = Math.min((nowMs - lastTickMs) / 1000, 0.1);
        lastTickMs = nowMs;

        const desiredScale = targetScaleRef.current;
        const curScale = THREE.MathUtils.damp(productRoot.scale.x, desiredScale, 10, delta);
        productRoot.scale.setScalar(curScale);

        if (desiredCameraRef.current.active) {
          camera.position.lerp(desiredCameraRef.current.position, 1 - Math.exp(-8 * delta));
          controls.target.lerp(desiredCameraRef.current.target, 1 - Math.exp(-8 * delta));
          if (
            camera.position.distanceTo(desiredCameraRef.current.position) < 0.02 &&
            controls.target.distanceTo(desiredCameraRef.current.target) < 0.02
          ) {
            camera.position.copy(desiredCameraRef.current.position);
            controls.target.copy(desiredCameraRef.current.target);
            desiredCameraRef.current.active = false;
          }
        }

        controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
        controls.update();

        renderer.render(scene, camera);

        const stillSettling =
          Math.abs(productRoot.scale.x - desiredScale) > 0.002 ||
          desiredCameraRef.current.active ||
          (!isSoftwareGl && autoRotateRef.current);

        const finishFrame = () => {
          renderBusy = false;
          if (disposed) return;
          if (renderDirty || stillSettling) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(finishFrame);
        } else {
          finishFrame();
        }
      });
    };

    requestRenderRef.current = requestRender;

    const loader = new GLTFLoader();
    loader.load(
      validModelUrl,
      (gltf) => {
        if (disposed) {
          disposeObject3DResources(gltf.scene);
          return;
        }
        const model = gltf.scene;
        const rawBox = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        rawBox.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const fitScale = 1.55 / maxDim;
        model.scale.multiplyScalar(fitScale);

        const scaledBox = new THREE.Box3().setFromObject(model);
        const center = new THREE.Vector3();
        scaledBox.getCenter(center);
        model.position.x -= center.x;
        model.position.z -= center.z;
        model.position.y -= scaledBox.min.y;

        model.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = !isSoftwareGl;
            mesh.receiveShadow = !isSoftwareGl;
          }
        });

        loadedModelRoot = model;
        productRoot.add(model);
        setLoadState('loaded');
        requestRender();
      },
      undefined,
      () => {
        if (disposed) return;
        setLoadState('error');
        requestRender();
      }
    );

    const onControlChange = () => requestRender();
    const onControlStart = () => {
      desiredCameraRef.current.active = false;
    };

    controls.addEventListener('change', onControlChange);
    controls.addEventListener('start', onControlStart);

    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(260, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', handleResize);

    requestRender();

    return () => {
      disposed = true;
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost, false);
      controls.removeEventListener('change', onControlChange);
      controls.removeEventListener('start', onControlStart);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      if (loadedModelRoot) {
        disposeObject3DResources(loadedModelRoot);
      }
      shadowTex.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      contactShadowGeo.dispose();
      contactShadowMat.dispose();
      plinthBase.geometry.dispose();
      plinthMat.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [validModelUrl]);

  const canOrder = activeVariant ? isVariantAvailable(activeVariant, inStock) : inStock;

  return (
    <div
      data-testid="three-d-product-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`معاينة ثلاثية الأبعاد: ${productTitle}`}
      className="fixed inset-0 z-[210] bg-[#070B10]/95 flex flex-col overflow-hidden"
      dir="rtl"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <header className="px-4 sm:px-6 py-3 border-b border-white/10 bg-[#0D141C] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-600/20 text-emerald-300 flex items-center justify-center border border-emerald-500/30 shrink-0">
            <Box className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-extrabold text-white truncate max-w-[210px] sm:max-w-md">
                {productTitle}
              </h2>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-700/60">
                مجسم 3D حقيقي
              </span>
            </div>
            <p className="text-[11px] text-slate-300 truncate">
              {category}
              {activeVariant ? ` · الحجم المحدد: ${activeVariant.label}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#131D27] border border-white/10 text-xs font-extrabold text-amber-300 font-mono-num">
            <span>{formattedActivePrice}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="three-d-close-btn"
            aria-label="إغلاق المعاينة ثلاثية الأبعاد"
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      <div className="relative flex-1 min-h-0 w-full bg-[#0B1218]">
        {validModelUrl && loadState !== 'error' ? (
          <>
            <div
              ref={mountRef}
              data-testid="three-d-canvas-container"
              className="w-full h-full cursor-grab active:cursor-grabbing"
            />
            {loadState === 'loading' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="px-4 py-2.5 rounded-xl bg-[#0D141C]/95 border border-white/15 text-xs font-bold text-slate-100 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                  <span>جاري تحميل المجسم ثلاثي الأبعاد للمنتج...</span>
                </div>
              </div>
            )}
            {loadState === 'loaded' && !controlsCollapsed && (
              <div className="pointer-events-none absolute top-3 right-3 px-3 py-2 rounded-xl bg-[#0D141C]/90 border border-white/10 text-[11px] text-slate-200 flex items-center gap-2">
                <RotateCw className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>اسحب لتدوير المنتج 360° · مرّر للتكبير</span>
              </div>
            )}
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center p-6">
            <div className="max-w-md w-full rounded-2xl bg-[#0D141C] border border-white/10 p-6 text-center space-y-4">
              {productImage && (
                <img
                  src={productImage}
                  alt={productTitle}
                  className="w-40 h-40 mx-auto rounded-xl object-contain bg-white p-2 border border-white/10"
                />
              )}
              <div className="flex items-center justify-center gap-2 text-amber-300 font-bold text-sm">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>لا يتوفر ملف مجسم ثلاثي الأبعاد (.glb) لهذا المنتج</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                عرض الـ 3D الحقيقي يظهر فقط عند إرفاق ملف مجسم 3D فعلي للمنتج بصيغة GLB/GLTF، حتى لا يتم عرض أي شكل تقريبي أو غير مطابق للمنتج.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
              >
                العودة لتفاصيل المنتج وصوره الحقيقية
              </button>
            </div>
          </div>
        )}

        {validModelUrl && loadState === 'loaded' && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 px-3 sm:px-6 flex flex-col items-center">
            <button
              type="button"
              onClick={() => setControlsCollapsed((v) => !v)}
              className="pointer-events-auto mb-1.5 px-3 py-1 rounded-t-xl bg-[#0D141C]/95 border border-b-0 border-white/15 text-[11px] font-bold text-slate-200 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              {controlsCollapsed ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>إظهار أدوات العرض</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>إخفاء الأدوات</span>
                </>
              )}
            </button>

            {!controlsCollapsed && (
              <div className="pointer-events-auto w-full max-w-[940px] rounded-2xl bg-[#0D141C]/95 border border-white/15 shadow-2xl p-3 sm:p-3.5 space-y-2.5">
                {normalizedVariants.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                    <div className="flex flex-wrap items-center gap-1.5" data-testid="three-d-variant-selector">
                      <span className="text-[11px] font-bold text-slate-300 ml-1">
                        مقارنة الأحجام:
                      </span>
                      {normalizedVariants.map((variant) => {
                        const selected = activeVariant?.id === variant.id;
                        const avail = isVariantAvailable(variant, inStock);
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            onClick={() => setSelectedVariantId(variant.id)}
                            className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                              selected
                                ? 'bg-emerald-600 text-white border-emerald-400'
                                : avail
                                  ? 'bg-[#17212B] text-slate-200 border-white/15 hover:border-emerald-400/60'
                                  : 'bg-[#17212B]/60 text-slate-500 border-white/5 line-through'
                            }`}
                          >
                            {variant.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="text-xs font-extrabold text-amber-300 font-mono-num">
                      {formattedActivePrice}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ['angle', 'زاوية 45°'],
                        ['front', 'الواجهة'],
                        ['side', 'جانبي'],
                        ['top', 'من الأعلى'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => applyCameraPreset(id)}
                        className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer ${
                          cameraPreset === id
                            ? 'bg-white text-[#121619]'
                            : 'bg-white/10 text-slate-200 hover:bg-white/20'
                        }`}
                      >
                        <Eye className="w-3 h-3" />
                        <span>{label}</span>
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => setAutoRotate((v) => !v)}
                      className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer ${
                        autoRotate
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white/10 text-slate-200 hover:bg-white/20'
                      }`}
                    >
                      <RefreshCcw className="w-3.5 h-3.5" />
                      <span>{autoRotate ? 'إيقاف التدوير' : 'تدوير تلقائي'}</span>
                    </button>
                  </div>

                  {onAddToCart && (
                    <button
                      type="button"
                      disabled={!canOrder}
                      onClick={() => {
                        onAddToCart(activeVariant);
                        onClose();
                      }}
                      className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-colors ${
                        canOrder
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                          : 'bg-slate-700 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {canOrder ? <ShoppingBag className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                      <span>
                        {ctaLabel ||
                          (activeVariant
                            ? `أضف للسلة (${activeVariant.label}) · ${formattedActivePrice}`
                            : `أضف للسلة · ${formattedActivePrice}`)}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
