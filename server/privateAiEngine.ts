import type {
  AiInterfaceDomain,
  PrivateAiPublicConfig,
  PrivateAiRoutingMode,
} from '../src/lib/ai/privateModelCore';
import {
  createDefaultPrivateAiPublicConfig,
  maskSecretKeyHint,
  toPublicPrivateAiConfig,
  validatePrivateAiEndpointUrl,
} from '../src/lib/ai/privateModelCore';
import type { CommissionConfig } from '../src/types/platform';

export interface EffectivePrivateAiState {
  publicConfig: PrivateAiPublicConfig;
  resolvedApiKey: string;
  envKeyPresent: boolean;
}

export function resolveEffectivePrivateAiState(params: {
  config?: CommissionConfig;
  dbSecret?: string;
}): EffectivePrivateAiState {
  const basePublic = toPublicPrivateAiConfig(params.config?.privateAiConfig);
  const envUrl = process.env.PRIVATE_AI_BASE_URL?.trim() || '';
  const envModel = process.env.PRIVATE_AI_MODEL_ID?.trim() || '';
  const envKey = process.env.PRIVATE_AI_API_KEY?.trim() || '';

  const effectiveBaseUrl = basePublic.baseUrl || envUrl;
  const effectiveModelId = basePublic.modelId || envModel;
  const dbSecretClean =
    typeof params.dbSecret === 'string' ? params.dbSecret.trim() : '';
  const resolvedApiKey = dbSecretClean || envKey;

  const hasApiKey = Boolean(resolvedApiKey);
  const maskedKeyHint = resolvedApiKey
    ? maskSecretKeyHint(resolvedApiKey)
    : basePublic.maskedKeyHint;

  return {
    publicConfig: {
      ...basePublic,
      baseUrl: effectiveBaseUrl,
      modelId: effectiveModelId,
      hasApiKey,
      maskedKeyHint,
    },
    resolvedApiKey,
    envKeyPresent: Boolean(envKey),
  };
}

export function resolveRoutingDecisionForDomain(params: {
  state: EffectivePrivateAiState;
  domain: AiInterfaceDomain;
}): {
  mode: PrivateAiRoutingMode;
  useSovereignLocal: boolean;
  usePrivateModel: boolean;
  requirePrivateOnly: boolean;
  privateConfigured: boolean;
} {
  const { publicConfig } = params.state;
  const defaults = createDefaultPrivateAiPublicConfig();
  const mode: PrivateAiRoutingMode =
    publicConfig.interfaceRouting?.[params.domain] ||
    defaults.interfaceRouting[params.domain];

  const isSovereignProtocol = publicConfig.protocol === 'sovereign_local';
  const privateConfigured = Boolean(
    publicConfig.enabled &&
      (isSovereignProtocol || (publicConfig.baseUrl && publicConfig.modelId))
  );

  if (mode === 'sovereign_only') {
    return {
      mode,
      useSovereignLocal: true,
      usePrivateModel: false,
      requirePrivateOnly: false,
      privateConfigured,
    };
  }

  if (mode === 'cloud_gemini') {
    return {
      mode,
      useSovereignLocal: false,
      usePrivateModel: false,
      requirePrivateOnly: false,
      privateConfigured,
    };
  }

  if (isSovereignProtocol && publicConfig.enabled) {
    return {
      mode,
      useSovereignLocal: true,
      usePrivateModel: false,
      requirePrivateOnly: false,
      privateConfigured: true,
    };
  }

  if (mode === 'private_only') {
    return {
      mode,
      useSovereignLocal: false,
      usePrivateModel: true,
      requirePrivateOnly: true,
      privateConfigured,
    };
  }

  return {
    mode,
    useSovereignLocal: false,
    usePrivateModel: privateConfigured,
    requirePrivateOnly: false,
    privateConfigured,
  };
}

function assertSafeOutboundUrl(baseUrl: string, subpath = ''): string {
  const urlCheck = validatePrivateAiEndpointUrl(baseUrl);
  if (!urlCheck.valid || !urlCheck.normalized) {
    throw new Error(
      urlCheck.error || 'رابط خادم النموذج الخاص غير صالح أو غير مضبوط.'
    );
  }
  const cleanSubpath = subpath ? (subpath.startsWith('/') ? subpath : `/${subpath}`) : '';
  return `${urlCheck.normalized}${cleanSubpath}`;
}

export async function invokePrivateAiChat(params: {
  state: EffectivePrivateAiState;
  systemInstruction: string;
  userMessage: string;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
  imageAttachment?: { mimeType: string; data: string };
}): Promise<{ rawText: string; modelId: string }> {
  const { publicConfig, resolvedApiKey } = params.state;
  if (!publicConfig.baseUrl || !publicConfig.modelId) {
    throw new Error(
      'إعدادات النموذج الخاص غير مكتملة. يرجى إدخال رابط الخادم ومعرف النموذج في لوحة الإدارة.'
    );
  }

  const endpointPath =
    publicConfig.protocol === 'openai_compatible'
      ? publicConfig.baseUrl.endsWith('/chat/completions')
        ? ''
        : publicConfig.baseUrl.endsWith('/v1')
          ? '/chat/completions'
          : '/v1/chat/completions'
      : '';

  const targetUrl = assertSafeOutboundUrl(publicConfig.baseUrl, endpointPath);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'aistudio-build',
  };
  if (resolvedApiKey) {
    headers.Authorization = `Bearer ${resolvedApiKey}`;
  }

  const historyMessages = (params.history || []).map((turn) => ({
    role: turn.role === 'model' ? 'assistant' : 'user',
    content: turn.text,
  }));

  const userContent = params.imageAttachment
    ? [
        { type: 'text', text: params.userMessage },
        {
          type: 'image_url',
          image_url: {
            url: `data:${params.imageAttachment.mimeType};base64,${params.imageAttachment.data}`,
          },
        },
      ]
    : params.userMessage;

  const payload =
    publicConfig.protocol === 'openai_compatible'
      ? {
          model: publicConfig.modelId,
          temperature: publicConfig.temperature,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: params.systemInstruction },
            ...historyMessages,
            { role: 'user', content: userContent },
          ],
        }
      : {
          model: publicConfig.modelId,
          temperature: publicConfig.temperature,
          systemInstruction: params.systemInstruction,
          prompt: params.userMessage,
          history: historyMessages,
          ...(params.imageAttachment ? { image: params.imageAttachment } : {}),
        };

  const upstream = await fetch(targetUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(publicConfig.timeoutMs),
  });

  const data = (await upstream.json().catch(() => ({}))) as {
    error?: { message?: string } | string;
    choices?: Array<{ message?: { content?: string } }>;
    reply?: string;
    output_text?: string;
    text?: string;
  };

  if (!upstream.ok) {
    const errDetail =
      typeof data.error === 'string'
        ? data.error
        : data.error?.message || `HTTP ${upstream.status}`;
    throw new Error(`خطأ من خادم النموذج الخاص: ${errDetail}`);
  }

  const content =
    data.choices?.[0]?.message?.content ||
    data.output_text ||
    data.text ||
    data.reply ||
    '';

  if (!content || typeof content !== 'string') {
    throw new Error('لم يُرجع خادم النموذج الخاص نص استجابة صالحاً.');
  }

  return {
    rawText: content,
    modelId: publicConfig.modelId,
  };
}

export async function probePrivateAiModelConnection(
  state: EffectivePrivateAiState
): Promise<{
  reachable: boolean;
  latencyMs: number;
  modelId: string;
  protocol: string;
  replyPreview: string;
}> {
  const startedAt = Date.now();
  const result = await invokePrivateAiChat({
    state,
    systemInstruction:
      'Reply strictly with JSON: {"reply":"جاهز للعمل","status":"ok"}',
    userMessage: 'اختبار جاهزية الاتصال بنموذج كنز اليمن الخاص.',
  });
  return {
    reachable: true,
    latencyMs: Math.max(1, Date.now() - startedAt),
    modelId: result.modelId,
    protocol: state.publicConfig.protocol,
    replyPreview: result.rawText.slice(0, 180),
  };
}
