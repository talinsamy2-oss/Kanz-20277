import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Box, Layers, RefreshCcw, Sparkles, X } from 'lucide-react';

interface ThreeDProductModelViewerProps {
  productTitle: string;
  productPrice: number;
  category: string;
  onClose: () => void;
  onAddToCart?: () => void;
}

export const ThreeDProductModelViewer: React.FC<ThreeDProductModelViewerProps> = ({
  productTitle,
  productPrice,
  category,
  onClose,
  onAddToCart,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [modelVariant, setModelVariant] = useState<'standard' | 'lux' | 'artisan'>('standard');
  const [exploded, setExploded] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);

  const controlsRef = useRef<OrbitControls | null>(null);
  const groupRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL
    const gl = document.createElement('canvas').getContext('webgl2');
    const isSoftwareGl = (() => {
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);
    scene.fog = new THREE.FogExp2(0x0f172a, 0.035);

    const camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth / container.clientHeight,
      0.1,
      100
    );
    camera.position.set(3, 2.5, 4);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.shadowMap.enabled = !isSoftwareGl;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 2.0;
    controlsRef.current = controls;

    // Studio Environment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xfff5ea, 1.5);
    keyLight.position.set(4, 6, 3);
    keyLight.castShadow = !isSoftwareGl;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.8);
    fillLight.position.set(-4, 3, -3);
    scene.add(fillLight);

    // Ground plane & contact shadow
    const grid = new THREE.GridHelper(10, 10, 0x334155, 0x1e293b);
    grid.position.y = -1.2;
    scene.add(grid);

    // Procedural 3D Composite Model (3-12 parts)
    const group = new THREE.Group();
    groupRef.current = group;
    scene.add(group);

    const baseColor = modelVariant === 'lux' ? 0xd4af37 : modelVariant === 'artisan' ? 0x8b5a2b : 0x0e7c5b;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      metalness: modelVariant === 'lux' ? 0.9 : 0.3,
      roughness: 0.2,
    });

    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.8,
      roughness: 0.3,
    });

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transmission: isSoftwareGl ? 0 : 0.9,
      opacity: isSoftwareGl ? 0.4 : 1,
      transparent: true,
      roughness: 0.1,
      ior: 1.5,
    });

    // 1. Primary hull / body
    const hullGeo = new THREE.CylinderGeometry(0.9, 1.1, 1.4, 32);
    const hullMesh = new THREE.Mesh(hullGeo, bodyMat);
    hullMesh.castShadow = true;
    group.add(hullMesh);

    // 2. Secondary trim ring
    const ringGeo = new THREE.TorusGeometry(1.02, 0.08, 16, 48);
    const ringMesh = new THREE.Mesh(ringGeo, trimMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = 0.3;
    group.add(ringMesh);

    // 3. Top glass dome / cap
    const capGeo = new THREE.SphereGeometry(0.85, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    const capMesh = new THREE.Mesh(capGeo, glassMat);
    capMesh.position.y = 0.7;
    group.add(capMesh);

    // 4. Accent core & base stand
    const baseGeo = new THREE.CylinderGeometry(1.2, 1.3, 0.2, 32);
    const baseMesh = new THREE.Mesh(baseGeo, trimMat);
    baseMesh.position.y = -0.7;
    group.add(baseMesh);

    // Animation Loop
    let animationFrameId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const delta = clock.getDelta();

      controls.autoRotate = autoRotate;
      controls.update();

      // Exploded view animation offset
      const targetOffsetY = exploded ? 0.4 : 0;
      hullMesh.position.y = THREE.MathUtils.damp(hullMesh.position.y, targetOffsetY, 8, delta);
      capMesh.position.y = THREE.MathUtils.damp(capMesh.position.y, 0.7 + (exploded ? 0.6 : 0), 8, delta);

      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animationFrameId);
      controls.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [modelVariant, exploded, autoRotate]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="معاينة ثلاثية الأبعاد تفاعلية"
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
      dir="rtl"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-4xl bg-[#121619] border border-white/15 rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col h-[86dvh] max-h-[92dvh]">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
              <Box className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>معاينة ثلاثية الأبعاد (3D Viewport)</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Three.js WebGL
                </span>
              </h2>
              <p className="text-xs text-stone-400 truncate max-w-sm">
                {productTitle} · {category}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق المعاينة"
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3D Canvas Mount */}
        <div ref={mountRef} className="relative flex-1 w-full bg-stone-950 overflow-hidden cursor-grab active:cursor-grabbing">
          <div className="absolute top-4 right-4 z-10 bg-black/60 backdrop-blur-md border border-white/15 rounded-2xl px-3.5 py-2 text-xs text-white space-y-1 pointer-events-none">
            <div className="font-bold text-amber-400">طريقة التحكم بالماوس / اللمس:</div>
            <div>• انقر واسحب للتدوير بزاوية 360 درجة</div>
            <div>• عجلة الماوس للتكبير والتصغير</div>
            <div>• انقر بزر الماوس الأيمن للتحريك (Pan)</div>
          </div>
        </div>

        {/* Collapsible Bottom Control Dock */}
        <div className="p-4 bg-stone-900 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setExploded(!exploded)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
                exploded ? 'bg-amber-600 text-white' : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>{exploded ? 'تجميع الأجزاء' : 'فك الأجزاء (Exploded View)'}</span>
            </button>

            <button
              type="button"
              onClick={() => setAutoRotate(!autoRotate)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
                autoRotate ? 'bg-emerald-600 text-white' : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <RefreshCcw className="w-4 h-4" />
              <span>{autoRotate ? 'إيقاف التدوير التلقائي' : 'تدوير تلقائي'}</span>
            </button>

            <div className="flex items-center gap-1 bg-white/10 p-1 rounded-xl">
              {(
                [
                  ['standard', 'زمردي كنز'],
                  ['lux', 'ذهبي فاخر'],
                  ['artisan', 'خشبي حرفي'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setModelVariant(id)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                    modelVariant === id ? 'bg-white text-stone-900 font-bold' : 'text-stone-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-sm font-bold text-amber-400 font-mono-num">
              {productPrice.toLocaleString('ar-YE')} ر.ي
            </div>
            {onAddToCart && (
              <button
                type="button"
                onClick={() => {
                  onAddToCart();
                  onClose();
                }}
                className="min-h-[42px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>أضف للسلة واطلب بالضمان</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
