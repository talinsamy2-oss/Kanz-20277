import React, { useState } from 'react';
import {
  Camera,
  Film,
  Image as ImageIcon,
  ImagePlus,
  Search,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import {
  compressImageToDataUrl,
  extractYouTubeEmbedUrl,
  readVideoToDataUrl,
} from '../../utils/imageHelpers';
import type { ProductAiMediaSubjectType } from '../../utils/productAiMedia';
import { CameraCaptureModal } from './CameraCaptureModal';
import { ProductAiMediaStudioModal } from './ProductAiMediaStudioModal';
import { WebMediaSearchModal } from './WebMediaSearchModal';

interface AssortmentMediaControlsProps {
  subjectType?: ProductAiMediaSubjectType;
  itemTitle: string;
  itemDescription?: string;
  itemCategory?: string;
  itemPrice?: number;
  imageValue: string;
  onImageChange: (val: string) => void;
  videoValue?: string;
  onVideoChange?: (val: string) => void;
  includeVideo?: boolean;
  onApplyCopy?: (payload: { description?: string; promoHint?: string }) => void;
  onErrorToast?: (msg: string) => void;
  compact?: boolean;
}

export const AssortmentMediaControls: React.FC<AssortmentMediaControlsProps> = ({
  subjectType = 'product',
  itemTitle,
  itemDescription = '',
  itemCategory = '',
  itemPrice,
  imageValue,
  onImageChange,
  videoValue = '',
  onVideoChange,
  includeVideo = true,
  onApplyCopy,
  onErrorToast,
  compact = false,
}) => {
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [aiStudioMode, setAiStudioMode] = useState<'image' | 'video' | null>(null);
  const [webSearchMode, setWebSearchMode] = useState<'image' | 'video' | null>(null);
  const [videoExpanded, setVideoExpanded] = useState(Boolean(videoValue.trim()));

  const reportError = (msg: string) => {
    if (onErrorToast) onErrorToast(msg);
  };

  const handleGalleryImagePick = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImage(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 960, 0.82);
      onImageChange(dataUrl);
    } catch (err) {
      reportError(
        err instanceof Error ? err.message : 'تعذر قراءة الصورة من المعرض.'
      );
    } finally {
      setUploadingImage(false);
    }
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
      onVideoChange(dataUrl);
      setVideoExpanded(true);
    } catch (err) {
      reportError(
        err instanceof Error ? err.message : 'تعذر قراءة ملف الفيديو المحدد.'
      );
    } finally {
      setUploadingVideo(false);
    }
  };

  return (
    <div className="space-y-4 pt-3 border-t border-[#E2DFD7]">
      {/* Image Studio & Gallery + Camera Block */}
      <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#121619] flex items-center gap-1.5">
            <ImagePlus className="w-4 h-4 text-[#0E7C5B]" />
            <span>
              {subjectType === 'category'
                ? 'صورة القسم (معرض / كاميرا / ذكاء اصطناعي)'
                : 'صورة الصنف (معرض / كاميرا / ذكاء اصطناعي)'}
            </span>
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setWebSearchMode('image')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] text-[#3730A3] text-xs font-bold hover:bg-[#E0E7FF] cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>بحث صورة Google</span>
            </button>

            <button
              type="button"
              onClick={() => setAiStudioMode('image')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#0B6449] cursor-pointer shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>توليد بالذكاء الاصطناعي</span>
            </button>

            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#121619] text-white text-xs font-bold hover:bg-[#272D33] cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#D4A459]" />
              <span>التقاط بالكاميرا</span>
            </button>

            <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#0E7C5B] text-[#0E7C5B] text-xs font-bold hover:bg-[#ECFDF5] cursor-pointer">
              <ImageIcon className="w-3.5 h-3.5" />
              <span>{uploadingImage ? 'جاري الضغط...' : 'من المعرض'}</span>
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
                className="inline-flex items-center gap-1 min-h-[40px] px-2.5 py-1.5 rounded-xl border border-red-200 bg-white text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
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
            placeholder="أو الصق رابط الصورة https://..."
            aria-label="رابط الصورة"
            className="flex-1 min-h-[44px] px-3.5 text-sm bg-white border border-[#D1CEC5] rounded-xl"
          />
          {imageValue && (
            <img
              src={imageValue}
              alt="معاينة الصورة"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover border border-[#D1CEC5] shrink-0 bg-white"
            />
          )}
        </div>
      </div>

      {/* Video Studio & Upload + Camera Block (Progressive Disclosure when empty) */}
      {includeVideo && onVideoChange && (
        <div className="pt-3 border-t border-[#E2DFD7] space-y-3">
          {!videoExpanded && !videoValue ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setVideoExpanded(true)}
                className="inline-flex items-center gap-1.5 min-h-[40px] text-xs font-bold text-[#0E7C5B] hover:underline cursor-pointer"
              >
                <Video className="w-4 h-4" />
                <span>+ إضافة أو توليد فيديو ترويجي للصنف (اختياري)</span>
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setWebSearchMode('video')}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs font-bold hover:bg-[#FEE2E2] cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>بحث فيديو YouTube</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAiStudioMode('video')}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FAF9F6] border border-[#D4A459] text-[#121619] text-xs font-bold hover:bg-[#FEF3C7]/40 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#B4741E]" />
                  <span>فيديو إعلاني بالذكاء</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#121619] flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-[#0E7C5B]" />
                  <span>فيديو ترويجي للصنف (يوتيوب / ذكاء اصطناعي / كاميرا / معرض)</span>
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWebSearchMode('video')}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs font-bold hover:bg-[#FEE2E2] cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>بحث فيديو YouTube</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAiStudioMode('video')}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#0B6449] cursor-pointer shadow-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>فيديو إعلاني بالذكاء</span>
                  </button>

                  <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#121619] text-white text-xs font-bold hover:bg-[#272D33] cursor-pointer">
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

                  <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#121619] text-[#121619] text-xs font-bold hover:bg-gray-100 cursor-pointer">
                    <Film className="w-3.5 h-3.5" />
                    <span>{uploadingVideo ? 'جاري القراءة...' : 'فيديو من المعرض'}</span>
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
                      className="inline-flex items-center gap-1 min-h-[40px] px-2.5 py-1.5 rounded-xl border border-red-200 bg-white text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>مسح</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setVideoExpanded(false)}
                      className="inline-flex items-center min-h-[40px] px-2.5 py-1.5 rounded-xl border border-[#D1CEC5] bg-white text-[#4B5563] text-xs font-semibold cursor-pointer"
                    >
                      إخفاء
                    </button>
                  )}
                </div>
              </div>

              <input
                type="text"
                value={videoValue}
                onChange={(e) => onVideoChange(e.target.value)}
                placeholder="أو الصق رابط فيديو https:// أو يوتيوب..."
                aria-label="رابط الفيديو الترويجي"
                className="w-full min-h-[44px] px-3.5 text-sm bg-white border border-[#D1CEC5] rounded-xl"
              />

              {videoValue && (
                <div className="rounded-xl overflow-hidden border border-[#E2DFD7] bg-black">
                  {extractYouTubeEmbedUrl(videoValue) ? (
                    <iframe
                      src={extractYouTubeEmbedUrl(videoValue) || undefined}
                      title="معاينة فيديو الصنف"
                      className="w-full h-40"
                      allowFullScreen
                    />
                  ) : (
                    <video
                      src={videoValue}
                      controls
                      className="w-full max-h-40 object-contain"
                    />
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      <CameraCaptureModal
        isOpen={cameraOpen}
        title={
          subjectType === 'category'
            ? 'تصوير صورة للقسم بالكاميرا'
            : 'تصوير الصنف بالكاميرا'
        }
        onClose={() => setCameraOpen(false)}
        onCaptured={(dataUrl) => onImageChange(dataUrl)}
      />

      <ProductAiMediaStudioModal
        isOpen={aiStudioMode !== null}
        initialMode={aiStudioMode || 'image'}
        subjectType={subjectType}
        itemTitle={itemTitle}
        itemDescription={itemDescription}
        itemCategory={itemCategory}
        itemPrice={itemPrice}
        currentImageUrl={imageValue}
        currentVideoUrl={videoValue}
        onClose={() => setAiStudioMode(null)}
        onApplyImage={(url) => onImageChange(url)}
        onApplyVideo={onVideoChange ? (url) => onVideoChange(url) : undefined}
        onApplyCopy={onApplyCopy}
      />

      <WebMediaSearchModal
        isOpen={webSearchMode !== null}
        initialMode={webSearchMode || 'image'}
        initialQuery={itemTitle}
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
