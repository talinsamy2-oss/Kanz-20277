import type {
  BusinessAuditEntry,
  BusinessContact,
  BusinessExpense,
  BusinessInvoice,
  BusinessOffer,
  PlatformCategory,
  PlatformOrder,
  PlatformUser,
  ProductItem,
  StockMovement,
  StocktakeSession,
  StoreAccount,
  StoreAccountEntry,
  StoreMember,
  StorePermissionKey,
  StoreStaffRole,
  StoreVendor,
  WholesaleListing,
  WholesaleOrder,
  WholesaleOrderMessage,
  YemenGovernorate,
} from '../../types/platform';

export type BusinessTabId =
  | 'overview'
  | 'pos'
  | 'inventory'
  | 'invoices'
  | 'stocktake'
  | 'contacts'
  | 'finance'
  | 'vouchers'
  | 'offers'
  | 'campaigns'
  | 'wholesale'
  | 'manager';

export interface AccessibleBusinessStore {
  store: StoreVendor;
  storeRole: StoreStaffRole | 'platform_admin';
  permissions: StorePermissionKey[];
}

export interface StoreWorkspaceData {
  store: StoreVendor;
  storeRole: StoreStaffRole | 'platform_admin';
  permissions: StorePermissionKey[];
  products: ProductItem[];
  stockMovements: StockMovement[];
  contacts: BusinessContact[];
  invoices: BusinessInvoice[];
  stocktakes: StocktakeSession[];
  accounts: StoreAccount[];
  accountEntries: StoreAccountEntry[];
  expenses: BusinessExpense[];
  offers: BusinessOffer[];
  wholesaleListings: WholesaleListing[];
  wholesaleOrders: WholesaleOrder[];
  wholesaleMessages: WholesaleOrderMessage[];
  storeMembers: StoreMember[];
  auditLogs: BusinessAuditEntry[];
  platformOrders: PlatformOrder[];
}

export interface BusinessCommonProps {
  workspace: StoreWorkspaceData;
  currentUser: PlatformUser;
  categories: PlatformCategory[];
  governorates: YemenGovernorate[];
  isOnline: boolean;
  onRefresh: () => Promise<void>;
  onApiRequest: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onQueueOffline: (
    storeId: string,
    kind: 'pos_sale' | 'invoice' | 'stock_movement' | 'expense',
    endpoint: string,
    payload: Record<string, unknown>,
    label: string
  ) => void;
  onSuccessToast: (msg: string) => void;
  onErrorToast: (msg: string) => void;
}
