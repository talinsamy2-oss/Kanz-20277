import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  FlipHorizontal2,
  Image as ImageIcon,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { compressImageToDataUrl } from '../../utils/imageHelpers';

interface CameraCaptureModalProps {
  isOpen: boolean;
  title?: string;
  onClose: () => void;
  onCaptured: (dataUrl: string) => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  isOpen,
  title = 'التقاط صورة للصنف بالكاميرا',
  onClose,
  onCaptured,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    'environment'
  );
  const [cameraError, setCameraError] = useState('');
  const [starting, setStarting] = useState(false);
  const [capturedDataUrl, setCapturedDataUrl] = useState('');
  const [busyFallback, setBusyFallback] = useState(false);

  const stopCameraStream = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore cleanup failures
        }
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
      setCapturedDataUrl('');
      setCameraError('');
      return;
    }

    if (capturedDataUrl) {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          'المتصفح الحالي لا يدعم الكاميرا المباشرة — يمكنك استخدام زر الكاميرا الفورية أو المعرض بالأسفل.'
        );
        return;
      }

      setStarting(true);
      setCameraError('');
      stopCameraStream();

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 1280 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'تعذر فتح البث المباشر للكاميرا (تأكد من منح صلاحية الكاميرا أو استخدام الجوال). يمكنك التقاط الصورة مباشرة عبر زر كاميرا الجهاز أو المعرض بالأسفل.'
          );
        }
      } finally {
        if (!cancelled) setStarting(false);
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [isOpen, facingMode, capturedDataUrl]);

  if (!isOpen) return null;

  const handleSnapFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) {
      setCameraError('انتظر لحظة حتى يكتمل بث الكاميرا ثم اضغط التقاط.');
      return;
    }
    const maxDim = 960;
    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setCameraError('تعذر معالجة إطار الكاميرا في المتصفح.');
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const jpegUrl = canvas.toDataURL('image/jpeg', 0.85);
    setCapturedDataUrl(jpegUrl);
    stopCameraStream();
  };

  const handleNativeFilePick = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusyFallback(true);
    setCameraError('');
    try {
      const compressed = await compressImageToDataUrl(file, 960, 0.82);
      setCapturedDataUrl(compressed);
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'تعذر قراءة الصورة الملتقطة.'
      );
    } finally {
      setBusyFallback(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      dir="rtl"
      className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white border border-[#E2DFD7] rounded-t-2xl sm:rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#0E7C5B]/10 text-[#0E7C5B] flex items-center justify-center">
              <Camera className="w-4 h-4" />
            </div>
            <h3 className="text-sm sm:text-base font-bold text-[#121619]">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onClose();
            }}
            aria-label="إغلاق الكاميرا"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#4B5563] hover:bg-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0 overscroll-contain">
          {capturedDataUrl ? (
            <div className="space-y-3">
              <div className="rounded-xl overflow-hidden border border-[#E2DFD7] bg-[#121619] aspect-square max-h-[340px] mx-auto flex items-center justify-center">
                <img
                  src={capturedDataUrl}
                  alt="معاينة الصورة الملتقطة"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onCaptured(capturedDataUrl);
                    stopCameraStream();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-5 py-2 bg-[#0E7C5B] text-white text-xs sm:text-sm font-bold rounded-xl hover:bg-[#0B6449] cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>اعتماد الصورة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCapturedDataUrl('')}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 bg-white border border-[#D1CEC5] text-[#121619] text-xs sm:text-sm font-semibold rounded-xl hover:bg-[#F7F6F2] cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>إعادة الالتقاط</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="relative rounded-2xl overflow-hidden border border-[#E2DFD7] bg-[#121619] aspect-[4/3] flex items-center justify-center">
                {cameraError ? (
                  <div className="p-5 text-center text-white/90 text-xs sm:text-sm leading-relaxed space-y-3">
                    <Camera className="w-10 h-10 text-[#D4A459] mx-auto opacity-85" />
                    <p>{cameraError}</p>
                  </div>
                ) : (
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                )}
                {starting && !cameraError && (
                  <div className="absolute inset-0 bg-black/50 text-white text-xs font-semibold flex items-center justify-center">
                    جاري تشغيل الكاميرا...
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {!cameraError ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setFacingMode((m) =>
                          m === 'environment' ? 'user' : 'environment'
                        )
                      }
                      className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 border border-[#D1CEC5] bg-white text-[#121619] text-xs font-semibold rounded-xl hover:bg-[#F7F6F2] cursor-pointer"
                    >
                      <FlipHorizontal2 className="w-4 h-4 text-[#0E7C5B]" />
                      <span>
                        {facingMode === 'environment'
                          ? 'الكاميرا الخلفية'
                          : 'الكاميرا الأمامية'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={starting}
                      onClick={handleSnapFrame}
                      className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 bg-[#0E7C5B] text-white text-xs sm:text-sm font-bold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer shadow-sm"
                    >
                      <Camera className="w-4 h-4" />
                      <span>التقاط الصورة الآن</span>
                    </button>
                  </>
                ) : null}
              </div>

              {/* Native Device Camera + Gallery Picker (Reliable across all phones & browsers) */}
              <div className="pt-2 border-t border-[#E2DFD7] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3.5 py-2 bg-[#121619] text-white text-xs font-bold rounded-xl hover:bg-[#272D33] cursor-pointer">
                  <Camera className="w-4 h-4 text-[#D4A459]" />
                  <span>
                    {busyFallback
                      ? 'جاري التحميل...'
                      : 'التقاط بكاميرا الجهاز'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleNativeFilePick}
                    className="sr-only"
                  />
                </label>
                <label className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3.5 py-2 bg-white border border-[#0E7C5B] text-[#0E7C5B] text-xs font-bold rounded-xl hover:bg-[#ECFDF5] cursor-pointer">
                  <ImageIcon className="w-4 h-4" />
                  <span>اختيار من معرض الصور</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleNativeFilePick}
                    className="sr-only"
                  />
                </label>
              </div>
              <p className="text-[11px] text-[#6B7280] flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span>
                  يتم ضغط الصورة تلقائياً بجودة عالية لسرعة الرفع والحفظ في بطاقة الصنف.
                </span>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
