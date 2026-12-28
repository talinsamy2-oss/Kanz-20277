import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import {
  getLocalNeuralTtsStatus,
  isLocalPiperAvailable,
  LOCAL_PIPER_MODEL_ID,
  normalizePiperConfigPhonemes,
  PIPER_EXTERNAL_ASSETS,
  resolveLocalPiperPaths,
  shutdownLocalPiperWorker,
  synthesizeLocalPiperWav,
} from './localNeuralTts';

test('normalizePiperConfigPhonemes converts multi-codepoint keys to unique single PUA codepoints', () => {
  const input = {
    phoneme_id_map: {
      a: [1],
      aɪ: [161],
      aʊ: [162],
      ɔɪ: [163],
    },
  };
  const { config, modifiedCount } = normalizePiperConfigPhonemes(input);
  assert.equal(modifiedCount, 3);
  const map = config.phoneme_id_map as Record<string, number[]>;
  assert.deepEqual(map.a, [1]);
  assert.equal('aɪ' in map, false);
  const values = Object.values(map).map((v) => v[0]).sort((x, y) => x - y);
  assert.deepEqual(values, [1, 161, 162, 163]);
  for (const k of Object.keys(map)) {
    assert.equal(Array.from(k).length, 1);
  }
});

test('local Piper runtime path resolves cleanly to tmpdir and exposes external runtime URLs', async (t) => {
  t.after(() => {
    shutdownLocalPiperWorker();
  });

  const paths = resolveLocalPiperPaths();
  assert.ok(paths.rootDir.startsWith(os.tmpdir()) || paths.rootDir.includes('piper'));
  assert.equal(path.basename(paths.modelPath), 'ar_JO-kareem-medium.onnx');
  assert.ok(PIPER_EXTERNAL_ASSETS.runtimeTarUrl.startsWith('https://'));
  assert.ok(PIPER_EXTERNAL_ASSETS.modelOnnxUrl.startsWith('https://'));

  const status = getLocalNeuralTtsStatus();
  assert.equal(status.modelId, LOCAL_PIPER_MODEL_ID);
  assert.equal(status.externalFallbackReady, true);

  if (isLocalPiperAvailable()) {
    const wavBase64 = await synthesizeLocalPiperWav({
      text: 'حياك الله يا غالي في كنز اليمن',
      speechRate: 1.0,
    });
    assert.ok(wavBase64 && wavBase64.length > 10000);
    const buf = Buffer.from(wavBase64, 'base64');
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.equal(buf.subarray(8, 12).toString('ascii'), 'WAVE');
  }
});
