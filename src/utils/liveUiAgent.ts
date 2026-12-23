import type { AppSection } from '../components/TopNavbar';

export type LiveUiNavResolver = (
  areaText: string
) => { section?: AppSection; adminTab?: string } | null;

export type LiveUiOperation =
  | 'search'
  | 'click_button'
  | 'fill_field'
  | 'scroll'
  | 'list_controls'
  | 'navigate_and_act';

export interface LiveUiActionDirective {
  operation: LiveUiOperation;
  section?: AppSection;
  adminTab?: string;
  searchQuery?: string;
  targetLabel?: string;
  fieldLabel?: string;
  value?: string;
  scrollDirection?: 'down' | 'up' | 'top' | 'bottom';
  autoDock?: boolean;
}

export interface LiveUiCandidate {
  id: string;
  kind: 'search' | 'button' | 'tab' | 'input' | 'select' | 'link';
  label: string;
  placeholder?: string;
  contextLabel?: string;
}

export interface LiveUiControlDescriptor extends LiveUiCandidate {
  element: HTMLElement;
  rect: { left: number; top: number; width: number; height: number };
}

export interface LiveUiEntityDescriptor {
  kind: string;
  label: string;
  summary: string;
  actions: string[];
}

export interface LiveUiExecutionReport {
  ok: boolean;
  actionSummaryAr: string;
  matchedLabel?: string;
  matchedKind?: LiveUiCandidate['kind'];
  availableLabels?: string[];
  rect?: { left: number; top: number; width: number; height: number };
}

export function normalizeLiveUiText(input: string): string {
  return (input || '')
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[«»"'`،.؟!:;()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripArabicArticle(token: string): string {
  return token.startsWith('ال') && token.length > 3 ? token.slice(2) : token;
}

export function scoreLiveUiLabelMatch(query: string, candidateText: string): number {
  const normQ = normalizeLiveUiText(query);
  const normC = normalizeLiveUiText(candidateText);
  if (!normQ || !normC) return 0;
  if (normQ === normC) return 100;
  if (normC.startsWith(normQ)) return 85;
  if (normC.includes(normQ)) return 75;

  const qTokens = normQ
    .split(' ')
    .filter((t) => t.length >= 2)
    .map(stripArabicArticle);
  const cTokens = normC
    .split(' ')
    .filter((t) => t.length >= 2)
    .map(stripArabicArticle);

  if (qTokens.length === 0 || cTokens.length === 0) return 0;

  let matchedCount = 0;
  let partialCount = 0;
  for (const qt of qTokens) {
    if (cTokens.some((ct) => ct === qt)) {
      matchedCount += 1;
    } else if (cTokens.some((ct) => ct.includes(qt) || qt.includes(ct))) {
      partialCount += 1;
    }
  }

  const coverage = (matchedCount + partialCount * 0.65) / qTokens.length;
  if (matchedCount === 0 && partialCount === 0) return 0;
  return Math.round(coverage * 65 + Math.min(matchedCount * 5, 15));
}

export function pickBestUiCandidate<T extends LiveUiCandidate>(
  query: string,
  candidates: T[],
  preferredKinds?: LiveUiCandidate['kind'][]
): { best: T | null; score: number; alternatives: T[] } {
  if (!candidates.length) return { best: null, score: 0, alternatives: [] };

  const scored = candidates
    .map((candidate) => {
      const labelScore = scoreLiveUiLabelMatch(query, candidate.label);
      const placeholderScore = candidate.placeholder
        ? scoreLiveUiLabelMatch(query, candidate.placeholder)
        : 0;
      const contextScore = candidate.contextLabel
        ? scoreLiveUiLabelMatch(query, `${candidate.label} ${candidate.contextLabel}`)
        : 0;
      let score = Math.max(labelScore, placeholderScore, contextScore);
      if (score > 0 && preferredKinds?.includes(candidate.kind)) {
        score += 12;
      }
      return { candidate, score };
    })
    .filter((item) => item.score >= 25)
    .sort((a, b) => b.score - a.score);

  return {
    best: scored[0]?.candidate || null,
    score: scored[0]?.score || 0,
    alternatives: scored.slice(0, 4).map((x) => x.candidate),
  };
}

function cleanTargetPhrase(raw: string): string {
  return (raw || '')
    .replace(/^(?:على|فوق|الزر|زر|تبويب|قسم|نافذة|نافذه|خيار|قائمة|قائمه|مربع|حقل)\s+/gi, '')
    .replace(/^(?:الزر|زر|تبويب|خيار)\s+/gi, '')
    .replace(/[؟!.]+$/g, '')
    .trim();
}

export function parseLiveUiCommand(
  rawCommand: string,
  resolveNavArea?: LiveUiNavResolver
): LiveUiActionDirective | null {
  const command = (rawCommand || '').trim();
  if (!command) return null;
  const lower = normalizeLiveUiText(command);

  // 1. Compound: "افتح <section> ثم/و ابحث عن <q>" or "افتح <section> واضغط <btn>"
  const compoundMatch = command.match(
    /^(?:افتح|انتقل\s+(?:إلى|الى)|اذهب\s+(?:إلى|الى)|خذني\s+(?:إلى|الى)|روح)\s+(.+?)\s+(?:ثم\s+|وبعدين\s+|وبعدها\s+|و\s*)(?:(ابحث\s+عن|بحث\s+عن|دور\s+على|فلتر\s+بـ?|صفّي\s+بـ?)|(اضغط\s+على|اضغط\s+زر|اضغط|انقر\s+على|انقر|اكبس|اختر))\s+(.+)$/i
  );
  if (compoundMatch && resolveNavArea) {
    const targetArea = compoundMatch[1].trim();
    const isSearchVerb = Boolean(compoundMatch[2]);
    const restTarget = cleanTargetPhrase(compoundMatch[4].trim());
    const navResolved = resolveNavArea(targetArea);

    if (navResolved && (navResolved.section || navResolved.adminTab)) {
      if (isSearchVerb) {
        return {
          operation: 'search',
          section: navResolved.section || 'admin',
          adminTab: navResolved.adminTab,
          searchQuery: restTarget,
          autoDock: true,
        };
      }
      return {
        operation: 'click_button',
        section: navResolved.section || 'admin',
        adminTab: navResolved.adminTab,
        targetLabel: restTarget,
        autoDock: true,
      };
    }
  }

  // 2. Discover visible UI controls on screen
  if (
    /ما\s+هي\s+(?:الازرار|الأزرار|العناصر)|وش\s+(?:الازرار|الأزرار|العناصر)|اعرض\s+(?:الازرار|الأزرار|عناصر\s+الشاشة|ازرار\s+الشاشة)|اظهر\s+(?:الازرار|الأزرار|عناصر\s+الشاشة)|ازرار\s+الشاشة/i.test(
      lower
    )
  ) {
    return {
      operation: 'list_controls',
      autoDock: true,
    };
  }

  if (
    /(?:ماذا|ايش|وش)\s+(?:يظهر|المعروض|الموجود)|(?:اعرض|اظهر)\s+(?:النتائج|المنتجات|المستشفيات|المنشآت|عناصر\s+الشاشة)|(?:لخص|صف)\s+(?:الشاشة|النتائج)|(?:ما\s+هي|ماهي)\s+(?:المنتجات|المستشفيات|المنشآت)\s+(?:الظاهرة|المعروضة)/i.test(
      lower
    )
  ) {
    return { operation: 'list_controls', autoDock: true };
  }

  // 3. Scroll screen
  if (
    /^(?:انزل|مرر\s+(?:للاسفل|لاسفل|لتحت)|اسكرول\s+تحت|اطلع\s+(?:للاعلى|لاعلي|لفوق)|مرر\s+(?:للاعلى|لاعلي)|ارجع\s+(?:للاعلى|لفوق))(?:\s+|$)/i.test(
      lower
    )
  ) {
    const isUp = /اطلع|للاعلى|لاعلي|لفوق/i.test(lower);
    const isExtreme = /اخر|نهايه|بدايه|راس/i.test(lower);
    return {
      operation: 'scroll',
      scrollDirection: isUp ? (isExtreme ? 'top' : 'up') : isExtreme ? 'bottom' : 'down',
      autoDock: true,
    };
  }

  // 4. Fill specific field ("اكتب <value> في حقل <field>")
  const fillMatch = command.match(
    /^(?:اكتب|أدخل|ادخل|عبّي|عبي|ضع)\s+(.+?)\s+(?:في\s+(?:حقل|مربع|خانة|خانه)|داخل\s+(?:حقل|مربع))\s+(.+)$/i
  );
  if (fillMatch) {
    const value = fillMatch[1].trim();
    const fieldLabel = cleanTargetPhrase(fillMatch[2].trim());
    if (value && fieldLabel) {
      return {
        operation: 'fill_field',
        fieldLabel,
        value,
        autoDock: true,
      };
    }
  }

  // 5. In-screen live search ("ابحث في الشاشة عن ..." / "ابحث هنا عن ..." / "فلتر بـ ..." / "دور على ...")
  const screenSearchMatch =
    command.match(
      /^(?:ابحث|بحث|دوّر|دور|فتّش|فتش)\s+(?:في\s+(?:الشاشة|الشاشه|الصفحة|الصفحه|القائمة|القائمه|الجدول|هنا)|هنا|بالشاشة|بالشاشه)\s+(?:عن|على|بـ?)\s+(.+)$/i
    ) ||
    command.match(/^(?:فلتر|صفّي|صفي|رشّح|رشح)\s+(?:النتائج|الشاشة|الشاشه|القائمة|الجدول)?\s*(?:بـ|ب|عن|على)?\s+(.+)$/i) ||
    command.match(/^(?:امسح|صفّر|صفر|أفرغ|افرغ)\s+(?:مربع\s+|حقل\s+)?(?:البحث|الفلترة|الفلتره)$/i);

  if (screenSearchMatch) {
    const q = (screenSearchMatch[1] || '').trim();
    return {
      operation: 'search',
      searchQuery: q,
      autoDock: true,
    };
  }

  // 5b. Generic "ابحث عن <X>" when it targets a screen/tab directly like "ابحث عن وظيفة <q>" or "ابحث عن <product>" in live UI
  const genericSearchMatch = command.match(
    /^(?:ابحث|بحث|دوّر|دور)\s+(?:عن|على|في)\s+(.+)$/i
  );
  if (genericSearchMatch) {
    const rawQuery = genericSearchMatch[1].trim();
    // Avoid hijacking "قريب مني على الخريطة" or healthcare/jobs specialized search tools unless screen-scoped
    if (!/قريب\s*مني|على\s*الخريط|بالخريط|خريطة|خريطه/i.test(lower)) {
      // Check if user specified "ابحث عن <topic> في قسم <section>"
      const inSectionMatch = rawQuery.match(/^(.+?)\s+في\s+(?:قسم\s+|تبويب\s+|بوابة\s+|بوابه\s+)?(.+)$/i);
      if (inSectionMatch && resolveNavArea) {
        const qPart = inSectionMatch[1].trim();
        const secPart = inSectionMatch[2].trim();
        const navResolved = resolveNavArea(secPart);
        if (navResolved && (navResolved.section || navResolved.adminTab)) {
          return {
            operation: 'search',
            section: navResolved.section || 'admin',
            adminTab: navResolved.adminTab,
            searchQuery: qPart,
            autoDock: true,
          };
        }
      }
      // If query is not an existing healthcare/jobs structured tool trigger, allow live in-screen UI search
      if (
        !/مستشف|عياد|صيدلي|دكتور|طبيب|وظيف|وظائف|شواغر|شاغر/i.test(lower)
      ) {
        return {
          operation: 'search',
          searchQuery: rawQuery,
          autoDock: true,
        };
      }
    }
  }

  // 6. Click button / tab / trigger ("اضغط زر ..." / "اضغط على ..." / "انقر ..." / "اختر تبويب ...")
  const clickMatch = command.match(
    /^(?:اضغط\s+على|اضغط\s+زر|اضغط|انقر\s+على|انقر\s+زر|انقر|اكبس\s+على|اكبس\s+زر|اكبس|اختار|اختر|شغّل|شغل|فعّل|فعل|افتح\s+(?:زر|تبويب|نافذة|نافذه))\s+(.+)$/i
  );
  if (clickMatch) {
    const label = cleanTargetPhrase(clickMatch[1].trim());
    if (label) {
      return {
        operation: 'click_button',
        targetLabel: label,
        autoDock: true,
      };
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Browser DOM Discovery & Real Execution Helpers (safe in non-DOM SSR/tests)
// ---------------------------------------------------------------------------

function isElementVisible(el: HTMLElement): boolean {
  if (typeof window === 'undefined') return false;
  if (!el.isConnected) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 4 && rect.height > 4;
}

function isElementInViewport(el: HTMLElement): boolean {
  if (typeof window === 'undefined') return false;
  const rect = el.getBoundingClientRect();
  return rect.bottom > 0 && rect.right > 0 && rect.top < window.innerHeight && rect.left < window.innerWidth;
}

function isInsideLiveAssistantUi(el: HTMLElement): boolean {
  return Boolean(
    el.closest('[data-kanz-live-ui="true"]') ||
      el.closest('[data-testid="live-voice-overlay"]') ||
      el.closest('[data-testid="live-ui-dock"]') ||
      el.closest('[data-testid="live-ui-spotlight"]') ||
      el.closest('[data-testid="kanz-ai-companion-drawer"]') ||
      el.closest('[data-testid="kanz-ai-companion-pill"]')
  );
}

function extractReadableElementLabel(el: HTMLElement): string {
  const aria = el.getAttribute('aria-label')?.trim() || '';
  const title = el.getAttribute('title')?.trim() || '';
  const placeholder =
    el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
      ? el.placeholder?.trim() || ''
      : '';
  const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  if (aria) return aria;
  if (text && text.length <= 80) return text;
  if (title) return title;
  if (placeholder) return placeholder;
  return text.slice(0, 80);
}

export function collectLiveInteractiveControls(): LiveUiControlDescriptor[] {
  if (typeof document === 'undefined') return [];

  const selectors = [
    'input[type="search"]',
    'input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"])',
    'textarea',
    'button',
    '[role="tab"]',
    '[role="button"]',
    'a[href]',
    'select',
  ].join(', ');

  const nodes = Array.from(document.querySelectorAll<HTMLElement>(selectors));
  const controls: LiveUiControlDescriptor[] = [];
  const seen = new Set<HTMLElement>();

  for (let i = 0; i < nodes.length; i += 1) {
    const el = nodes[i];
    if (seen.has(el)) continue;
    seen.add(el);
    if (isInsideLiveAssistantUi(el)) continue;
    if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') {
      continue;
    }
    if (!isElementVisible(el)) continue;

    const label = extractReadableElementLabel(el);
    const placeholder =
      el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
        ? el.placeholder?.trim() || undefined
        : undefined;
    const contextLabel = el.closest<HTMLElement>('[data-kanz-live-entity]')?.dataset.kanzLiveName?.trim();
    if (!label && !placeholder) continue;

    let kind: LiveUiCandidate['kind'] = 'button';
    if (
      el instanceof HTMLInputElement &&
      (el.type === 'search' || /بحث|search/i.test(`${label} ${placeholder || ''}`))
    ) {
      kind = 'search';
    } else if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      kind = 'input';
    } else if (el instanceof HTMLSelectElement) {
      kind = 'select';
    } else if (el.getAttribute('role') === 'tab') {
      kind = 'tab';
    } else if (el.tagName.toLowerCase() === 'a') {
      kind = 'link';
    }

    const rect = el.getBoundingClientRect();
    controls.push({
      id: `live-ctrl-${i}`,
      kind,
      label: label || placeholder || 'عنصر تفاعلي',
      placeholder,
      contextLabel,
      element: el,
      rect: {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      },
    });
  }

  return controls;
}

export function collectLiveVisibleEntities(limit = 6): LiveUiEntityDescriptor[] {
  if (typeof document === 'undefined') return [];

  return Array.from(document.querySelectorAll<HTMLElement>('[data-kanz-live-entity]'))
    .filter((el) => !isInsideLiveAssistantUi(el) && isElementVisible(el) && isElementInViewport(el))
    .map((el) => {
      const actions = Array.from(el.querySelectorAll<HTMLElement>('button, a[href]'))
        .filter((action) => !isInsideLiveAssistantUi(action) && isElementVisible(action))
        .map(extractReadableElementLabel)
        .filter(Boolean)
        .filter((label, index, labels) => labels.indexOf(label) === index)
        .slice(0, 3);

      return {
        kind: el.dataset.kanzLiveEntity || 'item',
        label: el.dataset.kanzLiveName?.trim() || '',
        summary: el.dataset.kanzLiveSummary?.trim() || '',
        actions,
      };
    })
    .filter((entity) => entity.label || entity.summary)
    .slice(0, Math.max(0, limit));
}

export function formatLiveScreenSummary(
  entities: LiveUiEntityDescriptor[],
  controlLabels: string[] = []
): string {
  const entityLines = entities.slice(0, 5).map((entity, index) => {
    const details = [entity.summary, entity.actions.length ? `خيارات: ${entity.actions.join('، ')}` : '']
      .filter(Boolean)
      .join('؛ ');
    return `${index + 1}. ${entity.label || 'عنصر ظاهر'}${details ? ` — ${details}` : ''}`;
  });
  const uniqueControls = controlLabels.filter((label, index, labels) => label && labels.indexOf(label) === index).slice(0, 6);
  const parts: string[] = [];
  if (entityLines.length) {
    parts.push(`العناصر والنتائج الظاهرة الآن:\n${entityLines.join('\n')}`);
  }
  if (uniqueControls.length) {
    parts.push(`أزرار وعناصر تحكم متاحة: ${uniqueControls.join(' • ')}`);
  }
  return parts.length
    ? `${parts.join('\n')}\nاذكر اسم العنصر أو أحد الخيارات لأتفاعل معه أو أفتح تفاصيله.`
    : 'لم أجد بطاقات أو أزراراً ظاهرة قابلة للتعرّف في الشاشة الحالية.';
}

function setReactControlledInputValue(
  input: HTMLInputElement | HTMLTextAreaElement,
  nextValue: string
): void {
  const proto =
    input instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  input.focus();
  if (descriptor?.set) {
    descriptor.set.call(input, nextValue);
  } else {
    input.value = nextValue;
  }
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

export async function executeLiveUiDirectiveInDom(
  directive: LiveUiActionDirective,
  options?: {
    waitMsBeforeSearch?: number;
    onSpotlight?: (rect: { left: number; top: number; width: number; height: number }, labelAr: string) => void;
  }
): Promise<LiveUiExecutionReport> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return {
      ok: false,
      actionSummaryAr: 'بيئة المتصفح غير متاحة لتنفيذ الإجراء المباشر.',
    };
  }

  if (options?.waitMsBeforeSearch && options.waitMsBeforeSearch > 0) {
    await new Promise((r) => window.setTimeout(r, options.waitMsBeforeSearch));
  }

  if (directive.operation === 'scroll') {
    const dir = directive.scrollDirection || 'down';
    if (dir === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (dir === 'bottom') {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    } else if (dir === 'up') {
      window.scrollBy({ top: -Math.round(window.innerHeight * 0.65), behavior: 'smooth' });
    } else {
      window.scrollBy({ top: Math.round(window.innerHeight * 0.65), behavior: 'smooth' });
    }
    return {
      ok: true,
      actionSummaryAr:
        dir === 'up' || dir === 'top'
          ? 'تم تمرير الشاشة الحية للأعلى.'
          : 'تم تمرير الشاشة الحية للأسفل.',
    };
  }

  let controls = collectLiveInteractiveControls();

  // Retry briefly if screen just transitioned via lazy mount
  if (controls.length === 0) {
    await new Promise((r) => window.setTimeout(r, 260));
    controls = collectLiveInteractiveControls();
  }

  if (directive.operation === 'list_controls') {
    const buttonLabels = controls
      .filter((c) => c.kind === 'button' || c.kind === 'tab' || c.kind === 'search')
      .map((c) => c.label)
      .filter((v, idx, arr) => v && arr.indexOf(v) === idx)
      .slice(0, 8);
    const entities = collectLiveVisibleEntities();
    return {
      ok: true,
      availableLabels: buttonLabels,
      actionSummaryAr: formatLiveScreenSummary(entities, buttonLabels),
    };
  }

  if (directive.operation === 'search') {
    const q = (directive.searchQuery ?? '').trim();
    const searchCandidates = controls.filter(
      (c) =>
        c.kind === 'search' ||
        (c.kind === 'input' && /بحث|search/i.test(`${c.label} ${c.placeholder || ''}`))
    );
    const target = searchCandidates[0] || controls.find((c) => c.kind === 'input') || null;
    if (!target || !(target.element instanceof HTMLInputElement || target.element instanceof HTMLTextAreaElement)) {
      return {
        ok: false,
        availableLabels: controls.filter((c) => c.kind === 'button').slice(0, 5).map((c) => c.label),
        actionSummaryAr: 'لم أجد مربع بحث ظاهر في الشاشة الحالية. يمكنك التبديل إلى المتاجر أو الوظائف أو المستشفيات والبحث فوراً.',
      };
    }

    target.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    await new Promise((r) => window.setTimeout(r, 120));
    const rect = target.element.getBoundingClientRect();
    const spotRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    options?.onSpotlight?.(
      spotRect,
      q ? `كنز لايف يبحث: ${q}` : 'كنز لايف يفرغ البحث'
    );
    setReactControlledInputValue(target.element, q);

    return {
      ok: true,
      matchedKind: target.kind,
      matchedLabel: target.label,
      rect: spotRect,
      actionSummaryAr: q
        ? `تم البحث مباشرة داخل الشاشة الحية عن «${q}» وتحديث النتائج المعروضة.`
        : 'تم مسح مربع البحث في الشاشة الحية لعرض كل النتائج.',
    };
  }

  if (directive.operation === 'fill_field') {
    const fieldLabel = (directive.fieldLabel || '').trim();
    const value = directive.value ?? '';
    const inputs = controls.filter((c) => c.kind === 'input' || c.kind === 'search');
    const picked = pickBestUiCandidate(fieldLabel, inputs);
    if (
      !picked.best ||
      !(picked.best.element instanceof HTMLInputElement || picked.best.element instanceof HTMLTextAreaElement)
    ) {
      return {
        ok: false,
        availableLabels: inputs.slice(0, 5).map((c) => c.label),
        actionSummaryAr: `لم أجد حقل إدخال مطابق لـ «${fieldLabel}» في هذه الشاشة.`,
      };
    }
    picked.best.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    await new Promise((r) => window.setTimeout(r, 120));
    const rect = picked.best.element.getBoundingClientRect();
    const spotRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    options?.onSpotlight?.(spotRect, `كنز لايف يكتب في: ${picked.best.label}`);
    setReactControlledInputValue(picked.best.element, value);
    return {
      ok: true,
      matchedKind: picked.best.kind,
      matchedLabel: picked.best.label,
      rect: spotRect,
      actionSummaryAr: `تم إدخال «${value}» داخل حقل «${picked.best.label}».`,
    };
  }

  if (directive.operation === 'click_button') {
    const targetQuery = (directive.targetLabel || '').trim();
    if (!targetQuery) {
      return {
        ok: false,
        actionSummaryAr: 'اذكر اسم الزر أو التبويب الذي تريد من كنز لايف ضغطه.',
      };
    }
    let clickables = controls.filter(
      (c) => c.kind === 'button' || c.kind === 'tab' || c.kind === 'link'
    );
    let picked = pickBestUiCandidate(targetQuery, clickables, ['button', 'tab']);

    if (!picked.best && options?.waitMsBeforeSearch) {
      await new Promise((r) => window.setTimeout(r, 250));
      controls = collectLiveInteractiveControls();
      clickables = controls.filter(
        (c) => c.kind === 'button' || c.kind === 'tab' || c.kind === 'link'
      );
      picked = pickBestUiCandidate(targetQuery, clickables, ['button', 'tab']);
    }

    if (!picked.best) {
      const suggestions = clickables
        .map((c) => c.label)
        .filter((v, idx, arr) => v && arr.indexOf(v) === idx)
        .slice(0, 6);
      return {
        ok: false,
        availableLabels: suggestions,
        actionSummaryAr:
          suggestions.length > 0
            ? `لم أجد زراً مطابقاً لـ «${targetQuery}» في الشاشة الحالية. الأزرار المتاحة الآن: ${suggestions.join(' • ')}.`
            : `لم أجد زراً مطابقاً لـ «${targetQuery}» في الشاشة الحالية.`,
      };
    }

    picked.best.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    await new Promise((r) => window.setTimeout(r, 120));
    const rect = picked.best.element.getBoundingClientRect();
    const spotRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    options?.onSpotlight?.(spotRect, `كنز لايف يضغط: ${picked.best.label}`);
    picked.best.element.click();

    return {
      ok: true,
      matchedKind: picked.best.kind,
      matchedLabel: picked.best.label,
      rect: spotRect,
      actionSummaryAr: `تم ضغط «${picked.best.label}» مباشرة داخل الواجهة الحية.`,
    };
  }

  return {
    ok: false,
    actionSummaryAr: 'لم يتم تحديد إجراء واضح على الواجهة الحية.',
  };
}
