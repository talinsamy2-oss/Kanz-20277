import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const LOCAL_PIPER_MODEL_ID = 'piper-ar-kareem-medium';

// External hosting URLs so the 111 MB neural binary/weights are loaded at runtime
// rather than inflated inside the application deployment bundle.
export const PIPER_EXTERNAL_ASSETS = {
  runtimeTarUrl:
    'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_linux_x86_64.tar.gz',
  modelOnnxUrl:
    'https://huggingface.co/rhasspy/piper-voices/resolve/main/ar/ar_JO/kareem/medium/ar_JO-kareem-medium.onnx',
  modelConfigUrl:
    'https://huggingface.co/rhasspy/piper-voices/resolve/main/ar/ar_JO/kareem/medium/ar_JO-kareem-medium.onnx.json',
} as const;

export interface LocalPiperPaths {
  rootDir: string;
  binaryPath: string;
  modelPath: string;
  configPath: string;
  espeakDataPath: string;
  tashkeelModelPath: string;
}

export function resolveLocalPiperPaths(
  baseDir = process.cwd()
): LocalPiperPaths {
  const envDir = process.env.KANZ_PIPER_DIR?.trim();
  const repoPiperDir = path.resolve(baseDir, 'data', 'piper');
  const tmpPiperDir = path.join(os.tmpdir(), 'kanz-piper-runtime');

  let piperRoot = tmpPiperDir;
  if (envDir) {
    piperRoot = path.resolve(envDir);
  } else if (fs.existsSync(path.join(repoPiperDir, 'piper'))) {
    piperRoot = repoPiperDir;
  }

  return {
    rootDir: piperRoot,
    binaryPath: path.join(piperRoot, 'piper'),
    modelPath: path.join(piperRoot, 'models', 'ar_JO-kareem-medium.onnx'),
    configPath: path.join(piperRoot, 'models', 'ar_JO-kareem-medium.onnx.json'),
    espeakDataPath: path.join(piperRoot, 'espeak-ng-data'),
    tashkeelModelPath: path.join(piperRoot, 'libtashkeel_model.ort'),
  };
}

export function isLocalPiperAvailable(baseDir = process.cwd()): boolean {
  try {
    const { binaryPath, modelPath, configPath } = resolveLocalPiperPaths(baseDir);
    if (!fs.existsSync(binaryPath) || !fs.existsSync(modelPath) || !fs.existsSync(configPath)) {
      return false;
    }
    fs.accessSync(binaryPath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export function normalizePiperConfigPhonemes(
  rawConfig: Record<string, unknown>
): { config: Record<string, unknown>; modifiedCount: number } {
  const cloned = JSON.parse(JSON.stringify(rawConfig)) as Record<string, unknown>;
  const idMap = cloned.phoneme_id_map as Record<string, unknown> | undefined;
  if (!idMap || typeof idMap !== 'object' || Array.isArray(idMap)) {
    return { config: cloned, modifiedCount: 0 };
  }

  const usedSingleCodepoints = new Set<number>();
  for (const key of Object.keys(idMap)) {
    const chars = Array.from(key);
    if (chars.length === 1) {
      const cp = chars[0].codePointAt(0);
      if (cp !== undefined) usedSingleCodepoints.add(cp);
    }
  }

  let nextPua = 0xe100;
  let modifiedCount = 0;
  for (const key of Object.keys(idMap)) {
    if (Array.from(key).length <= 1) continue;
    while (usedSingleCodepoints.has(nextPua)) {
      nextPua += 1;
    }
    const replacement = String.fromCodePoint(nextPua);
    usedSingleCodepoints.add(nextPua);
    nextPua += 1;
    idMap[replacement] = idMap[key];
    delete idMap[key];
    modifiedCount += 1;
  }

  return { config: cloned, modifiedCount };
}

function ensurePatchedPiperConfig(configPath: string): void {
  try {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Record<
      string,
      unknown
    >;
    const { config, modifiedCount } = normalizePiperConfigPhonemes(raw);
    if (modifiedCount > 0) {
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
    }
  } catch {
    // Non-fatal: Piper will report if unreadable
  }
}

let runtimeDownloadInFlight: Promise<boolean> | null = null;
let lastDownloadAttemptAt = 0;

async function downloadToFile(url: string, destPath: string): Promise<void> {
  const res = await fetch(url, { signal: AbortSignal.timeout(45_000) });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, buf);
}

/**
 * Lazily hydrates Piper binary & Arabic neural model into OS tmpdir at runtime
 * so large neural weights are never bundled inside the production image.
 */
export async function ensureLocalPiperRuntime(): Promise<boolean> {
  if (isLocalPiperAvailable()) return true;
  if (process.platform !== 'linux' || process.arch !== 'x64') return false;
  if (runtimeDownloadInFlight) return runtimeDownloadInFlight;
  const now = Date.now();
  if (now - lastDownloadAttemptAt < 120_000) return false;
  lastDownloadAttemptAt = now;

  runtimeDownloadInFlight = (async () => {
    const paths = resolveLocalPiperPaths();
    const tmpArchive = path.join(os.tmpdir(), `piper-runtime-${Date.now()}.tar.gz`);
    try {
      fs.mkdirSync(paths.rootDir, { recursive: true });
      fs.mkdirSync(path.dirname(paths.modelPath), { recursive: true });

      if (!fs.existsSync(paths.binaryPath)) {
        await downloadToFile(PIPER_EXTERNAL_ASSETS.runtimeTarUrl, tmpArchive);
        await execFileAsync(
          'tar',
          ['-xzf', tmpArchive, '-C', paths.rootDir, '--strip-components=1'],
          { timeout: 30_000 }
        );
        try {
          fs.unlinkSync(tmpArchive);
        } catch {
          // ignore
        }
        // Trim non-Arabic espeak-ng dictionaries to keep runtime tmp footprint tiny
        if (fs.existsSync(paths.espeakDataPath)) {
          const keepDicts = new Set(['ar_dict', 'en_dict']);
          for (const entry of fs.readdirSync(paths.espeakDataPath)) {
            if (entry.endsWith('_dict') && !keepDicts.has(entry)) {
              fs.rmSync(path.join(paths.espeakDataPath, entry), {
                recursive: true,
                force: true,
              });
            }
          }
        }
      }

      if (!fs.existsSync(paths.modelPath)) {
        await downloadToFile(PIPER_EXTERNAL_ASSETS.modelOnnxUrl, paths.modelPath);
      }
      if (!fs.existsSync(paths.configPath)) {
        await downloadToFile(PIPER_EXTERNAL_ASSETS.modelConfigUrl, paths.configPath);
      }
      ensurePatchedPiperConfig(paths.configPath);
      if (fs.existsSync(paths.binaryPath)) {
        fs.chmodSync(paths.binaryPath, 0o755);
      }
      return isLocalPiperAvailable();
    } catch {
      try {
        if (fs.existsSync(tmpArchive)) fs.unlinkSync(tmpArchive);
      } catch {
        // ignore
      }
      return false;
    } finally {
      runtimeDownloadInFlight = null;
    }
  })();

  return runtimeDownloadInFlight;
}

interface PendingJob {
  outFile: string;
  resolve: (wavBase64: string | null) => void;
  timer: ReturnType<typeof setTimeout>;
}

class LocalPiperWorker {
  private child: ChildProcessWithoutNullStreams | null = null;
  private stdoutBuffer = '';
  private activeJob: PendingJob | null = null;
  private queue: Promise<void> = Promise.resolve();
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly outDir = path.join(os.tmpdir(), 'kanz-piper-tts');

  private clearIdleTimer(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private setStreamsActive(proc: ChildProcessWithoutNullStreams, active: boolean): void {
    const toggle = (obj: unknown) => {
      const handle = obj as { ref?: () => void; unref?: () => void } | null | undefined;
      if (!handle) return;
      if (active) handle.ref?.();
      else handle.unref?.();
    };
    toggle(proc);
    toggle(proc.stdin);
    toggle(proc.stdout);
    toggle(proc.stderr);
  }

  private scheduleIdleShutdown(): void {
    this.clearIdleTimer();
    if (this.child) {
      this.setStreamsActive(this.child, false);
    }
    this.idleTimer = setTimeout(() => {
      this.shutdown();
    }, 90_000);
    if (typeof this.idleTimer.unref === 'function') {
      this.idleTimer.unref();
    }
  }

  private ensureProcess(): ChildProcessWithoutNullStreams | null {
    if (this.child && !this.child.killed && this.child.exitCode === null) {
      return this.child;
    }
    if (!isLocalPiperAvailable()) {
      return null;
    }

    const {
      binaryPath,
      modelPath,
      configPath,
      espeakDataPath,
      tashkeelModelPath,
    } = resolveLocalPiperPaths();
    ensurePatchedPiperConfig(configPath);
    fs.mkdirSync(this.outDir, { recursive: true });

    const args = [
      '--model',
      modelPath,
      '--config',
      configPath,
      '--noise_scale',
      '0.5',
      '--noise_w',
      '0.333',
      '--json-input',
      '--output_dir',
      this.outDir,
    ];
    if (fs.existsSync(espeakDataPath)) {
      args.push('--espeak_data', espeakDataPath);
    }
    if (fs.existsSync(tashkeelModelPath)) {
      args.push('--tashkeel_model', tashkeelModelPath);
    }

    const proc = spawn(binaryPath, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    if (typeof proc.unref === 'function') {
      proc.unref();
    }

    this.stdoutBuffer = '';

    proc.stdout.on('data', (chunk: Buffer) => {
      this.stdoutBuffer += chunk.toString('utf8');
      const lines = this.stdoutBuffer.split(/\r?\n/);
      this.stdoutBuffer = lines.pop() || '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        if (this.activeJob && line.endsWith(path.basename(this.activeJob.outFile))) {
          const job = this.activeJob;
          this.activeJob = null;
          clearTimeout(job.timer);
          this.finishJobFromFile(job.outFile, job.resolve);
        }
      }
    });

    proc.stderr.on('data', () => {
      // Drain stderr to prevent buffer backpressure
    });

    const handleProcStop = () => {
      if (this.child === proc) {
        this.child = null;
      }
      if (this.activeJob) {
        const job = this.activeJob;
        this.activeJob = null;
        clearTimeout(job.timer);
        this.cleanupTempFile(job.outFile);
        job.resolve(null);
      }
    };

    proc.on('exit', handleProcStop);
    proc.on('error', handleProcStop);

    this.child = proc;
    return proc;
  }

  private cleanupTempFile(filePath: string): void {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // ignore
    }
  }

  private finishJobFromFile(
    outFile: string,
    resolve: (wavBase64: string | null) => void
  ): void {
    try {
      if (fs.existsSync(outFile)) {
        const buf = fs.readFileSync(outFile);
        this.cleanupTempFile(outFile);
        if (buf.byteLength > 128) {
          resolve(buf.toString('base64'));
          this.scheduleIdleShutdown();
          return;
        }
      }
    } catch {
      this.cleanupTempFile(outFile);
    }
    resolve(null);
    this.scheduleIdleShutdown();
  }

  synthesize(params: {
    text: string;
    speechRate?: number;
  }): Promise<string | null> {
    const cleanText = params.text
      .replace(/[\r\n]+/g, ' ')
      .replace(/[•▪◦*_`~#|<>{}[\]]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 650);
    if (cleanText.length < 2) {
      return Promise.resolve(null);
    }
    if (!isLocalPiperAvailable()) {
      if (process.env.ENABLE_PIPER_RUNTIME_DOWNLOAD !== 'false') {
        void ensureLocalPiperRuntime().catch(() => false);
      }
      return Promise.resolve(null);
    }

    const rate =
      typeof params.speechRate === 'number' && Number.isFinite(params.speechRate)
        ? Math.min(1.35, Math.max(0.7, params.speechRate))
        : 1.0;
    const lengthScale = Number((1 / rate).toFixed(2));

    const runTask = () =>
      new Promise<string | null>((resolve) => {
        this.clearIdleTimer();
        const proc = this.ensureProcess();
        if (!proc) {
          resolve(null);
          return;
        }
        this.setStreamsActive(proc, true);

        const outFile = path.join(
          this.outDir,
          `piper_${crypto.randomUUID()}.wav`
        );

        const timer = setTimeout(() => {
          if (this.activeJob?.outFile === outFile) {
            this.activeJob = null;
          }
          this.cleanupTempFile(outFile);
          this.shutdown();
          resolve(null);
        }, 7000);

        this.activeJob = { outFile, resolve, timer };

        try {
          const payload = JSON.stringify({
            text: cleanText,
            output_file: outFile,
            length_scale: lengthScale,
          });
          proc.stdin.write(`${payload}\n`);
        } catch {
          if (this.activeJob?.outFile === outFile) {
            this.activeJob = null;
          }
          clearTimeout(timer);
          this.cleanupTempFile(outFile);
          this.shutdown();
          resolve(null);
        }
      });

    const resultPromise = this.queue.then(runTask, runTask);
    this.queue = resultPromise.then(
      () => undefined,
      () => undefined
    );
    return resultPromise;
  }

  shutdown(): void {
    this.clearIdleTimer();
    const proc = this.child;
    this.child = null;
    if (proc) {
      try {
        proc.stdin.end();
      } catch {
        // ignore
      }
      try {
        if (proc.exitCode === null && !proc.killed) {
          proc.kill('SIGTERM');
        }
      } catch {
        // ignore
      }
    }
  }
}

const singletonWorker = new LocalPiperWorker();

export async function synthesizeLocalPiperWav(params: {
  text: string;
  speechRate?: number;
}): Promise<string | null> {
  return singletonWorker.synthesize(params);
}

export function shutdownLocalPiperWorker(): void {
  singletonWorker.shutdown();
}

export function warmupLocalPiperWorker(): void {
  if (isLocalPiperAvailable()) {
    void singletonWorker
      .synthesize({ text: 'أهلا بك', speechRate: 1.0 })
      .catch(() => undefined);
    return;
  }
  if (process.env.ENABLE_PIPER_RUNTIME_DOWNLOAD !== 'false') {
    void ensureLocalPiperRuntime()
      .then((ready) => {
        if (ready) {
          return singletonWorker.synthesize({ text: 'أهلا بك', speechRate: 1.0 });
        }
        return null;
      })
      .catch(() => undefined);
  }
}

export function getLocalNeuralTtsStatus(): {
  available: boolean;
  externalFallbackReady: boolean;
  autoDownloadEnabled: boolean;
  supportedPlatform: boolean;
  modelId: string;
  engineLabelAr: string;
} {
  const available = isLocalPiperAvailable();
  const autoDownloadEnabled = process.env.ENABLE_PIPER_RUNTIME_DOWNLOAD !== 'false';
  const supportedPlatform = process.platform === 'linux' && process.arch === 'x64';
  return {
    available,
    externalFallbackReady: true,
    autoDownloadEnabled,
    supportedPlatform,
    modelId: LOCAL_PIPER_MODEL_ID,
    engineLabelAr: available
      ? 'محرك Piper العربي العصبي المحلي (صوت أردني عام؛ يعمل محلياً)'
      : !supportedPlatform
        ? 'محرك Piper غير متاح: يتطلب الخادم Linux x64'
        : autoDownloadEnabled
          ? 'محرك Piper غير مثبت بعد؛ سيُحمّل تلقائياً عند الإقلاع أو أول طلب'
          : 'محرك Piper غير مثبت؛ فعّل ENABLE_PIPER_RUNTIME_DOWNLOAD لتحميله تلقائياً',
  };
}

if (typeof process !== 'undefined' && typeof process.once === 'function') {
  process.once('exit', () => singletonWorker.shutdown());
}
