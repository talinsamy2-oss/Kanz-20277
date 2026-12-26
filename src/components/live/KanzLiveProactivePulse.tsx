import React from 'react';
import { Volume2, VolumeX, X, ArrowLeft } from 'lucide-react';
import type { ProactivePulseCandidate } from '../../utils/kanzLiveProactiveEngine';

interface KanzLiveProactivePulseProps {
  pulse: ProactivePulseCandidate;
  speaking: boolean;
  onSpeak: () => void;
  onAction: () => void;
  onDismiss: () => void;
  onExpandHub: () => void;
}

export const KanzLiveProactivePulse: React.FC<KanzLiveProactivePulseProps> = ({
  pulse,
  speaking,
  onSpeak,
  onAction,
  onDismiss,
  onExpandHub,
}) => {
  const isUrgent = pulse.kind === 'urgent';

  return (
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      data-testid="kanz-live-proactive-pulse"
      className="pointer-events-auto w-[min(calc(100vw-1.5rem),320px)] rounded-2xl border shadow-lg transition-all duration-200 ease-out motion-reduce:transition-none overflow-hidden"
      style={{
        backgroundColor: isUrgent ? '#FDF8EE' : '#FFFFFF',
        borderColor: isUrgent ? '#D4A459' : '#D1CEC5',
        color: '#121619',
      }}
    >
      <div className="px-3 py-2 flex items-start gap-2">
        <button
          type="button"
          onClick={onExpandHub}
          className="flex-1 min-w-0 text-right cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B] rounded-lg"
          aria-label="فتح تفاصيل نبضة كنز لايف"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0E7C5B]">
            <span className={isUrgent ? 'text-[#92400E]' : 'text-[#0E7C5B]'}>
              {pulse.kicker}
            </span>
            <span aria-hidden="true" className="text-[#9CA3AF]">
              ·
            </span>
            <span className="text-[#6B7280]">كنز لايف</span>
          </div>
          <p className="mt-0.5 text-xs leading-snug font-medium text-[#1F2937] line-clamp-2">
            {pulse.message}
          </p>
        </button>

        <div className="flex items-center gap-0.5 shrink-0 -ml-1 -mt-1">
          <button
            type="button"
            onClick={onSpeak}
            aria-label={speaking ? 'إيقاف القراءة الصوتية للنبضة' : 'استمع للنبضة بصوت كنز لايف'}
            title={speaking ? 'إيقاف الصوت' : 'اسمعها'}
            className={`min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
              speaking
                ? 'bg-[#0E7C5B] text-white'
                : 'text-[#0E7C5B] hover:bg-[#ECFDF5]'
            }`}
          >
            {speaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            data-testid="kanz-live-pulse-dismiss"
            aria-label="إغلاق النبضة الحالية"
            title="طي النبضة"
            className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] rounded-lg flex items-center justify-center text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="px-3 pb-2 pt-0.5 flex items-center justify-between gap-2 border-t border-[#F0EEE8]">
        <button
          type="button"
          onClick={onAction}
          data-testid="kanz-live-pulse-action"
          className={`inline-flex items-center gap-1 min-h-[36px] px-3 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
            isUrgent
              ? 'bg-[#B4741E] hover:bg-[#965F16] text-white'
              : 'bg-[#0E7C5B] hover:bg-[#0B6449] text-white'
          }`}
        >
          <span>{pulse.actionLabel}</span>
          <ArrowLeft className="w-3 h-3" />
        </button>

        <button
          type="button"
          onClick={onExpandHub}
          className="min-h-[36px] px-2 text-[11px] font-semibold text-[#4B5563] hover:text-[#0E7C5B] whitespace-nowrap cursor-pointer transition-colors"
        >
          العروض والتحديات
        </button>
      </div>
    </div>
  );
};
