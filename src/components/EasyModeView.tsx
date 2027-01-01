import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  LocateFixed,
  MessageCircle,
  Mic,
  Minus,
  PackageCheck,
  Phone,
  Plus,
  Radio,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Truck,
  User,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Building2,
  Wallet,
} from 'lucide-react';
import { ExpressiveMascot } from './common/ExpressiveMascot';
import { CharacterDialogueBanner } from './common/CharacterDialogueBanner';
import { AndroidApkNavButton } from './AndroidApkDownloadModal';
import type {
  CommissionConfig,
  CraftQuote,
  CustomerTrustScore,
  DirectTransportRequest,
  HarajListing,
  PlatformOrder,
  PlatformUser,
  ProductItem,
  StoreVendor,
  TransportPricingMode,
  TransportVehicleType,
  WalletProvider,
  YemenGovernorate,
  SupportedCurrencyCode,
  RealEstateAd,
  WalletTransaction,
} from '../types/platform';
import {
  getStoredVoiceSpeed,
  speakArabicText,
} from '../utils/arabicSpeechPlayer';
import { resolveActiveAiPersona } from '../utils/kanzAiHelpers';
import { resolveCharacterVoiceProfile } from '../utils/sectionCharacters';
import {
  calculateDeliveryFee,
  formatYER,
  WALLET_LABELS,
} from '../utils/commissionEngine';
import {
  buildEasyWhatsappHelpUrl,
  buildProductSpeechText,
  EASY_CRAFT_PRESETS,
  EASY_QUICK_SHORTCUTS,
  EASY_TRANSPORT_PRESETS,
  matchEasyVoiceOrTextIntent,
  simplifyOrderProgress,
  validateAndBuildEasyOrder,
  type EasyModeTab,
} from '../utils/easyModeEngine';
import { evaluateCustomerCodEligibility } from '../utils/accountingEngine';
import {
  getActivePaymentMethods,
  validateRealTransferReference,
} from '../utils/paymentMethodsEngine';
import { sanitizeSafeMediaUrl } from '../utils/siteContentEngine';
import { resolveHarajImageSrc } from '../utils/harajMedia';
import { ApkDownloadButton } from './PWAInstallButton';
import type { AppSection } from './TopNavbar';

interface EasyModeViewProps {
  stores: StoreVendor[];
  products: ProductItem[];
  orders: PlatformOrder[];
  craftQuotes?: CraftQuote[];
  harajListings?: HarajListing[];
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  currentUser: PlatformUser;
  customerTrustScore?: CustomerTrustScore;
  initialTab?: EasyModeTab;
  onExitEasyMode: () => void;
  onNavigateFullSection: (section: AppSection) => void;
  onOpenAuth?: () => void;
  onOpenStoreNotifications?: () => void;
  onOpenAiAssistant?: () => void;
  onOpenLiveAssistant?: () => void;
  unreadNotificationsCount?: number;
  apkDownloadUrl?: string;
  onPlaceOrder: (payload: {
    customerName: string;
    customerPhone: string;
    storeId: string;
    dropoffGovernorate: string;
    dropoffDistrict: string;
    dropoffAddress: string;
    dropoffLat?: number;
    dropoffLng?: number;
    items: {
      productId: string;
      title: string;
      qty: number;
      unitPrice: number;
      offerId?: string;
    }[];
    paymentMethod: WalletProvider;
    paymentReference?: string;
    payFromWallet: boolean;
  }) => Promise<PlatformOrder>;
  onConfirmReceipt: (orderId: string, rating: number) => Promise<void>;
  onRequestCraftQuote: (payload: {
    storeId: string;
    problemTitle: string;
    problemDescription: string;
    governorate: string;
    district: string;
    address: string;
    urgency: 'normal' | 'urgent' | 'emergency';
  }) => Promise<CraftQuote>;
  onCreateDirectTransport: (payload: {
    recipientName: string;
    recipientPhone: string;
    pickupGovernorate: string;
    pickupDistrict: string;
    pickupAddress: string;
    dropoffGovernorate: string;
    dropoffDistrict: string;
    dropoffAddress: string;
    vehicleType: TransportVehicleType;
    transportType?: 'cargo' | 'passenger';
    passengerCount?: number;
    cargoTitle: string;
    cargoDescription: string;
    pricingMode: TransportPricingMode;
    customerBudget: number;
    paymentMethod: WalletProvider;
    payFromWallet?: boolean;
  }) => Promise<DirectTransportRequest>;
  activeCurrency?: SupportedCurrencyCode;
  onChangeCurrency?: (currency: SupportedCurrencyCode) => void;
  realEstateAds?: RealEstateAd[];
  transactions?: WalletTransaction[];
  onTopupWallet?: (
    userId: string,
    amount: number,
    walletProvider: WalletProvider,
    referenceCode: string,
    currencyCode?: SupportedCurrencyCode
  ) => Promise<void>;
  onWithdrawPayout?: (
    userId: string,
    amount: number,
    walletProvider: WalletProvider,
    walletNumber: string,
    currencyCode?: SupportedCurrencyCode
  ) => Promise<void>;
}

export const EasyModeView: React.FC<EasyModeViewProps> = ({
  stores,
  products,
  orders,
  harajListings = [],
  governorates,
  config,
  currentUser,
  customerTrustScore,
  initialTab = 'hub',
  onExitEasyMode,
  onNavigateFullSection,
  onOpenAuth,
  onOpenStoreNotifications,
  onOpenAiAssistant,
  onOpenLiveAssistant,
  unreadNotificationsCount = 0,
  apkDownloadUrl,
  onPlaceOrder,
  onConfirmReceipt,
  onRequestCraftQuote,
  onCreateDirectTransport,
  realEstateAds = [],
  transactions = [],
  onTopupWallet,
  onWithdrawPayout,
}) => {
  const [activeTab, setActiveTab] = useState<EasyModeTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedShortcutId, setSelectedShortcutId] = useState<string>('all');

  // Voice & Audio Read-Aloud State
  const [spokenCaption, setSpokenCaption] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const speechAbortRef = useRef<AbortController | null>(null);
  const easyAudioRef = useRef<HTMLAudioElement | null>(null);

  // Easy Buy 2-Step Checkout Modal State
  const [checkoutProduct, setCheckoutProduct] = useState<ProductItem | null>(null);
  const [checkoutQty, setCheckoutQty] = useState(1);
  const [buyerName, setBuyerName] = useState(currentUser.name || '');
  const [buyerPhone, setBuyerPhone] = useState(currentUser.phone || '');
  const [buyerGov, setBuyerGov] = useState(
    currentUser.governorate || governorates[0]?.name || 'أمانة العاصمة'
  );
  const [buyerDistrict, setBuyerDistrict] = useState(
    currentUser.district ||
      governorates[0]?.districts[0] ||
      'السبعين'
  );
  const [buyerAddress, setBuyerAddress] = useState(
    currentUser.savedAddress || ''
  );
  const [buyerLat, setBuyerLat] = useState<number | undefined>(undefined);
  const [buyerLng, setBuyerLng] = useState<number | undefined>(undefined);
  const [paymentMethod, setPaymentMethod] = useState<WalletProvider>('cod');
  const [payFromWallet, setPayFromWallet] = useState(false);
  const [paymentRef, setPaymentRef] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [placedOrderSuccess, setPlacedOrderSuccess] =
    useState<PlatformOrder | null>(null);

  useEffect(() => {
    if (!checkoutProduct || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCheckoutProduct(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [checkoutProduct]);

  // Easy Craft State
  const [selectedCraftPresetId, setSelectedCraftPresetId] = useState(
    EASY_CRAFT_PRESETS[0].id
  );
  const [selectedCraftStoreId, setSelectedCraftStoreId] = useState('');
  const [craftUrgency, setCraftUrgency] = useState<'normal' | 'urgent'>('urgent');
  const [craftAddress, setCraftAddress] = useState(
    currentUser.savedAddress || ''
  );
  const [craftGov, setCraftGov] = useState(
    currentUser.governorate || governorates[0]?.name || 'أمانة العاصمة'
  );
  const [craftDistrict, setCraftDistrict] = useState(
    currentUser.district || governorates[0]?.districts[0] || 'السبعين'
  );
  const [craftBusy, setCraftBusy] = useState(false);
  const [craftFeedback, setCraftFeedback] = useState('');

  // Easy Transport State
  const [selectedTransportPresetId, setSelectedTransportPresetId] = useState(
    EASY_TRANSPORT_PRESETS[0].id
  );
  const [pickupGov, setPickupGov] = useState(
    currentUser.governorate || governorates[0]?.name || 'أمانة العاصمة'
  );
  const [pickupDistrict, setPickupDistrict] = useState(
    currentUser.district || governorates[0]?.districts[0] || 'السبعين'
  );
  const [pickupAddress, setPickupAddress] = useState(
    currentUser.savedAddress || ''
  );
  const [dropoffGov, setDropoffGov] = useState(
    currentUser.governorate || governorates[0]?.name || 'أمانة العاصمة'
  );
  const [dropoffDistrict, setDropoffDistrict] = useState(
    governorates[0]?.districts[1] || governorates[0]?.districts[0] || 'التحرير'
  );
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [recipientName, setRecipientName] = useState(currentUser.name || '');
  const [recipientPhone, setRecipientPhone] = useState(currentUser.phone || '');
  const [transportBusy, setTransportBusy] = useState(false);
  const [transportFeedback, setTransportFeedback] = useState('');

  // Track actions state
  const [confirmingOrderId, setConfirmingOrderId] = useState<string | null>(null);
  const [trackFeedback, setTrackFeedback] = useState('');
  const [gpsNotice, setGpsNotice] = useState('');

  const storeById = useMemo(
    () => new Map(stores.map((s) => [s.id, s])),
    [stores]
  );

  const openRetailProducts = useMemo(() => {
    return products.filter((p) => {
      if (!p.inStock || p.price <= 0) return false;
      const store = storeById.get(p.storeId);
      return Boolean(store && store.isOpen && store.vendorType === 'store');
    });
  }, [products, storeById]);

  const craftsmanStores = useMemo(
    () => stores.filter((s) => s.vendorType === 'craftsman' && s.isOpen),
    [stores]
  );

  useEffect(() => {
    if (!selectedCraftStoreId && craftsmanStores.length > 0) {
      setSelectedCraftStoreId(craftsmanStores[0].id);
    }
  }, [craftsmanStores, selectedCraftStoreId]);

  const myOrders = useMemo(() => {
    return orders
      .filter(
        (o) =>
          o.customerId === currentUser.id ||
          o.customerPhone === currentUser.phone
      )
      .slice(0, 12);
  }, [orders, currentUser.id, currentUser.phone]);

  const activeOrdersCount = useMemo(
    () =>
      myOrders.filter(
        (o) => o.status !== 'delivered' && o.status !== 'cancelled'
      ).length,
    [myOrders]
  );

  const filteredProducts = useMemo(() => {
    if (searchQuery.trim()) {
      return matchEasyVoiceOrTextIntent({
        query: searchQuery,
        stores,
        products: openRetailProducts,
      }).matchedProducts;
    }
    if (selectedShortcutId !== 'all') {
      const shortcut = EASY_QUICK_SHORTCUTS.find(
        (s) => s.id === selectedShortcutId
      );
      if (shortcut) {
        return openRetailProducts.filter((product) => {
          const store = storeById.get(product.storeId);
          const hay = [
            product.title,
            product.description,
            product.category,
            store?.name || '',
            store?.category || '',
          ]
            .join(' ')
            .toLowerCase();
          return shortcut.keywords.some((kw) => hay.includes(kw));
        });
      }
    }
    return openRetailProducts;
  }, [
    openRetailProducts,
    searchQuery,
    selectedShortcutId,
    storeById,
    stores,
  ]);

  const stopSpeech = () => {
    if (speechAbortRef.current) {
      speechAbortRef.current.abort();
      speechAbortRef.current = null;
    }
    if (easyAudioRef.current) {
      try {
        easyAudioRef.current.pause();
        easyAudioRef.current.removeAttribute('src');
        easyAudioRef.current.load();
      } catch {
        // ignore audio stop errors
      }
      easyAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore speech synthesis cancel errors
      }
    }
    setIsSpeaking(false);
  };

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const {
    settings: easyAiSettings,
    persona: easyPersona,
    dialect: easyDialect,
  } = useMemo(
    () => resolveActiveAiPersona(config?.aiAssistantSettings),
    [config?.aiAssistantSettings]
  );

  const readAloud = async (text: string) => {
    stopSpeech();
    const clean = text.trim();
    if (!clean) return;
    setSpokenCaption(clean);
    setIsSpeaking(true);
    const controller = new AbortController();
    speechAbortRef.current = controller;

    try {
      const easyVoice = resolveCharacterVoiceProfile('easy_mode');
      const resolvedVoiceName =
        easyAiSettings.voiceName || easyVoice.voiceName;
      const resolvedGender: 'male' | 'female' =
        resolvedVoiceName === 'Kore' || resolvedVoiceName === 'Zephyr'
          ? 'female'
          : 'male';
      await speakArabicText({
        text: clean,
        personaId: easyPersona.id,
        voiceName: resolvedVoiceName,
        dialect: easyAiSettings.dialect || 'yemeni_balanced',
        section: 'easy_mode',
        ttsModel: easyAiSettings.ttsModel || 'gemini-3.8-flash-tts',
        speechRate: Math.min(1.15, Math.max(0.85, getStoredVoiceSpeed() || easyAiSettings.defaultRate || 0.96)),
        gender: resolvedGender,
        speechEngine: easyAiSettings.speechEngine || 'gemini_preferred',
        speechEngineOrder: easyAiSettings.speechEngineOrder,
        preferGeminiNeural: easyAiSettings.useServerGeminiTts !== false,
        signal: controller.signal,
        onAudioElement: (el) => {
          easyAudioRef.current = el;
        },
        onEnded: () => {
          easyAudioRef.current = null;
          setIsSpeaking(false);
        },
      });
    } catch {
      // Keep caption visible even if container browser has no audio output device
      setIsSpeaking(false);
    }
  };

  const getTabGuideText = (tab: EasyModeTab): string => {
    if (tab === 'hub') {
      return `مرحباً ${currentUser.name}. أنت الآن في الوضع الميسّر. اضغط على البطاقة الخضراء لشراء احتياجاتك، أو البطاقة الذهبية لطلب فني صيانة، أو اطلب سيارة توصيل، أو تابع طلبك بالضغط على أين طلبي.`;
    }
    if (tab === 'buy') {
      return 'هنا يمكنك شراء المنتجات بسهولة. اختر الصنف من الصور بالأعلى أو اضغط على الزر الأخضر اطلب الآن بجانب أي منتج.';
    }
    if (tab === 'craft') {
      return 'اختر نوع المشكلة مثل تسريب المياه أو الكهرباء، ثم اضغط على أرسل طلب الفني وسيصل طلبك فوراً.';
    }
    if (tab === 'transport') {
      return 'اختر نوع الأغراض والمنطقة التي تريد التوصيل إليها، ثم اضغط اطلب سيارة توصيل.';
    }
    if (tab === 'haraj') {
      return 'تصفح المعروضات والسلع في سوق الحراج بأسعار واضحة وصور كبيرة.';
    }
    if (tab === 'realestate') {
      return 'تصفح الشقق والعقارات المتاحة للإيجار والبيع بصور واضحة وأسعار مدروسة.';
    }
    if (tab === 'wallet') {
      return `رصيدك الحالي في المحفظة هو ${formatYER(currentUser.walletBalance)}. يمكنك الاطلاع على المعاملات أو طلب السحب والشحن.`;
    }
    return activeOrdersCount > 0
      ? `لديك ${activeOrdersCount} طلبات نشطة حالياً. يمكنك قراءة رقم الاستلام السري أو الضغط على اسمع حالة الطلب.`
      : 'لا توجد طلبات نشطة حالياً. يمكنك طلب احتياجاتك من الشاشة الرئيسية.';
  };

  const handleVoiceCommand = () => {
    if (typeof window === 'undefined') return;
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown })
        .webkitSpeechRecognition;

    if (!SpeechRec) {
      readAloud(
        'ميزة الميكروفون الصوتي غير مدعومة في هذا المتصفح. يمكنك الضغط على الصور الكبيرة بالأعلى لاختيار طلبك بسهولة.'
      );
      return;
    }

    try {
      const rec = new SpeechRec() as {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (ev: { results: { 0: { 0: { transcript: string } } } }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      rec.lang = 'ar-YE';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setIsListening(true);
      setSpokenCaption('تحدث الآن... قل مثلاً: أريد عسل، أو أحتاج سباك، أو وين طلبي');

      rec.onresult = (ev) => {
        const spoken = ev.results?.[0]?.[0]?.transcript || '';
        setIsListening(false);
        if (spoken.trim()) {
          const result = matchEasyVoiceOrTextIntent({
            query: spoken,
            stores,
            products: openRetailProducts,
          });
          if (result.targetTab === 'buy') {
            setSearchQuery(spoken);
            setSelectedShortcutId('all');
          }
          setActiveTab(result.targetTab);
          readAloud(`${spoken}. ${result.spokenFeedback}`);
        }
      };
      rec.onerror = () => {
        setIsListening(false);
        readAloud('لم أسمع الصوت بوضوح. يمكنك استخدام الأزرار المصوّرة الكبيرة أدناه.');
      };
      rec.onend = () => {
        setIsListening(false);
      };
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleUseCurrentGps = (target: 'buy' | 'craft' | 'pickup') => {
    setGpsNotice('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsNotice('المتصفح لا يدعم تحديد الموقع التلقائي، اكتب اسم الحي يدوياً.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        if (target === 'buy') {
          setBuyerLat(lat);
          setBuyerLng(lng);
          if (!buyerAddress.trim()) {
            setBuyerAddress(`موقعي عبر الخريطة (${lat}, ${lng})`);
          }
        } else if (target === 'craft') {
          if (!craftAddress.trim()) {
            setCraftAddress(`موقعي عبر الخريطة (${lat}, ${lng})`);
          }
        } else if (target === 'pickup') {
          if (!pickupAddress.trim()) {
            setPickupAddress(`موقعي عبر الخريطة (${lat}, ${lng})`);
          }
        }
        setGpsNotice('تم تحديد موقعك الجغرافي بنجاح ✓');
        readAloud('تم تحديد موقعك بنجاح.');
      },
      () => {
        setGpsNotice('تعذر الوصول للموقع تلقائياً. اكتب اسم الشارع أو الحي فقط.');
      },
      { timeout: 6000 }
    );
  };

  const openCheckoutForProduct = (product: ProductItem) => {
    setCheckoutProduct(product);
    setCheckoutQty(1);
    setCheckoutError('');
    setPlacedOrderSuccess(null);
    setBuyerName(currentUser.name || '');
    setBuyerPhone(currentUser.phone || '');
    setBuyerGov(
      currentUser.governorate || governorates[0]?.name || 'أمانة العاصمة'
    );
    setBuyerDistrict(
      currentUser.district || governorates[0]?.districts[0] || 'السبعين'
    );
    setBuyerAddress(currentUser.savedAddress || '');
    setPaymentRef('');

    const store = storeById.get(product.storeId);
    const initialDropGov =
      currentUser.governorate || store?.governorate || governorates[0]?.name || 'أمانة العاصمة';
    const initialDropDist =
      currentUser.district || store?.district || governorates[0]?.districts[0] || 'السبعين';
    const initialBaseFee =
      governorates.find((g) => g.name === initialDropGov)?.baseDeliveryFee ??
      1000;
    const deliveryFee = store
      ? calculateDeliveryFee({
          baseGovernorateFee: initialBaseFee,
          pickupGovernorate: store.governorate,
          pickupDistrict: store.district,
          dropoffGovernorate: initialDropGov,
          dropoffDistrict: initialDropDist,
          config,
        })
      : 1000;

    const codCheck = evaluateCustomerCodEligibility({
      orderTotal: product.price + deliveryFee,
      trustScore: customerTrustScore,
    });

    if (codCheck.isCodAllowed) {
      setPaymentMethod('cod');
      setPayFromWallet(false);
    } else {
      const wallets = getActivePaymentMethods(config.paymentMethods, config).filter(
        (m) => m.code !== 'cod'
      );
      const firstWallet = (wallets[0]?.code || 'jaib') as WalletProvider;
      setPaymentMethod(firstWallet);
      setPayFromWallet(
        (currentUser.walletBalance || 0) >= product.price + deliveryFee
      );
    }

    readAloud(
      `طلبت ${product.title} بسعر ${formatYER(product.price)}. تأكد من رقم جوالك ومكان التوصيل ثم اضغط اعتمد الطلب.`
    );
  };

  const checkoutStore = checkoutProduct
    ? storeById.get(checkoutProduct.storeId) || null
    : null;

  const checkoutPreview = useMemo(() => {
    if (!checkoutProduct || !checkoutStore) return null;
    const baseFee =
      governorates.find((g) => g.name === buyerGov)?.baseDeliveryFee ?? 1000;
    const deliveryFee = calculateDeliveryFee({
      baseGovernorateFee: baseFee,
      pickupGovernorate: checkoutStore.governorate,
      pickupDistrict: checkoutStore.district,
      dropoffGovernorate: buyerGov,
      dropoffDistrict: buyerDistrict,
      config,
    });
    const subtotal = Math.round(checkoutProduct.price * checkoutQty);
    return {
      subtotal,
      deliveryFee,
      total: subtotal + deliveryFee,
    };
  }, [
    buyerDistrict,
    buyerGov,
    checkoutProduct,
    checkoutQty,
    checkoutStore,
    config,
    governorates,
  ]);

  const codEligibility = useMemo(() => {
    if (!checkoutPreview) return { isCodAllowed: true, reason: '' };
    return evaluateCustomerCodEligibility({
      orderTotal: checkoutPreview.total,
      trustScore: customerTrustScore,
    });
  }, [checkoutPreview, config, currentUser, customerTrustScore]);

  const handleConfirmEasyOrder = async () => {
    if (!checkoutProduct || !checkoutStore) return;
    setCheckoutError('');
    const result = validateAndBuildEasyOrder({
      customerName: buyerName,
      customerPhone: buyerPhone,
      store: checkoutStore,
      product: checkoutProduct,
      qty: checkoutQty,
      dropoffGovernorate: buyerGov,
      dropoffDistrict: buyerDistrict,
      dropoffAddress: buyerAddress,
      dropoffLat: buyerLat,
      dropoffLng: buyerLng,
      paymentMethod,
      paymentReference: paymentRef,
      payFromWallet,
      governorates,
      config,
    });

    if (!result.ok) {
      setCheckoutError(result.error);
      readAloud(result.error);
      return;
    }

    setCheckoutBusy(true);
    try {
      const created = await onPlaceOrder(result.payload);
      setPaymentRef('');
      setPlacedOrderSuccess(created);
      readAloud(
        `تم اعتماد طلبك بنجاح! رقم الاستلام السري الخاص بك هو ${created.deliveryPin}.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'تعذر إرسال الطلب حالياً.';
      setCheckoutError(msg);
      readAloud(msg);
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleSubmitEasyCraft = async () => {
    setCraftFeedback('');
    const preset =
      EASY_CRAFT_PRESETS.find((p) => p.id === selectedCraftPresetId) ||
      EASY_CRAFT_PRESETS[0];
    const storeId = selectedCraftStoreId || craftsmanStores[0]?.id;
    if (!storeId) {
      setCraftFeedback('لا يوجد فني متاح حالياً في القائمة، يمكنك التواصل عبر واتساب المساعدة.');
      return;
    }
    if (craftAddress.trim().length < 4) {
      const msg = 'يرجى كتابة اسم الحي أو الشارع ليصل إليك الفني بسهولة.';
      setCraftFeedback(msg);
      readAloud(msg);
      return;
    }
    setCraftBusy(true);
    try {
      await onRequestCraftQuote({
        storeId,
        problemTitle: preset.problemTitle,
        problemDescription: preset.problemDescription,
        governorate: craftGov,
        district: craftDistrict,
        address: craftAddress.trim(),
        urgency: craftUrgency,
      });
      const successText = 'تم إرسال طلب الفني بنجاح! سيتواصل معك قريباً بالعرض والسعر.';
      setCraftFeedback(successText);
      readAloud(successText);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'تعذر إرسال طلب الفني الآن.';
      setCraftFeedback(msg);
      readAloud(msg);
    } finally {
      setCraftBusy(false);
    }
  };

  const handleSubmitEasyTransport = async () => {
    setTransportFeedback('');
    const preset =
      EASY_TRANSPORT_PRESETS.find((p) => p.id === selectedTransportPresetId) ||
      EASY_TRANSPORT_PRESETS[0];
    if (pickupAddress.trim().length < 3 || dropoffAddress.trim().length < 3) {
      const msg = 'يرجى كتابة مكان الانطلاق ومكان الوصول (اسم الشارع أو المعلم).';
      setTransportFeedback(msg);
      readAloud(msg);
      return;
    }
    setTransportBusy(true);
    try {
      const estimatedFee =
        pickupGov !== dropoffGov
          ? 8500
          : pickupDistrict !== dropoffDistrict
            ? 2500
            : 1500;
      await onCreateDirectTransport({
        recipientName: recipientName.trim() || currentUser.name,
        recipientPhone: recipientPhone.trim() || currentUser.phone,
        pickupGovernorate: pickupGov,
        pickupDistrict: pickupDistrict,
        pickupAddress: pickupAddress.trim(),
        dropoffGovernorate: dropoffGov,
        dropoffDistrict: dropoffDistrict,
        dropoffAddress: dropoffAddress.trim(),
        vehicleType: preset.vehicleType,
        transportType: preset.transportType || 'cargo',
        passengerCount: preset.passengerCount,
        cargoTitle: preset.cargoTitle,
        cargoDescription: preset.cargoDescription,
        pricingMode: 'instant',
        customerBudget: estimatedFee,
        paymentMethod: 'cod',
        payFromWallet: false,
      });
      const okMsg = 'تم إرسال طلب التوصيل للسائقين! يمكنك متابعته الآن.';
      setTransportFeedback(okMsg);
      readAloud(okMsg);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'تعذر إرسال طلب التوصيل الآن.';
      setTransportFeedback(msg);
      readAloud(msg);
    } finally {
      setTransportBusy(false);
    }
  };

  const whatsappHelpHref = buildEasyWhatsappHelpUrl(
    config.supportWhatsappNumber,
    `مرحباً فريق كنز اليمن، أنا ${currentUser.name} (${currentUser.phone}) وأستخدم الوضع الميسّر وأحتاج مساعدة في الطلب.`
  );

  const buyerGovObj =
    governorates.find((g) => g.name === buyerGov) || governorates[0];
  const craftGovObj =
    governorates.find((g) => g.name === craftGov) || governorates[0];
  const pickupGovObj =
    governorates.find((g) => g.name === pickupGov) || governorates[0];
  const dropoffGovObj =
    governorates.find((g) => g.name === dropoffGov) || governorates[0];

  return (
    <section
      data-testid="easy-mode-shell"
      aria-label="الوضع الميسّر لكبار السن وذوي التعليم المحدود"
      className="kanz-easy-shell max-w-[1160px] mx-auto px-3 sm:px-6 pt-4 sm:pt-6 pb-24 space-y-5"
    >
      {/* Persistent Top Control & Voice Guidance Strip */}
      <div className="bg-white border-2 border-[#0E7C5B]/35 rounded-3xl p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#121619] leading-tight">
              أهلاً بك يا {currentUser.name.split(' ')[0]} في كنز البسيط
            </h1>
            <p className="text-sm sm:text-base text-[#374151] font-medium">
              خط كبير وواضح · أزرار مصوّرة · ومرشد صوتي يشرح لك كل خطوة
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab !== 'hub' && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('hub');
                  setSearchQuery('');
                  setSelectedShortcutId('all');
                }}
                className="inline-flex items-center gap-2 px-4 py-3 min-h-[48px] bg-[#121619] text-white text-sm sm:text-base font-bold rounded-2xl hover:bg-[#242B30] cursor-pointer"
              >
                <ArrowRight className="w-5 h-5" />
                <span>العودة للبداية</span>
              </button>
            )}
            {onOpenAuth && (
              <button
                type="button"
                data-testid="easy-mode-auth-btn"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[48px] bg-[#F7F6F2] border-2 border-[#D1CEC5] text-[#121619] text-sm font-extrabold rounded-2xl hover:bg-[#EEECE6] cursor-pointer"
              >
                <User className="w-4 h-4 text-[#0E7C5B]" />
                <span>حسابي / خروج</span>
              </button>
            )}
            <AndroidApkNavButton />
            {onOpenStoreNotifications && (
              <button
                type="button"
                data-testid="easy-mode-notifications-btn"
                onClick={onOpenStoreNotifications}
                aria-label="الإشعارات"
                className="relative inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[48px] bg-[#F7F6F2] border-2 border-[#D1CEC5] text-[#121619] text-sm font-extrabold rounded-2xl hover:bg-[#EEECE6] cursor-pointer"
              >
                <Bell className="w-4 h-4 text-[#0E7C5B]" />
                <span className="hidden sm:inline">الإشعارات</span>
                {unreadNotificationsCount > 0 && (
                  <span className="min-w-[20px] h-5 px-1 rounded-full bg-rose-600 text-white text-[11px] font-bold flex items-center justify-center font-mono-num">
                    {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                  </span>
                )}
              </button>
            )}
            {onOpenLiveAssistant && (
              <button
                type="button"
                data-testid="easy-mode-live-btn"
                onClick={onOpenLiveAssistant}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[48px] bg-[#0E7C5B] text-white text-sm font-extrabold rounded-2xl hover:bg-[#0B6449] cursor-pointer shadow-xs"
              >
                <Radio className="w-4 h-4 animate-pulse shrink-0" />
                <span>المساعد لايف المباشر</span>
              </button>
            )}
            {onOpenAiAssistant && (
              <button
                type="button"
                data-testid="easy-mode-ai-btn"
                onClick={onOpenAiAssistant}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[48px] bg-[#121619] text-white text-sm font-extrabold rounded-2xl hover:bg-[#1F272D] cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#D4A459]" />
                <span className="hidden sm:inline">المساعد الذكي</span>
              </button>
            )}
            <ApkDownloadButton apkUrl={apkDownloadUrl} compactMobile />
            <button
              type="button"
              onClick={onExitEasyMode}
              className="inline-flex items-center gap-2 px-4 py-3 min-h-[48px] bg-[#FEF3C7] border-2 border-[#D4A459] text-[#78350F] text-sm font-extrabold rounded-2xl hover:bg-[#FDE68A] cursor-pointer shadow-xs"
            >
              <span>الوضع الكامل (الخبراء)</span>
            </button>
          </div>
        </div>

        {/* 3 Universal Assist Actions: Read Aloud, Voice Search, WhatsApp Human Help */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => {
              if (isSpeaking) {
                stopSpeech();
              } else {
                readAloud(getTabGuideText(activeTab));
              }
            }}
            className={`w-full px-4 py-3.5 min-h-[54px] rounded-2xl border-2 text-sm sm:text-base font-extrabold flex items-center justify-center gap-2.5 cursor-pointer transition-colors ${
              isSpeaking
                ? 'bg-[#121619] text-white border-[#121619]'
                : 'bg-[#ECFDF5] text-[#065F46] border-[#0E7C5B]/40 hover:bg-[#D1FAE5]'
            }`}
          >
            {isSpeaking ? (
              <>
                <VolumeX className="w-6 h-6 shrink-0" />
                <span>إيقاف الصوت</span>
              </>
            ) : (
              <>
                <Volume2 className="w-6 h-6 shrink-0" />
                <span>اسمع شرح الصفحة</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleVoiceCommand}
            className={`w-full px-4 py-3.5 min-h-[54px] rounded-2xl border-2 text-sm sm:text-base font-extrabold flex items-center justify-center gap-2.5 cursor-pointer transition-colors ${
              isListening
                ? 'bg-rose-600 text-white border-rose-700 animate-pulse'
                : 'bg-[#0E7C5B] text-white border-[#0E7C5B] hover:bg-[#0B6449]'
            }`}
          >
            <Mic className="w-6 h-6 shrink-0" />
            <span>{isListening ? 'جاري الاستماع لصوتك...' : 'قل ما تريد بصوتك'}</span>
          </button>

          <a
            href={whatsappHelpHref}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full px-4 py-3.5 min-h-[54px] rounded-2xl border-2 border-[#D4A459] bg-[#FEF3C7] text-[#78350F] hover:bg-[#FDE68A] text-sm sm:text-base font-extrabold flex items-center justify-center gap-2.5 transition-colors"
          >
            <MessageCircle className="w-6 h-6 shrink-0" />
            <span>مساعدة واتساب فورية</span>
          </a>
        </div>

        {/* Universal Quick Navigation Pill Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2DFD7]">
          <span className="text-xs font-bold text-[#4B5563]">التنقل السريع:</span>
          {[
            { id: 'hub', label: 'الرئيسية', icon: '🏠' },
            { id: 'buy', label: 'المتاجر والخدمات', icon: '🛍️' },
            { id: 'craft', label: 'خدمات وصيانة', icon: '🔨' },
            { id: 'transport', label: 'النقل والتوصيل', icon: '🚚' },
            { id: 'track', label: 'طلباتي', icon: '📦' },
            { id: 'haraj', label: 'بيع وشراء', icon: '🏷️' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id as EasyModeTab);
                if (tab.id !== 'buy') {
                  setSearchQuery('');
                  setSelectedShortcutId('all');
                }
              }}
              className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer transition-all ${
                activeTab === tab.id
                  ? 'bg-[#0E7C5B] text-white shadow-sm'
                  : 'bg-[#F7F6F2] border border-[#D1CEC5] text-[#121619] hover:bg-[#EEECE6]'
              }`}
            >
              <span>{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Live Spoken Caption Box (always readable visually alongside voice output) */}
        {spokenCaption && (
          <div
            role="status"
            aria-live="polite"
            className="bg-[#121619] text-white rounded-2xl p-4 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Volume2 className="w-5 h-5 text-[#D4A459] shrink-0" />
              <p className="text-sm sm:text-base font-semibold leading-relaxed">
                {spokenCaption}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                setSpokenCaption('');
              }}
              aria-label="إغلاق الشرح الصوتي"
              className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>

      {/* HUB VIEW: 4 Giant Visual Tiles + 6 Visual Picture Shortcuts */}
      {activeTab === 'hub' && (
        <div className="space-y-6">
          <CharacterDialogueBanner section="easy_mode" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => {
                setActiveTab('buy');
                setSelectedShortcutId('all');
                setSearchQuery('');
              }}
              className="text-right bg-white border-2 border-[#0E7C5B] rounded-3xl p-6 hover:bg-[#ECFDF5]/60 transition-colors flex items-center justify-between gap-4 cursor-pointer min-h-[124px]"
            >
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-[#0E7C5B]">
                  الخطوة 1 · التسوق السهل
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#121619]">
                  شراء احتياجاتي
                </h2>
                <p className="text-sm sm:text-base text-[#374151]">
                  عسل، بن، مقاضي، ومنتجات مضمونة تصلك للبيت
                </p>
              </div>
              <ExpressiveMascot id="shopping_cart" size="md" motion="wave" showGroundShadow />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('craft')}
              className="text-right bg-white border-2 border-[#D4A459] rounded-3xl p-6 hover:bg-[#FDF8EE] transition-colors flex items-center justify-between gap-4 cursor-pointer min-h-[124px]"
            >
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-[#92400E]">
                  الخطوة 2 · خدمات المنزل
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#121619]">
                  أحتاج فني صيانة
                </h2>
                <p className="text-sm sm:text-base text-[#374151]">
                  سباك، كهربائي، تكييف، ونجار بضغطة زر
                </p>
              </div>
              <ExpressiveMascot id="craftsman_hero" size="md" motion="wave" showGroundShadow />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('transport')}
              className="text-right bg-white border-2 border-[#0F766E] rounded-3xl p-6 hover:bg-teal-50/70 transition-colors flex items-center justify-between gap-4 cursor-pointer min-h-[124px]"
            >
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-[#0F766E]">
                  الخطوة 3 · النقل السريع
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#121619]">
                  توصيل غرض أو مشوار
                </h2>
                <p className="text-sm sm:text-base text-[#374151]">
                  اطلب دراجة أو سيارة لتوصيل أغراضك بأمان
                </p>
              </div>
              <ExpressiveMascot id="delivery_scooter" size="md" motion="cruise" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('track')}
              className="text-right bg-[#121619] border-2 border-[#121619] text-white rounded-3xl p-6 hover:bg-[#1F272D] transition-colors flex items-center justify-between gap-4 cursor-pointer min-h-[124px]"
            >
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-[#D4A459]">
                  متابعة حية · {activeOrdersCount} طلبات نشطة
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                  أين طلبي الآن؟
                </h2>
                <p className="text-sm sm:text-base text-gray-300">
                  اعرف مكان طلبك واقرأ رقم الاستلام السري
                </p>
              </div>
              <ExpressiveMascot id="tracking_package" size="md" motion="float" darkSurface />
            </button>
          </div>

          {/* Zero-Typing Picture Quick Shortcuts */}
          <div className="bg-white border-2 border-[#E2DFD7] rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold text-[#121619]">
                اختصارات سريعة بدون كتابة (اضغط الصورة مباشرة)
              </h3>
              <button
                type="button"
                onClick={() => setActiveTab('haraj')}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-xl bg-[#F7F6F2] border border-[#D1CEC5] text-sm font-bold text-[#121619] hover:bg-[#EEECE6] cursor-pointer"
              >
                <Tag className="w-4 h-4 text-[#0E7C5B]" />
                <span>تصفح سوق الحراج ({harajListings.length})</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {EASY_QUICK_SHORTCUTS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => {
                    if (sc.targetTab === 'buy') {
                      setSelectedShortcutId(sc.id);
                      setSearchQuery('');
                    }
                    setActiveTab(sc.targetTab);
                    readAloud(`فتح قسم ${sc.label}`);
                  }}
                  className={`p-4 rounded-2xl border-2 text-center flex flex-col items-center justify-center gap-2 min-h-[120px] cursor-pointer transition-transform active:scale-[0.98] ${sc.accentBg} ${sc.accentText}`}
                >
                  <span className="text-3xl leading-none" aria-hidden="true">
                    {sc.emoji}
                  </span>
                  <span className="text-sm font-extrabold leading-snug">
                    {sc.label}
                  </span>
                  <span className="text-xs opacity-85 leading-tight">
                    {sc.subtitle}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* BUY VIEW: Visual Shortcuts + Giant Product Cards + 1-Tap Order */}
      {activeTab === 'buy' && (
        <div className="space-y-5">
          <div className="bg-white border-2 border-[#E2DFD7] rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-5 h-5 text-[#4B5563] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSelectedShortcutId('all');
                  }}
                  placeholder="ابحث بالكتابة أو اضغط الأزرار بالأسفل (مثلاً: عسل، بن، سمن)..."
                  aria-label="ابحث عن منتج"
                  className="w-full pr-12 pl-4 py-3.5 min-h-[52px] text-base bg-[#F7F6F2] border-2 border-[#D1CEC5] rounded-2xl text-[#121619] font-medium"
                />
              </div>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="px-5 py-3 min-h-[52px] bg-[#121619] text-white text-sm font-bold rounded-2xl cursor-pointer shrink-0"
                >
                  مسح البحث
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedShortcutId('all');
                  setSearchQuery('');
                }}
                className={`px-4 py-2.5 min-h-[48px] rounded-2xl border-2 text-sm font-bold cursor-pointer ${
                  selectedShortcutId === 'all' && !searchQuery
                    ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                    : 'bg-[#F7F6F2] text-[#121619] border-[#D1CEC5]'
                }`}
              >
                عرض الكل ({openRetailProducts.length})
              </button>
              {EASY_QUICK_SHORTCUTS.filter((s) => s.targetTab === 'buy').map(
                (sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setSelectedShortcutId(sc.id);
                      setSearchQuery('');
                    }}
                    className={`px-4 py-2.5 min-h-[48px] rounded-2xl border-2 text-sm font-bold cursor-pointer inline-flex items-center gap-2 ${
                      selectedShortcutId === sc.id
                        ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                        : 'bg-[#F7F6F2] text-[#121619] border-[#D1CEC5]'
                    }`}
                  >
                    <span aria-hidden="true">{sc.emoji}</span>
                    <span>{sc.label}</span>
                  </button>
                )
              )}
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="bg-white border-2 border-[#E2DFD7] rounded-3xl p-8 text-center space-y-4">
              <p className="text-lg font-bold text-[#121619]">
                لم نجد منتجات في هذا القسم حالياً
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedShortcutId('all');
                  setSearchQuery('');
                }}
                className="px-6 py-3 min-h-[52px] bg-[#0E7C5B] text-white text-base font-bold rounded-2xl cursor-pointer"
              >
                اعرض جميع المنتجات المتوفرة
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProducts.map((product) => {
                const store = storeById.get(product.storeId);
                const imgSrc = sanitizeSafeMediaUrl(product.image);
                return (
                  <article
                    key={product.id}
                    className="bg-white border-2 border-[#D1CEC5] rounded-3xl overflow-hidden flex flex-col justify-between"
                  >
                    <div className="relative h-52 bg-[#EEECE6] flex items-center justify-center overflow-hidden">
                      {imgSrc ? (
                        <img
                          src={imgSrc}
                          alt={product.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (!img.dataset.fbApplied) {
                              img.dataset.fbApplied = '1';
                              img.src = '/src/assets/images/hero_yemen_commerce_1794956798825.jpg';
                            }
                          }}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-[#4B5563]">
                          <Store className="w-10 h-10" />
                          <span className="text-sm font-bold">{product.title}</span>
                        </div>
                      )}
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="text-xs sm:text-sm font-bold text-[#0E7C5B]">
                          {store?.name || 'متجر موثوق'} · {store?.governorate || ''}
                        </div>
                        <h3 className="text-lg sm:text-xl font-extrabold text-[#121619] leading-snug">
                          {product.title}
                        </h3>
                        <p className="text-sm text-[#374151] line-clamp-2">
                          {product.description}
                        </p>
                      </div>

                      <div className="space-y-3 pt-2 border-t border-[#E2DFD7]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#4B5563]">
                            السعر ({product.unitLabel}):
                          </span>
                          <span className="text-xl sm:text-2xl font-extrabold text-[#0E7C5B] font-mono-num tabular-nums">
                            {formatYER(product.price)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              readAloud(
                                buildProductSpeechText(product, store?.name)
                              )
                            }
                            aria-label={`اسمع تفاصيل ${product.title}`}
                            className="px-4 py-3 min-h-[52px] rounded-2xl bg-[#F7F6F2] border-2 border-[#D1CEC5] text-[#121619] text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-[#EEECE6] cursor-pointer shrink-0"
                          >
                            <Volume2 className="w-5 h-5 text-[#0E7C5B]" />
                            <span>اسمع</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openCheckoutForProduct(product)}
                            className="flex-1 px-4 py-3 min-h-[52px] rounded-2xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-base font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <ShoppingBag className="w-5 h-5" />
                            <span>اطلب الآن</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CRAFT VIEW: Picture Presets + Simple 1-Page Request */}
      {activeTab === 'craft' && (
        <div className="bg-white border-2 border-[#E2DFD7] rounded-3xl p-5 sm:p-7 space-y-6">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#121619]">
              اختر نوع الصيانة أو الفني المطلوب
            </h2>
            <p className="text-sm sm:text-base text-[#374151]">
              اضغط على الصورة المناسبة ثم اكتب اسم الحي وسيتواصل معك الفني مباشرة
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {EASY_CRAFT_PRESETS.map((preset) => {
              const selected = selectedCraftPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setSelectedCraftPresetId(preset.id);
                    readAloud(preset.label);
                  }}
                  className={`p-5 rounded-2xl border-2 text-right flex items-center gap-3.5 min-h-[88px] cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#ECFDF5] border-[#0E7C5B] text-[#065F46]'
                      : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#121619]'
                  }`}
                >
                  <span className="text-3xl shrink-0" aria-hidden="true">
                    {preset.emoji}
                  </span>
                  <span className="text-base font-extrabold leading-snug">
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>

          {craftsmanStores.length > 0 && (
            <div className="space-y-2">
              <label
                htmlFor="easy-craft-store"
                className="block text-sm font-extrabold text-[#121619]"
              >
                اختر الفني أو الورشة
              </label>
              <select
                id="easy-craft-store"
                value={selectedCraftStoreId}
                onChange={(e) => setSelectedCraftStoreId(e.target.value)}
                className="w-full p-3.5 min-h-[52px] text-base font-bold bg-[#F7F6F2] border-2 border-[#D1CEC5] rounded-2xl text-[#121619]"
              >
                {craftsmanStores.map((cs) => (
                  <option key={cs.id} value={cs.id}>
                    {cs.name} — {cs.governorate} ({cs.district})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="easy-craft-gov"
                className="block text-sm font-extrabold text-[#121619] mb-1.5"
              >
                المحافظة
              </label>
              <select
                id="easy-craft-gov"
                value={craftGov}
                onChange={(e) => {
                  const nextGov = e.target.value;
                  setCraftGov(nextGov);
                  const found = governorates.find((g) => g.name === nextGov);
                  if (found?.districts[0]) setCraftDistrict(found.districts[0]);
                }}
                className="w-full p-3.5 min-h-[52px] text-base font-bold bg-[#F7F6F2] border-2 border-[#D1CEC5] rounded-2xl"
              >
                {governorates.map((g) => (
                  <option key={g.id} value={g.name}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="easy-craft-dist"
                className="block text-sm font-extrabold text-[#121619] mb-1.5"
              >
                المديرية
              </label>
              <select
                id="easy-craft-dist"
                value={craftDistrict}
                onChange={(e) => setCraftDistrict(e.target.value)}
                className="w-full p-3.5 min-h-[52px] text-base font-bold bg-[#F7F6F2] border-2 border-[#D1CEC5] rounded-2xl"
              >
                {(craftGovObj?.districts || []).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="easy-craft-addr"
                className="text-sm font-extrabold text-[#121619]"
              >
                أين مكان البيت؟ (اسم الشارع أو المعلم القريب)
              </label>
              <button
                type="button"
                onClick={() => handleUseCurrentGps('craft')}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] bg-[#ECFDF5] border border-[#0E7C5B] text-[#065F46] text-sm font-bold rounded-xl cursor-pointer"
              >
                <LocateFixed className="w-4 h-4" />
                <span>حدد مكاني تلقائياً</span>
              </button>
            </div>
            <input
              id="easy-craft-addr"
              type="text"
              value={craftAddress}
              onChange={(e) => setCraftAddress(e.target.value)}
              placeholder="مثال: شارع الخمسين، جوار مسجد الخير"
              className="w-full p-3.5 min-h-[52px] text-base bg-[#F7F6F2] border-2 border-[#D1CEC5] rounded-2xl"
            />
            {gpsNotice && (
              <p className="text-sm font-bold text-[#0E7C5B]">{gpsNotice}</p>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setCraftUrgency('urgent')}
              className={`flex-1 min-w-[160px] py-3.5 px-4 min-h-[52px] rounded-2xl border-2 text-base font-extrabold cursor-pointer ${
                craftUrgency === 'urgent'
                  ? 'bg-amber-100 border-amber-500 text-amber-950'
                  : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#121619]'
              }`}
            >
              أحتاج الفني اليوم (مستعجل)
            </button>
            <button
              type="button"
              onClick={() => setCraftUrgency('normal')}
              className={`flex-1 min-w-[160px] py-3.5 px-4 min-h-[52px] rounded-2xl border-2 text-base font-extrabold cursor-pointer ${
                craftUrgency === 'normal'
                  ? 'bg-[#ECFDF5] border-[#0E7C5B] text-[#065F46]'
                  : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#121619]'
              }`}
            >
              موعد عادي
            </button>
          </div>

          {craftFeedback && (
            <div
              role="status"
              className="p-4 rounded-2xl bg-[#ECFDF5] border-2 border-[#0E7C5B] text-[#065F46] text-base font-bold flex items-center gap-2.5"
            >
              <CheckCircle2 className="w-6 h-6 shrink-0" />
              <span>{craftFeedback}</span>
            </div>
          )}

          <button
            type="button"
            disabled={craftBusy}
            onClick={handleSubmitEasyCraft}
            className="w-full py-4 px-6 min-h-[60px] bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-lg font-extrabold rounded-2xl cursor-pointer flex items-center justify-center gap-2"
          >
            <Wrench className="w-6 h-6" />
            <span>{craftBusy ? 'جاري إرسال طلبك...' : 'أرسل طلب الفني الآن'}</span>
          </button>
        </div>
      )}

      {/* TRANSPORT VIEW: 1-Page Visual Ride / Delivery Booking */}
      {activeTab === 'transport' && (
        <div className="bg-white border-2 border-[#E2DFD7] rounded-3xl p-5 sm:p-7 space-y-6">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#121619]">
              اطلب توصيل أغراض أو مشوار بسهولة
            </h2>
            <p className="text-sm sm:text-base text-[#374151]">
              اختر حجم الأغراض ومكان الاستلام والتوصيل
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {EASY_TRANSPORT_PRESETS.map((preset) => {
              const selected = selectedTransportPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setSelectedTransportPresetId(preset.id);
                    readAloud(preset.label);
                  }}
                  className={`p-5 rounded-2xl border-2 text-center flex flex-col items-center justify-center gap-2 min-h-[112px] cursor-pointer ${
                    selected
                      ? 'bg-[#ECFDF5] border-[#0E7C5B] text-[#065F46]'
                      : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#121619]'
                  }`}
                >
                  <span className="text-3xl" aria-hidden="true">
                    {preset.emoji}
                  </span>
                  <span className="text-base font-extrabold">{preset.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#D1CEC5] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold text-[#121619]">
                  1. من أين نأخذ الأغراض؟
                </h3>
                <button
                  type="button"
                  onClick={() => handleUseCurrentGps('pickup')}
                  className="px-3 py-2 min-h-[44px] bg-white border border-[#0E7C5B] text-[#065F46] text-xs font-bold rounded-xl cursor-pointer inline-flex items-center gap-1"
                >
                  <LocateFixed className="w-4 h-4" />
                  <span>موقعي الحالي</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="محافظة الاستلام"
                  value={pickupGov}
                  onChange={(e) => {
                    const g = e.target.value;
                    setPickupGov(g);
                    const obj = governorates.find((x) => x.name === g);
                    if (obj?.districts[0]) setPickupDistrict(obj.districts[0]);
                  }}
                  className="p-3 min-h-[48px] bg-white border-2 border-[#D1CEC5] rounded-xl text-sm font-bold"
                >
                  {governorates.map((g) => (
                    <option key={g.id} value={g.name}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="مديرية الاستلام"
                  value={pickupDistrict}
                  onChange={(e) => setPickupDistrict(e.target.value)}
                  className="p-3 min-h-[48px] bg-white border-2 border-[#D1CEC5] rounded-xl text-sm font-bold"
                >
                  {(pickupGovObj?.districts || []).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                aria-label="عنوان الاستلام"
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
                placeholder="اكتب اسم الشارع أو البيت..."
                className="w-full p-3.5 min-h-[50px] bg-white border-2 border-[#D1CEC5] rounded-xl text-base"
              />
            </div>

            <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#D1CEC5] space-y-3">
              <h3 className="text-base font-extrabold text-[#121619]">
                2. إلى أين التوصيل؟
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="محافظة التوصيل"
                  value={dropoffGov}
                  onChange={(e) => {
                    const g = e.target.value;
                    setDropoffGov(g);
                    const obj = governorates.find((x) => x.name === g);
                    if (obj?.districts[0]) setDropoffDistrict(obj.districts[0]);
                  }}
                  className="p-3 min-h-[48px] bg-white border-2 border-[#D1CEC5] rounded-xl text-sm font-bold"
                >
                  {governorates.map((g) => (
                    <option key={g.id} value={g.name}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="مديرية التوصيل"
                  value={dropoffDistrict}
                  onChange={(e) => setDropoffDistrict(e.target.value)}
                  className="p-3 min-h-[48px] bg-white border-2 border-[#D1CEC5] rounded-xl text-sm font-bold"
                >
                  {(dropoffGovObj?.districts || []).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                aria-label="عنوان التوصيل"
                value={dropoffAddress}
                onChange={(e) => setDropoffAddress(e.target.value)}
                placeholder="اكتب مكان التسليم بالتفصيل..."
                className="w-full p-3.5 min-h-[50px] bg-white border-2 border-[#D1CEC5] rounded-xl text-base"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="easy-tr-name"
                className="block text-sm font-extrabold text-[#121619] mb-1"
              >
                اسم المستلم
              </label>
              <input
                id="easy-tr-name"
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="w-full p-3.5 min-h-[50px] bg-[#F7F6F2] border-2 border-[#D1CEC5] rounded-2xl text-base"
              />
            </div>
            <div>
              <label
                htmlFor="easy-tr-phone"
                className="block text-sm font-extrabold text-[#121619] mb-1"
              >
                رقم جوال المستلم
              </label>
              <input
                id="easy-tr-phone"
                type="tel"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                className="w-full p-3.5 min-h-[50px] bg-[#F7F6F2] border-2 border-[#D1CEC5] rounded-2xl text-base font-mono-num"
              />
            </div>
          </div>

          {transportFeedback && (
            <div
              role="status"
              className="p-4 rounded-2xl bg-[#ECFDF5] border-2 border-[#0E7C5B] text-[#065F46] text-base font-bold flex items-center gap-2.5"
            >
              <CheckCircle2 className="w-6 h-6 shrink-0" />
              <span>{transportFeedback}</span>
            </div>
          )}

          <button
            type="button"
            disabled={transportBusy}
            onClick={handleSubmitEasyTransport}
            className="w-full py-4 px-6 min-h-[60px] bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-lg font-extrabold rounded-2xl cursor-pointer flex items-center justify-center gap-2"
          >
            <Truck className="w-6 h-6" />
            <span>
              {transportBusy ? 'جاري البحث عن سائق...' : 'اطلب سيارة توصيل الآن'}
            </span>
          </button>
        </div>
      )}

      {/* HARAJ VIEW: Big Clear Photo Cards */}
      {activeTab === 'haraj' && (
        <div className="space-y-4">
          <div className="bg-white border-2 border-[#E2DFD7] rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-[#121619]">
                سوق الحراج المبسط
              </h2>
              <p className="text-sm text-[#374151]">
                سلع ومعروضات بأسعار واضحة وصور كبيرة
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onExitEasyMode();
                onNavigateFullSection('haraj');
              }}
              className="px-4 py-3 min-h-[48px] rounded-2xl bg-[#121619] text-white text-sm font-bold cursor-pointer"
            >
              أضف إعلاناً في الحراج الكامل
            </button>
          </div>

          {harajListings.length === 0 ? (
            <div className="bg-white border-2 border-[#E2DFD7] rounded-3xl p-8 text-center text-base font-bold text-[#374151]">
              لا توجد إعلانات حراج منشورة حالياً.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {harajListings
                .filter((item) => item.status === 'active')
                .map((item) => {
                  const thumb = sanitizeSafeMediaUrl(resolveHarajImageSrc(item.images?.[0]));
                  return (
                    <article
                      key={item.id}
                      className="bg-white border-2 border-[#D1CEC5] rounded-3xl overflow-hidden flex flex-col justify-between"
                    >
                      <div className="h-52 bg-[#EEECE6] flex items-center justify-center overflow-hidden">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={item.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (!img.dataset.fbApplied) {
                                img.dataset.fbApplied = '1';
                                img.src = '/src/assets/images/hero_yemen_commerce_1794956798825.jpg';
                              }
                            }}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Tag className="w-10 h-10 text-[#6B7280]" />
                        )}
                      </div>
                      <div className="p-5 space-y-3">
                        <div className="text-xs font-bold text-[#0E7C5B]">
                          {item.governorate} · {item.district}
                        </div>
                        <h3 className="text-lg font-extrabold text-[#121619]">
                          {item.title}
                        </h3>
                        <div className="text-xl font-extrabold text-[#0E7C5B] font-mono-num tabular-nums">
                          {formatYER(item.price)}
                        </div>
                        <div className="flex items-center gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() =>
                              readAloud(
                                `${item.title}. السعر ${formatYER(item.price)} في ${item.governorate}. ${item.description}`
                              )
                            }
                            className="px-4 py-3 min-h-[48px] rounded-2xl bg-[#F7F6F2] border-2 border-[#D1CEC5] text-sm font-bold cursor-pointer inline-flex items-center gap-1.5"
                          >
                            <Volume2 className="w-5 h-5 text-[#0E7C5B]" />
                            <span>اسمع</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onExitEasyMode();
                              onNavigateFullSection('haraj');
                            }}
                            className="flex-1 px-4 py-3 min-h-[48px] rounded-2xl bg-[#0E7C5B] text-white text-sm font-extrabold cursor-pointer"
                          >
                            عرض والتواصل
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* TRACK VIEW: Giant 3-Step Visual Progress + Huge Delivery PIN */}
      {activeTab === 'track' && (
        <div className="space-y-4">
          {trackFeedback && (
            <div
              role="status"
              className="p-4 rounded-2xl bg-[#ECFDF5] border-2 border-[#0E7C5B] text-[#065F46] text-base font-bold flex items-center gap-2"
            >
              <CheckCircle2 className="w-6 h-6 shrink-0" />
              <span>{trackFeedback}</span>
            </div>
          )}

          {myOrders.length === 0 ? (
            <div className="bg-white border-2 border-[#E2DFD7] rounded-3xl p-8 text-center space-y-4">
              <PackageCheck className="w-12 h-12 text-[#0E7C5B] mx-auto" />
              <h2 className="text-xl font-extrabold text-[#121619]">
                لا توجد طلبات مسجلة لك حالياً
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('buy')}
                className="px-6 py-3 min-h-[52px] bg-[#0E7C5B] text-white text-base font-extrabold rounded-2xl cursor-pointer"
              >
                ابدأ التسوق الآن
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {myOrders.map((order) => {
                const progress = simplifyOrderProgress(order);
                return (
                  <article
                    key={order.id}
                    className="bg-white border-2 border-[#D1CEC5] rounded-3xl p-5 sm:p-6 space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-xs sm:text-sm font-bold text-[#4B5563]">
                          طلب رقم{' '}
                          <span className="font-mono-num">{order.trackingCode}</span> ·{' '}
                          {order.storeName}
                        </div>
                        <h3 className="text-xl font-extrabold text-[#121619] mt-0.5">
                          {progress.headline}
                        </h3>
                        <p className="text-sm sm:text-base text-[#374151] mt-1">
                          {progress.detail}
                        </p>
                      </div>

                      <div className="text-left">
                        <div className="text-xs font-bold text-[#4B5563]">
                          المبلغ الإجمالي
                        </div>
                        <div className="text-xl font-extrabold text-[#0E7C5B] font-mono-num tabular-nums">
                          {formatYER(order.financials.totalCustomerPayable)}
                        </div>
                      </div>
                    </div>

                    {/* 3-Step Visual Progress Bar */}
                    {!progress.isCancelled && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {[
                          { num: 1, title: 'تم استلام الطلب' },
                          { num: 2, title: 'السائق في الطريق' },
                          { num: 3, title: 'وصل الطلب' },
                        ].map((s) => {
                          const reached = progress.step >= s.num;
                          return (
                            <div
                              key={s.num}
                              className={`p-3 rounded-2xl border-2 text-center ${
                                reached
                                  ? 'bg-[#ECFDF5] border-[#0E7C5B] text-[#065F46]'
                                  : 'bg-[#F7F6F2] border-[#E2DFD7] text-[#6B7280]'
                              }`}
                            >
                              <div className="text-base font-extrabold font-mono-num">
                                {s.num}
                              </div>
                              <div className="text-xs sm:text-sm font-bold mt-0.5">
                                {s.title}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Giant PIN Display + Spoken Button + Driver Phone */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                      <div className="bg-[#121619] text-white rounded-2xl p-4 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-xs text-gray-300 font-bold">
                            رقم الاستلام السري (أعطهِ للسائق)
                          </div>
                          <div className="text-3xl font-extrabold tracking-widest font-mono-num text-[#D4A459] mt-1">
                            {order.deliveryPin}
                          </div>
                        </div>
                        <ShieldCheck className="w-8 h-8 text-[#0E7C5B] shrink-0" />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => readAloud(progress.voiceSummary)}
                          className="flex-1 min-w-[140px] px-4 py-3 min-h-[54px] rounded-2xl bg-[#ECFDF5] border-2 border-[#0E7C5B] text-[#065F46] text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Volume2 className="w-5 h-5" />
                          <span>اسمع حالة الطلب</span>
                        </button>

                        {order.driverPhone && (
                          <a
                            href={`tel:${order.driverPhone}`}
                            className="px-4 py-3 min-h-[54px] rounded-2xl bg-[#F7F6F2] border-2 border-[#D1CEC5] text-[#121619] text-sm font-extrabold flex items-center justify-center gap-2"
                          >
                            <Phone className="w-5 h-5 text-[#0E7C5B]" />
                            <span>اتصل بالسائق</span>
                          </a>
                        )}
                      </div>
                    </div>

                    {progress.canConfirmReceipt && (
                      <button
                        type="button"
                        disabled={confirmingOrderId === order.id}
                        onClick={async () => {
                          setConfirmingOrderId(order.id);
                          try {
                            await onConfirmReceipt(order.id, 5);
                            const msg = `تم تأكيد استلام الطلب ${order.trackingCode} بنجاح. شكراً لك!`;
                            setTrackFeedback(msg);
                            readAloud(msg);
                          } catch (err) {
                            setTrackFeedback(
                              err instanceof Error
                                ? err.message
                                : 'تعذر تأكيد الاستلام.'
                            );
                          } finally {
                            setConfirmingOrderId(null);
                          }
                        }}
                        className="w-full py-3.5 px-5 min-h-[54px] bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-base font-extrabold rounded-2xl cursor-pointer flex items-center justify-center gap-2"
                      >
                        <CheckCircle2 className="w-5 h-5" />
                        <span>
                          {confirmingOrderId === order.id
                            ? 'جاري التأكيد...'
                            : 'وصلني الطلب الآن (تأكيد الاستلام)'}
                        </span>
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* REAL ESTATE VIEW */}
      {activeTab === 'realestate' && (
        <div className="space-y-4">
          <div className="bg-[#FEF3C7] border-2 border-[#D4A459] rounded-2xl p-4 text-[#78350F] flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold">سوق العقارات والشقق المبسط</h2>
              <p className="text-xs font-semibold">تصفح العقارات المتاحة للإيجار والبيع بأسعار واضحة</p>
            </div>
            <button
              type="button"
              onClick={() => readAloud('تصفح الشقق والعقارات المتاحة للإيجار والبيع بصور واضحة وأسعار مدروسة.')}
              className="px-3.5 py-2 bg-[#121619] text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Volume2 className="w-4 h-4 text-[#D4A459]" />
              <span>اسمع الشرح</span>
            </button>
          </div>

          {(!realEstateAds || realEstateAds.length === 0) ? (
            <div className="bg-white border-2 border-[#E2DFD7] rounded-3xl p-8 text-center space-y-3">
              <Building2 className="w-12 h-12 text-[#0E7C5B] mx-auto" />
              <div className="text-base font-bold text-[#121619]">لا توجد إعلانات عقارية متاحة حالياً</div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {realEstateAds.map((ad) => (
                <article key={ad.id} className="bg-white border-2 border-[#D1CEC5] rounded-3xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#ECFDF5] text-[#0E7C5B]">
                        {ad.listingType.includes('rent') ? 'للإيجار' : 'للبيع'} · {ad.category}
                      </span>
                      <h3 className="text-lg font-extrabold text-[#121619] mt-2">{ad.title}</h3>
                      <p className="text-xs text-[#4B5563] mt-1">{ad.governorate} / {ad.district} · {ad.address}</p>
                    </div>
                    <div className="text-left shrink-0">
                      <div className="text-base font-extrabold text-[#0E7C5B] font-mono-num tabular-nums">
                        {formatYER(ad.price)}
                      </div>
                      {ad.periodLabel && <div className="text-[11px] text-[#6B7280]">{ad.periodLabel}</div>}
                    </div>
                  </div>
                  <p className="text-xs text-[#374151] line-clamp-2 bg-[#F7F6F2] p-2.5 rounded-xl">{ad.description}</p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => readAloud(`${ad.title}. السعر ${formatYER(ad.price)} في ${ad.governorate}. ${ad.description}`)}
                      className="flex-1 py-2.5 px-3 bg-[#ECFDF5] border border-[#0E7C5B] text-[#065F46] text-xs font-extrabold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                      <span>اسمع تفاصيل العقار</span>
                    </button>
                    {ad.publisherPhone && (
                      <a
                        href={`tel:${ad.publisherPhone}`}
                        className="py-2.5 px-4 bg-[#121619] text-white text-xs font-extrabold rounded-xl flex items-center justify-center gap-1.5"
                      >
                        <Phone className="w-4 h-4 text-[#D4A459]" />
                        <span>اتصل بالمعلن</span>
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* WALLET VIEW */}
      {activeTab === 'wallet' && (
        <div className="space-y-4 max-w-xl mx-auto">
          <div className="bg-[#121619] text-white rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-gray-300 font-bold">رصيد محفظتك المتاح في المنصة</div>
                <div className="text-3xl font-extrabold text-[#D4A459] font-mono-num tabular-nums mt-1">
                  {formatYER(currentUser.walletBalance)}
                </div>
              </div>
              <Wallet className="w-10 h-10 text-[#0E7C5B]" />
            </div>
            <button
              type="button"
              onClick={() => readAloud(`رصيدك الحالي في المحفظة هو ${formatYER(currentUser.walletBalance)}.`)}
              className="w-full py-3 bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
            >
              <Volume2 className="w-4 h-4 text-[#D4A459]" />
              <span>اسمع رصيدك بصوت واضح</span>
            </button>
          </div>

          <div className="bg-white border-2 border-[#D1CEC5] rounded-3xl p-6 space-y-4">
            <h3 className="text-base font-extrabold text-[#121619]">سجل معاملات المحفظة والتحويلات</h3>
            {(!transactions || transactions.length === 0) ? (
              <p className="text-xs text-[#4B5563]">لا توجد معاملات مسجلة في المحفظة حتى الآن.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {transactions.filter(t => t.actorUserId === currentUser.id || t.targetUserId === currentUser.id).slice(0, 15).map(tx => (
                  <div key={tx.id} className="p-3 bg-[#F7F6F2] rounded-xl flex items-center justify-between text-xs font-mono-num">
                    <div>
                      <span className="font-bold text-[#121619]">{tx.txType}</span>
                      <div className="text-[11px] text-[#6B7280]">{tx.createdAt}</div>
                    </div>
                    <span className="font-bold text-[#0E7C5B]">
                      {formatYER(tx.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2-STEP ULTRA-SIMPLE CHECKOUT MODAL */}
      {checkoutProduct && checkoutStore && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="إتمام الطلب المبسط"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCheckoutProduct(null);
          }}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div className="w-full max-w-xl bg-white border-2 border-[#121619] rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]">
            <div className="px-5 py-4 bg-[#121619] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <Sparkles className="w-6 h-6 text-[#D4A459] shrink-0" />
                <h2 className="text-base sm:text-lg font-extrabold truncate">
                  {placedOrderSuccess
                    ? 'تم اعتماد طلبك بنجاح!'
                    : `طلب: ${checkoutProduct.title}`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutProduct(null)}
                aria-label="إغلاق نافذة الطلب"
                className="w-11 h-11 flex items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto flex-1 min-h-0 overscroll-contain space-y-5">
              {placedOrderSuccess ? (
                <div className="text-center space-y-5 py-2">
                  <CheckCircle2 className="w-16 h-16 text-[#0E7C5B] mx-auto" />
                  <div className="space-y-1">
                    <h3 className="text-2xl font-extrabold text-[#121619]">
                      شكراً لك! تم استلام طلبك
                    </h3>
                    <p className="text-base text-[#374151]">
                      رقم الطلب:{' '}
                      <strong className="font-mono-num">
                        {placedOrderSuccess.trackingCode}
                      </strong>
                    </p>
                  </div>

                  <div className="bg-[#121619] text-white rounded-2xl p-5 space-y-1">
                    <div className="text-sm text-gray-300 font-bold">
                      احتفظ برقم الاستلام السري لتسليمه للسائق:
                    </div>
                    <div className="text-4xl font-extrabold tracking-widest font-mono-num text-[#D4A459]">
                      {placedOrderSuccess.deliveryPin}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutProduct(null);
                        setActiveTab('track');
                      }}
                      className="flex-1 py-4 px-5 min-h-[56px] bg-[#0E7C5B] text-white text-base font-extrabold rounded-2xl cursor-pointer"
                    >
                      متابعة طلبي الآن
                    </button>
                    <button
                      type="button"
                      onClick={() => setCheckoutProduct(null)}
                      className="py-4 px-5 min-h-[56px] bg-[#F7F6F2] border-2 border-[#D1CEC5] text-[#121619] text-base font-extrabold rounded-2xl cursor-pointer"
                    >
                      إغلاق
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Step 1: Giant Quantity Stepper */}
                  <div className="bg-[#F7F6F2] border-2 border-[#E2DFD7] rounded-2xl p-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-extrabold text-[#121619]">
                        الكمية المطلوبة
                      </div>
                      <div className="text-xs text-[#4B5563]">
                        سعر القطعة: {formatYER(checkoutProduct.price)}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        aria-label="إنقاص الكمية"
                        onClick={() => setCheckoutQty((q) => Math.max(1, q - 1))}
                        className="w-12 h-12 rounded-2xl bg-white border-2 border-[#121619] flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-6 h-6" />
                      </button>
                      <span
                        data-testid="easy-checkout-qty"
                        className="min-w-[40px] text-center text-2xl font-extrabold font-mono-num tabular-nums"
                      >
                        {checkoutQty}
                      </span>
                      <button
                        type="button"
                        aria-label="زيادة الكمية"
                        onClick={() => setCheckoutQty((q) => Math.min(50, q + 1))}
                        className="w-12 h-12 rounded-2xl bg-[#0E7C5B] text-white flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-6 h-6" />
                      </button>
                    </div>
                  </div>

                  {/* Contact & Location */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="easy-buyer-name"
                        className="block text-sm font-extrabold text-[#121619] mb-1"
                      >
                        الاسم
                      </label>
                      <input
                        id="easy-buyer-name"
                        type="text"
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        className="w-full p-3 min-h-[48px] bg-[#F7F6F2] border-2 border-[#D1CEC5] rounded-xl text-base font-bold"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="easy-buyer-phone"
                        className="block text-sm font-extrabold text-[#121619] mb-1"
                      >
                        رقم الجوال (9 أرقام)
                      </label>
                      <input
                        id="easy-buyer-phone"
                        type="tel"
                        value={buyerPhone}
                        onChange={(e) => setBuyerPhone(e.target.value)}
                        className="w-full p-3 min-h-[48px] bg-[#F7F6F2] border-2 border-[#D1CEC5] rounded-xl text-base font-bold font-mono-num"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="easy-buyer-gov"
                        className="block text-sm font-extrabold text-[#121619] mb-1"
                      >
                        المحافظة
                      </label>
                      <select
                        id="easy-buyer-gov"
                        value={buyerGov}
                        onChange={(e) => {
                          const g = e.target.value;
                          setBuyerGov(g);
                          const obj = governorates.find((x) => x.name === g);
                          if (obj?.districts[0]) setBuyerDistrict(obj.districts[0]);
                        }}
                        className="w-full p-3 min-h-[48px] bg-[#F7F6F2] border-2 border-[#D1CEC5] rounded-xl text-sm font-bold"
                      >
                        {governorates.map((g) => (
                          <option key={g.id} value={g.name}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="easy-buyer-dist"
                        className="block text-sm font-extrabold text-[#121619] mb-1"
                      >
                        المديرية
                      </label>
                      <select
                        id="easy-buyer-dist"
                        value={buyerDistrict}
                        onChange={(e) => setBuyerDistrict(e.target.value)}
                        className="w-full p-3 min-h-[48px] bg-[#F7F6F2] border-2 border-[#D1CEC5] rounded-xl text-sm font-bold"
                      >
                        {(buyerGovObj?.districts || []).map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="easy-buyer-addr"
                        className="text-sm font-extrabold text-[#121619]"
                      >
                        وصف المكان / الشارع
                      </label>
                      <button
                        type="button"
                        onClick={() => handleUseCurrentGps('buy')}
                        className="px-3 py-1.5 min-h-[40px] rounded-xl bg-[#ECFDF5] border border-[#0E7C5B] text-[#065F46] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <LocateFixed className="w-4 h-4" />
                        <span>موقعي الحالي</span>
                      </button>
                    </div>
                    <input
                      id="easy-buyer-addr"
                      type="text"
                      value={buyerAddress}
                      onChange={(e) => setBuyerAddress(e.target.value)}
                      placeholder="اكتب اسم الشارع أو جوار مسجد..."
                      className="w-full p-3 min-h-[48px] bg-[#F7F6F2] border-2 border-[#D1CEC5] rounded-xl text-base"
                    />
                  </div>

                  {/* Clear Payment Choice */}
                  <div className="bg-[#F7F6F2] border-2 border-[#E2DFD7] rounded-2xl p-4 space-y-3">
                    <div className="text-sm font-extrabold text-[#121619]">
                      طريقة الدفع
                    </div>
                    {!codEligibility.isCodAllowed && (
                      <p className="text-xs font-bold text-amber-900">
                        {codEligibility.reason || 'الدفع عبر المحفظة مطلوب لهذا الطلب.'}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {codEligibility.isCodAllowed && (
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentMethod('cod');
                            setPayFromWallet(false);
                          }}
                          className={`flex-1 py-3 px-3 min-h-[48px] rounded-xl border-2 text-sm font-extrabold cursor-pointer ${
                            paymentMethod === 'cod' && !payFromWallet
                              ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                              : 'bg-white text-[#121619] border-[#D1CEC5]'
                          }`}
                        >
                          نقداً عند الاستلام
                        </button>
                      )}
                      {(currentUser.walletBalance || 0) >=
                        (checkoutPreview?.total || 0) && (
                        <button
                          type="button"
                          onClick={() => {
                            const wallets = getActivePaymentMethods(
                              config.paymentMethods,
                              config
                            ).filter((m) => m.code !== 'cod');
                            setPaymentMethod(
                              ((currentUser.preferredWallet !== 'cod' &&
                                currentUser.preferredWallet) ||
                                wallets[0]?.code ||
                                'jaib') as WalletProvider
                            );
                            setPayFromWallet(true);
                          }}
                          className={`flex-1 py-3 px-3 min-h-[48px] rounded-xl border-2 text-sm font-extrabold cursor-pointer ${
                            payFromWallet
                              ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                              : 'bg-white text-[#121619] border-[#D1CEC5]'
                          }`}
                        >
                          من رصيد المحفظة ({formatYER(currentUser.walletBalance)})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const wallets = getActivePaymentMethods(
                            config.paymentMethods,
                            config
                          ).filter((m) => m.code !== 'cod');
                          setPaymentMethod(
                            (paymentMethod !== 'cod'
                              ? paymentMethod
                              : wallets[0]?.code || 'jaib') as WalletProvider
                          );
                          setPayFromWallet(false);
                        }}
                        className={`flex-1 py-3 px-3 min-h-[48px] rounded-xl border-2 text-sm font-extrabold cursor-pointer ${
                          paymentMethod !== 'cod' && !payFromWallet
                            ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                            : 'bg-white text-[#121619] border-[#D1CEC5]'
                        }`}
                      >
                        حوالة محفظة إلكترونية
                      </button>
                    </div>

                    {paymentMethod !== 'cod' && !payFromWallet && (
                      <div className="space-y-2 p-3 bg-white border border-[#D1CEC5] rounded-xl">
                        <label
                          htmlFor="easy-wallet-select"
                          className="block text-xs font-bold text-[#4B5563]"
                        >
                          اختر المحفظة المحول إليها
                        </label>
                        <select
                          id="easy-wallet-select"
                          aria-label="اختر المحفظة"
                          value={paymentMethod}
                          onChange={(e) =>
                            setPaymentMethod(e.target.value as WalletProvider)
                          }
                          className="w-full p-3 min-h-[46px] bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-sm font-bold"
                        >
                          {getActivePaymentMethods(config.paymentMethods, config)
                            .filter((pm) => pm.code !== 'cod')
                            .map((pm) => (
                              <option key={pm.code} value={pm.code}>
                                {pm.nameAr ||
                                  WALLET_LABELS[pm.code as WalletProvider] ||
                                  pm.code}
                              </option>
                            ))}
                        </select>
                        {(() => {
                          const selectedPm = getActivePaymentMethods(
                            config.paymentMethods,
                            config
                          ).find((m) => m.code === paymentMethod);
                          const account =
                            selectedPm?.accountNumber ||
                            (paymentMethod === 'onecash'
                              ? config.platformOneCashAccount || '770338281'
                              : config.platformJaibAccount || '770338281');
                          return (
                            <div className="text-xs text-[#4B5563] space-y-1">
                              <div>
                                حول الإجمالي إلى حساب ضمان المنصة{' '}
                                <strong className="font-mono-num text-[#121619]">
                                  {account}
                                </strong>{' '}
                                ثم اكتب رقم إشعار الحوالة الحقيقي:
                              </div>
                              {selectedPm?.instructions && (
                                <div className="text-[11px] text-[#0E7C5B] font-medium">
                                  {selectedPm.instructions}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                        <input
                          id="easy-chk-ref"
                          type="text"
                          aria-label="رقم إشعار الحوالة الحقيقي"
                          value={paymentRef}
                          onChange={(e) => setPaymentRef(e.target.value)}
                          placeholder="رقم الحوالة / الإشعار (مثال: JB-992140)"
                          className="w-full p-3 min-h-[46px] bg-[#F7F6F2] border-2 border-[#D1CEC5] rounded-xl text-sm font-mono-num"
                        />
                        {paymentRef.trim().length > 0 &&
                          (() => {
                            const liveCheck =
                              validateRealTransferReference(paymentRef);
                            return !liveCheck.ok ? (
                              <p className="text-[11px] font-bold text-red-700">
                                {liveCheck.error}
                              </p>
                            ) : null;
                          })()}
                      </div>
                    )}
                  </div>

                  {/* Transparent Total Box */}
                  {checkoutPreview && (
                    <div className="bg-[#121619] text-white rounded-2xl p-4 space-y-1.5">
                      <div className="flex justify-between text-sm text-gray-300">
                        <span>سعر المنتجات:</span>
                        <span className="font-mono-num tabular-nums">
                          {formatYER(checkoutPreview.subtotal)}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm text-gray-300">
                        <span>التوصيل إلى {buyerDistrict}:</span>
                        <span className="font-mono-num tabular-nums">
                          {formatYER(checkoutPreview.deliveryFee)}
                        </span>
                      </div>
                      <div className="flex justify-between text-lg font-extrabold text-[#D4A459] pt-2 border-t border-white/15">
                        <span>المبلغ الإجمالي:</span>
                        <span className="font-mono-num tabular-nums">
                          {formatYER(checkoutPreview.total)}
                        </span>
                      </div>
                    </div>
                  )}

                  {checkoutError && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-2xl bg-red-50 border-2 border-red-300 text-red-900 text-sm font-bold"
                    >
                      {checkoutError}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      disabled={checkoutBusy}
                      onClick={handleConfirmEasyOrder}
                      className="flex-1 py-4 px-5 min-h-[58px] bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-lg font-extrabold rounded-2xl cursor-pointer flex items-center justify-center gap-2"
                    >
                      <CheckCircle2 className="w-6 h-6" />
                      <span>
                        {checkoutBusy ? 'جاري تسجيل الطلب...' : 'اعتمد الطلب الآن'}
                      </span>
                    </button>
                    <a
                      href={buildEasyWhatsappHelpUrl(
                        config.supportWhatsappNumber,
                        `مرحباً، أريد طلب المنتج (${checkoutProduct.title}) من متجر (${checkoutStore.name}). اسمي ${buyerName} ورقمي ${buyerPhone}.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-4 px-4 min-h-[58px] bg-[#FEF3C7] border-2 border-[#D4A459] text-[#78350F] text-sm font-extrabold rounded-2xl flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-5 h-5" />
                      <span>مساعدة واتساب</span>
                    </a>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
