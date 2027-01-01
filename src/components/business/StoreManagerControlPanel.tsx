import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Edit3,
  FileText,
  FolderTree,
  Plus,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  PlatformCategory,
  StoreAccountType,
  StoreBusinessSectorId,
  StorePermissionKey,
  StoreMember,
  StoreStaffRole,
} from '../../types/platform';
import {
  ALL_STORE_PERMISSIONS,
  DEFAULT_STORE_BUSINESS_SETTINGS,
  STORE_PERMISSION_LABELS,
  STORE_STAFF_ROLE_LABELS,
  computeTrialBalance,
  getDefaultStorePermissions,
  hasStorePermission,
} from '../../utils/businessEngine';
import {
  STORE_SECTOR_LIST,
  getStoreSectorProfile,
  inferStoreSector,
} from '../../utils/accountingSectors';
import { getMainCategories, getSubCategories } from '../../utils/categoryEngine';
import { formatYER } from '../../utils/commissionEngine';
import {
  buildLedgerAccountStatementPdfSpec,
  buildStoreJournalPdfSpec,
  buildStoreTrialBalancePdfSpec,
  type PdfDocumentSpec,
} from '../../utils/pdfExport';
import { DocumentExportModal } from './DocumentExportModal';
import type { BusinessCommonProps } from './businessTypes';

interface StoreManagerControlPanelProps extends BusinessCommonProps {
  onCreateCategory?: (payload: {
    name: string;
    parentId: string | null;
    description?: string;
    vendorType?: 'all' | 'store' | 'craftsman';
  }) => Promise<PlatformCategory | void | undefined>;
}

const ACCOUNT_TYPE_LABELS: Record<StoreAccountType, string> = {
  asset: 'أصول',
  liability: 'خصوم / التزامات',
  equity: 'حقوق ملكية',
  revenue: 'إيرادات',
  expense: 'مصروفات',
};

export const StoreManagerControlPanel: React.FC<StoreManagerControlPanelProps> = ({
  workspace,
  categories,
  governorates,
  onRefresh,
  onApiRequest,
  onCreateCategory,
  onSuccessToast,
  onErrorToast,
}) => {
  const { store, accounts, accountEntries, storeMembers, storeRole, permissions } =
    workspace;
  const memberAccess = useMemo(
    () => ({
      storeRole: storeRole === 'platform_admin' ? ('owner' as const) : storeRole,
      permissions,
      active: true,
    }),
    [storeRole, permissions]
  );

  const canManageSettings = hasStorePermission(memberAccess, 'manage_store_settings');
  const canManageCategories = hasStorePermission(memberAccess, 'manage_store_categories');
  const canManageAccounting = hasStorePermission(memberAccess, 'manage_store_accounting');
  const canManageStaff = hasStorePermission(memberAccess, 'manage_store_staff');

  const [section, setSection] = useState<'policies' | 'categories' | 'accounting' | 'staff'>(
    canManageSettings
      ? 'policies'
      : canManageAccounting
        ? 'accounting'
        : canManageStaff
          ? 'staff'
          : 'categories'
  );

  // Store Policies Form
  const currBiz = store.businessSettings || DEFAULT_STORE_BUSINESS_SETTINGS;
  const [storeName, setStoreName] = useState(store.name);
  const [storeDesc, setStoreDesc] = useState(store.description);
  const [storeGov, setStoreGov] = useState(store.governorate);
  const [storeDistrict, setStoreDistrict] = useState(store.district);
  const [isOpen, setIsOpen] = useState(store.isOpen);
  const [allowNegativeStock, setAllowNegativeStock] = useState(currBiz.allowNegativeStock);
  const [taxRatePct, setTaxRatePct] = useState(String(currBiz.taxRateBps / 100));
  const [defaultFee, setDefaultFee] = useState(String(currBiz.defaultInvoiceFee));
  const [lowStockDefault, setLowStockDefault] = useState(
    String(currBiz.lowStockThresholdDefault)
  );
  const [invoicePrefix, setInvoicePrefix] = useState(currBiz.invoicePrefix);
  const [receiptFooter, setReceiptFooter] = useState(currBiz.receiptFooterNote || '');
  const [wholesaleEnabled, setWholesaleEnabled] = useState(currBiz.wholesaleEnabled);
  const [businessSector, setBusinessSector] = useState<StoreBusinessSectorId>(
    () => inferStoreSector(store).id
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // Categories State
  const [selectedMainCatId, setSelectedMainCatId] = useState(store.categoryId || '');
  const [selectedSubCatId, setSelectedSubCatId] = useState(store.subCategoryId || '');
  const [newCatName, setNewCatName] = useState('');
  const [newCatParent, setNewCatParent] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  // Accounting State
  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<StoreAccountType>('asset');
  const [jrnDebit, setJrnDebit] = useState(accounts[0]?.code || '1010');
  const [jrnCredit, setJrnCredit] = useState(accounts[1]?.code || '1020');
  const [jrnAmount, setJrnAmount] = useState('');
  const [jrnDesc, setJrnDesc] = useState('');
  const [savingAcc, setSavingAcc] = useState(false);

  // Staff RBAC State
  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState<Exclude<StoreStaffRole, 'owner'>>('cashier');
  const [staffPerms, setStaffPerms] = useState<StorePermissionKey[]>(
    getDefaultStorePermissions('cashier')
  );
  const [savingStaff, setSavingStaff] = useState(false);

  // Edit Staff Modal + Export Spec
  const [editingMember, setEditingMember] = useState<StoreMember | null>(null);
  const [editMemberRole, setEditMemberRole] =
    useState<Exclude<StoreStaffRole, 'owner'>>('cashier');
  const [editMemberPerms, setEditMemberPerms] = useState<StorePermissionKey[]>([]);
  const [editMemberActive, setEditMemberActive] = useState(true);
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);
  const [accountingModal, setAccountingModal] = useState<'journal' | 'account' | null>(null);
  const [addStaffModalOpen, setAddStaffModalOpen] = useState(false);

  useEffect(() => {
    if (!accountingModal && !addStaffModalOpen && !editingMember) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAccountingModal(null);
        setAddStaffModalOpen(false);
        setEditingMember(null);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [accountingModal, addStaffModalOpen, editingMember]);

  useEffect(() => {
    const biz = store.businessSettings || DEFAULT_STORE_BUSINESS_SETTINGS;
    setStoreName(store.name);
    setStoreDesc(store.description);
    setStoreGov(store.governorate);
    setStoreDistrict(store.district);
    setIsOpen(store.isOpen);
    setAllowNegativeStock(biz.allowNegativeStock);
    setTaxRatePct(String(biz.taxRateBps / 100));
    setDefaultFee(String(biz.defaultInvoiceFee));
    setLowStockDefault(String(biz.lowStockThresholdDefault));
    setInvoicePrefix(biz.invoicePrefix);
    setReceiptFooter(biz.receiptFooterNote || '');
    setWholesaleEnabled(biz.wholesaleEnabled);
    setBusinessSector(inferStoreSector(store).id);
    setSelectedMainCatId(store.categoryId || '');
    setSelectedSubCatId(store.subCategoryId || '');
  }, [
    store.id,
    store.name,
    store.description,
    store.governorate,
    store.district,
    store.isOpen,
    store.categoryId,
    store.subCategoryId,
    store.businessSettings,
  ]);

  const mainCategories = useMemo(
    () =>
      getMainCategories(categories, {
        activeOnly: true,
        vendorType: store.vendorType,
      }),
    [categories, store.vendorType]
  );
  const subCategories = useMemo(
    () => getSubCategories(categories, selectedMainCatId, { activeOnly: true }),
    [categories, selectedMainCatId]
  );

  const activeGovObj = governorates.find((g) => g.name === storeGov);
  const trialBalance = useMemo(
    () => computeTrialBalance(accounts, accountEntries),
    [accounts, accountEntries]
  );

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await onApiRequest(`/api/business/${store.id}/settings`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: storeName.trim(),
          description: storeDesc.trim(),
          governorate: storeGov,
          district: storeDistrict,
          isOpen,
          businessSettings: {
            allowNegativeStock,
            taxRateBps: Math.max(0, Math.round((Number(taxRatePct) || 0) * 100)),
            defaultInvoiceFee: Math.max(0, Math.round(Number(defaultFee) || 0)),
            lowStockThresholdDefault: Math.max(
              0,
              Math.round(Number(lowStockDefault) || 5)
            ),
            invoicePrefix: invoicePrefix.trim().toUpperCase() || 'INV',
            receiptFooterNote: receiptFooter.trim() || undefined,
            wholesaleEnabled,
            businessSector,
          },
        }),
      });
      onSuccessToast('تم حفظ بيانات وسياسات المتجر في النظام بنجاح.');
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر حفظ إعدادات المتجر.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAssignStoreCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCat(true);
    try {
      const mCat = categories.find((c) => c.id === selectedMainCatId);
      const sCat = categories.find((c) => c.id === selectedSubCatId);
      await onApiRequest(`/api/business/${store.id}/settings`, {
        method: 'PATCH',
        body: JSON.stringify({
          categoryId: selectedMainCatId || undefined,
          subCategoryId: selectedSubCatId || undefined,
          category: mCat?.name,
          subCategory: sCat?.name,
        }),
      });
      onSuccessToast('تم تحديث تصنيف المتجر بنجاح.');
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر تحديث قسم المتجر.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateCategory || !newCatName.trim()) return;
    setSavingCat(true);
    try {
      await onCreateCategory({
        name: newCatName.trim(),
        parentId: newCatParent || null,
        vendorType: store.vendorType,
      });
      setNewCatName('');
      onSuccessToast('تم إنشاء القسم الجديد بنجاح.');
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر إنشاء القسم.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAcc(true);
    try {
      await onApiRequest(`/api/business/${store.id}/accounts`, {
        method: 'POST',
        body: JSON.stringify({
          code: accCode.trim(),
          name: accName.trim(),
          accountType: accType,
        }),
      });
      onSuccessToast('تمت إضافة الحساب إلى دليل حسابات المتجر.');
      setAccCode('');
      setAccName('');
      setAccountingModal(null);
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر إنشاء الحساب.');
    } finally {
      setSavingAcc(false);
    }
  };

  const handlePostJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAcc(true);
    try {
      await onApiRequest(`/api/business/${store.id}/accounts/journal`, {
        method: 'POST',
        body: JSON.stringify({
          debitAccountCode: jrnDebit,
          creditAccountCode: jrnCredit,
          amount: Math.round(Number(jrnAmount) || 0),
          description: jrnDesc.trim(),
        }),
      });
      onSuccessToast('تم ترحيل القيد المحاسبي المزدوج بنجاح.');
      setJrnAmount('');
      setJrnDesc('');
      setAccountingModal(null);
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر ترحيل القيد.');
    } finally {
      setSavingAcc(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStaff(true);
    try {
      await onApiRequest(`/api/business/${store.id}/staff`, {
        method: 'POST',
        body: JSON.stringify({
          name: staffName.trim() || undefined,
          phone: staffPhone.trim(),
          password: staffPassword.trim() || undefined,
          storeRole: staffRole,
          permissions: staffPerms,
        }),
      });
      onSuccessToast('تمت إضافة الموظف وتفعيل صلاحياته في المتجر.');
      setStaffName('');
      setStaffPhone('');
      setStaffPassword('');
      setAddStaffModalOpen(false);
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر إضافة الموظف.');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleToggleStaffActive = async (memberId: string, active: boolean) => {
    try {
      await onApiRequest(`/api/business/${store.id}/staff/${memberId}`, {
        method: 'PATCH',
        body: JSON.stringify({ active }),
      });
      onSuccessToast(active ? 'تم تفعيل حساب الموظف.' : 'تم إيقاف صلاحيات الموظف.');
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر تعديل حالة الموظف.');
    }
  };

  const openEditStaffModal = (m: StoreMember) => {
    const cleanRole =
      m.storeRole === 'owner' ? 'manager' : m.storeRole;
    setEditingMember(m);
    setEditMemberRole(cleanRole);
    setEditMemberPerms([...m.permissions]);
    setEditMemberActive(m.active);
  };

  const handleSaveStaffEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setSavingStaff(true);
    try {
      await onApiRequest(`/api/business/${store.id}/staff/${editingMember.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          storeRole: editMemberRole,
          permissions: editMemberPerms,
          active: editMemberActive,
        }),
      });
      onSuccessToast('تم تحديث دور وصلاحيات الموظف بنجاح.');
      setEditingMember(null);
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر تحديث صلاحيات الموظف.');
    } finally {
      setSavingStaff(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#121619] flex items-center gap-2">
              <Settings className="w-5 h-5 text-[#0E7C5B]" />
              <span>لوحة تحكم مدير المتجر</span>
            </h2>
            <p className="text-xs text-[#4B5563]">
              إدارة شاملة لسياسات المتجر، الأقسام، النظام المحاسبي ودليل الحسابات، وصلاحيات الموظفين.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F7F6F2] rounded-xl border border-[#E2DFD7]">
            {canManageSettings && (
              <button
                type="button"
                onClick={() => setSection('policies')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer ${
                  section === 'policies'
                    ? 'bg-white text-[#121619] shadow-xs'
                    : 'text-[#4B5563]'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>بيانات وسياسات المتجر</span>
              </button>
            )}
            {canManageCategories && (
              <button
                type="button"
                onClick={() => setSection('categories')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer ${
                  section === 'categories'
                    ? 'bg-white text-[#121619] shadow-xs'
                    : 'text-[#4B5563]'
                }`}
              >
                <FolderTree className="w-3.5 h-3.5" />
                <span>أقسام المتجر</span>
              </button>
            )}
            {canManageAccounting && (
              <button
                type="button"
                onClick={() => setSection('accounting')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer ${
                  section === 'accounting'
                    ? 'bg-white text-[#121619] shadow-xs'
                    : 'text-[#4B5563]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>النظام المحاسبي</span>
              </button>
            )}
            {canManageStaff && (
              <button
                type="button"
                onClick={() => setSection('staff')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer ${
                  section === 'staff'
                    ? 'bg-white text-[#121619] shadow-xs'
                    : 'text-[#4B5563]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>موظفو المتجر ({storeMembers.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* 1. Store Details & Policies */}
        {section === 'policies' && canManageSettings && (
          <form onSubmit={handleSaveSettings} className="space-y-6">
            <div className="space-y-4">
              <div className="text-xs font-bold text-[#121619]">
                هوية المتجر والموقع
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    اسم المتجر
                  </label>
                  <input
                    type="text"
                    required
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    وصف المتجر
                  </label>
                  <input
                    type="text"
                    value={storeDesc}
                    onChange={(e) => setStoreDesc(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    المحافظة
                  </label>
                  <select
                    value={storeGov}
                    onChange={(e) => {
                      setStoreGov(e.target.value);
                      const g = governorates.find((x) => x.name === e.target.value);
                      if (g?.districts[0]) setStoreDistrict(g.districts[0]);
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                  >
                    {governorates.map((g) => (
                      <option key={g.id} value={g.name}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    المديرية
                  </label>
                  <select
                    value={storeDistrict}
                    onChange={(e) => setStoreDistrict(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                  >
                    {(activeGovObj?.districts || [storeDistrict]).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Business Sector / Store Type Accounting Profile */}
            <div className="pt-5 border-t border-[#E2DFD7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#121619]">
                    نوع النشاط التجاري (تخصيص النظام المحاسبي ونقطة البيع)
                  </div>
                  <p className="text-[11px] text-[#6B7280] mt-0.5">
                    يضبط فئات المصروفات، أسباب التلف، وحدات القياس المقترحة، وخيارات البيع في الكاشير حسب نشاط متجرك.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const profile = getStoreSectorProfile(businessSector);
                    setLowStockDefault(String(profile.defaultLowStockThreshold));
                    setReceiptFooter(profile.receiptHint);
                    onSuccessToast(
                      `تم تطبيق الإعدادات المقترحة لقطاع (${profile.shortLabel}) — اضغط حفظ لتأكيدها.`
                    );
                  }}
                  className="min-h-[36px] px-3 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] hover:bg-[#EFECE4] text-[#121619] text-[11px] font-bold cursor-pointer whitespace-nowrap"
                >
                  تطبيق القيم المقترحة للقطاع
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {STORE_SECTOR_LIST.map((sec) => {
                  const selected = businessSector === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setBusinessSector(sec.id)}
                      className={`text-right p-3 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                        selected
                          ? 'bg-[#ECFDF5] border-[#0E7C5B] text-[#065F46]'
                          : 'bg-[#FAF9F6] border-[#E2DFD7] hover:border-[#0E7C5B]/60 text-[#121619]'
                      }`}
                    >
                      <div className="text-xs font-bold leading-snug">
                        {sec.shortLabel}
                      </div>
                      <div className="text-[11px] text-[#6B7280] line-clamp-2 leading-relaxed">
                        {sec.examples}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="text-[11px] text-[#4B5563] bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl p-3 space-y-1">
                <div className="font-bold text-[#121619]">
                  مميزات قطاع ({getStoreSectorProfile(businessSector).label}):
                </div>
                <div>
                  وحدات مقترحة: {getStoreSectorProfile(businessSector).unitPresets.join(' · ')}
                </div>
                <div>
                  فئات مصروفات: {getStoreSectorProfile(businessSector).expenseCategories.slice(0, 6).join(' · ')}
                </div>
              </div>
            </div>

            <div className="pt-5 border-t border-[#E2DFD7] space-y-4">
              <div className="text-xs font-bold text-[#121619]">
                إعدادات الفواتير والضرائب والمخزون
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    بادئة ترقيم الفواتير
                  </label>
                  <input
                    type="text"
                    value={invoicePrefix}
                    onChange={(e) => setInvoicePrefix(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    نسبة الضريبة المضافة (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.25"
                    value={taxRatePct}
                    onChange={(e) => setTaxRatePct(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    رسوم إضافية افتراضية للفاتورة (ر.ي)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={defaultFee}
                    onChange={(e) => setDefaultFee(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    حد التنبيه الافتراضي لانخفاض المخزون
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={lowStockDefault}
                    onChange={(e) => setLowStockDefault(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    تذييل الفاتورة المطبوعة
                  </label>
                  <input
                    type="text"
                    value={receiptFooter}
                    onChange={(e) => setReceiptFooter(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2.5 border-t border-[#E2DFD7] pt-4 text-xs font-semibold">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isOpen}
                  onChange={(e) => setIsOpen(e.target.checked)}
                  className="w-4 h-4 accent-[#0E7C5B]"
                />
                <span>المتجر مفتوح ويستقبل الطلبات عبر المتجر العام</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wholesaleEnabled}
                  onChange={(e) => setWholesaleEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#0E7C5B]"
                />
                <span>تفعيل التعامل في مساحة «كنز جملة» مع التجار الآخرين</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-[#B45309]">
                <input
                  type="checkbox"
                  checked={allowNegativeStock}
                  onChange={(e) => setAllowNegativeStock(e.target.checked)}
                  className="w-4 h-4 accent-[#B45309]"
                />
                <span>السماح صراحةً بالبيع بالرصيد السالب (مغلق افتراضياً للحماية)</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="min-h-[44px] px-6 py-2.5 bg-[#0E7C5B] text-white text-sm font-bold rounded-xl cursor-pointer"
            >
              {savingSettings ? 'جاري الحفظ...' : 'حفظ إعدادات وسياسات المتجر'}
            </button>
          </form>
        )}

        {/* 2. Store Categories */}
        {section === 'categories' && canManageCategories && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <form
              onSubmit={handleAssignStoreCategory}
              className="p-4 border border-[#E2DFD7] rounded-xl bg-[#FAF9F6] space-y-3"
            >
              <h3 className="text-sm font-bold text-[#121619]">
                تعيين القسم الرئيسي والفرعي للمتجر
              </h3>
              <select
                value={selectedMainCatId}
                onChange={(e) => {
                  setSelectedMainCatId(e.target.value);
                  setSelectedSubCatId('');
                }}
                className="w-full min-h-[42px] px-3 text-sm border border-[#D1CEC5] rounded-xl bg-white"
              >
                <option value="">اختر القسم الرئيسي</option>
                {mainCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={selectedSubCatId}
                onChange={(e) => setSelectedSubCatId(e.target.value)}
                className="w-full min-h-[42px] px-3 text-sm border border-[#D1CEC5] rounded-xl bg-white"
              >
                <option value="">اختر القسم الفرعي (اختياري)</option>
                {subCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={savingCat}
                className="min-h-[42px] px-4 py-2 bg-[#0E7C5B] text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                حفظ تصنيف المتجر
              </button>
            </form>

            {onCreateCategory && (
              <form
                onSubmit={handleCreateCategory}
                className="p-4 border border-[#E2DFD7] rounded-xl bg-[#FAF9F6] space-y-3"
              >
                <h3 className="text-sm font-bold text-[#121619]">
                  إضافة قسم رئيسي أو فرعي جديد
                </h3>
                <select
                  value={newCatParent}
                  onChange={(e) => setNewCatParent(e.target.value)}
                  className="w-full min-h-[42px] px-3 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                >
                  <option value="">قسم رئيسي جديد (مستوى أعلى)</option>
                  {mainCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      قسم فرعي ضمن: {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="اسم القسم الجديد..."
                  className="w-full min-h-[42px] px-3 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                />
                <button
                  type="submit"
                  disabled={savingCat}
                  className="min-h-[42px] px-4 py-2 bg-[#121619] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة القسم</span>
                </button>
              </form>
            )}
          </div>
        )}

        {/* 3. Store Chart of Accounts & Double-Entry Journal */}
        {section === 'accounting' && canManageAccounting && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#121619]">
                دليل الحسابات والأرصدة ({accounts.length}) ·{' '}
                <span
                  className={
                    trialBalance.isBalanced ? 'text-[#0E7C5B]' : 'text-[#B91C1C]'
                  }
                >
                  {trialBalance.isBalanced
                    ? `ميزان المراجعة متوازن (${formatYER(trialBalance.totalDebits)})`
                    : `فرق ميزان المراجعة: ${formatYER(trialBalance.difference)}`}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAccountingModal('journal')}
                  className="min-h-[38px] px-3.5 py-2 bg-[#0E7C5B] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>ترحيل قيد</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAccountingModal('account')}
                  className="min-h-[38px] px-3.5 py-2 bg-[#121619] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة حساب</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setExportSpec(buildStoreTrialBalancePdfSpec(store, trialBalance))
                  }
                  className="min-h-[38px] px-3.5 py-2 border border-[#0E7C5B]/40 bg-emerald-50 text-[#065F46] text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>ميزان المراجعة PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setExportSpec(
                      buildStoreJournalPdfSpec(store, accounts, accountEntries)
                    )
                  }
                  className="min-h-[38px] px-3.5 py-2 border border-[#D1CEC5] bg-white text-[#121619] text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>دفتر القيود PDF</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {accounts.map((acc) => (
                <div
                  key={acc.id}
                  className="p-3 border border-[#E2DFD7] rounded-xl bg-[#FAF9F6] flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="text-[11px] font-mono-num text-[#6B7280]">
                      {acc.code} · {ACCOUNT_TYPE_LABELS[acc.accountType]}
                    </div>
                    <div className="text-xs font-bold text-[#121619] mt-0.5">
                      {acc.name}
                    </div>
                    <div className="text-sm font-bold font-mono-num text-[#0E7C5B] mt-1">
                      {formatYER(acc.balance)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setExportSpec(
                        buildLedgerAccountStatementPdfSpec(store, acc, accountEntries)
                      )
                    }
                    className="min-h-[34px] px-2.5 py-1 bg-white border border-[#D1CEC5] hover:border-[#0E7C5B] text-[#121619] text-[11px] font-bold rounded-lg flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#0E7C5B]" />
                    <span>كشف حساب PDF / واتساب</span>
                  </button>
                </div>
              ))}
            </div>

            {accountingModal === 'journal' && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="ترحيل قيد محاسبي مزدوج"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setAccountingModal(null);
                }}
                className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
              >
                <form
                  onSubmit={handlePostJournal}
                  className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-3.5 shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-2.5">
                    <h3 className="text-sm font-bold text-[#121619]">
                      ترحيل قيد محاسبي مزدوج (مدين / دائن)
                    </h3>
                    <button
                      type="button"
                      aria-label="إغلاق"
                      onClick={() => setAccountingModal(null)}
                      className="w-9 h-9 rounded-xl border border-[#E2DFD7] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                        الحساب المدين (+)
                      </label>
                      <select
                        value={jrnDebit}
                        onChange={(e) => setJrnDebit(e.target.value)}
                        className="w-full min-h-[42px] px-3 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                      >
                        {accounts.map((a) => (
                          <option key={a.id} value={a.code}>
                            {a.code} - {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                        الحساب الدائن (-)
                      </label>
                      <select
                        value={jrnCredit}
                        onChange={(e) => setJrnCredit(e.target.value)}
                        className="w-full min-h-[42px] px-3 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                      >
                        {accounts.map((a) => (
                          <option key={a.id} value={a.code}>
                            {a.code} - {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      المبلغ (ر.ي) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={jrnAmount}
                      onChange={(e) => setJrnAmount(e.target.value)}
                      placeholder="0"
                      className="w-full min-h-[42px] px-3.5 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      بيان القيد المحاسبي *
                    </label>
                    <input
                      type="text"
                      required
                      value={jrnDesc}
                      onChange={(e) => setJrnDesc(e.target.value)}
                      placeholder="وصف العملية المحاسبية"
                      className="w-full min-h-[42px] px-3.5 text-sm border border-[#D1CEC5] rounded-xl"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2 border-t border-[#E2DFD7]">
                    <button
                      type="button"
                      onClick={() => setAccountingModal(null)}
                      className="min-h-[42px] px-4 rounded-xl border border-[#D1CEC5] text-xs font-semibold cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={savingAcc}
                      className="min-h-[42px] px-5 py-2 bg-[#0E7C5B] text-white text-xs font-bold rounded-xl cursor-pointer"
                    >
                      ترحيل القيد
                    </button>
                  </div>
                </form>
              </div>
            )}

            {accountingModal === 'account' && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="إضافة حساب فرعي لدليل الحسابات"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setAccountingModal(null);
                }}
                className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
              >
                <form
                  onSubmit={handleAddAccount}
                  className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-3.5 shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-2.5">
                    <h3 className="text-sm font-bold text-[#121619]">
                      إضافة حساب فرعي لدليل الحسابات
                    </h3>
                    <button
                      type="button"
                      aria-label="إغلاق"
                      onClick={() => setAccountingModal(null)}
                      className="w-9 h-9 rounded-xl border border-[#E2DFD7] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                        رقم الحساب *
                      </label>
                      <input
                        type="text"
                        required
                        value={accCode}
                        onChange={(e) => setAccCode(e.target.value)}
                        placeholder="مثال: 1030"
                        className="w-full min-h-[42px] px-3.5 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                        نوع الحساب
                      </label>
                      <select
                        value={accType}
                        onChange={(e) => setAccType(e.target.value as StoreAccountType)}
                        className="w-full min-h-[42px] px-3 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                      >
                        {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      اسم الحساب *
                    </label>
                    <input
                      type="text"
                      required
                      value={accName}
                      onChange={(e) => setAccName(e.target.value)}
                      placeholder="اسم الحساب..."
                      className="w-full min-h-[42px] px-3.5 text-sm border border-[#D1CEC5] rounded-xl"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2 border-t border-[#E2DFD7]">
                    <button
                      type="button"
                      onClick={() => setAccountingModal(null)}
                      className="min-h-[42px] px-4 rounded-xl border border-[#D1CEC5] text-xs font-semibold cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={savingAcc}
                      className="min-h-[42px] px-5 py-2 bg-[#121619] text-white text-xs font-bold rounded-xl cursor-pointer"
                    >
                      إضافة الحساب
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="border border-[#E2DFD7] rounded-xl overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#FAF9F6] border-b border-[#E2DFD7]">
                  <tr>
                    <th className="p-2.5">التاريخ</th>
                    <th className="p-2.5">الحساب</th>
                    <th className="p-2.5">النوع</th>
                    <th className="p-2.5">المبلغ</th>
                    <th className="p-2.5">البيان</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DFD7] bg-white">
                  {accountEntries.slice(0, 40).map((e) => (
                    <tr key={e.id}>
                      <td className="p-2.5 font-mono-num text-[#6B7280]">
                        {new Date(e.createdAt).toLocaleDateString('ar-YE')}
                      </td>
                      <td className="p-2.5 font-semibold">{e.accountName}</td>
                      <td className="p-2.5">
                        {e.direction === 'debit' ? 'مدين' : 'دائن'}
                      </td>
                      <td className="p-2.5 font-mono-num font-bold">
                        {formatYER(e.amount)}
                      </td>
                      <td className="p-2.5 text-[#4B5563]">{e.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 4. Store Staff & Least-Privilege RBAC */}
        {section === 'staff' && canManageStaff && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#121619]">
                فريق العمل والصلاحيات ({storeMembers.length})
              </div>
              <button
                type="button"
                onClick={() => setAddStaffModalOpen(true)}
                className="min-h-[40px] px-4 bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة موظف للمتجر</span>
              </button>
            </div>

            {addStaffModalOpen && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="إضافة موظف للمتجر وتحديد صلاحياته"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setAddStaffModalOpen(false);
                }}
                className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
              >
                <form
                  onSubmit={handleAddStaff}
                  className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-4 shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
                    <h3 className="text-sm font-bold text-[#121619] flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#0E7C5B]" />
                      <span>إضافة موظف للمتجر وتحديد صلاحياته</span>
                    </h3>
                    <button
                      type="button"
                      aria-label="إغلاق"
                      onClick={() => setAddStaffModalOpen(false)}
                      className="w-9 h-9 rounded-xl border border-[#E2DFD7] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      رقم جوال الموظف *
                    </label>
                    <input
                      type="text"
                      required
                      value={staffPhone}
                      onChange={(e) => setStaffPhone(e.target.value)}
                      placeholder="9 أرقام يبدأ بـ 7"
                      className="w-full min-h-[42px] px-3.5 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      الاسم الكامل (مطلوب للحساب الجديد)
                    </label>
                    <input
                      type="text"
                      value={staffName}
                      onChange={(e) => setStaffName(e.target.value)}
                      placeholder="اسم الموظف"
                      className="w-full min-h-[42px] px-3.5 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      كلمة مرور قوية (مطلوبة للحساب الجديد)
                    </label>
                    <input
                      type="password"
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
                      placeholder="8 أحرف على الأقل"
                      className="w-full min-h-[42px] px-3.5 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      الدور الوظيفي
                    </label>
                    <select
                      value={staffRole}
                      onChange={(e) => {
                        const nextR = e.target.value as Exclude<StoreStaffRole, 'owner'>;
                        setStaffRole(nextR);
                        setStaffPerms(getDefaultStorePermissions(nextR));
                      }}
                      className="w-full min-h-[42px] px-3.5 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                    >
                      {(['manager', 'accountant', 'cashier', 'inventory_manager', 'delivery_staff'] as const).map(
                        (r) => (
                          <option key={r} value={r}>
                            {STORE_STAFF_ROLE_LABELS[r]}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div className="max-h-44 overflow-y-auto border border-[#E2DFD7] rounded-xl bg-[#FAF9F6] p-3 space-y-2 text-xs">
                    {ALL_STORE_PERMISSIONS.map((perm) => (
                      <label key={perm} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={staffPerms.includes(perm)}
                          onChange={(e) => {
                            setStaffPerms((prev) =>
                              e.target.checked
                                ? [...prev, perm]
                                : prev.filter((p) => p !== perm)
                            );
                          }}
                          className="w-3.5 h-3.5 accent-[#0E7C5B]"
                        />
                        <span>{STORE_PERMISSION_LABELS[perm]}</span>
                      </label>
                    ))}
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-[#E2DFD7]">
                    <button
                      type="button"
                      onClick={() => setAddStaffModalOpen(false)}
                      className="min-h-[42px] px-4 rounded-xl border border-[#D1CEC5] text-xs font-semibold cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={savingStaff}
                      className="min-h-[42px] px-5 bg-[#0E7C5B] text-white text-xs font-bold rounded-xl cursor-pointer"
                    >
                      {savingStaff ? 'جاري الإضافة...' : 'اعتماد الموظف'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="space-y-2.5">
              {storeMembers.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#6B7280] border border-dashed border-[#D1CEC5] rounded-xl">
                  لا يوجد موظفون مضافون لهذا المتجر حالياً (فقط مالك المتجر).
                </div>
              ) : (
                storeMembers.map((m) => (
                  <div
                    key={m.id}
                    className="p-3.5 border border-[#E2DFD7] rounded-xl bg-white flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-[#121619]">
                        {m.userName} · {STORE_STAFF_ROLE_LABELS[m.storeRole]}
                      </div>
                      <div className="text-xs font-mono-num text-[#4B5563]">
                        {m.userPhone} · {m.permissions.length} صلاحية مفعلة
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditStaffModal(m)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#D1CEC5] bg-[#F7F6F2] text-[#121619] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>تعديل الصلاحيات</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleStaffActive(m.id, !m.active)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                          m.active
                            ? 'bg-red-50 border-red-200 text-red-700'
                            : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                        }`}
                      >
                        {m.active ? 'إيقاف الصلاحية' : 'إعادة التفعيل'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Edit Staff Permissions Modal */}
      {editingMember && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveStaffEdit}
            className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#121619]">
                تعديل صلاحيات · {editingMember.userName}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                aria-label="إغلاق تعديل الموظف"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#E2DFD7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                الدور الوظيفي
              </label>
              <select
                value={editMemberRole}
                onChange={(e) => {
                  const r = e.target.value as Exclude<StoreStaffRole, 'owner'>;
                  setEditMemberRole(r);
                  setEditMemberPerms(getDefaultStorePermissions(r));
                }}
                className="w-full min-h-[42px] px-3 text-xs border border-[#D1CEC5] rounded-xl bg-white"
              >
                {(['manager', 'accountant', 'cashier', 'inventory_manager', 'delivery_staff'] as const).map(
                  (r) => (
                    <option key={r} value={r}>
                      {STORE_STAFF_ROLE_LABELS[r]}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="max-h-52 overflow-y-auto border border-[#E2DFD7] rounded-xl bg-[#FAF9F6] p-2.5 space-y-1.5 text-xs">
              {ALL_STORE_PERMISSIONS.map((perm) => (
                <label key={perm} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editMemberPerms.includes(perm)}
                    onChange={(e) => {
                      setEditMemberPerms((prev) =>
                        e.target.checked
                          ? [...prev, perm]
                          : prev.filter((p) => p !== perm)
                      );
                    }}
                    className="w-3.5 h-3.5 accent-[#0E7C5B]"
                  />
                  <span>{STORE_PERMISSION_LABELS[perm]}</span>
                </label>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={editMemberActive}
                onChange={(e) => setEditMemberActive(e.target.checked)}
                className="w-4 h-4 accent-[#0E7C5B]"
              />
              <span>حساب الموظف نشط داخل المتجر</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="min-h-[40px] px-4 border border-[#D1CEC5] rounded-xl text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingStaff}
                className="min-h-[40px] px-5 bg-[#0E7C5B] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                {savingStaff ? 'جاري الحفظ...' : 'حفظ الصلاحيات'}
              </button>
            </div>
          </form>
        </div>
      )}

      <DocumentExportModal spec={exportSpec} onClose={() => setExportSpec(null)} />
    </div>
  );
};
