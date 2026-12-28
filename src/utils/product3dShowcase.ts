import { ProductVariant } from '../types/platform';

export type Product3DCameraPreset = 'angle' | 'front' | 'top' | 'side';

export interface Product3DCameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

export function isSafe3DModelUrl(url?: string | null): boolean {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (!trimmed) return false;

  const lower = trimmed.toLowerCase();
  if (/^(javascript|vbscript):/i.test(lower)) return false;

  if (
    lower.startsWith('data:model/gltf-binary') ||
    lower.startsWith('data:model/gltf+json') ||
    lower.startsWith('blob:')
  ) {
    return true;
  }

  const isSupportedExt = (pathLike: string) => {
    const clean = pathLike.split(/[?#]/)[0].toLowerCase();
    return clean.endsWith('.glb') || clean.endsWith('.gltf');
  };

  if (trimmed.startsWith('/')) {
    return isSupportedExt(trimmed);
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return isSupportedExt(parsed.pathname);
  } catch {
    return false;
  }
}

export function hasReal3DModel(
  product?: { model3dUrl?: string | null } | null
): boolean {
  return Boolean(product && isSafe3DModelUrl(product.model3dUrl));
}

function parseVariantMagnitude(label: string): number {
  const normalized = (label || '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .toLowerCase();
  const match = normalized.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 1;
  const num = parseFloat(match[1]);
  if (!Number.isFinite(num) || num <= 0) return 1;
  if (/كجم|كيلو|kg|لتر|liter|l\b/.test(normalized)) {
    return num * 1000;
  }
  if (/جم|جرام|g\b|مل|ml/.test(normalized)) {
    return num;
  }
  return num * 250;
}

export function resolveVariantScaleFactor(
  variants?: ProductVariant[],
  selectedVariantId?: string
): number {
  if (!Array.isArray(variants) || variants.length <= 1) return 1;
  const idx = variants.findIndex((v) => v.id === selectedVariantId);
  if (idx < 0) return 1;

  const magnitudes = variants.map((v) => parseVariantMagnitude(v.label));
  const minMag = Math.min(...magnitudes);
  const maxMag = Math.max(...magnitudes);

  if (maxMag <= minMag) {
    const t = variants.length > 1 ? idx / (variants.length - 1) : 0.5;
    return Number((0.86 + t * 0.32).toFixed(3));
  }

  const ratio = magnitudes[idx] / minMag;
  const maxRatio = maxMag / minMag;
  const linearNormalized =
    Math.cbrt(maxRatio) > 1
      ? (Math.cbrt(ratio) - 1) / (Math.cbrt(maxRatio) - 1)
      : 0.5;
  return Number((0.82 + linearNormalized * 0.42).toFixed(3));
}

export function buildProduct3DCameraPose(
  preset: Product3DCameraPreset
): Product3DCameraPose {
  switch (preset) {
    case 'front':
      return { position: [0, 0.35, 4.35], target: [0, -0.08, 0] };
    case 'top':
      return { position: [0.15, 4.2, 1.5], target: [0, -0.05, 0] };
    case 'side':
      return { position: [4.0, 0.65, 1.2], target: [0, -0.08, 0] };
    case 'angle':
    default:
      return { position: [2.85, 1.65, 3.65], target: [0, -0.08, 0] };
  }
}
