import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CharacterDialogueBanner } from './common/CharacterDialogueBanner';
import {
  Wrench,
  Clock,
  ShieldCheck,
  Wallet,
  Plus,
  Pencil,
  Trash2,
  FolderPlus,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  CalendarClock,
  Search,
  ImagePlus,
  X,
  FileText,
  Upload,
  Video,
} from 'lucide-react';
import { CollapsibleFormSection } from './ui/CollapsibleFormSection';
import type {
  CommissionConfig,
  CraftQuote,
  CraftQuoteStatus,
  OrderStatus,
  PlatformCategory,
  PlatformOrder,
  PlatformUser,
  ProductItem,
  StoreVendor,
  WalletProvider,
  WalletTransaction,
  YemenGovernorate,
  SupportedCurrencyCode,
} from '../types/platform';
import {
  ESCROW_STAGE_LABELS,
  WALLET_LABELS,
  formatYER,
  getOrderStatusLabel,
  isStorePickupOrder,
} from '../utils/commissionEngine';
import {
  getMainCategories,
  getSubCategories,
  hydrateItemCategories,
  resolveItemCategoryLabels,
} from '../utils/categoryEngine';
import { hasPermission } from '../utils/permissions';
import {
  getTransactionsForUser,
  resolveOrderEscrowStage,
} from '../utils/accountingEngine';
import { CRAFT_QUOTE_STATUS_LABELS } from '../utils/craftEngine';
import { CRAFT_QUOTE_TEMPLATES } from '../utils/fulfillmentEnhancements';
import {
  buildCraftQuotePdfSpec,
  buildCraftServicesReportPdfSpec,
  buildPlatformOrderPdfSpec,
  buildWalletStatementPdfSpec,
  type PdfDocumentSpec,
} from '../utils/pdfExport';
import { DocumentExportModal } from './business/DocumentExportModal';
import { FourPartyEscrowCard } from './FourPartyEscrowCard';
import { AssortmentMediaControls } from './media/AssortmentMediaControls';
import { craftsmanAiLib } from '../lib/ai';

interface CraftsmanPortalViewProps {
  categories?: PlatformCategory[];
  stores: StoreVendor[];
  products: ProductItem[];
  orders: PlatformOrder[];
  craftQuotes: CraftQuote[];
  users: PlatformUser[];
  transactions?: WalletTransaction[];
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  currentUser: PlatformUser | null;
  onAddProduct: (payload: {
    storeId: string;
    barcode?: string;
    title: string;
    description: string;
    price: number;
    unitLabel: string;
    category?: string;
    subCategory?: string;
    categoryId?: string;
    subCategoryId?: string;
    image?: string;
    videoUrl?: string;
    isService: boolean;
    estimatedDurationMinutes?: number;
    warrantyIncluded?: boolean;
  }) => Promise<void>;
  onUpdateProduct: (
    productId: string,
    payload: Partial<ProductItem>
  ) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onUpdateStore: (
    storeId: string,
    payload: Partial<StoreVendor>
  ) => Promise<void>;
  onUpdateUserProfile: (
    userId: string,
    payload: Partial<PlatformUser>
  ) => Promise<void>;
  onCreateCategory?: (payload: {
    name: string;
    parentId: string | null;
    description?: string;
    vendorType?: 'all' | 'store' | 'craftsman';
    sortOrder?: number;
    active?: boolean;
  }) => Promise<PlatformCategory | void | undefined>;
  onUpdateCraftQuote: (
    quoteId: string,
    payload: {
      status?: CraftQuoteStatus;
      quotedAmount?: number;
      estimatedDurationMinutes?: number;
      warrantyDays?: number;
      craftsmanNotes?: string;
    }
  ) => Promise<void>;
  onUpdateOrderStatus: (
    orderId: string,
    status: OrderStatus,
    extra?: { deliveryPin?: string; pickupPin?: string }
  ) => Promise<void>;
  onWithdrawPayout: (
    userId: string,
    amount: number,
    walletProvider: WalletProvider,
    walletNumber: string
  ) => Promise<void>;
  activeCurrency?: SupportedCurrencyCode;
  onChangeCurrency?: (currency: SupportedCurrencyCode) => void;
}

type CraftsmanTab = 'quotes' | 'services' | 'orders' | 'profile';

const URGENCY_META: Record<
  CraftQuote['urgency'],
  { label: string; tone: string }
> = {
  emergency: {
    label: 'طارئ الآن',
    tone: 'bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]',
  },
  urgent: {
    label: 'عاجل اليوم',
    tone: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
  },
  normal: {
    label: 'موعد قياسي',
    tone: 'bg-[#F3F4F6] text-[#374151] border-[#E5E7EB]',
  },
};

export const CraftsmanPortalView: React.FC<CraftsmanPortalViewProps> = ({
  categories = [],
  stores,
  products,
  orders,
  craftQuotes,
  users,
  transactions = [],
  governorates,
  config,
  currentUser,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onUpdateStore,
  onUpdateUserProfile,
  onCreateCategory,
  onUpdateCraftQuote,
  onUpdateOrderStatus,
  onWithdrawPayout,
}) => {
  const craftStores = useMemo(() => {
    const onlyCrafts = stores.filter((s) => s.vendorType === 'craftsman');
    if (currentUser?.role === 'craftsman' || currentUser?.role === 'merchant') {
      const owned = onlyCrafts.filter((s) => s.ownerId === currentUser.id);
      if (owned.length > 0) return owned;
      const anyOwned = stores.filter((s) => s.ownerId === currentUser.id);
      if (anyOwned.length > 0) return anyOwned;
    }
    return onlyCrafts.length > 0 ? onlyCrafts : stores;
  }, [stores, currentUser]);

  const [selectedStoreId, setSelectedStoreId] = useState<string>(
    craftStores[0]?.id || ''
  );

  useEffect(() => {
    if (
      craftStores.length > 0 &&
      !craftStores.some((s) => s.id === selectedStoreId)
    ) {
      setSelectedStoreId(craftStores[0].id);
    }
  }, [craftStores, selectedStoreId]);

  const activeStore =
    craftStores.find((s) => s.id === selectedStoreId) || craftStores[0];
  const craftOwner =
    users.find((u) => u.id === activeStore?.ownerId) ||
    (currentUser?.id === activeStore?.ownerId ? currentUser : undefined);

  const [activeTab, setActiveTab] = useState<CraftsmanTab>('quotes');
  const [quoteFilter, setQuoteFilter] = useState<
    'all' | 'pending' | 'quoted' | 'active'
  >('all');
  const [quoteDrafts, setQuoteDrafts] = useState<
    Record<
      string,
      {
        amount: string;
        duration: string;
        warranty: string;
        notes: string;
      }
    >
  >({});

  // Services CRUD State
  const [serviceSearch, setServiceSearch] = useState('');
  const [srvTitle, setSrvTitle] = useState('');
  const [srvPrice, setSrvPrice] = useState('');
  const [srvUnit, setSrvUnit] = useState('زيارة فنية');
  const [srvDuration, setSrvDuration] = useState('60');
  const [srvWarranty, setSrvWarranty] = useState(true);
  const [srvDesc, setSrvDesc] = useState('');
  const [srvImage, setSrvImage] = useState('');
  const [srvVideoUrl, setSrvVideoUrl] = useState('');
  const [mediaBusy, setMediaBusy] = useState<'image' | 'video' | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPromoHint, setAiPromoHint] = useState('');
  const [srvMainCatId, setSrvMainCatId] = useState('');
  const [srvSubCatId, setSrvSubCatId] = useState('');

  // Inline Quick Category Creation (same RBAC capability)
  const [quickCatOpen, setQuickCatOpen] = useState(false);
  const [quickCatMode, setQuickCatMode] = useState<'sub' | 'main'>('sub');
  const [quickMainName, setQuickMainName] = useState('');
  const [quickOptionalSubName, setQuickOptionalSubName] = useState('');
  const [quickSubParentId, setQuickSubParentId] = useState('');
  const [quickSubName, setQuickSubName] = useState('');
  const [quickCatSaving, setQuickCatSaving] = useState(false);
  const [quickCatError, setQuickCatError] = useState('');

  // Inline Service Edit
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [editSrvTitle, setEditSrvTitle] = useState('');
  const [editSrvPrice, setEditSrvPrice] = useState('');
  const [editSrvDuration, setEditSrvDuration] = useState('60');
  const [editSrvWarranty, setEditSrvWarranty] = useState(true);
  const [editSrvDesc, setEditSrvDesc] = useState('');
  const [editSrvImage, setEditSrvImage] = useState('');
  const [editSrvVideoUrl, setEditSrvVideoUrl] = useState('');

  // Profile & Workshop Editor State
  const [profName, setProfName] = useState('');
  const [profSpecialty, setProfSpecialty] = useState('');
  const [profBio, setProfBio] = useState('');
  const [profExpYears, setProfExpYears] = useState('5');
  const [profWarrantyDays, setProfWarrantyDays] = useState('30');
  const [profInspectionFee, setProfInspectionFee] = useState('3000');
  const [profWorkingHours, setProfWorkingHours] = useState('08:00 ص - 09:00 م');
  const [profResponseMin, setProfResponseMin] = useState('45');
  const [profGov, setProfGov] = useState('أمانة العاصمة');
  const [profDist, setProfDist] = useState('السبعين');
  const [profEmergency, setProfEmergency] = useState(false);
  const [profMainCatId, setProfMainCatId] = useState('');
  const [profSubCatId, setProfSubCatId] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('15000');

  const [expandedEscrowId, setExpandedEscrowId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [errorNotice, setErrorNotice] = useState('');
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);
  const hydratedKeyRef = useRef('');

  const craftTransactions = useMemo(
    () => (craftOwner ? getTransactionsForUser(craftOwner, transactions, stores) : []),
    [craftOwner, transactions, stores]
  );

  const mainCategories = useMemo(
    () => getMainCategories(categories, { activeOnly: true }),
    [categories]
  );

  const srvSubCategories = useMemo(
    () => getSubCategories(categories, srvMainCatId, { activeOnly: true }),
    [categories, srvMainCatId]
  );

  const profSubCategories = useMemo(
    () => getSubCategories(categories, profMainCatId, { activeOnly: true }),
    [categories, profMainCatId]
  );

  const canCreateCategories =
    typeof onCreateCategory === 'function' &&
    (hasPermission(
      currentUser,
      'manage_merchant_categories',
      config.roleEntryPermissions
    ) ||
      hasPermission(currentUser, 'manage_catalog', config.roleEntryPermissions));

  useEffect(() => {
    if (!activeStore) return;
    const key = `${activeStore.id}:${activeStore.name}:${activeStore.craftSpecialty || ''}:${activeStore.warrantyDays ?? ''}:${activeStore.experienceYears ?? ''}:${activeStore.baseInspectionFee ?? ''}:${activeStore.workingHours || ''}:${activeStore.emergencyService ? '1' : '0'}:${activeStore.governorate}:${activeStore.district}`;
    if (hydratedKeyRef.current === key) return;
    hydratedKeyRef.current = key;
    setProfName(activeStore.name);
    setProfSpecialty(
      activeStore.craftSpecialty || craftOwner?.craftSpecialty || activeStore.category
    );
    setProfBio(craftOwner?.craftBio || activeStore.description || '');
    setProfExpYears(
      String(
        activeStore.experienceYears ?? craftOwner?.craftExperienceYears ?? 5
      )
    );
    setProfWarrantyDays(
      String(activeStore.warrantyDays ?? craftOwner?.craftWarrantyDays ?? 30)
    );
    setProfInspectionFee(String(activeStore.baseInspectionFee ?? 3000));
    setProfWorkingHours(
      activeStore.workingHours ||
        craftOwner?.craftWorkingHours ||
        '08:00 ص - 09:00 م'
    );
    setProfResponseMin(String(activeStore.deliveryMinutes || 45));
    setProfGov(activeStore.governorate);
    setProfDist(activeStore.district);
    setProfEmergency(
      Boolean(
        activeStore.emergencyService ?? craftOwner?.craftEmergencyAvailable
      )
    );
    setProfMainCatId(activeStore.categoryId || '');
    setProfSubCatId(activeStore.subCategoryId || '');
    if (!srvMainCatId) setSrvMainCatId(activeStore.categoryId || '');
    if (!srvSubCatId) setSrvSubCatId(activeStore.subCategoryId || '');
  }, [activeStore, craftOwner, srvMainCatId, srvSubCatId]);

  const storeQuotes = useMemo(() => {
    if (!activeStore) return [];
    return craftQuotes.filter((q) => q.storeId === activeStore.id);
  }, [craftQuotes, activeStore]);

  const filteredQuotes = useMemo(() => {
    return storeQuotes.filter((q) => {
      if (quoteFilter === 'pending') return q.status === 'pending_quote';
      if (quoteFilter === 'quoted') return q.status === 'quoted';
      if (quoteFilter === 'active') {
        return q.status === 'accepted' || q.status === 'in_progress';
      }
      return true;
    });
  }, [storeQuotes, quoteFilter]);

  const storeServices = useMemo(() => {
    if (!activeStore) return [];
    return products.filter((p) => {
      if (p.storeId !== activeStore.id) return false;
      if (serviceSearch.trim()) {
        const q = serviceSearch.trim().toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, activeStore, serviceSearch]);

  const storeOrders = useMemo(() => {
    if (!activeStore) return [];
    return orders.filter((o) => o.storeId === activeStore.id);
  }, [orders, activeStore]);

  const pendingQuotesCount = storeQuotes.filter(
    (q) => q.status === 'pending_quote'
  ).length;
  const activeJobsCount =
    storeOrders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled')
      .length +
    storeQuotes.filter((q) => q.status === 'in_progress').length;

  const profileDistricts = useMemo(
    () =>
      governorates.find((g) => g.name === profGov)?.districts || ['السبعين'],
    [governorates, profGov]
  );

  const getDraftForQuote = (q: CraftQuote) => {
    return (
      quoteDrafts[q.id] || {
        amount: String(q.quotedAmount ?? (activeStore?.baseInspectionFee || 5000)),
        duration: String(q.estimatedDurationMinutes ?? 60),
        warranty: String(q.warrantyDays ?? (activeStore?.warrantyDays || 30)),
        notes: q.craftsmanNotes || '',
      }
    );
  };

  const setDraftField = (
    quote: CraftQuote,
    field: 'amount' | 'duration' | 'warranty' | 'notes',
    val: string
  ) => {
    const base = getDraftForQuote(quote);
    setQuoteDrafts((prev) => ({
      ...prev,
      [quote.id]: {
        ...base,
        [field]: val,
      },
    }));
  };

  const handleSendQuote = async (quote: CraftQuote) => {
    const draft = getDraftForQuote(quote);
    const amount = Number(draft.amount);
    if (!Number.isFinite(amount) || amount < 500) {
      setErrorNotice('يرجى تحديد قيمة تسعير صالحة (500 ر.ي فأكثر).');
      return;
    }
    setBusyId(quote.id);
    setErrorNotice('');
    setNotice('');
    try {
      await onUpdateCraftQuote(quote.id, {
        status: 'quoted',
        quotedAmount: Math.round(amount),
        estimatedDurationMinutes: Math.max(15, Math.round(Number(draft.duration) || 60)),
        warrantyDays: Math.max(0, Math.round(Number(draft.warranty) || 0)),
        craftsmanNotes: draft.notes.trim(),
      });
      setNotice(`تم إرسال عرض السعر للعميل (${quote.customerName}) بنجاح.`);
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'تعذر إرسال عرض السعر.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleQuoteStatusChange = async (
    quoteId: string,
    status: CraftQuoteStatus
  ) => {
    setBusyId(quoteId);
    setErrorNotice('');
    setNotice('');
    try {
      await onUpdateCraftQuote(quoteId, { status });
      setNotice(`تم تحديث حالة الطلب إلى: ${CRAFT_QUOTE_STATUS_LABELS[status]}.`);
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'تعذر تحديث حالة طلب المعاينة.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateCategory) return;
    setQuickCatError('');
    setNotice('');
    setQuickCatSaving(true);
    try {
      if (quickCatMode === 'main') {
        const cleanMain = quickMainName.trim();
        if (cleanMain.length < 2) {
          setQuickCatError('يرجى إدخال اسم القسم الرئيسي (حرفان على الأقل).');
          return;
        }
        const createdMain = await onCreateCategory({
          name: cleanMain,
          parentId: null,
          vendorType: 'craftsman',
          active: true,
        });
        if (createdMain && createdMain.id) {
          setSrvMainCatId(createdMain.id);
          setSrvSubCatId('');
          const cleanSub = quickOptionalSubName.trim();
          if (cleanSub.length >= 2) {
            const createdSub = await onCreateCategory({
              name: cleanSub,
              parentId: createdMain.id,
              vendorType: 'craftsman',
              active: true,
            });
            if (createdSub && createdSub.id) {
              setSrvSubCatId(createdSub.id);
            }
          }
        }
        setQuickMainName('');
        setQuickOptionalSubName('');
      } else {
        const parentId = quickSubParentId || srvMainCatId;
        const cleanSub = quickSubName.trim();
        if (!parentId) {
          setQuickCatError('اختر القسم الرئيسي الذي يتبعه التخصص الفرعي أولاً.');
          return;
        }
        if (cleanSub.length < 2) {
          setQuickCatError('يرجى إدخال اسم التخصص الفرعي الجديد.');
          return;
        }
        const createdSub = await onCreateCategory({
          name: cleanSub,
          parentId,
          vendorType: 'craftsman',
          active: true,
        });
        setSrvMainCatId(parentId);
        if (createdSub && createdSub.id) {
          setSrvSubCatId(createdSub.id);
        }
        setQuickSubName('');
      }
      setQuickCatOpen(false);
      setNotice('تم إنشاء القسم وتحديده لباقتك المهنية بنجاح.');
    } catch (err) {
      setQuickCatError(
        err instanceof Error ? err.message : 'تعذر إنشاء القسم الجديد.'
      );
    } finally {
      setQuickCatSaving(false);
    }
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !srvTitle.trim() || !srvPrice || Number(srvPrice) <= 0) {
      setErrorNotice('يرجى إدخال اسم الخدمة والسعر الصحيح.');
      return;
    }
    const labels = hydrateItemCategories(categories, {
      categoryId: srvMainCatId || activeStore.categoryId,
      subCategoryId: srvSubCatId || undefined,
      category: activeStore.category,
      subCategory: activeStore.subCategory,
    });
    setBusyId('add-service');
    setErrorNotice('');
    setNotice('');
    try {
      await onAddProduct({
        storeId: activeStore.id,
        title: srvTitle.trim(),
        description:
          srvDesc.trim() || 'خدمة مهنية معتمدة مع فحص وضمان منصة كنز اليمن.',
        price: Number(srvPrice),
        unitLabel: srvUnit.trim() || 'خدمة',
        category: labels.category,
        subCategory: labels.subCategory,
        categoryId: labels.categoryId,
        subCategoryId: labels.subCategoryId,
        image: srvImage.trim() || undefined,
        videoUrl: srvVideoUrl.trim() || undefined,
        isService: true,
        estimatedDurationMinutes: Math.max(15, Number(srvDuration) || 60),
        warrantyIncluded: srvWarranty,
      });
      setSrvTitle('');
      setSrvPrice('');
      setSrvDesc('');
      setSrvImage('');
      setSrvVideoUrl('');
      setNotice('تم نشر الباقة المهنية مع وسائطها في السوق مباشرة.');
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'تعذر إضافة الخدمة.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleAiAssistService = async () => {
    if (!srvTitle.trim()) {
      setErrorNotice('أدخل اسم الخدمة المهنية أولاً ليتمكن المساعد الذكي من صياغة الوصف.');
      return;
    }
    setAiLoading(true);
    setErrorNotice('');
    setAiPromoHint('');
    try {
      const data = await craftsmanAiLib.draftServiceListing({
        serviceTitle: srvTitle.trim(),
        price: srvPrice ? Number(srvPrice) : undefined,
        craftSpecialty: profMainCatId || undefined,
        storeName: activeStore?.name,
      });
      if (data.generatedDescription) {
        setSrvDesc(String(data.generatedDescription));
      } else if (data.reply) {
        setSrvDesc(String(data.reply));
      }
      if (data.promoOfferText) {
        setAiPromoHint(String(data.promoOfferText));
      }
      setNotice(
        data.engineUsed === 'private_ai_model'
          ? 'تم توليد وصف الخدمة المهنية عبر النموذج الخاص المتطور (مكتبة أصحاب المهن).'
          : 'تم توليد وصف الخدمة المهنية عبر مكتبة بوابة أصحاب المهن الذكية.'
      );
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'تعذر استخدام المساعد الذكي.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore) return;
    setBusyId('save-profile');
    setErrorNotice('');
    setNotice('');
    try {
      const catLabels = hydrateItemCategories(categories, {
        categoryId: profMainCatId || activeStore.categoryId,
        subCategoryId: profSubCatId || undefined,
        category: activeStore.category,
        subCategory: activeStore.subCategory,
      });
      await onUpdateStore(activeStore.id, {
        name: profName.trim(),
        description: profBio.trim() || activeStore.description,
        category: catLabels.category,
        subCategory: catLabels.subCategory,
        categoryId: catLabels.categoryId,
        subCategoryId: catLabels.subCategoryId,
        governorate: profGov,
        district: profDist,
        deliveryMinutes: Math.max(15, Number(profResponseMin) || 45),
        craftSpecialty: profSpecialty.trim(),
        experienceYears: Math.max(0, Number(profExpYears) || 0),
        warrantyDays: Math.max(0, Number(profWarrantyDays) || 0),
        baseInspectionFee: Math.max(0, Number(profInspectionFee) || 0),
        workingHours: profWorkingHours.trim(),
        emergencyService: profEmergency,
      });
      if (craftOwner) {
        await onUpdateUserProfile(craftOwner.id, {
          craftSpecialty: profSpecialty.trim(),
          craftBio: profBio.trim(),
          craftExperienceYears: Math.max(0, Number(profExpYears) || 0),
          craftWarrantyDays: Math.max(0, Number(profWarrantyDays) || 0),
          craftWorkingHours: profWorkingHours.trim(),
          craftEmergencyAvailable: profEmergency,
        });
      }
      setNotice('تم حفظ بطاقة الاعتماد المهني وتحديث بياناتك للعملاء.');
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'تعذر حفظ الملف المهني.'
      );
    } finally {
      setBusyId(null);
    }
  };

  if (!activeStore) {
    return (
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12 text-center text-sm text-[#4B5563]">
        لا توجد منشآت مهنية مرتبطة بهذا الحساب حالياً.
      </div>
    );
  }

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <CharacterDialogueBanner section="craftsman" />
      {/* Header & Instant Status Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E2DFD7] pb-6">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E7C5B]">
              <Wrench className="w-4 h-4" />
              <span>بوابة أصحاب المهن والفنيين</span>
            </span>
            <span className="text-xs text-[#6B7280]">·</span>
            <span className="text-xs text-[#4B5563]">
              {activeStore.craftSpecialty ||
                activeStore.subCategory ||
                (activeStore.category === 'crafts'
                  ? 'خدمات وصيانة مهنية'
                  : activeStore.category)}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#121619]">
            {activeStore.name}
          </h1>
          <p className="text-xs sm:text-sm text-[#4B5563]">
            {activeStore.governorate} · {activeStore.district} · رسوم المعاينة:{' '}
            <span className="font-mono-num font-semibold text-[#121619]">
              {formatYER(activeStore.baseInspectionFee ?? 3000)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {craftStores.length > 1 && (
            <select
              value={activeStore.id}
              onChange={(e) => setSelectedStoreId(e.target.value)}
              aria-label="اختر المركز المهني"
              className="min-h-[44px] px-3 py-2 text-xs font-medium bg-white border border-[#D1CEC5] rounded-lg"
            >
              {craftStores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.governorate})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            disabled={busyId === 'toggle-open'}
            onClick={async () => {
              setBusyId('toggle-open');
              try {
                await onUpdateStore(activeStore.id, {
                  isOpen: !activeStore.isOpen,
                });
                setNotice(
                  activeStore.isOpen
                    ? 'تم وضع مركزك في حالة مغلق مؤقتاً.'
                    : 'تم فتح استقبال الحجوزات وطلبات المعاينة.'
                );
              } finally {
                setBusyId(null);
              }
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg border whitespace-nowrap cursor-pointer transition-colors ${
              activeStore.isOpen
                ? 'bg-[#E6F4EF] text-[#0E7C5B] border-[#A7F3D0]'
                : 'bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]'
            }`}
          >
            {activeStore.isOpen ? 'متاح لاستقبال الحجوزات' : 'مغلق مؤقتاً'}
          </button>

          <button
            type="button"
            disabled={busyId === 'toggle-emergency'}
            onClick={async () => {
              setBusyId('toggle-emergency');
              try {
                const next = !activeStore.emergencyService;
                await onUpdateStore(activeStore.id, { emergencyService: next });
                if (craftOwner) {
                  await onUpdateUserProfile(craftOwner.id, {
                    craftEmergencyAvailable: next,
                  });
                }
                setNotice(
                  next
                    ? 'تم تفعيل شارة الاستجابة الطارئة 24/7.'
                    : 'تم إيقاف وضع الطوارئ.'
                );
              } finally {
                setBusyId(null);
              }
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg border whitespace-nowrap cursor-pointer transition-colors ${
              activeStore.emergencyService
                ? 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]'
                : 'bg-white text-[#4B5563] border-[#D1CEC5]'
            }`}
          >
            {activeStore.emergencyService
              ? 'طوارئ 24/7 مفعلة'
              : 'تفعيل طوارئ 24/7'}
          </button>

          <button
            type="button"
            onClick={() =>
              setExportSpec(
                buildCraftServicesReportPdfSpec(
                  activeStore,
                  storeServices,
                  storeQuotes,
                  storeOrders
                )
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-white border border-[#0E7C5B] text-[#0E7C5B] rounded-lg hover:bg-[#0E7C5B]/5 whitespace-nowrap cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>تقرير الباقات والأعمال PDF / واتساب</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3 bg-[#E6F4EF] border border-[#0E7C5B]/30 text-[#0E7C5B] text-xs font-medium rounded-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorNotice && (
        <div className="p-3 bg-[#FEE2E2] border border-[#DC2626]/30 text-[#991B1B] text-xs font-medium rounded-lg flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorNotice}</span>
        </div>
      )}

      {/* 4-Card KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
          <div className="text-xs text-[#6B7280]">طلبات معاينة بانتظار تسعيرك</div>
          <div className="text-2xl font-bold text-[#C88A2E] font-mono-num mt-1">
            {pendingQuotesCount}
          </div>
          <div className="text-[11px] text-[#4B5563] mt-1">
            إجمالي الطلبات: <span className="font-mono-num">{storeQuotes.length}</span>
          </div>
        </div>
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
          <div className="text-xs text-[#6B7280]">حجوزات وأعمال قيد التنفيذ</div>
          <div className="text-2xl font-bold text-[#121619] font-mono-num mt-1">
            {activeJobsCount}
          </div>
          <div className="text-[11px] text-[#4B5563] mt-1">
            الباقات المنشورة: <span className="font-mono-num">{storeServices.length}</span>
          </div>
        </div>
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
          <div className="text-xs text-[#6B7280]">الضمان المهني والخبرة</div>
          <div className="text-2xl font-bold text-[#0E7C5B] font-mono-num mt-1">
            {activeStore.warrantyDays ?? 30} يوم
          </div>
          <div className="text-[11px] text-[#4B5563] mt-1">
            خبرة ميدانية: <span className="font-mono-num">{activeStore.experienceYears ?? 5} سنوات</span>
          </div>
        </div>
        <div className="bg-[#121619] text-white rounded-xl p-4">
          <div className="text-xs text-[#94A3B8]">رصيد المحفظة القابل للسحب</div>
          <div className="text-2xl font-bold text-white font-mono-num mt-1">
            {formatYER(craftOwner?.walletBalance || 0)}
          </div>
          <div className="text-[11px] text-[#D4A459] mt-1">
            عمولة المنصة المهنية: <span className="font-mono-num">{config.craftsmanCommissionPercent}%</span>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-[#E2DFD7]">
        {(
          [
            {
              id: 'quotes',
              label: `طلبات المعاينة والتسعير (${storeQuotes.length})`,
              icon: <Sparkles className="w-4 h-4" />,
            },
            {
              id: 'services',
              label: `حزم الخدمات (${storeServices.length})`,
              icon: <Wrench className="w-4 h-4" />,
            },
            {
              id: 'orders',
              label: `الحجوزات والضمان (${storeOrders.length})`,
              icon: <CalendarClock className="w-4 h-4" />,
            },
            {
              id: 'profile',
              label: 'الاعتماد المهني والمحفظة',
              icon: <ShieldCheck className="w-4 h-4" />,
            },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-t-lg border-b-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'border-[#0E7C5B] text-[#0E7C5B] bg-white'
                  : 'border-transparent text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Inspection & Custom Quotes Inbox */}
      {activeTab === 'quotes' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[#121619]">
              صندوق طلبات المعاينة وعروض الأسعار المخصصة
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'pending', label: 'بانتظار التسعير' },
                  { id: 'quoted', label: 'مرسل العرض' },
                  { id: 'active', label: 'قيد التنفيذ' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setQuoteFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap cursor-pointer ${
                    quoteFilter === f.id
                      ? 'bg-[#121619] text-white border-[#121619]'
                      : 'bg-white text-[#4B5563] border-[#D1CEC5]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredQuotes.length === 0 ? (
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-8 text-center text-sm text-[#6B7280]">
              لا توجد طلبات معاينة ضمن هذا التصنيف حالياً.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredQuotes.map((q) => {
                const draft = getDraftForQuote(q);
                const urg = URGENCY_META[q.urgency] || URGENCY_META.normal;
                const canPrice =
                  q.status === 'pending_quote' || q.status === 'quoted';

                return (
                  <div
                    key={q.id}
                    className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${urg.tone}`}
                          >
                            {urg.label}
                          </span>
                          <span className="text-[11px] font-semibold text-[#0E7C5B]">
                            {CRAFT_QUOTE_STATUS_LABELS[q.status]}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-[#121619]">
                          {q.problemTitle}
                        </h3>
                        <p className="text-xs text-[#4B5563]">
                          {q.customerName} ·{' '}
                          <span className="font-mono-num">{q.customerPhone}</span>
                        </p>
                      </div>
                      {q.quotedAmount ? (
                        <div className="text-left shrink-0">
                          <div className="text-[11px] text-[#6B7280]">
                            عرض السعر
                          </div>
                          <div className="text-base font-bold text-[#0E7C5B] font-mono-num">
                            {formatYER(q.quotedAmount)}
                          </div>
                        </div>
                      ) : null}
                    </div>

                    <p className="text-xs text-[#374151] leading-relaxed bg-[#F7F6F2] p-3 rounded-lg border border-[#E2DFD7]">
                      {q.problemDescription}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4B5563]">
                      <span>
                        الموقع: {q.governorate} · {q.district} — {q.address}
                      </span>
                      {q.preferredDate && (
                        <span className="font-mono-num text-[#121619] font-medium">
                          الموعد المطلوب: {q.preferredDate}
                          {q.preferredSlot ? ` (${q.preferredSlot})` : ''}
                        </span>
                      )}
                    </div>

                    {canPrice && (
                      <div className="border-t border-[#E2DFD7] pt-3 space-y-3">
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold text-[#4B5563]">
                            قوالب تسعير سريعة بضغطة واحدة:
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {CRAFT_QUOTE_TEMPLATES.map((tpl) => (
                              <button
                                key={tpl.id}
                                type="button"
                                data-testid={`craft-tpl-${tpl.id}`}
                                onClick={() => {
                                  setDraftField(q, 'amount', String(tpl.amount));
                                  setDraftField(q, 'notes', tpl.notes);
                                }}
                                className="px-2.5 py-1 text-[11px] font-semibold bg-[#F7F6F2] hover:bg-[#ECFDF5] border border-[#D1CEC5] hover:border-[#0E7C5B] text-[#121619] rounded-lg cursor-pointer transition-colors"
                              >
                                {tpl.label} ({formatYER(tpl.amount)})
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-medium text-[#4B5563] mb-1">
                              السعر المقترح (ر.ي)
                            </label>
                            <input
                              type="number"
                              min={500}
                              value={draft.amount}
                              onChange={(e) =>
                                setDraftField(q, 'amount', e.target.value)
                              }
                              className="w-full px-2.5 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-[#4B5563] mb-1">
                              المدة (دقيقة)
                            </label>
                            <input
                              type="number"
                              min={15}
                              value={draft.duration}
                              onChange={(e) =>
                                setDraftField(q, 'duration', e.target.value)
                              }
                              className="w-full px-2.5 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-[#4B5563] mb-1">
                              الضمان (أيام)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={draft.warranty}
                              onChange={(e) =>
                                setDraftField(q, 'warranty', e.target.value)
                              }
                              className="w-full px-2.5 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                            />
                          </div>
                        </div>
                        <textarea
                          rows={2}
                          value={draft.notes}
                          onChange={(e) =>
                            setDraftField(q, 'notes', e.target.value)
                          }
                          placeholder="أضف تفاصيل المعاينة، الفحص، وهل يشمل قطع الغيار أم الأجور فقط..."
                          className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busyId === q.id}
                            onClick={() => handleSendQuote(q)}
                            className="px-4 py-2 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] whitespace-nowrap cursor-pointer disabled:opacity-60"
                          >
                            {q.status === 'quoted'
                              ? 'تحديث عرض السعر'
                              : 'إرسال عرض السعر للعميل'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === q.id}
                            onClick={() =>
                              handleQuoteStatusChange(q.id, 'declined')
                            }
                            className="px-3.5 py-2 text-xs font-medium bg-white border border-[#D1CEC5] text-[#DC2626] rounded-lg hover:bg-[#FEE2E2]/40 whitespace-nowrap cursor-pointer"
                          >
                            اعتذار عن الطلب
                          </button>
                          <button
                            type="button"
                            onClick={() => setExportSpec(buildCraftQuotePdfSpec(q))}
                            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold bg-white border border-[#0E7C5B] text-[#0E7C5B] rounded-lg hover:bg-[#0E7C5B]/5 whitespace-nowrap cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>عرض سعر PDF / واتساب</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {q.status === 'accepted' && (
                      <div className="border-t border-[#E2DFD7] pt-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-[#0E7C5B] font-semibold">
                          وافق العميل وحجز المبلغ في الضمان ({q.orderId})
                        </span>
                        <button
                          type="button"
                          disabled={busyId === q.id}
                          onClick={() =>
                            handleQuoteStatusChange(q.id, 'in_progress')
                          }
                          className="px-3.5 py-2 text-xs font-semibold bg-[#121619] text-white rounded-lg whitespace-nowrap cursor-pointer"
                        >
                          بدء التنفيذ الميداني
                        </button>
                      </div>
                    )}

                    {q.status === 'in_progress' && (
                      <div className="border-t border-[#E2DFD7] pt-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-[#C88A2E] font-semibold">
                          العمل الميداني قيد التنفيذ الآن
                        </span>
                        <button
                          type="button"
                          disabled={busyId === q.id}
                          onClick={() =>
                            handleQuoteStatusChange(q.id, 'completed')
                          }
                          className="px-3.5 py-2 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg whitespace-nowrap cursor-pointer"
                        >
                          إتمام الخدمة وتفعيل الضمان
                        </button>
                      </div>
                    )}

                    {!canPrice && (
                      <div className="border-t border-[#E2DFD7] pt-2.5 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setExportSpec(buildCraftQuotePdfSpec(q))}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-white border border-[#0E7C5B] text-[#0E7C5B] rounded-lg hover:bg-[#0E7C5B]/5 whitespace-nowrap cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>عرض سعر PDF / واتساب</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: Craft Services Catalog + Inline Missing Category Creator */}
      {activeTab === 'services' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Add Service Package Form */}
          <form
            onSubmit={handleAddService}
            className="lg:col-span-5 bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#121619]">
                إضافة باقة أو خدمة مهنية
              </h2>
              <span className="text-[11px] font-medium text-[#0E7C5B]">
                تظهر في السوق فوراً
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-[#4B5563] mb-1">
                  اسم الخدمة المهنية
                </label>
                <input
                  type="text"
                  required
                  value={srvTitle}
                  onChange={(e) => setSrvTitle(e.target.value)}
                  placeholder="مثال: صيانة إنفيرتر طاقة شمسية 5 كيلو"
                  className="w-full px-3 py-2.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-[#4B5563] mb-1">
                  السعر الثابت (ر.ي)
                </label>
                <input
                  type="number"
                  required
                  min={100}
                  value={srvPrice}
                  onChange={(e) => setSrvPrice(e.target.value)}
                  placeholder="8500"
                  className="w-full min-h-[42px] px-3 py-2.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="block font-medium text-[#4B5563]">
                    وصف نطاق الخدمة
                  </label>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={handleAiAssistService}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0E7C5B] text-[11px] font-bold rounded-lg hover:bg-[#0E7C5B]/15 disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{aiLoading ? 'جاري التوليد...' : 'توليد وصف الخدمة بالذكاء الاصطناعي'}</span>
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={srvDesc}
                  onChange={(e) => setSrvDesc(e.target.value)}
                  placeholder="تفاصيل الفحص والأدوات المشمولة في الباقة..."
                  className="w-full px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
                {aiPromoHint && (
                  <div className="mt-2 p-2 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900">
                    <strong>عرض ترويجي مقترح:</strong> {aiPromoHint}
                  </div>
                )}
              </div>

              <CollapsibleFormSection
                title="تفاصيل إضافية (المدة، الضمان والتصنيف)"
                icon={<Clock className="w-4 h-4" />}
                summary={[
                  srvDuration ? `${srvDuration} د` : '',
                  srvUnit || '',
                  srvWarranty ? 'شاملة ضمان' : '',
                ]
                  .filter(Boolean)
                  .join(' · ') || 'اختياري'}
                defaultOpen={false}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-medium text-[#4B5563] mb-1">
                      المدة التقديرية (دقيقة)
                    </label>
                    <input
                      type="number"
                      min={15}
                      value={srvDuration}
                      onChange={(e) => setSrvDuration(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#4B5563] mb-1">
                      وحدة التسعير
                    </label>
                    <input
                      type="text"
                      value={srvUnit}
                      onChange={(e) => setSrvUnit(e.target.value)}
                      placeholder="زيارة فنية"
                      className="w-full px-3 py-2 bg-white border border-[#D1CEC5] rounded-lg"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={srvWarranty}
                    onChange={(e) => setSrvWarranty(e.target.checked)}
                    className="accent-[#0E7C5B] w-4 h-4"
                  />
                  <span className="font-medium text-[#121619]">
                    شاملة ضمان ما بعد الصيانة
                  </span>
                </label>

                {/* Main + Sub Category + Inline Create */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-medium text-[#4B5563] mb-1">
                      القسم الرئيسي
                    </label>
                    <select
                      value={srvMainCatId}
                      onChange={(e) => {
                        setSrvMainCatId(e.target.value);
                        setSrvSubCatId('');
                      }}
                      className="w-full px-3 py-2 bg-white border border-[#D1CEC5] rounded-lg"
                    >
                      <option value="">تلقائي (قسم المركز)</option>
                      {mainCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-[#4B5563] mb-1">
                      التخصص الفرعي
                    </label>
                    <select
                      value={srvSubCatId}
                      onChange={(e) => setSrvSubCatId(e.target.value)}
                      disabled={!srvMainCatId}
                      className="w-full px-3 py-2 bg-white border border-[#D1CEC5] rounded-lg disabled:opacity-60"
                    >
                      <option value="">بدون تخصص فرعي</option>
                      {srvSubCategories.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {canCreateCategories && (
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickCatError('');
                        setQuickSubParentId(srvMainCatId || mainCategories[0]?.id || '');
                        setQuickCatMode(srvMainCatId ? 'sub' : 'main');
                        setQuickCatOpen((prev) => !prev);
                      }}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0E7C5B] hover:underline cursor-pointer"
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                      <span>
                        {quickCatOpen
                          ? 'إخفاء إنشاء القسم السريع'
                          : 'التخصص غير موجود؟ أضف قسماً رئيسياً أو فرعياً'}
                      </span>
                    </button>

                    {quickCatOpen && (
                      <div className="mt-2 p-3 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg space-y-2.5">
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setQuickCatMode('sub')}
                            className={`flex-1 py-1.5 rounded text-[11px] font-semibold cursor-pointer ${
                              quickCatMode === 'sub'
                                ? 'bg-[#0E7C5B] text-white'
                                : 'bg-white border border-[#D1CEC5] text-[#4B5563]'
                            }`}
                          >
                            تخصص فرعي جديد
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickCatMode('main')}
                            className={`flex-1 py-1.5 rounded text-[11px] font-semibold cursor-pointer ${
                              quickCatMode === 'main'
                                ? 'bg-[#0E7C5B] text-white'
                                : 'bg-white border border-[#D1CEC5] text-[#4B5563]'
                            }`}
                          >
                            قسم رئيسي جديد
                          </button>
                        </div>

                        {quickCatMode === 'main' ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={quickMainName}
                              onChange={(e) => setQuickMainName(e.target.value)}
                              placeholder="اسم القسم الرئيسي (مثال: أنظمة أمنية وكاميرات)"
                              className="w-full px-2.5 py-2 bg-white border border-[#D1CEC5] rounded-lg"
                            />
                            <input
                              type="text"
                              value={quickOptionalSubName}
                              onChange={(e) =>
                                setQuickOptionalSubName(e.target.value)
                              }
                              placeholder="تخصص فرعي مرفق (اختياري)"
                              className="w-full px-2.5 py-2 bg-white border border-[#D1CEC5] rounded-lg"
                            />
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <select
                              value={quickSubParentId}
                              onChange={(e) => setQuickSubParentId(e.target.value)}
                              className="w-full px-2.5 py-2 bg-white border border-[#D1CEC5] rounded-lg"
                            >
                              <option value="">اختر القسم الرئيسي</option>
                              {mainCategories.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={quickSubName}
                              onChange={(e) => setQuickSubName(e.target.value)}
                              placeholder="اسم التخصص الفرعي الجديد"
                              className="w-full px-2.5 py-2 bg-white border border-[#D1CEC5] rounded-lg"
                            />
                          </div>
                        )}

                        {quickCatError && (
                          <p className="text-[11px] text-[#DC2626] font-medium">
                            {quickCatError}
                          </p>
                        )}

                        <button
                          type="button"
                          disabled={quickCatSaving}
                          onClick={handleQuickCreateCategory}
                          className="w-full py-2 bg-[#121619] text-white rounded-lg font-semibold cursor-pointer disabled:opacity-60"
                        >
                          {quickCatSaving ? 'جاري الحفظ...' : 'حفظ وتعيين القسم'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </CollapsibleFormSection>

              <CollapsibleFormSection
                title="صورة وفيديو الخدمة"
                icon={<ImagePlus className="w-4 h-4" />}
                summary={
                  srvImage || srvVideoUrl
                    ? [srvImage && 'تم إرفاق صورة', srvVideoUrl && 'تم إرفاق فيديو'].filter(Boolean).join(' · ')
                    : 'اختياري · بحث قوقل ويوتيوب، كاميرا، أو رفع'
                }
                defaultOpen={false}
              >
                <AssortmentMediaControls
                  subjectType="service"
                  compact
                  itemTitle={srvTitle}
                  itemDescription={srvDesc}
                  itemCategory={
                    mainCategories.find((c) => c.id === srvMainCatId)?.name ||
                    activeStore?.category ||
                    ''
                  }
                  imageValue={srvImage}
                  onImageChange={setSrvImage}
                  videoValue={srvVideoUrl}
                  onVideoChange={setSrvVideoUrl}
                  onErrorToast={(msg) => setErrorNotice(msg)}
                />
              </CollapsibleFormSection>

              <button
                type="submit"
                disabled={busyId === 'add-service'}
                className="w-full py-2.5 bg-[#0E7C5B] text-white font-semibold rounded-lg hover:bg-[#0B6449] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                <span>نشر الباقة المهنية</span>
              </button>
            </div>
          </form>

          {/* Service Catalog List */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#121619]">
                الباقات المهنية المنشورة ({storeServices.length})
              </h2>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  placeholder="بحث في خدماتك..."
                  className="w-full pr-8 pl-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                />
              </div>
            </div>

            {storeServices.length === 0 ? (
              <div className="bg-white border border-[#E2DFD7] rounded-xl p-8 text-center text-xs text-[#6B7280]">
                لا توجد باقات مهنية مطابقة للبحث.
              </div>
            ) : (
              <div className="space-y-3">
                {storeServices.map((srv) => {
                  const catInfo = resolveItemCategoryLabels(srv, categories);
                  const isEditing = editingServiceId === srv.id;

                  return (
                    <div
                      key={srv.id}
                      className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-3"
                    >
                      {isEditing ? (
                        <div className="space-y-2.5 text-xs">
                          <input
                            type="text"
                            value={editSrvTitle}
                            onChange={(e) => setEditSrvTitle(e.target.value)}
                            className="w-full px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-semibold"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="number"
                              value={editSrvPrice}
                              onChange={(e) => setEditSrvPrice(e.target.value)}
                              className="px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                            />
                            <input
                              type="number"
                              value={editSrvDuration}
                              onChange={(e) =>
                                setEditSrvDuration(e.target.value)
                              }
                              className="px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                            />
                          </div>
                          <textarea
                            rows={2}
                            value={editSrvDesc}
                            onChange={(e) => setEditSrvDesc(e.target.value)}
                            placeholder="وصف الخدمة..."
                            className="w-full px-3 py-1.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                          />
                          <AssortmentMediaControls
                            key={`craft-edit-media-${srv.id}`}
                            subjectType="service"
                            itemTitle={editSrvTitle}
                            itemDescription={editSrvDesc}
                            itemCategory={catInfo.mainName}
                            itemPrice={Number(editSrvPrice) || undefined}
                            imageValue={editSrvImage}
                            onImageChange={setEditSrvImage}
                            videoValue={editSrvVideoUrl}
                            onVideoChange={setEditSrvVideoUrl}
                            defaultVideoExpanded
                            compact
                            onErrorToast={(msg) => setErrorNotice(msg)}
                          />
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editSrvWarranty}
                              onChange={(e) =>
                                setEditSrvWarranty(e.target.checked)
                              }
                              className="accent-[#0E7C5B]"
                            />
                            <span>شاملة ضمان الصيانة</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await onUpdateProduct(srv.id, {
                                    title: editSrvTitle.trim(),
                                    price: Number(editSrvPrice),
                                    estimatedDurationMinutes: Number(editSrvDuration),
                                    warrantyIncluded: editSrvWarranty,
                                    description: editSrvDesc.trim(),
                                    image: editSrvImage.trim(),
                                    videoUrl: editSrvVideoUrl.trim(),
                                  });
                                  setEditingServiceId(null);
                                  setNotice('تم تحديث بيانات الباقة المهنية ووسائطها.');
                                } catch (err) {
                                  setErrorNotice(
                                    err instanceof Error ? err.message : 'تعذر تحديث الباقة.'
                                  );
                                }
                              }}
                              className="px-3.5 py-1.5 bg-[#0E7C5B] text-white rounded-lg font-semibold cursor-pointer"
                            >
                              حفظ
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingServiceId(null)}
                              className="px-3.5 py-1.5 bg-white border border-[#D1CEC5] rounded-lg cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            {srv.image && (
                              <img
                                src={srv.image}
                                alt={srv.title}
                                referrerPolicy="no-referrer"
                                className="w-12 h-12 rounded-lg object-cover border border-[#E2DFD7] shrink-0"
                              />
                            )}
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-sm font-bold text-[#121619]">
                                  {srv.title}
                                </h3>
                                {srv.warrantyIncluded && (
                                  <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#E6F4EF] text-[#0E7C5B] rounded">
                                    بضمان
                                  </span>
                                )}
                                {srv.videoUrl && (
                                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 text-[10px] font-bold bg-emerald-50 text-[#0E7C5B] rounded">
                                    <Video className="w-3 h-3" />
                                    فيديو
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[#4B5563]">
                                {catInfo.mainName}
                                {catInfo.subName ? ` · ${catInfo.subName}` : ''}{' '}
                                · <Clock className="w-3 h-3 inline" />{' '}
                                <span className="font-mono-num">
                                  {srv.estimatedDurationMinutes || 60} د
                                </span>
                              </p>
                              <p className="text-xs text-[#6B7280] line-clamp-2">
                                {srv.description}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span className="text-sm font-bold text-[#0E7C5B] font-mono-num">
                              {formatYER(srv.price)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateProduct(srv.id, {
                                  inStock: !srv.inStock,
                                })
                              }
                              className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border cursor-pointer ${
                                srv.inStock
                                  ? 'bg-[#E6F4EF] text-[#0E7C5B] border-[#A7F3D0]'
                                  : 'bg-[#F3F4F6] text-[#6B7280] border-[#D1CEC5]'
                              }`}
                            >
                              {srv.inStock ? 'متاح للحجز' : 'موقوف'}
                            </button>
                            <button
                              type="button"
                              aria-label="تعديل الخدمة"
                              onClick={() => {
                                setEditingServiceId(srv.id);
                                setEditSrvTitle(srv.title);
                                setEditSrvPrice(String(srv.price));
                                setEditSrvDuration(
                                  String(srv.estimatedDurationMinutes || 60)
                                );
                                setEditSrvWarranty(Boolean(srv.warrantyIncluded));
                                setEditSrvDesc(srv.description || '');
                                setEditSrvImage(srv.image || '');
                                setEditSrvVideoUrl(srv.videoUrl || '');
                              }}
                              className="p-2 text-[#4B5563] hover:text-[#121619] bg-[#F7F6F2] rounded-lg border border-[#E2DFD7] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="حذف الخدمة"
                              onClick={() => onDeleteProduct(srv.id)}
                              className="p-2 text-[#DC2626] hover:bg-[#FEE2E2]/40 bg-[#F7F6F2] rounded-lg border border-[#E2DFD7] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Bookings & 4-Party Escrow */}
      {activeTab === 'orders' && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-[#121619]">
            حجوزات العملاء والضمان المالي ({storeOrders.length})
          </h2>

          {storeOrders.length === 0 ? (
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-8 text-center text-sm text-[#6B7280]">
              لا توجد حجوزات مرتبطة بمركزك المهني حتى الآن.
            </div>
          ) : (
            <div className="space-y-4">
              {storeOrders.map((ord) => {
                const escrowStage = resolveOrderEscrowStage(ord);
                const escrowOpen = expandedEscrowId === ord.id;
                return (
                  <div
                    key={ord.id}
                    className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono-num font-bold text-[#121619]">
                            #{ord.trackingCode}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-[#E6F4EF] text-[#0E7C5B] font-semibold">
                            {getOrderStatusLabel(ord)}
                          </span>
                          {ord.scheduledDate && (
                            <span className="font-mono-num text-[#C88A2E] font-semibold">
                              موعد مجدول: {ord.scheduledDate}
                              {ord.scheduledSlot ? ` · ${ord.scheduledSlot}` : ''}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#4B5563]">
                          {ord.customerName} · {ord.dropoffGovernorate} —{' '}
                          {ord.dropoffDistrict} ({ord.dropoffAddress})
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#0E7C5B] font-mono-num">
                          صافي مستحقك: {formatYER(ord.financials.merchantNetPayout)}
                        </span>
                        {ord.status === 'pending_review' ||
                        (!isStorePickupOrder(ord) && ord.status === 'awaiting_driver') ? (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateOrderStatus(ord.id, 'merchant_confirmed')
                            }
                            className="px-3 py-1.5 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg cursor-pointer"
                          >
                            تأكيد الاستعداد للخدمة
                          </button>
                        ) : null}
                        {isStorePickupOrder(ord) &&
                        (ord.status === 'merchant_confirmed' || ord.status === 'awaiting_driver') ? (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateOrderStatus(ord.id, 'delivered')
                            }
                            className="px-3 py-1.5 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg cursor-pointer"
                          >
                            تأكيد تسليم الخدمة/الطلب للعميل
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() =>
                            setExportSpec(buildPlatformOrderPdfSpec(ord, 'merchant'))
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-white border border-[#0E7C5B] text-[#0E7C5B] rounded-lg hover:bg-[#0E7C5B]/5 cursor-pointer whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>فاتورة الخدمة PDF / واتساب</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedEscrowId(escrowOpen ? null : ord.id)
                          }
                          className="px-3 py-1.5 text-xs font-medium bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg cursor-pointer"
                        >
                          {escrowOpen ? 'إخفاء الضمان' : 'تفاصيل الضمان'}
                        </button>
                      </div>
                    </div>

                    <div className="text-xs text-[#374151]">
                      الخدمات: {ord.items.map((i) => `${i.title} (×${i.qty})`).join('، ')}
                      {ord.craftInspectionNotes && (
                        <div className="mt-1 text-[#4B5563]">
                          ملاحظات التنفيذ: {ord.craftInspectionNotes}
                        </div>
                      )}
                      <div className="mt-1 text-[11px] text-[#6B7280]">
                        حالة الضمان: {ESCROW_STAGE_LABELS[escrowStage]}
                        {ord.pickupPin && (
                          <span className="mr-3 font-mono-num text-[#121619] font-semibold">
                            رمز التحقق (PIN): {ord.pickupPin}
                          </span>
                        )}
                      </div>
                    </div>

                    {escrowOpen && (
                      <FourPartyEscrowCard
                        order={ord}
                        viewerRole="craftsman"
                        compact
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: Craft Profile & Wallet Payout */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-7 bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4 text-xs"
          >
            <h2 className="text-base font-bold text-[#121619]">
              بطاقة الاعتماد المهني وتفاصيل الضمان
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#4B5563] mb-1">
                  اسم المركز / الفني
                </label>
                <input
                  type="text"
                  required
                  value={profName}
                  onChange={(e) => setProfName(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5563] mb-1">
                  التخصص المهني الدقيق
                </label>
                <input
                  type="text"
                  value={profSpecialty}
                  onChange={(e) => setProfSpecialty(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5563] mb-1">
                  القسم الرئيسي
                </label>
                <select
                  value={profMainCatId}
                  onChange={(e) => {
                    setProfMainCatId(e.target.value);
                    setProfSubCatId('');
                  }}
                  className="w-full px-3 py-2.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  {mainCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#4B5563] mb-1">
                  القسم الفرعي
                </label>
                <select
                  value={profSubCatId}
                  onChange={(e) => setProfSubCatId(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  <option value="">عام</option>
                  {profSubCategories.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#4B5563] mb-1">
                  سنوات الخبرة
                </label>
                <input
                  type="number"
                  min={0}
                  value={profExpYears}
                  onChange={(e) => setProfExpYears(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5563] mb-1">
                  مدة الضمان المقدم (بالأيام)
                </label>
                <input
                  type="number"
                  min={0}
                  value={profWarrantyDays}
                  onChange={(e) => setProfWarrantyDays(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5563] mb-1">
                  رسوم المعاينة الأساسية (ر.ي)
                </label>
                <input
                  type="number"
                  min={0}
                  value={profInspectionFee}
                  onChange={(e) => setProfInspectionFee(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5563] mb-1">
                  ساعات العمل الرسمية
                </label>
                <input
                  type="text"
                  value={profWorkingHours}
                  onChange={(e) => setProfWorkingHours(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5563] mb-1">
                  المحافظة
                </label>
                <select
                  value={profGov}
                  onChange={(e) => {
                    const nextGov = e.target.value;
                    setProfGov(nextGov);
                    const nextDist =
                      governorates.find((g) => g.name === nextGov)
                        ?.districts[0] || '';
                    setProfDist(nextDist);
                  }}
                  className="w-full px-3 py-2.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  {governorates.map((g) => (
                    <option key={g.id} value={g.name}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#4B5563] mb-1">
                  المديرية
                </label>
                <select
                  value={profDist}
                  onChange={(e) => setProfDist(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  {profileDistricts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#4B5563] mb-1">
                  متوسط الوصول (بالدقائق)
                </label>
                <input
                  type="number"
                  min={15}
                  value={profResponseMin}
                  onChange={(e) => setProfResponseMin(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                />
              </div>
              <label className="flex items-center gap-2 pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profEmergency}
                  onChange={(e) => setProfEmergency(e.target.checked)}
                  className="accent-[#0E7C5B] w-4 h-4"
                />
                <span className="font-semibold text-[#121619]">
                  تفعيل خدمة الطوارئ 24/7
                </span>
              </label>
            </div>

            <div>
              <label className="block font-medium text-[#4B5563] mb-1">
                النبذة المهنية والمؤهلات
              </label>
              <textarea
                rows={3}
                value={profBio}
                onChange={(e) => setProfBio(e.target.value)}
                className="w-full px-3 py-2.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={busyId === 'save-profile'}
              className="px-5 py-2.5 bg-[#0E7C5B] text-white font-semibold rounded-lg hover:bg-[#0B6449] cursor-pointer disabled:opacity-60"
            >
              {busyId === 'save-profile'
                ? 'جاري الحفظ...'
                : 'حفظ بطاقة الاعتماد المهني'}
            </button>
          </form>

          {/* Wallet Payout Box */}
          <div className="lg:col-span-5 bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4 text-xs">
            <div className="flex items-center gap-2">
              <Wallet className="w-5 h-5 text-[#0E7C5B]" />
              <h2 className="text-base font-bold text-[#121619]">
                سحب المستحقات المالية
              </h2>
            </div>

            <div className="p-4 bg-[#F7F6F2] rounded-xl border border-[#E2DFD7] space-y-1">
              <div className="text-[#6B7280]">الرصيد المحرر المتاح للسحب</div>
              <div className="text-2xl font-bold text-[#0E7C5B] font-mono-num">
                {formatYER(craftOwner?.walletBalance || 0)}
              </div>
              {craftOwner && (
                <div className="text-[11px] text-[#4B5563]">
                  المحفظة المعتمدة: {WALLET_LABELS[craftOwner.preferredWallet] || craftOwner.preferredWallet} ·{' '}
                  <span className="font-mono-num">{craftOwner.walletNumber}</span>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <label className="block font-medium text-[#4B5563]">
                المبلغ المطلوب سحبه (ر.ي)
              </label>
              <input
                type="number"
                min={500}
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
                className="w-full px-3 py-2.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
              />
              <button
                type="button"
                disabled={!craftOwner || busyId === 'payout'}
                onClick={async () => {
                  if (!craftOwner) return;
                  const amt = Number(payoutAmount);
                  if (!amt || amt <= 0) {
                    setErrorNotice('أدخل مبلغاً صحيحاً للسحب.');
                    return;
                  }
                  setBusyId('payout');
                  setErrorNotice('');
                  setNotice('');
                  try {
                    await onWithdrawPayout(
                      craftOwner.id,
                      amt,
                      craftOwner.preferredWallet,
                      craftOwner.walletNumber
                    );
                    setNotice(
                      `تم إرسال طلب تحويل ${formatYER(amt)} إلى محفظتك (${craftOwner.walletNumber}).`
                    );
                  } catch (err) {
                    setErrorNotice(
                      err instanceof Error ? err.message : 'تعذر تنفيذ السحب.'
                    );
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="w-full py-2.5 bg-[#121619] text-white font-semibold rounded-lg hover:bg-[#1F2429] cursor-pointer disabled:opacity-60"
              >
                طلب تحويل الأرباح للمحفظة
              </button>
              {craftOwner && (
                <button
                  type="button"
                  onClick={() =>
                    setExportSpec(
                      buildWalletStatementPdfSpec(craftOwner, craftTransactions)
                    )
                  }
                  className="w-full py-2.5 bg-white border border-[#0E7C5B] text-[#0E7C5B] font-bold rounded-lg hover:bg-[#0E7C5B]/5 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>كشف حساب المهني PDF / واتساب</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <DocumentExportModal spec={exportSpec} onClose={() => setExportSpec(null)} />
    </div>
  );
};
