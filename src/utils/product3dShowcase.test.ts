import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProduct3DCameraPose,
  hasReal3DModel,
  isSafe3DModelUrl,
  resolveVariantScaleFactor,
} from './product3dShowcase';
import type { ProductVariant } from '../types/platform';

test('isSafe3DModelUrl and hasReal3DModel accept only real glb/gltf assets', () => {
  assert.equal(isSafe3DModelUrl('/assets/models/honey_jar.glb'), true);
  assert.equal(isSafe3DModelUrl('https://cdn.example.com/item.gltf?v=2'), true);
  assert.equal(isSafe3DModelUrl('data:model/gltf-binary;base64,AAAA'), true);
  assert.equal(isSafe3DModelUrl('/assets/images/photo.jpg'), false);
  assert.equal(isSafe3DModelUrl('javascript:alert(1)'), false);
  assert.equal(isSafe3DModelUrl(''), false);

  assert.equal(hasReal3DModel({ model3dUrl: '/models/product.glb' }), true);
  assert.equal(hasReal3DModel({ model3dUrl: undefined }), false);
  assert.equal(hasReal3DModel(null), false);
});

test('resolveVariantScaleFactor increases monotonically across package sizes', () => {
  const variants: ProductVariant[] = [
    { id: 'v1', label: '250 جم', price: 4800, inStock: true },
    { id: 'v2', label: '500 جم', price: 9250, inStock: true },
    { id: 'v3', label: '1 كجم', price: 17500, inStock: true },
    { id: 'v4', label: '2 كجم', price: 33500, inStock: true },
  ];

  const s1 = resolveVariantScaleFactor(variants, 'v1');
  const s2 = resolveVariantScaleFactor(variants, 'v2');
  const s3 = resolveVariantScaleFactor(variants, 'v3');
  const s4 = resolveVariantScaleFactor(variants, 'v4');

  assert.ok(s1 < s2 && s2 < s3 && s3 < s4, `Expected monotonic scaling, got ${s1}, ${s2}, ${s3}, ${s4}`);
  assert.ok(s1 >= 0.8 && s4 <= 1.3);
  assert.equal(resolveVariantScaleFactor([], 'none'), 1);
});

test('buildProduct3DCameraPose returns valid camera targets for all presets', () => {
  const presets = ['angle', 'front', 'top', 'side'] as const;
  for (const preset of presets) {
    const pose = buildProduct3DCameraPose(preset);
    assert.equal(pose.position.length, 3);
    assert.equal(pose.target.length, 3);
    assert.ok(pose.position.some((n) => n !== 0));
  }
});
