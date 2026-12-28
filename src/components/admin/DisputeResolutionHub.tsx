import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  MessageCircle,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import type { ChatMessage, PlatformOrder } from '../../types/platform';
import { formatYER, getOrderStatusLabel, isStorePickupOrder } from '../../utils/commissionEngine';

interface DisputeResolutionHubProps {
  orders: PlatformOrder[];
  chatMessages: ChatMessage[];
  onResolveDispute: (
    orderId: string,
    resolution: 'refund_customer' | 'release_to_parties',
    note?: string
  ) => Promise<void>;
  onOpenTracking?: (orderId: string) => void;
}

export const DisputeResolutionHub: React.FC<DisputeResolutionHubProps> = ({
  orders,
  chatMessages,
  onResolveDispute,
  onOpenTracking,
}) => {
  const [filterMode, setFilterMode] = useState<'open' | 'resolved' | 'all'>('open');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  const disputedOrders = useMemo(() => {
    return orders.filter((o) => {
      const hasDispute =
        o.disputeStatus && o.disputeStatus !== 'none';
      if (!hasDispute) return false;
      if (filterMode === 'open') return o.disputeStatus === 'open';
      if (filterMode === 'resolved') return o.disputeStatus !== 'open';
      return true;
    });
  }, [orders, filterMode]);

  const activeDispute = useMemo(
    () =>
      disputedOrders.find((o) => o.id === selectedOrderId) ||
      disputedOrders[0] ||
      null,
    [disputedOrders, selectedOrderId]
  );

  const activeOrderChat = useMemo(() => {
    if (!activeDispute) return [];
    return chatMessages.filter((m) => m.orderId === activeDispute.id);
  }, [chatMessages, activeDispute]);

  const handleResolve = async (
    orderId: string,
    resolution: 'refund_customer' | 'release_to_parties'
  ) => {
    setBusyId(orderId);
    setFeedback('');
    try {
      await onResolveDispute(
        orderId,
        resolution,
        resolutionNote.trim() || undefined
      );
      setResolutionNote('');
      setFeedback(
        resolution === 'refund_customer'
          ? 'تم تنفيذ قرار التحكيم بإعادة المبلغ كاملاً إلى محفظة العميل.'
          : 'تم تحرير الضمان المالي وتوزيع المستحقات على التاجر والسائق والمنصة.'
      );
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'تعذر تنفيذ قرار التحكيم حالياً.'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#121619] flex items-center gap-2">
            <Scale className="w-5 h-5 text-[#0E7C5B]" />
            <span>مركز التحكيم وإدارة النزاعات والضمان المالي</span>
          </h3>
          <p className="text-xs text-[#4B5563] mt-0.5">
            مراجعة سجل المحادثات وتفاصيل الضمان الرباعي والفصل العادل بين العميل والتاجر والسائق
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
          {(
            [
              {
                id: 'open',
                label: `نزاعات مفتوحة (${orders.filter((o) => o.disputeStatus === 'open').length})`,
              },
              {
                id: 'resolved',
                label: `محسومة (${orders.filter((o) => o.disputeStatus === 'resolved_refund' || o.disputeStatus === 'resolved_release').length})`,
              },
              { id: 'all', label: 'الكل' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                filterMode === tab.id
                  ? 'bg-[#121619] text-white'
                  : 'text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="p-3.5 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0B6449] text-xs font-bold rounded-xl"
        >
          {feedback}
        </div>
      )}

      {disputedOrders.length === 0 ? (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-10 text-center space-y-2">
          <CheckCircle2 className="w-9 h-9 text-[#0E7C5B] mx-auto" />
          <p className="text-sm font-bold text-[#121619]">
            لا توجد نزاعات مطابقة في هذه القائمة حالياً
          </p>
          <p className="text-xs text-[#4B5563]">
            عند رفع أي شكوى أو تجميد ضمان من قبل العميل أو التاجر أو السائق ستظهر هنا فوراً للمراجعة.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Disputes List */}
          <div className="lg:col-span-5 space-y-2.5">
            {disputedOrders.map((order) => {
              const selected = activeDispute?.id === order.id;
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => setSelectedOrderId(order.id)}
                  className={`w-full text-right p-4 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                    selected
                      ? 'bg-[#121619] text-white border-[#121619]'
                      : 'bg-white text-[#121619] border-[#E2DFD7] hover:border-[#0E7C5B]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-xs font-bold">
                      {order.trackingCode} · {order.storeName}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        order.disputeStatus === 'open'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-[#0E7C5B]/20 text-[#0E7C5B]'
                      }`}
                    >
                      {order.disputeStatus === 'open'
                        ? 'مفتوح للتحكيم'
                        : order.disputeStatus === 'resolved_refund'
                          ? 'تم الاسترجاع للعميل'
                          : 'تم التحرير للأطراف'}
                    </span>
                  </div>
                  <div
                    className={`text-xs ${
                      selected ? 'text-[#CBD5E1]' : 'text-[#4B5563]'
                    }`}
                  >
                    العميل: {order.customerName} · القيمة:{' '}
                    <span className="font-mono-num font-bold">
                      {formatYER(order.financials.totalCustomerPayable)}
                    </span>
                  </div>
                  {order.disputeReason && (
                    <div
                      className={`text-[11px] line-clamp-2 ${
                        selected ? 'text-[#FDE68A]' : 'text-red-700'
                      }`}
                    >
                      السبب: {order.disputeReason}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Dispute Inspection & Arbitration */}
          {activeDispute && (
            <div className="lg:col-span-7 bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2DFD7] pb-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-red-700">
                    <AlertTriangle className="w-4 h-4" />
                    <span>ملف النزاع #{activeDispute.trackingCode}</span>
                  </div>
                  <h4 className="text-base font-bold text-[#121619] mt-1">
                    {activeDispute.customerName} ← {activeDispute.storeName}
                  </h4>
                  <p className="text-xs text-[#4B5563]">
                    حالة الطلب: {getOrderStatusLabel(activeDispute)} ·{' '}
                    {isStorePickupOrder(activeDispute)
                      ? 'استلام مباشر من المتجر'
                      : `السائق: ${activeDispute.driverName || 'لم يعين'}`}
                  </p>
                </div>
                {onOpenTracking && (
                  <button
                    type="button"
                    onClick={() => onOpenTracking(activeDispute.id)}
                    className="px-3 py-1.5 bg-[#F7F6F2] border border-[#D1CEC5] text-xs font-bold rounded-lg hover:border-[#0E7C5B] cursor-pointer"
                  >
                    فتح التتبع والخريطة
                  </button>
                )}
              </div>

              {activeDispute.disputeReason && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-900 space-y-1">
                  <div className="font-bold">ملخص الشكوى المرفوعة:</div>
                  <p>{activeDispute.disputeReason}</p>
                </div>
              )}

              {/* Escrow Financial Breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
                  <div className="text-[#4B5563]">إجمالي المبلغ المجمد</div>
                  <div className="font-mono-num font-bold text-[#121619] mt-0.5">
                    {formatYER(activeDispute.financials.totalCustomerPayable)}
                  </div>
                </div>
                <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
                  <div className="text-[#4B5563]">صافي التاجر</div>
                  <div className="font-mono-num font-bold text-[#0E7C5B] mt-0.5">
                    {formatYER(activeDispute.financials.merchantNetPayout)}
                  </div>
                </div>
                <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
                  <div className="text-[#4B5563]">صافي السائق</div>
                  <div className="font-mono-num font-bold text-[#121619] mt-0.5">
                    {formatYER(activeDispute.financials.driverNetEarnings)}
                  </div>
                </div>
                <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
                  <div className="text-[#4B5563]">عمولة المنصة</div>
                  <div className="font-mono-num font-bold text-[#B4741E] mt-0.5">
                    {formatYER(activeDispute.financials.totalPlatformRevenue)}
                  </div>
                </div>
              </div>

              {/* Order Chat Audit Trail */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#121619] flex items-center gap-1.5">
                  <MessageCircle className="w-4 h-4 text-[#0E7C5B]" />
                  <span>سجل المحادثات الموثق للطلب ({activeOrderChat.length})</span>
                </div>
                <div className="max-h-56 overflow-y-auto bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl p-3 space-y-2">
                  {activeOrderChat.length === 0 ? (
                    <div className="text-center text-xs text-[#6B7280] py-4">
                      لا توجد رسائل دردشة مسجلة على هذا الطلب.
                    </div>
                  ) : (
                    activeOrderChat.map((msg) => (
                      <div
                        key={msg.id}
                        className="p-2.5 bg-white border border-[#E2DFD7] rounded-lg text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#4B5563]">
                          <span>
                            {msg.senderName} ({msg.senderRole})
                          </span>
                          <span className="font-mono-num">
                            {new Date(msg.createdAt).toLocaleString('ar-YE')}
                          </span>
                        </div>
                        <p className="text-[#121619] leading-relaxed">{msg.text}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Arbitration Action Controls */}
              {activeDispute.disputeStatus === 'open' ? (
                <div className="p-4 bg-[#FDF8EE] border border-[#E6CE9A] rounded-xl space-y-3">
                  <label
                    htmlFor="dispute-admin-note"
                    className="block text-xs font-bold text-[#78350F]"
                  >
                    حيثيات قرار التحكيم الإداري (تُسجل في سجل التدقيق والدردشة)
                  </label>
                  <input
                    id="dispute-admin-note"
                    type="text"
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                    placeholder="اكتب ملاحظة القرار (مثال: ثبت تأخر التجهيز وأعيد المبلغ للعميل)..."
                    className="w-full px-3.5 py-2 text-xs bg-white border border-[#E6CE9A] rounded-lg"
                  />
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={busyId === activeDispute.id}
                      onClick={() =>
                        void handleResolve(activeDispute.id, 'refund_customer')
                      }
                      className="px-4 py-2.5 min-h-[44px] bg-red-700 text-white text-xs font-bold rounded-xl hover:bg-red-800 disabled:opacity-50 cursor-pointer"
                    >
                      الحكم للعميل وإعادة المبلغ للمحفظة
                    </button>
                    <button
                      type="button"
                      disabled={busyId === activeDispute.id}
                      onClick={() =>
                        void handleResolve(activeDispute.id, 'release_to_parties')
                      }
                      className="px-4 py-2.5 min-h-[44px] bg-[#0E7C5B] text-white text-xs font-bold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>تحرير الضمان للتاجر والسائق</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 rounded-xl text-xs font-bold text-[#0E7C5B]">
                  ✓ تم إغلاق هذا النزاع:{' '}
                  {activeDispute.disputeStatus === 'resolved_refund'
                    ? 'إعادة المبلغ للعميل'
                    : 'تحرير الضمان للأطراف'}
                  {activeDispute.disputeResolvedNote
                    ? ` · ${activeDispute.disputeResolvedNote}`
                    : ''}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
