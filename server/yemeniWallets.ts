import crypto from 'node:crypto';
import type { WalletProvider } from '../src/types/platform';

export interface YemeniWalletConnectorConfig {
  provider: WalletProvider;
  nameAr: string;
  apiBaseEnvKey: string;
  webhookSecretEnvKey: string;
  defaultBaseUrl: string;
  merchantCodeHeader: string;
}

export const YEMENI_WALLET_CONNECTORS: Record<string, YemeniWalletConnectorConfig> = {
  jawali: {
    provider: 'jawali',
    nameAr: 'محفظة جوالي (Jawali)',
    apiBaseEnvKey: 'JAWALI_API_BASE_URL',
    webhookSecretEnvKey: 'JAWALI_WEBHOOK_SECRET',
    defaultBaseUrl: 'https://api.jawali.ye/v1',
    merchantCodeHeader: 'X-Jawali-Signature',
  },
  floosak: {
    provider: 'floosak',
    nameAr: 'محفظة فلوسك (Floosak)',
    apiBaseEnvKey: 'FLOOSAK_API_BASE_URL',
    webhookSecretEnvKey: 'FLOOSAK_WEBHOOK_SECRET',
    defaultBaseUrl: 'https://api.floosak.ye/v1',
    merchantCodeHeader: 'X-Floosak-Signature',
  },
  mobile_money: {
    provider: 'mobile_money',
    nameAr: 'موبايل موني (Mobile Money)',
    apiBaseEnvKey: 'MOBILE_MONEY_API_BASE_URL',
    webhookSecretEnvKey: 'MOBILE_MONEY_WEBHOOK_SECRET',
    defaultBaseUrl: 'https://api.mobilemoney.ye/v1',
    merchantCodeHeader: 'X-MobileMoney-Signature',
  },
  beees: {
    provider: 'beees',
    nameAr: 'محفظة بيس (BEEES)',
    apiBaseEnvKey: 'BEEES_API_BASE_URL',
    webhookSecretEnvKey: 'BEEES_WEBHOOK_SECRET',
    defaultBaseUrl: 'https://api.beees.ye/v1',
    merchantCodeHeader: 'X-Beees-Signature',
  },
  jeeb: {
    provider: 'jaib',
    nameAr: 'محفظة جيب (Jeeb / Jaib)',
    apiBaseEnvKey: 'JAIB_API_BASE_URL',
    webhookSecretEnvKey: 'JAIB_WEBHOOK_SECRET',
    defaultBaseUrl: 'https://api.jaib.ye/v1',
    merchantCodeHeader: 'X-Jaib-Signature',
  },
  jaib: {
    provider: 'jaib',
    nameAr: 'محفظة جيب (Jaib)',
    apiBaseEnvKey: 'JAIB_API_BASE_URL',
    webhookSecretEnvKey: 'JAIB_WEBHOOK_SECRET',
    defaultBaseUrl: 'https://api.jaib.ye/v1',
    merchantCodeHeader: 'X-Jaib-Signature',
  },
  onecash: {
    provider: 'onecash',
    nameAr: 'محفظة ون كاش (OneCash)',
    apiBaseEnvKey: 'ONECASH_API_BASE_URL',
    webhookSecretEnvKey: 'ONECASH_WEBHOOK_SECRET',
    defaultBaseUrl: 'https://api.onecash.ye/v1',
    merchantCodeHeader: 'X-OneCash-Signature',
  },
  sabacash: {
    provider: 'sabacash',
    nameAr: 'محفظة سبأ كاش (SabaCash)',
    apiBaseEnvKey: 'SABACASH_API_BASE_URL',
    webhookSecretEnvKey: 'SABACASH_WEBHOOK_SECRET',
    defaultBaseUrl: 'https://api.sabacash.ye/v1',
    merchantCodeHeader: 'X-SabaCash-Signature',
  },
  kuraimi: {
    provider: 'kuraimi',
    nameAr: 'بنك الكريمي (Kuraimi)',
    apiBaseEnvKey: 'KURAIMI_API_BASE_URL',
    webhookSecretEnvKey: 'KURAIMI_WEBHOOK_SECRET',
    defaultBaseUrl: 'https://api.kuraimibank.com/v1',
    merchantCodeHeader: 'X-Kuraimi-Signature',
  },
};

export function normalizeYemeniWalletProvider(raw: string): WalletProvider | null {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'jeeb') return 'jaib';
  if (
    clean === 'jawali' ||
    clean === 'floosak' ||
    clean === 'mobile_money' ||
    clean === 'beees' ||
    clean === 'jaib' ||
    clean === 'onecash' ||
    clean === 'sabacash' ||
    clean === 'kuraimi'
  ) {
    return clean;
  }
  return null;
}

export function getWalletWebhookSecret(
  provider: string,
  env: Record<string, string | undefined> = process.env
): string {
  const clean = String(provider || '').trim().toLowerCase();
  const connector = YEMENI_WALLET_CONNECTORS[clean];
  if (connector) {
    const specific = env[connector.webhookSecretEnvKey]?.trim();
    if (specific) return specific;
  }
  return env.YEMEN_WALLET_WEBHOOK_SECRET?.trim() || '';
}

export function verifyYemeniWalletWebhookSignature(params: {
  provider: string;
  rawBody: Buffer | string;
  signatureHeader: string | undefined;
  secret?: string;
}): boolean {
  const secret = (params.secret ?? getWalletWebhookSecret(params.provider)).trim();
  if (!secret) {
    return false;
  }
  const provided = String(params.signatureHeader || '').trim();
  if (!provided) return false;
  const cleanProvided = provided.replace(/^sha256=/i, '').toLowerCase();

  const payloadBuf =
    typeof params.rawBody === 'string'
      ? Buffer.from(params.rawBody, 'utf-8')
      : params.rawBody;

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(payloadBuf)
    .digest('hex')
    .toLowerCase();

  if (cleanProvided.length !== expectedHex.length) {
    return false;
  }

  return crypto.timingSafeEqual(
    Buffer.from(cleanProvided, 'utf-8'),
    Buffer.from(expectedHex, 'utf-8')
  );
}

export interface DoorstepQrPayload {
  orderId: string;
  trackingCode: string;
  provider: WalletProvider;
  providerNameAr: string;
  amountYer: number;
  merchantAccount: string;
  paymentReference: string;
  qrText: string;
  expiresAt: string;
}

export function createDoorstepQrPayload(params: {
  orderId: string;
  trackingCode: string;
  provider: WalletProvider;
  amountYer: number;
  merchantAccount: string;
}): DoorstepQrPayload {
  const cleanProvider = normalizeYemeniWalletProvider(params.provider) || 'jaib';
  const connector = YEMENI_WALLET_CONNECTORS[cleanProvider];
  const safeAmount = Math.round(Number(params.amountYer));
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    throw new Error('قيمة الدفع لرمز QR يجب أن تكون مبلغاً موجباً صالحاً.');
  }
  const safeTracking = String(params.trackingCode || params.orderId || 'ORD').trim() || 'ORD';
  const ref = `QR-${cleanProvider.toUpperCase().slice(0, 3)}-${safeTracking}-${crypto.randomInt(100000, 1000000)}`;
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const qrData = {
    app: 'KANZ_AL_YEMEN',
    type: 'DOORSTEP_PAY',
    provider: cleanProvider,
    orderId: params.orderId,
    trackingCode: params.trackingCode,
    amount: safeAmount,
    currency: 'YER',
    account: params.merchantAccount,
    ref,
    exp: expiresAt,
  };

  return {
    orderId: params.orderId,
    trackingCode: params.trackingCode,
    provider: cleanProvider,
    providerNameAr: connector?.nameAr || cleanProvider,
    amountYer: safeAmount,
    merchantAccount: params.merchantAccount,
    paymentReference: ref,
    qrText: `kanzpay://doorstep?data=${encodeURIComponent(JSON.stringify(qrData))}`,
    expiresAt,
  };
}
