import type {
  AiActionSuggestion,
  AiMatchedItem,
} from '../../utils/kanzAiHelpers';

export type AiInterfaceDomain =
  | 'storefront'
  | 'merchant_catalog'
  | 'craftsman_services'
  | 'business_erp'
  | 'media_studio'
  | 'admin_ops';

export type PrivateAiProtocol =
  | 'sovereign_local'
  | 'openai_compatible'
  | 'custom_rest';

export type PrivateAiRoutingMode =
  | 'sovereign_only'
  | 'auto_prefer_private'
  | 'private_only'
  | 'cloud_gemini';

export interface InterfaceAiLibraryDescriptor {
  domain: AiInterfaceDomain;
  libraryName: string;
  arabicTitle: string;
  arabicDescription: string;
  capabilities: string[];
  defaultRouting: PrivateAiRoutingMode;
}

export const INTERFACE_AI_LIBRARIES: InterfaceAiLibraryDescriptor[] = [
  {
    domain: 'storefront',
    libraryName: 'storefrontAiLib',
    arabicTitle: 'مكتبة واجهة المتجر والعملاء',
    arabicDescription:
      'مساعد التسوق الذكي، مطابقة السلع والخدمات، وتحليل صور المنتجات للمشترين.',
    capabilities: ['محادثة ذكية', 'ترشيح سلع', 'تحليل صور'],
    defaultRouting: 'auto_prefer_private',
  },
  {
    domain: 'merchant_catalog',
    libraryName: 'merchantCatalogAiLib',
    arabicTitle: 'مكتبة بوابة التاجر والكتالوج',
    arabicDescription:
      'صياغة أوصاف الأصناف والعروض الترويجية وهيكلة بيانات الكتالوج.',
    capabilities: ['وصف تسويقي', 'عروض ذكية', 'تهيئة كتالوج'],
    defaultRouting: 'auto_prefer_private',
  },
  {
    domain: 'craftsman_services',
    libraryName: 'craftsmanAiLib',
    arabicTitle: 'مكتبة بوابة أصحاب المهن',
    arabicDescription:
      'توصيف الخدمات الحرفية والهندسية وصياغة باقات الصيانة والتسعير.',
    capabilities: ['وصف مهني', 'تقدير نطاق الخدمة', 'عروض صيانة'],
    defaultRouting: 'auto_prefer_private',
  },
  {
    domain: 'business_erp',
    libraryName: 'businessErpAiLib',
    arabicTitle: 'مكتبة كنز أعمال والتسعير والمخزون',
    arabicDescription:
      'تحليل هوامش الربح، تنبيهات إعادة الطلب، ورؤى المبيعات والفواتير.',
    capabilities: ['تحليل مالي', 'هوامش وتسعير', 'رؤى مخزنية'],
    defaultRouting: 'auto_prefer_private',
  },
  {
    domain: 'media_studio',
    libraryName: 'mediaStudioAiLib',
    arabicTitle: 'مكتبة الاستوديو الإبداعي للصور والفيديو',
    arabicDescription:
      'تحويل المقالات والمنشورات إلى سيناريو بصري وإنتاج صور وفيديو إعلاني.',
    capabilities: ['سيناريو إعلاني', 'توليد صور', 'إنتاج فيديو'],
    defaultRouting: 'auto_prefer_private',
  },
  {
    domain: 'admin_ops',
    libraryName: 'adminOpsAiLib',
    arabicTitle: 'مكتبة لوحة الإدارة والعمليات',
    arabicDescription:
      'تشغيل ومراقبة النموذج الخاص، استشارات الحوكمة، واختبار الاتصال الحي.',
    capabilities: ['إدارة النموذج الخاص', 'تشخيص فني', 'استعلام عمليات'],
    defaultRouting: 'auto_prefer_private',
  },
];

export type AiEngineSource =
  | 'sovereign_local'
  | 'private_ai_model'
  | 'gemini_cloud';

export interface PrivateAiPublicConfig {
  enabled: boolean;
  providerName: string;
  protocol: PrivateAiProtocol;
  baseUrl: string;
  modelId: string;
  imageEndpointPath: string;
  videoEndpointPath: string;
  timeoutMs: number;
  temperature: number;
  hasApiKey: boolean;
  maskedKeyHint: string;
  interfaceRouting: Record<AiInterfaceDomain, PrivateAiRoutingMode>;
  updatedAt?: string;
}

export interface PrivateAiServerConfig extends PrivateAiPublicConfig {
  apiKey?: string;
}

export interface PrivateAiConfigUpdateInput {
  enabled?: boolean;
  providerName?: string;
  protocol?: PrivateAiProtocol;
  baseUrl?: string;
  modelId?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  imageEndpointPath?: string;
  videoEndpointPath?: string;
  timeoutMs?: number;
  temperature?: number;
  interfaceRouting?: Partial<Record<AiInterfaceDomain, PrivateAiRoutingMode>>;
}

export function createDefaultInterfaceRouting(): Record<
  AiInterfaceDomain,
  PrivateAiRoutingMode
> {
  return {
    storefront: 'auto_prefer_private',
    merchant_catalog: 'auto_prefer_private',
    craftsman_services: 'auto_prefer_private',
    business_erp: 'auto_prefer_private',
    media_studio: 'auto_prefer_private',
    admin_ops: 'auto_prefer_private',
  };
}

export function createDefaultPrivateAiPublicConfig(): PrivateAiPublicConfig {
  return {
    enabled: false,
    providerName: 'نموذج كنز الخاص المتطور',
    protocol: 'openai_compatible',
    baseUrl: '',
    modelId: '',
    imageEndpointPath: '',
    videoEndpointPath: '',
    timeoutMs: 45_000,
    temperature: 0.4,
    hasApiKey: false,
    maskedKeyHint: '',
    interfaceRouting: createDefaultInterfaceRouting(),
  };
}

export function maskSecretKeyHint(secret?: string): string {
  const trimmed = typeof secret === 'string' ? secret.trim() : '';
  if (!trimmed) return '';
  if (trimmed.length <= 6) return '••••••';
  return `${trimmed.slice(0, 3)}••••${trimmed.slice(-4)}`;
}

export function toPublicPrivateAiConfig(
  cfg?: Partial<PrivateAiServerConfig> | null
): PrivateAiPublicConfig {
  const defaults = createDefaultPrivateAiPublicConfig();
  const baseRouting = createDefaultInterfaceRouting();
  const rawRouting = cfg?.interfaceRouting;
  if (rawRouting && typeof rawRouting === 'object') {
    (Object.keys(baseRouting) as AiInterfaceDomain[]).forEach((domain) => {
      const val = rawRouting[domain];
      if (
        val === 'sovereign_only' ||
        val === 'auto_prefer_private' ||
        val === 'private_only' ||
        val === 'cloud_gemini'
      ) {
        baseRouting[domain] = val;
      }
    });
  }

  const secret =
    typeof cfg?.apiKey === 'string' && cfg.apiKey.trim()
      ? cfg.apiKey.trim()
      : '';
  const hasApiKey = Boolean(secret) || Boolean(cfg?.hasApiKey);
  const maskedKeyHint = secret
    ? maskSecretKeyHint(secret)
    : typeof cfg?.maskedKeyHint === 'string'
      ? cfg.maskedKeyHint
      : '';

  return {
    enabled: Boolean(cfg?.enabled),
    providerName:
      typeof cfg?.providerName === 'string' && cfg.providerName.trim()
        ? cfg.providerName.trim().slice(0, 80)
        : defaults.providerName,
    protocol:
      cfg?.protocol === 'sovereign_local'
        ? 'sovereign_local'
        : cfg?.protocol === 'custom_rest'
          ? 'custom_rest'
          : 'openai_compatible',
    baseUrl: typeof cfg?.baseUrl === 'string' ? cfg.baseUrl.trim() : '',
    modelId: typeof cfg?.modelId === 'string' ? cfg.modelId.trim() : '',
    imageEndpointPath:
      typeof cfg?.imageEndpointPath === 'string'
        ? cfg.imageEndpointPath.trim()
        : '',
    videoEndpointPath:
      typeof cfg?.videoEndpointPath === 'string'
        ? cfg.videoEndpointPath.trim()
        : '',
    timeoutMs:
      typeof cfg?.timeoutMs === 'number' &&
      Number.isFinite(cfg.timeoutMs) &&
      cfg.timeoutMs >= 5_000 &&
      cfg.timeoutMs <= 180_000
        ? Math.round(cfg.timeoutMs)
        : defaults.timeoutMs,
    temperature:
      typeof cfg?.temperature === 'number' &&
      Number.isFinite(cfg.temperature) &&
      cfg.temperature >= 0 &&
      cfg.temperature <= 1.5
        ? Number(cfg.temperature.toFixed(2))
        : defaults.temperature,
    hasApiKey,
    maskedKeyHint,
    interfaceRouting: baseRouting,
    updatedAt: typeof cfg?.updatedAt === 'string' ? cfg.updatedAt : undefined,
  };
}

function isDisallowedPrivateHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.local') ||
    host.endsWith('.localhost') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa')
  ) {
    return true;
  }

  // IPv4 literal checks (loopback, link-local, RFC1918 private, CGNAT)
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    const c = Number(ipv4Match[3]);
    const d = Number(ipv4Match[4]);
    if (a > 255 || b > 255 || c > 255 || d > 255) return true;
    if (a === 127 || a === 0 || a === 10 || a >= 224) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  // IPv6 private/link-local/ULA checks
  if (host.includes(':')) {
    if (
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80') ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:192.168.') ||
      host.startsWith('::ffff:169.254.')
    ) {
      return true;
    }
  }

  return false;
}

export function validatePrivateAiEndpointUrl(rawUrl: string): {
  valid: boolean;
  normalized?: string;
  error?: string;
} {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }
  if (trimmed.length > 500) {
    return { valid: false, error: 'رابط خادم النموذج الخاص طويل جداً.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      error: 'صيغة رابط خادم النموذج الخاص غير صالحة. يجب أن يبدأ بـ https://',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      error: 'يُسمح فقط ببروتوكول https:// أو http:// لرابط النموذج الخاص.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      error: 'لا يُسمح بتضمين اسم مستخدم أو كلمة مرور داخل الرابط مباشرة.',
    };
  }

  if (isDisallowedPrivateHostname(parsed.hostname)) {
    return {
      valid: false,
      error:
        'لا يُسمح باستخدام عناوين الشبكة الداخلية أو المحلية (localhost / IP خاص) لحماية الخادم.',
    };
  }

  const normalizedPath = parsed.pathname.replace(/\/+$/, '');
  return {
    valid: true,
    normalized: `${parsed.origin}${normalizedPath}`,
  };
}

export function sanitizePrivateAiSubpath(rawPath: string): {
  valid: boolean;
  normalized?: string;
  error?: string;
} {
  const trimmed = typeof rawPath === 'string' ? rawPath.trim() : '';
  if (!trimmed) return { valid: true, normalized: '' };
  if (trimmed.length > 200 || trimmed.includes('..') || trimmed.includes('://')) {
    return {
      valid: false,
      error: 'المسار الفرعي يجب أن يكون مساراً نسبياً آمناً يبدأ بـ / مثل /images/generations',
    };
  }
  const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  if (!/^\/[A-Za-z0-9/_\-.]+$/.test(withLeadingSlash)) {
    return {
      valid: false,
      error: 'يحتوي المسار الفرعي على رموز غير مسموح بها.',
    };
  }
  return { valid: true, normalized: withLeadingSlash };
}

export function sanitizePrivateAiConfigUpdate(
  incoming: PrivateAiConfigUpdateInput,
  existing?: Partial<PrivateAiServerConfig> | null
): {
  valid: boolean;
  config?: PrivateAiServerConfig;
  error?: string;
} {
  const current = toPublicPrivateAiConfig(existing);
  const nextBaseUrlRaw =
    incoming.baseUrl !== undefined ? incoming.baseUrl : current.baseUrl;
  const urlCheck = validatePrivateAiEndpointUrl(nextBaseUrlRaw);
  if (!urlCheck.valid) {
    return { valid: false, error: urlCheck.error };
  }

  const nextImgPathRaw =
    incoming.imageEndpointPath !== undefined
      ? incoming.imageEndpointPath
      : current.imageEndpointPath;
  const imgCheck = sanitizePrivateAiSubpath(nextImgPathRaw);
  if (!imgCheck.valid) {
    return { valid: false, error: imgCheck.error };
  }

  const nextVidPathRaw =
    incoming.videoEndpointPath !== undefined
      ? incoming.videoEndpointPath
      : current.videoEndpointPath;
  const vidCheck = sanitizePrivateAiSubpath(nextVidPathRaw);
  if (!vidCheck.valid) {
    return { valid: false, error: vidCheck.error };
  }

  const nextEnabled =
    typeof incoming.enabled === 'boolean' ? incoming.enabled : current.enabled;
  const nextProtocol: PrivateAiProtocol =
    incoming.protocol === 'sovereign_local'
      ? 'sovereign_local'
      : incoming.protocol === 'custom_rest'
        ? 'custom_rest'
        : incoming.protocol === 'openai_compatible'
          ? 'openai_compatible'
          : current.protocol;

  const rawModelId =
    incoming.modelId !== undefined
      ? incoming.modelId.trim().slice(0, 120)
      : current.modelId;
  const nextModelId =
    nextProtocol === 'sovereign_local' && !rawModelId
      ? 'kanz-sovereign-arabic-v1'
      : rawModelId;

  if (
    nextEnabled &&
    nextProtocol !== 'sovereign_local' &&
    (!urlCheck.normalized || !nextModelId)
  ) {
    return {
      valid: false,
      error:
        'عند تفعيل نموذج خارجي يجب إدخال رابط الخادم (Base URL) ومعرف النموذج (Model ID)، أو اختر النموذج السيادي المستقل المحلي.',
    };
  }

  const nextRouting = { ...current.interfaceRouting };
  if (incoming.interfaceRouting && typeof incoming.interfaceRouting === 'object') {
    (Object.keys(nextRouting) as AiInterfaceDomain[]).forEach((domain) => {
      const mode = incoming.interfaceRouting?.[domain];
      if (
        mode === 'sovereign_only' ||
        mode === 'auto_prefer_private' ||
        mode === 'private_only' ||
        mode === 'cloud_gemini'
      ) {
        nextRouting[domain] = mode;
      }
    });
  }

  let nextApiKey =
    typeof existing?.apiKey === 'string' && existing.apiKey.trim()
      ? existing.apiKey.trim()
      : undefined;
  if (incoming.clearApiKey) {
    nextApiKey = undefined;
  } else if (typeof incoming.apiKey === 'string' && incoming.apiKey.trim()) {
    nextApiKey = incoming.apiKey.trim().slice(0, 400);
  }

  const merged: PrivateAiServerConfig = {
    enabled: nextEnabled,
    providerName:
      typeof incoming.providerName === 'string' && incoming.providerName.trim()
        ? incoming.providerName.trim().slice(0, 80)
        : nextProtocol === 'sovereign_local' &&
            current.providerName === createDefaultPrivateAiPublicConfig().providerName
          ? 'نموذج كنز السيادي المستقل v1'
          : current.providerName,
    protocol: nextProtocol,
    baseUrl:
      nextProtocol === 'sovereign_local' ? '' : urlCheck.normalized || '',
    modelId: nextModelId,
    imageEndpointPath: imgCheck.normalized || '',
    videoEndpointPath: vidCheck.normalized || '',
    timeoutMs:
      typeof incoming.timeoutMs === 'number' &&
      Number.isFinite(incoming.timeoutMs)
        ? Math.min(180_000, Math.max(5_000, Math.round(incoming.timeoutMs)))
        : current.timeoutMs,
    temperature:
      typeof incoming.temperature === 'number' &&
      Number.isFinite(incoming.temperature)
        ? Math.min(1.5, Math.max(0, Number(incoming.temperature.toFixed(2))))
        : current.temperature,
    hasApiKey: Boolean(nextApiKey),
    maskedKeyHint: maskSecretKeyHint(nextApiKey),
    interfaceRouting: nextRouting,
    updatedAt: new Date().toISOString(),
    ...(nextApiKey ? { apiKey: nextApiKey } : {}),
  };

  return { valid: true, config: merged };
}

export function readAiClientAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (typeof window !== 'undefined') {
    const token =
      localStorage.getItem('kanz_session_token') ||
      localStorage.getItem('wasla_session_token') ||
      localStorage.getItem('wasla_auth_token') ||
      sessionStorage.getItem('kanz_session_token') ||
      sessionStorage.getItem('wasla_session_token') ||
      '';
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }
  return headers;
}

export function mapScreenToAiInterfaceDomain(
  screen?: string
): AiInterfaceDomain {
  switch (screen) {
    case 'merchant':
      return 'merchant_catalog';
    case 'craftsman':
      return 'craftsman_services';
    case 'business':
      return 'business_erp';
    case 'admin':
      return 'admin_ops';
    default:
      return 'storefront';
  }
}

export interface DomainAssistantResponse {
  mode: string;
  model: string;
  engineUsed?: AiEngineSource;
  interfaceDomain?: AiInterfaceDomain;
  reply: string;
  spokenReply?: string;
  matches: AiMatchedItem[];
  suggestedActions?: AiActionSuggestion[];
  followUpChips?: string[];
  generatedTitle?: string;
  generatedDescription?: string;
  promoOfferText?: string;
  matchedRule?: {
    id: string;
    domain: AiInterfaceDomain | 'all';
    questionOrPrompt: string;
    score: number;
    confidencePercent?: number;
    matchedTerms?: string[];
    matchedKeywords?: string[];
  };
  confidencePercent?: number;
  topCandidates?: Array<{
    id: string;
    domain: AiInterfaceDomain | 'all';
    title: string;
    score: number;
    confidencePercent: number;
    matchedTerms: string[];
    matchedKeywords: string[];
  }>;
}

export async function invokeInterfaceAiAssistant(params: {
  interfaceDomain: AiInterfaceDomain;
  mode:
    | 'customer_chat'
    | 'budget_finder'
    | 'merchant_assist'
    | 'semantic_search'
    | 'companion_chat'
    | 'voice_chat'
    | 'image_lookup';
  prompt: string;
  personaId?: string;
  activeScreen?: string;
  budget?: number;
  productTitle?: string;
  category?: string;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
  imageBase64?: string;
  imageMimeType?: string;
  matchAllDomains?: boolean;
  signal?: AbortSignal;
}): Promise<DomainAssistantResponse> {
  const res = await fetch('/api/ai/assistant', {
    method: 'POST',
    credentials: 'include',
    signal: params.signal,
    headers: readAiClientAuthHeaders(),
    body: JSON.stringify({
      interfaceDomain: params.interfaceDomain,
      mode: params.mode,
      prompt: params.prompt,
      personaId: params.personaId,
      activeScreen: params.activeScreen,
      budget: params.budget,
      productTitle: params.productTitle,
      category: params.category,
      history: params.history,
      ...(params.matchAllDomains ? { matchAllDomains: true } : {}),
      ...(params.imageBase64 && params.imageMimeType
        ? {
            imageBase64: params.imageBase64,
            imageMimeType: params.imageMimeType,
          }
        : {}),
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<DomainAssistantResponse> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'تعذر الاتصال بمحرك الذكاء الاصطناعي حالياً.');
  }

  return {
    mode: String(data.mode || params.mode),
    model: String(data.model || ''),
    engineUsed: data.engineUsed,
    interfaceDomain: data.interfaceDomain || params.interfaceDomain,
    reply: String(data.reply || 'تم تحليل طلبك بنجاح.'),
    spokenReply: typeof data.spokenReply === 'string' ? data.spokenReply : undefined,
    matches: Array.isArray(data.matches) ? data.matches : [],
    suggestedActions: Array.isArray(data.suggestedActions)
      ? data.suggestedActions
      : undefined,
    followUpChips: Array.isArray(data.followUpChips)
      ? data.followUpChips
      : undefined,
    generatedTitle: data.generatedTitle,
    generatedDescription: data.generatedDescription,
    promoOfferText: data.promoOfferText,
    matchedRule: data.matchedRule,
  };
}
