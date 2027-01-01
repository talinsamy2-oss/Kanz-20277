export type SystemNotificationLevel = 'success' | 'error' | 'warning' | 'info';

export interface SystemNotificationDetail {
  message: string;
  level: SystemNotificationLevel;
  duration?: number;
  actionLabel?: string;
  onAction?: () => void;
  onSpeak?: () => void;
}

export const SYSTEM_NOTIFICATION_EVENT = 'kanz:system-notification';

export function notifySystem(
  message: string,
  level: SystemNotificationLevel = 'info',
  duration?: number,
  options?: {
    actionLabel?: string;
    onAction?: () => void;
    onSpeak?: () => void;
  }
): void {
  if (typeof window === 'undefined') return;
  const cleanMessage = String(message || '').trim();
  if (!cleanMessage) return;
  window.dispatchEvent(
    new CustomEvent<SystemNotificationDetail>(SYSTEM_NOTIFICATION_EVENT, {
      detail: {
        message: cleanMessage,
        level,
        duration,
        actionLabel: options?.actionLabel,
        onAction: options?.onAction,
        onSpeak: options?.onSpeak,
      },
    })
  );
}