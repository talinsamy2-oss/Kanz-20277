import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';

const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath, override: true });
}

const environmentGeminiApiKey = process.env.GEMINI_API_KEY?.trim() || '';
let savedGeminiApiKey = '';

function getGeminiApiKeyFilePath(): string {
  return (
    process.env.KANZ_GEMINI_API_KEY_FILE?.trim() ||
    path.resolve(process.cwd(), 'data', 'gemini-api.key')
  );
}

function readSavedGeminiApiKey(): string {
  try {
    return fs.readFileSync(getGeminiApiKeyFilePath(), 'utf8').trim();
  } catch {
    return '';
  }
}

savedGeminiApiKey = readSavedGeminiApiKey();
if (!environmentGeminiApiKey && savedGeminiApiKey) {
  process.env.GEMINI_API_KEY = savedGeminiApiKey;
}

export function getGeminiApiKeyStatus(): {
  configured: boolean;
  source: 'saved' | 'environment' | 'none';
  maskedKeyHint?: string;
} {
  const activeKey = process.env.GEMINI_API_KEY?.trim() || '';
  return {
    configured: Boolean(activeKey),
    source: !activeKey
      ? 'none'
      : savedGeminiApiKey && activeKey === savedGeminiApiKey
        ? 'saved'
        : 'environment',
    ...(activeKey ? { maskedKeyHint: `...${activeKey.slice(-4)}` } : {}),
  };
}

export function saveGeminiApiKey(apiKey: string): void {
  const key = apiKey.trim();
  const filePath = getGeminiApiKeyFilePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporaryPath, `${key}\n`, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(temporaryPath, filePath);
    fs.chmodSync(filePath, 0o600);
  } catch (error) {
    try {
      fs.rmSync(temporaryPath, { force: true });
    } catch {
      // Ignore temporary-file cleanup failures.
    }
    throw error;
  }
  savedGeminiApiKey = key;
  process.env.GEMINI_API_KEY = key;
}

export function clearSavedGeminiApiKey(): void {
  fs.rmSync(getGeminiApiKeyFilePath(), { force: true });
  savedGeminiApiKey = '';
  if (environmentGeminiApiKey) {
    process.env.GEMINI_API_KEY = environmentGeminiApiKey;
  } else {
    delete process.env.GEMINI_API_KEY;
  }
}
