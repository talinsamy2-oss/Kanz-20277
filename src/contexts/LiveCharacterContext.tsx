import React, { createContext, useCallback, useContext, useMemo } from 'react';
import type {
  AiAssistantSettings,
  DriverWallet,
  OrderStatus,
  PermissionKey,
  PlatformOrder,
  PlatformSectionId,
  PlatformUser,
  StoreVendor,
  YemenGovernorate,
} from '../types/platform';
import {
  DEFAULT_AI_ASSISTANT_SETTINGS,
  mergeAiAssistantSettings,
  type AiMatchedItem,
} from '../utils/kanzAiHelpers';
import { hasPermission } from '../utils/permissions';
import type { LiveCharacterSnapshot, LiveExecutableTask } from '../utils/liveCharacterActions';
import type { CharacterSectionKey } from '../utils/sectionCharacters';
import {
  DEFAULT_HELPER_CHARACTERS_CONFIG,
  sanitizeHelperCharactersConfig,
  type HelperCharactersAdminConfig,
} from '../utils/helperCharactersConfig';
import { getCartDraftItemCount } from '../utils/kanzLiveProactiveEngine';

export interface LiveTaskExecutionResult {
  ok: boolean;
  messageAr: string;
}

export interface LiveCharacterContextValue {
  currentUser: PlatformUser | null;
  activeSection: PlatformSectionId;
  easyMode: boolean;
  governorates: YemenGovernorate[];
  snapshot: LiveCharacterSnapshot;
  helperConfig: HelperCharactersAdminConfig;
  aiSettings: AiAssistantSettings;
  can: (perm: PermissionKey) => boolean;
  executeTask: (task: LiveExecutableTask) => Promise<LiveTaskExecutionResult>;
  navigateSection: (section: PlatformSectionId) => void;
  navigateAdminTab: (tabId: string) => void;
  inspectOrder: (orderId: string) => void;
  selectMatch: (item: AiMatchedItem) => void;
  applyLiveSearch: (query: string) => { applied: boolean; messageAr: string };
  refreshState: () => Promise<void>;
  openAuth: () => void;
}

const DEFAULT_SNAPSHOT: LiveCharacterSnapshot = {
  orders: [],
  stores: [],
};

const DEFAULT_CONTEXT: LiveCharacterContextValue = {
  currentUser: null,
  activeSection: 'storefront',
  easyMode: false,
  governorates: [],
  snapshot: DEFAULT_SNAPSHOT,
  helperConfig: DEFAULT_HELPER_CHARACTERS_CONFIG,
  aiSettings: DEFAULT_AI_ASSISTANT_SETTINGS,
  can: () => false,
  executeTask: async () => ({
    ok: false,
    messageAr: 'سجّل دخولك أولاً لتنفيذ هذه المهمة مباشرة.',
  }),
  navigateSection: () => {},
  navigateAdminTab: () => {},
  inspectOrder: () => {},
  selectMatch: () => {},
  applyLiveSearch: (query: string) => runLiveDomSearchCoBrowse(query),
  refreshState: async () => {},
  openAuth: () => {},
};

const LiveCharacterContext = createContext<LiveCharacterContextValue>(DEFAULT_CONTEXT);

/**
 * Finds the active live view's search input, fills it via React's native setter
 * so state filters update immediately, scrolls it into view, and pulses an emerald ring.
 */
export function runLiveDomSearchCoBrowse(
  rawQuery: string
): { applied: boolean; messageAr: string } {
  const query = rawQuery.trim();
  if (typeof document === 'undefined' || !query) {
    return { applied: false, messageAr: 'اكتب كلمة البحث التي تريد أن أبحث لك عنها.' };
  }

  const preferredSelectors = [
    '#store-search',
    '#haraj-search',
    '#re-search',
    '#healthcare-search',
    '#jobs-search',
    'input[type="search"]',
    'input[placeholder*="ابحث"]',
  ];

  let target: HTMLInputElement | null = null;
  for (const sel of preferredSelectors) {
    const candidates = Array.from(document.querySelectorAll<HTMLInputElement>(sel));
    const visible = candidates.find(
      (el) => !el.disabled && el.offsetParent !== null
    );
    if (visible) {
      target = visible;
      break;
    }
  }

  if (!target) {
    return {
      applied: false,
      messageAr: `لا يوجد شريط بحث ظاهر في هذه الشاشة حالياً؛ يمكنك الانتقال للمتجر أو الحراج للبحث عن «${query}».`,
    };
  }

  try {
    const valueSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value'
    )?.set;
    if (valueSetter) {
      valueSetter.call(target, query);
    } else {
      target.value = query;
    }
    target.dispatchEvent(new Event('input', { bubbles: true }));
    target.dispatchEvent(new Event('change', { bubbles: true }));
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.focus({ preventScroll: true });

    const prevTransition = target.style.transition;
    const prevBoxShadow = target.style.boxShadow;
    target.style.transition = 'box-shadow 240ms ease';
    target.style.boxShadow = '0 0 0 4px rgba(14, 124, 91, 0.35)';
    window.setTimeout(() => {
      if (target) {
        target.style.boxShadow = prevBoxShadow;
        target.style.transition = prevTransition;
      }
    }, 1800);

    return {
      applied: true,
      messageAr: `بحثت لك مباشرة داخل الواجهة عن «${query}» وحدّثت النتائج أمامك.`,
    };
  } catch {
    return {
      applied: false,
      messageAr: `تعذر تعبئة شريط البحث تلقائياً؛ جرّب كتابة «${query}» يدوياً.`,
    };
  }
}

export function runLiveDomSelectOption(
  selectorList: string[],
  matchText: string
): boolean {
  if (typeof document === 'undefined' || !matchText) return false;
  for (const sel of selectorList) {
    const el = document.querySelector<HTMLSelectElement>(sel);
    if (!el || el.disabled || el.offsetParent === null) continue;
    const targetNorm = matchText.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').trim();
    const opt = Array.from(el.options).find((o) => {
      const valNorm = o.value.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').trim();
      const txtNorm = o.text.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').trim();
      return valNorm === targetNorm || txtNorm.includes(targetNorm);
    });
    if (opt) {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLSelectElement.prototype,
        'value'
      )?.set;
      if (setter) setter.call(el, opt.value);
      else el.value = opt.value;
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return true;
    }
  }
  return false;
}

export interface LiveCharacterProviderProps {
  currentUser: PlatformUser | null;
  activeSection: PlatformSectionId;
  easyMode: boolean;
  orders: PlatformOrder[];
  stores: StoreVendor[];
  governorates: YemenGovernorate[];
  driverWallet?: DriverWallet;
  pendingApprovalsCount?: number;
  roleEntryOverrides?: Partial<Record<PlatformUser['role'], PermissionKey[]>>;
  helperCharactersConfig?: Partial<HelperCharactersAdminConfig> | null;
  aiAssistantSettings?: Partial<AiAssistantSettings> | null;
  productsCount?: number;
  offersCount?: number;
  cartCount?: number;
  selectedGovernorate?: string;
  topOfferTitle?: string;
  topOfferPrice?: number;
  cheapestProductTitle?: string;
  cheapestProductPrice?: number;
  onNavigateSection: (section: PlatformSectionId) => void;
  onNavigateAdminTab: (tabId: string) => void;
  onInspectOrder: (orderId: string) => void;
  onSelectMatch: (item: AiMatchedItem) => void;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onRefreshState: () => Promise<void>;
  onOpenAuth: () => void;
  onOpenCart?: () => void;
  onShowOffers?: () => void;
  onSelectGovernorate?: (gov: string) => void;
  onSortChange?: (sort: 'default' | 'price_asc' | 'price_desc' | 'rating' | 'nearest') => void;
  children: React.ReactNode;
}

export const LiveCharacterProvider: React.FC<LiveCharacterProviderProps> = ({
  currentUser,
  activeSection,
  easyMode,
  orders,
  stores,
  governorates,
  driverWallet,
  pendingApprovalsCount,
  roleEntryOverrides,
  helperCharactersConfig,
  aiAssistantSettings,
  productsCount,
  offersCount,
  cartCount,
  selectedGovernorate,
  topOfferTitle,
  topOfferPrice,
  cheapestProductTitle,
  cheapestProductPrice,
  onNavigateSection,
  onNavigateAdminTab,
  onInspectOrder,
  onSelectMatch,
  onUpdateOrderStatus,
  onRefreshState,
  onOpenAuth,
  onOpenCart,
  onShowOffers,
  onSelectGovernorate,
  onSortChange,
  children,
}) => {
  const can = useCallback(
    (perm: PermissionKey) => hasPermission(currentUser, perm, roleEntryOverrides),
    [currentUser, roleEntryOverrides]
  );

  const snapshot = useMemo<LiveCharacterSnapshot>(
    () => ({
      orders,
      stores,
      driverWallet,
      pendingApprovalsCount,
      roleEntryOverrides,
      productsCount,
      offersCount,
      cartCount: typeof cartCount === 'number' ? cartCount : getCartDraftItemCount(currentUser?.id),
      selectedGovernorate,
      topOfferTitle,
      topOfferPrice,
      cheapestProductTitle,
      cheapestProductPrice,
    }),
    [
      orders,
      stores,
      driverWallet,
      pendingApprovalsCount,
      roleEntryOverrides,
      productsCount,
      offersCount,
      cartCount,
      currentUser?.id,
      selectedGovernorate,
      topOfferTitle,
      topOfferPrice,
      cheapestProductTitle,
      cheapestProductPrice,
    ]
  );

  const aiSettings = useMemo(
    () => mergeAiAssistantSettings(aiAssistantSettings),
    [aiAssistantSettings]
  );

  const helperConfig = useMemo(
    () =>
      sanitizeHelperCharactersConfig(
        helperCharactersConfig ?? aiAssistantSettings?.helperCharactersConfig
      ),
    [helperCharactersConfig, aiAssistantSettings?.helperCharactersConfig]
  );

  const applyLiveSearch = useCallback((query: string) => {
    return runLiveDomSearchCoBrowse(query);
  }, []);

  const executeTask = useCallback(
    async (task: LiveExecutableTask): Promise<LiveTaskExecutionResult> => {
      if (task.kind === 'open_auth') {
        onOpenAuth();
        return { ok: true, messageAr: 'فتحت لك شاشة تسجيل الدخول الآن.' };
      }

      if (task.requiredPermission && !hasPermission(currentUser, task.requiredPermission, roleEntryOverrides)) {
        return {
          ok: false,
          messageAr: 'عذراً، هذه المهمة غير متاحة ضمن صلاحيات حسابك الحالية.',
        };
      }

      try {
        switch (task.kind) {
          case 'navigate':
            if (task.targetSection) {
              onNavigateSection(task.targetSection);
              return { ok: true, messageAr: `انتقلت معك مباشرة إلى القسم المطلوب (${task.labelAr}).` };
            }
            return { ok: false, messageAr: 'القسم المطلوب غير محدد.' };

          case 'admin_tab':
            if (task.adminTab) {
              onNavigateAdminTab(task.adminTab);
              return { ok: true, messageAr: `فتحت لك تبويب «${task.labelAr}» مباشرة.` };
            }
            return { ok: false, messageAr: 'التبويب غير محدد.' };

          case 'inspect_order':
            if (task.orderId) {
              onInspectOrder(task.orderId);
              return { ok: true, messageAr: `عرضت لك تفاصيل الطلب مباشرة (${task.labelAr}).` };
            }
            return { ok: false, messageAr: 'رقم الطلب غير متوفر.' };

          case 'accept_order':
            if (!task.orderId) return { ok: false, messageAr: 'رقم الطلب غير متوفر.' };
            await onUpdateOrderStatus(task.orderId, 'driver_assigned');
            return {
              ok: true,
              messageAr: `ممتاز! تم قبول الطلب وإسناده إليك بنجاح (${task.labelAr}).`,
            };

          case 'confirm_order':
            if (!task.orderId) return { ok: false, messageAr: 'رقم الطلب غير متوفر.' };
            await onUpdateOrderStatus(task.orderId, 'merchant_confirmed');
            return {
              ok: true,
              messageAr: `تم تأكيد الطلب بنجاح وبدأ التجهيز (${task.labelAr}).`,
            };

          case 'mark_ready':
            if (!task.orderId) return { ok: false, messageAr: 'رقم الطلب غير متوفر.' };
            await onUpdateOrderStatus(task.orderId, task.orderStatus || 'awaiting_driver');
            return {
              ok: true,
              messageAr: `تم تحديث حالة الطلب إلى جاهز بنجاح (${task.labelAr}).`,
            };

          case 'search_live':
            if (!task.searchQuery) return { ok: false, messageAr: 'عبارة البحث غير محددة.' };
            {
              const res = runLiveDomSearchCoBrowse(task.searchQuery);
              return { ok: res.applied, messageAr: res.messageAr };
            }

          case 'refresh_state':
            await onRefreshState();
            return { ok: true, messageAr: 'تم تحديث جميع البيانات الحية أمامك الآن.' };

          case 'open_cart': {
            if (onOpenCart) {
              onOpenCart();
              return { ok: true, messageAr: 'فتحت معك سلة المشتريات الآن!' };
            }
            const btn = document.querySelector<HTMLButtonElement>('[data-testid="floating-cart-btn"]');
            if (btn) {
              btn.click();
              return { ok: true, messageAr: 'فتحت معك سلة المشتريات الآن!' };
            }
            onNavigateSection('storefront');
            return { ok: true, messageAr: 'نقلتك إلى المتجر لفتح سلتك ومراجعة منتجاتك.' };
          }

          case 'read_cart_summary': {
            const count = typeof cartCount === 'number' ? cartCount : getCartDraftItemCount(currentUser?.id);
            if (count <= 0) {
              return {
                ok: true,
                messageAr: 'سلتك فارغة حالياً. قل اسم أي منتج تريد إضافته وسأبحث لك عنه فوراً!',
              };
            }
            return {
              ok: true,
              messageAr: `لديك الآن ${count} ${count === 1 ? 'منتج' : 'منتجات'} في السلة. قل «افتح السلة» لمراجعة التوصيل وإتمام الطلب.`,
            };
          }

          case 'show_offers': {
            if (onShowOffers) {
              onShowOffers();
            } else {
              const offersBtn = Array.from(document.querySelectorAll('button')).find((b) =>
                /(عروض الفلاش|العروض)/.test(b.textContent || '')
              );
              offersBtn?.click();
            }
            const count = offersCount || 0;
            if (count > 0 && topOfferTitle) {
              return {
                ok: true,
                messageAr: `عرضت لك ${count} عروض حية الآن، أبرزها «${topOfferTitle}»${topOfferPrice ? ` بسعر ${Math.round(topOfferPrice)} ريال` : ''}!`,
              };
            }
            return { ok: true, messageAr: 'فتحت لك قسم العروض الحالية، تصفح التخفيضات المتوفرة الآن.' };
          }

          case 'select_governorate': {
            const gov = task.governorateName || '';
            if (onSelectGovernorate && gov) {
              onSelectGovernorate(gov);
              return { ok: true, messageAr: `صفّيت لك النتائج داخل محافظة ${gov} الآن!` };
            }
            const applied = runLiveDomSelectOption(
              ['select[aria-label*="المحافظة"]', 'select[aria-label*="محافظة"]'],
              gov
            );
            return applied
              ? { ok: true, messageAr: `صفّيت لك النتائج داخل محافظة ${gov} الآن!` }
              : { ok: false, messageAr: `لم أجد فلتر المحافظة في هذه الشاشة حالياً.` };
          }

          case 'sort_results': {
            const mode = task.sortMode || 'price_asc';
            if (onSortChange) {
              onSortChange(mode);
            } else {
              const labelMap: Record<string, string> = {
                price_asc: 'الأقل سعراً',
                price_desc: 'الأعلى سعراً',
                rating: 'الأعلى تقييماً',
                nearest: 'الأقرب لموقعي',
              };
              runLiveDomSelectOption(
                ['select[aria-label*="ترتيب"]', 'select[aria-label*="فرز النتائج"]'],
                labelMap[mode] || 'الأقل سعراً'
              );
            }
            if (mode === 'price_asc' && cheapestProductTitle) {
              return {
                ok: true,
                messageAr: `رتّبت لك النتائج بالأقل سعراً! أرخص منتج هو «${cheapestProductTitle}»${cheapestProductPrice ? ` بسعر ${Math.round(cheapestProductPrice)} ريال` : ''}.`,
              };
            }
            return { ok: true, messageAr: `تم ترتيب النتائج حسب «${task.labelAr}» الآن!` };
          }

          default:
            return { ok: false, messageAr: 'هذا الإجراء غير مدعوم حالياً.' };
        }
      } catch (err) {
        return {
          ok: false,
          messageAr:
            err instanceof Error
              ? err.message
              : 'تعذر تنفيذ المهمة الآن، حاول مرة أخرى.',
        };
      }
    },
    [
      currentUser,
      roleEntryOverrides,
      cartCount,
      offersCount,
      topOfferTitle,
      topOfferPrice,
      cheapestProductTitle,
      cheapestProductPrice,
      onOpenAuth,
      onNavigateSection,
      onNavigateAdminTab,
      onInspectOrder,
      onUpdateOrderStatus,
      onRefreshState,
      onOpenCart,
      onShowOffers,
      onSelectGovernorate,
      onSortChange,
    ]
  );

  const value = useMemo<LiveCharacterContextValue>(
    () => ({
      currentUser,
      activeSection,
      easyMode,
      governorates,
      snapshot,
      helperConfig,
      aiSettings,
      can,
      executeTask,
      navigateSection: onNavigateSection,
      navigateAdminTab: onNavigateAdminTab,
      inspectOrder: onInspectOrder,
      selectMatch: onSelectMatch,
      applyLiveSearch,
      refreshState: onRefreshState,
      openAuth: onOpenAuth,
    }),
    [
      currentUser,
      activeSection,
      easyMode,
      governorates,
      snapshot,
      helperConfig,
      aiSettings,
      can,
      executeTask,
      onNavigateSection,
      onNavigateAdminTab,
      onInspectOrder,
      onSelectMatch,
      applyLiveSearch,
      onRefreshState,
      onOpenAuth,
    ]
  );

  return (
    <LiveCharacterContext.Provider value={value}>
      {children}
    </LiveCharacterContext.Provider>
  );
};

export function useLiveCharacter(): LiveCharacterContextValue {
  return useContext(LiveCharacterContext);
}

export function resolveLiveCharacterSection(
  section: CharacterSectionKey,
  easyMode: boolean
): CharacterSectionKey {
  if (section === 'auth' || section === 'pending') return section;
  return easyMode ? 'easy_mode' : section;
}
