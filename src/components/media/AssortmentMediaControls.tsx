import React, { useEffect, useState } from 'react';
import {
  Camera,
  Eye,
  Film,
  Image as ImageIcon,
  ImagePlus,
  Search,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  compressImageToDataUrl,
  readVideoToDataUrl,
  uploadMediaDataUrlToServer,
} from '../../utils/imageHelpers';
import { getAuthBearerHeaders } from '../../services/localAppStorage';
import {
  getSocialPlatformMeta,
  parseSocialVideoUrl,
} from '../../utils/mediaSearchHelpers';
import { CameraCaptureModal } from './CameraCaptureModal';
import { SocialVideoPlayer } from './SocialVideoPlayer';
import { WebMediaSearchModal } from './WebMediaSearchModal';

export type AssortmentMediaSubjectType = 'product' | 'service' | 'category';

interface AssortmentMediaControlsProps {
  subjectType?: AssortmentMediaSubjectType;
  itemTitle: string;
  itemDescription?: string;
  itemCategory?: string;
  itemPrice?: number;
  imageValue: string;
  onImageChange: (val: string) => void;
  videoValue?: string;
  onVideoChange?: (val: string) => void;
  includeVideo?: boolean;
  onErrorToast?: (msg: string) => void;
  compact?: boolean;
  defaultVideoExpanded?: boolean;
}

export const AssortmentMediaControls: React.FC<AssortmentMediaControlsProps> = ({
  subjectType = 'product',
  itemTitle,
  itemCategory = '',
  imageValue,
  onImageChange,
  videoValue = '',
  onVideoChange,
  includeVideo = true,
  onErrorToast,
  compact = false,
  defaultVideoExpanded = false,
}) => {
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [dragOverImage, setDragOverImage] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [webSearchMode, setWebSearchMode] = useState<'image' | 'video' | null>(null);
  const [videoExpanded, setVideoExpanded] = useState(
    Boolean(defaultVideoExpanded || videoValue.trim())
  );
  const [imagePreviewOpen, setImagePreviewOpen] = useState(false);

  useEffect(() => {
    if (defaultVideoExpanded || videoValue.trim()) {
      setVideoExpanded(true);
    }
  }, [defaultVideoExpanded, videoValue]);

  const defaultSearchQuery = (itemTitle || itemCategory || '').trim();

  const reportError = (msg: string) => {
    if (onErrorToast) onErrorToast(msg);
  };

  const processImageFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      reportError('يرجى اختيار ملف صورة صالح (JPG, PNG, WebP).');
      return;
    }
    setUploadingImage(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 960, 0.78);
      const uploaded = await uploadMediaDataUrlToServer(
        dataUrl,
        getAuthBearerHeaders()
      );
      onImageChange(uploaded.url);
    } catch (err) {
      reportError(
        err instanceof Error ? err.message : 'تعذر قراءة الصورة من المعرض.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleGalleryImagePick = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    await processImageFile(file);
  };

  const handleImageDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverImage(false);
    const file = e.dataTransfer.files?.[0];
    await processImageFile(file);
  };

  const handleVideoFilePick = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (!onVideoChange) return;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingVideo(true);
    try {
      const dataUrl = await readVideoToDataUrl(file);
      const uploaded = await uploadMediaDataUrlToServer(
        dataUrl,
        getAuthBearerHeaders()
      );
      onVideoChange(uploaded.url);
      setVideoExpanded(true);
    } catch (err) {
      reportError(
        err instanceof Error ? err.message : 'تعذر قراءة ملف الفيديو المحدد.'
      );
    } finally {
      setUploadingVideo(false);
    }
  };

  const subjectLabel =
    subjectType === 'category'
      ? 'صورة القسم'
      : subjectType === 'service'
        ? 'صورة الخدمة'
        : 'صورة الصنف';

  return (
    <div
      data-testid="assortment-media-controls"
      className="space-y-3.5 pt-3 border-t border-[#E2DFD7] dark:border-slate-700"
    >
      {/* Image: Google Search / Camera / Gallery Upload / Drag & Drop / URL */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOverImage(true);
        }}
        onDragLeave={() => setDragOverImage(false)}
        onDrop={handleImageDrop}
        className={`rounded-xl border transition-colors ${
          dragOverImage
            ? 'border-[#0E7C5B] bg-[#ECFDF5]/60 dark:bg-emerald-950/30 p-3'
            : 'border-transparent'
        } ${compact ? 'space-y-2.5' : 'space-y-2.5'}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#121619] dark:text-slate-100 flex items-center gap-1.5">
            <ImagePlus className="w-4 h-4 text-[#0E7C5B] dark:text-emerald-400" />
            <span>{subjectLabel}</span>
            <span className="text-[11px] font-medium text-[#6B7280] dark:text-slate-400">
              (بحث قوقل · كاميرا · رفع)
            </span>
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="search-product-image-btn"
              onClick={() => setWebSearchMode('image')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#EEF2FF] dark:bg-indigo-950/60 border border-[#C7D2FE] dark:border-indigo-700 text-[#3730A3] dark:text-indigo-200 text-xs font-bold hover:bg-[#E0E7FF] dark:hover:bg-indigo-900/60 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>بحث صور قوقل</span>
            </button>

            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#121619] dark:bg-slate-800 text-white text-xs font-bold hover:bg-[#272D33] dark:hover:bg-slate-700 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#D4A459]" />
              <span>التقاط بالكاميرا</span>
            </button>

            <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-[#0E7C5B] dark:border-emerald-500 text-[#0E7C5B] dark:text-emerald-400 text-xs font-bold hover:bg-[#ECFDF5] dark:hover:bg-emerald-950/40 cursor-pointer">
              <ImageIcon className="w-3.5 h-3.5" />
              <span>{uploadingImage ? 'جاري الضغط...' : 'رفع من المعرض'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleGalleryImagePick}
                className="sr-only"
              />
            </label>

            {imageValue && (
              <button
                type="button"
                onClick={() => onImageChange('')}
                aria-label="مسح الصورة"
                className="inline-flex items-center gap-1 min-h-[40px] px-2.5 py-1.5 rounded-xl border border-red-200 dark:border-red-800 bg-white dark:bg-slate-800 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>مسح</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <input
            type="text"
            value={imageValue}
            onChange={(e) => onImageChange(e.target.value)}
            placeholder={
              dragOverImage
                ? 'أفلت ملف الصورة هنا لرفعه فوراً...'
                : 'الصق رابط الصورة https://... أو اسحب وأفلت صورة هنا'
            }
            aria-label="رابط الصورة"
            className="flex-1 min-h-[44px] px-3.5 text-sm bg-white dark:bg-slate-900 text-[#121619] dark:text-white border border-[#D1CEC5] dark:border-slate-600 rounded-xl placeholder:text-[#9CA3AF] dark:placeholder:text-slate-500"
          />
          {imageValue ? (
            <button
              type="button"
              onClick={() => setImagePreviewOpen(true)}
              aria-label="معاينة الصورة بحجم كامل"
              className="relative w-12 h-11 rounded-xl overflow-hidden border border-[#D1CEC5] dark:border-slate-600 shrink-0 bg-white dark:bg-slate-900 group cursor-pointer"
            >
              <img
                src={imageValue}
                alt="معاينة الصورة"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <span className="absolute inset-0 bg-black/0 group-hover:bg-black/45 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <Eye className="w-4 h-4 text-white" />
              </span>
            </button>
          ) : (
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 min-h-[44px] rounded-xl border border-dashed border-[#D1CEC5] dark:border-slate-600 text-[11px] text-[#6B7280] dark:text-slate-400 shrink-0">
              <Upload className="w-3.5 h-3.5" />
              <span>ضغط تلقائي</span>
            </span>
          )}
        </div>
      </div>

      {/* Video: Social Media Search / Camera Record / Gallery Upload / URL (Collapsible) */}
      {includeVideo && onVideoChange && (
        <div className="pt-2 border-t border-[#E2DFD7] dark:border-slate-700 space-y-3">
          {!videoExpanded && !videoValue ? (
            <button
              type="button"
              onClick={() => setVideoExpanded(true)}
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E2DFD7] dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900/60 hover:bg-[#F1EFE9] dark:hover:bg-slate-800/80 flex items-center justify-between gap-2 text-right transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-xs font-bold text-[#121619] dark:text-slate-100">
                <Video className="w-4 h-4 text-[#0E7C5B] dark:text-emerald-400" />
                <span>فيديو توضيحي أو ترويجي (اختياري)</span>
              </span>
              <span className="text-[11px] font-medium text-[#6B7280] dark:text-slate-400">
                بحث تواصل · تصوير · رفع
              </span>
            </button>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#121619] dark:text-slate-100 flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-[#0E7C5B] dark:text-emerald-400" />
                  <span>فيديو توضيحي</span>
                  <span className="text-[11px] font-medium text-[#6B7280] dark:text-slate-400">
                    (كل منصات التواصل · تصوير · رفع)
                  </span>
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="search-product-video-btn"
                    onClick={() => setWebSearchMode('video')}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FEF2F2] dark:bg-red-950/60 border border-[#FECACA] dark:border-red-800 text-[#B91C1C] dark:text-red-200 text-xs font-bold hover:bg-[#FEE2E2] dark:hover:bg-red-900/50 cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>بحث فيديو تواصل</span>
                  </button>

                  <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#121619] dark:bg-slate-800 text-white text-xs font-bold hover:bg-[#272D33] dark:hover:bg-slate-700 cursor-pointer">
                    <Camera className="w-3.5 h-3.5 text-[#D4A459]" />
                    <span>تصوير فيديو</span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      capture="environment"
                      onChange={handleVideoFilePick}
                      className="sr-only"
                    />
                  </label>

                  <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-[#121619] dark:border-slate-500 text-[#121619] dark:text-slate-100 text-xs font-bold hover:bg-gray-100 dark:hover:bg-slate-700 cursor-pointer">
                    <Film className="w-3.5 h-3.5" />
                    <span>{uploadingVideo ? 'جاري القراءة...' : 'رفع فيديو'}</span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/ogg,video/quicktime"
                      onChange={handleVideoFilePick}
                      className="sr-only"
                    />
                  </label>

                  {videoValue ? (
                    <button
                      type="button"
                      onClick={() => onVideoChange('')}
                      aria-label="مسح الفيديو"
                      className="inline-flex items-center gap-1 min-h-[40px] px-2.5 py-1.5 rounded-xl border border-red-200 dark:border-red-800 bg-white dark:bg-slate-800 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>مسح</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setVideoExpanded(false)}
                      className="inline-flex items-center min-h-[40px] px-2.5 py-1.5 rounded-xl border border-[#D1CEC5] dark:border-slate-600 bg-white dark:bg-slate-800 text-[#4B5563] dark:text-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      إخفاء
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <input
                  type="text"
                  value={videoValue}
                  onChange={(e) => onVideoChange(e.target.value)}
                  placeholder="أو الصق رابط فيديو من YouTube / TikTok / Instagram / Facebook / X / Snapchat / Vimeo..."
                  aria-label="رابط الفيديو التوضيحي"
                  className="w-full min-h-[44px] px-3.5 text-sm bg-white dark:bg-slate-900 text-[#121619] dark:text-white border border-[#D1CEC5] dark:border-slate-600 rounded-xl placeholder:text-[#9CA3AF] dark:placeholder:text-slate-500"
                />
                {videoValue.trim() && (() => {
                  const detected = parseSocialVideoUrl(videoValue);
                  if (!detected) return null;
                  const meta = getSocialPlatformMeta(detected.platform);
                  return (
                    <div className="flex items-center gap-1.5 text-[11px] text-[#4B5563] dark:text-slate-300">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${meta.badgeClass}`}>
                        {meta.shortLabel}
                      </span>
                      <span>
                        {detected.isDirectVideo
                          ? 'ملف فيديو مباشر جاهز للعرض داخل المشغل'
                          : `تم التعرف على رابط ${meta.label} — يُشغّل مباشرة داخل المشغل`}
                      </span>
                    </div>
                  );
                })()}
              </div>

              {videoValue && (
                <div className="rounded-xl overflow-hidden border border-[#E2DFD7] dark:border-slate-700 bg-black h-56 sm:h-64">
                  <SocialVideoPlayer
                    url={videoValue}
                    title={itemTitle || 'معاينة فيديو الصنف'}
                    compact
                  />
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Selected Image Full-Size Preview Modal */}
      {imagePreviewOpen && imageValue && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="معاينة الصورة"
          onClick={() => setImagePreviewOpen(false)}
          className="fixed inset-0 z-[130] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl w-full flex flex-col items-center gap-3"
          >
            <button
              type="button"
              onClick={() => setImagePreviewOpen(false)}
              aria-label="إغلاق المعاينة"
              className="self-end min-w-[40px] min-h-[40px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={imageValue}
              alt={itemTitle || 'معاينة الصورة'}
              referrerPolicy="no-referrer"
              className="max-h-[75dvh] max-w-full object-contain rounded-2xl shadow-2xl"
            />
          </div>
        </div>
      )}

      <CameraCaptureModal
        isOpen={cameraOpen}
        title={
          subjectType === 'category'
            ? 'تصوير صورة للقسم بالكاميرا'
            : subjectType === 'service'
              ? 'تصوير الخدمة بالكاميرا'
              : 'تصوير الصنف بالكاميرا'
        }
        onClose={() => setCameraOpen(false)}
        onCaptured={async (dataUrl) => {
          const uploaded = await uploadMediaDataUrlToServer(
            dataUrl,
            getAuthBearerHeaders()
          );
          onImageChange(uploaded.url);
        }}
      />

      <WebMediaSearchModal
        isOpen={webSearchMode !== null}
        initialMode={webSearchMode || 'image'}
        initialQuery={defaultSearchQuery}
        category={itemCategory}
        onClose={() => setWebSearchMode(null)}
        onSelectImage={(url) => onImageChange(url)}
        onSelectVideo={
          onVideoChange
            ? (url) => {
                onVideoChange(url);
                setVideoExpanded(true);
              }
            : undefined
        }
      />
    </div>
  );
};
