import type {
  PermissionKey,
  PlatformOrder,
  PlatformUser,
  StoreVendor,
  UserRole,
} from '../types/platform';
import { isStorePickupOrder } from './commissionEngine';
import {
  ALL_PERMISSIONS,
  ALL_PERMISSION_LABELS,
  DEFAULT_ROLE_PERMISSIONS,
  sanitizePermissionList,
} from './roleArchitecture';

export { ALL_PERMISSIONS, ALL_PERMISSION_LABELS };

export function getDefaultPermissionsForRole(
  role: UserRole,
  roleEntryOverrides?: Partial<Record<UserRole, PermissionKey[]>>
): PermissionKey[] {
  const override = sanitizePermissionList(roleEntryOverrides?.[role]);
  if (override.length > 0 && role !== 'admin') {
    return override;
  }
  return [...(DEFAULT_ROLE_PERMISSIONS[role] || DEFAULT_ROLE_PERMISSIONS.customer)];
}

export function getEffectivePermissions(
  user: PlatformUser | null | undefined,
  roleEntryOverrides?: Partial<Record<UserRole, PermissionKey[]>>
): PermissionKey[] {
  if (!user) {
    return [];
  }
  if (user.role === 'admin') {
    return getDefaultPermissionsForRole('admin');
  }
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions;
  }
  return getDefaultPermissionsForRole(user.role, roleEntryOverrides);
}

export function hasPermission(
  user: PlatformUser | null | undefined,
  permission: PermissionKey,
  roleEntryOverrides?: Partial<Record<UserRole, PermissionKey[]>>
): boolean {
  if (!user) return false;
  if (user.accountStatus !== 'active') {
    return false;
  }
  return getEffectivePermissions(user, roleEntryOverrides).includes(permission);
}

export function canUserEnterApp(user: PlatformUser | null | undefined): {
  allowed: boolean;
  reason?: 'unauthenticated' | 'pending_approval' | 'suspended';
} {
  if (!user) return { allowed: false, reason: 'unauthenticated' };
  if (user.accountStatus === 'pending_approval') {
    return { allowed: false, reason: 'pending_approval' };
  }
  if (user.accountStatus === 'suspended') {
    return { allowed: false, reason: 'suspended' };
  }
  return { allowed: true };
}

export function getVisibleOrdersForUser(
  user: PlatformUser | null | undefined,
  orders: PlatformOrder[],
  stores: StoreVendor[]
): PlatformOrder[] {
  if (!user || user.accountStatus !== 'active') return [];
  if (user.role === 'admin' || user.role === 'staff') {
    return orders;
  }
  if (user.role === 'driver') {
    return orders.filter(
      (o) =>
        o.driverId === user.id ||
        (!o.driverId &&
          !isStorePickupOrder(o) &&
          (o.status === 'awaiting_driver' || o.status === 'merchant_confirmed') &&
          o.paymentVerificationStatus !== 'pending_transfer_check' &&
          o.paymentVerificationStatus !== 'rejected')
    );
  }
  if (
    user.role === 'merchant' ||
    user.role === 'craftsman' ||
    user.role === 'pharmacy' ||
    user.role === 'medical_wholesaler'
  ) {
    const ownedStoreIds = new Set(
      stores.filter((s) => s.ownerId === user.id).map((s) => s.id)
    );
    return orders.filter(
      (o) =>
        ownedStoreIds.has(o.storeId) ||
        o.customerId === user.id ||
        o.sellerUserId === user.id
    );
  }
  return orders.filter(
    (o) => o.customerId === user.id || o.sellerUserId === user.id
  );
}

export function canEditOrderAsRole(
  user: PlatformUser | null | undefined,
  order: PlatformOrder,
  stores: StoreVendor[]
): boolean {
  if (!user || user.accountStatus !== 'active') return false;
  if (user.role === 'admin' || user.role === 'staff') return true;
  if (user.role === 'driver') {
    return (
      order.driverId === user.id ||
      (!order.driverId &&
        !isStorePickupOrder(order) &&
        (order.status === 'awaiting_driver' || order.status === 'merchant_confirmed'))
    );
  }
  if (
    user.role === 'merchant' ||
    user.role === 'craftsman' ||
    user.role === 'pharmacy' ||
    user.role === 'medical_wholesaler'
  ) {
    return (
      stores.some((s) => s.id === order.storeId && s.ownerId === user.id) ||
      order.sellerUserId === user.id
    );
  }
  return order.customerId === user.id || order.sellerUserId === user.id;
}

export function findUserByIdentifier(
  users: PlatformUser[],
  identifier: string,
  normalizePhone: (p: string) => string
): PlatformUser | undefined {
  const clean = identifier.trim();
  if (!clean) return undefined;
  const lower = clean.toLowerCase();
  const normalizedPhone = normalizePhone(clean);
  return users.find(
    (u) =>
      u.username?.toLowerCase() === lower ||
      (u.role === 'admin' && (lower === 'abraheemz' || lower === 'admin.demo')) ||
      u.email?.toLowerCase() === lower ||
      u.phone === normalizedPhone
  );
}


