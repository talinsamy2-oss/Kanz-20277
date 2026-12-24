import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getAuthBearerHeaders } from '../../services/localAppStorage';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileArchive,
  Film,
  Image as ImageIcon,
  MessageCircle,
  Package,
  RefreshCw,
  Search,
  Send,
  Share2,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type {
  BusinessOffer,
  PlatformCategory,
  ProductItem,
  StoreVendor,
} from '../../types/platform';
import { getMainCategories, getSubCategories } from '../../utils/categoryEngine';
import { formatYER } from '../../utils/commissionEngine';
import {
  compressImageToDataUrl,
  parseSocialVideoUrl,
  readVideoToDataUrl,
} from '../../utils/imageHelpers';
import {
  buildWhatsAppGroupExportText,
  buildWhatsAppGroupShareUrl,
  isImageMediaFile,
  isVideoMediaFile,
  matchWhatsAppMediaFiles,
  parseWhatsAppGroupMessages,
  sanitizeWhatsAppGroupUrl,
  type WhatsAppExportEntry,
  type WhatsAppParsedGroupItem,
} from '../../utils/whatsappCatalogImport';
import { extractWhatsAppZipArchive } from '../../utils/zipExtract';

export interface WhatsAppGroupSyncModalProps {
  open: boolean;
  initialTab?: 'import' | 'export';
  onClose: () => void;
  store: StoreVendor;
  products: ProductItem[];
  offers?: BusinessOffer[];
  categories: PlatformCategory[];
  onImported?: (result: { createdCount: number; offersCount: number }) => Promise<void> | void;
  onStoreUpdated?: () => Promise<void> | void;
}

interface EditableImportItem extends WhatsAppParsedGroupItem {
  selected: boolean;
  priceInput: string;
  offerPriceInput: string;
  stockQtyInput: string;
  categoryId: string;
  subCategoryId: string;
  imageDataUrl: string;
  videoUrlInput: string;
  mediaUploading?: boolean;
}

const SAMPLE_WHATSAPP_GROUP_MESSAGE = `[08/12/2026, 21:30] ~ متجرنا التجاري: عرض نهاية الأسبوع 🔥
بن خولاني محمص درجة أولى
قبل: 14,000 ريال
الآن: 11,500 ريال للكيلو
باركود: 6281009988771
محمص يومياً بنكهة يمنية أصيلة والتوصيل سريع
---
إعلان خاص ✨
عسل سدر دوعني ملكي صافي
السعر 22,000 ريال للعبوة
إنتاج موسمي مضمون 100%`;

function getAuthHeaders(): HeadersInit {
  return getAuthBearerHeaders({ 'Content-Type': 'application/json' });
}

async function uploadMediaDataUrl(dataUrl: string): Promise<string> {
  try {
    const res = await fetch('/api/media/upload', {
      method: 'POST',
      credentials: 'include',
      headers: getAuthHeaders(),
      body: JSON.stringify({ dataUrl }),
    });
    if (!res.ok) return dataUrl;
    const data = (await res.json()) as { url?: string };
    return data.url || dataUrl;
  } catch {
    return dataUrl;
  }
}

async function mediaUrlToShareFile(
  mediaUrl: string,
  baseFilename: string,
  kind: 'image' | 'video'
): Promise<File | null> {
  try {
    const res = await fetch(mediaUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    const mime =
      blob.type ||
      (kind === 'video' ? 'video/mp4' : 'image/jpeg');
    const ext =
      mime.includes('png')
        ? 'png'
        : mime.includes('webp')
          ? 'webp'
          : mime.includes('webm')
            ? 'webm'
            : kind === 'video'
              ? 'mp4'
              : 'jpg';
    const cleanBase = baseFilename.replace(/[^\w\u0600-\u06ff-]+/g, '-').slice(0, 40) || 'item';
    return new File([blob], `${cleanBase}.${ext}`, { type: mime });
  } catch {
    return null;
  }
}

export const WhatsAppGroupSyncModal: React.FC<WhatsAppGroupSyncModalProps> = ({
  open,
  initialTab = 'import',
  onClose,
  store,
  products,
  offers = [],
  categories,
  onImported,
  onStoreUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<'import' | 'export'>(initialTab);
  const [groupName, setGroupName] = useState(
    store.businessSettings?.whatsappGroupName || ''
  );
  const [groupInviteUrl, setGroupInviteUrl] = useState(
    store.businessSettings?.whatsappGroupInviteUrl || ''
  );
  const [savingGroupInfo, setSavingGroupInfo] = useState(false);

  // Import state
  const [rawTranscript, setRawTranscript] = useState('');
  const [importItems, setImportItems] = useState<EditableImportItem[]>([]);
  const [pendingMediaFiles, setPendingMediaFiles] = useState<File[]>([]);
  const [publishOffersNow, setPublishOffersNow] = useState(true);
  const [readingFiles, setReadingFiles] = useState(false);
  const [importingBusy, setImportingBusy] = useState(false);

  // Export state
  const [exportSearch, setExportSearch] = useState('');
  const [exportFilter, setExportFilter] = useState<'all' | 'offers' | 'video' | 'image'>('all');
  const [selectedExportKeys, setSelectedExportKeys] = useState<string[]>([]);
  const [customHeader, setCustomHeader] = useState('');
  const [includeMediaLinks, setIncludeMediaLinks] = useState(true);
  const [customExportMessage, setCustomExportMessage] = useState('');
  const [messageManuallyEdited, setMessageManuallyEdited] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [brokenImgUrls, setBrokenImgUrls] = useState<Record<string, boolean>>({});

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const batchFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setGroupName(store.businessSettings?.whatsappGroupName || '');
      setGroupInviteUrl(store.businessSettings?.whatsappGroupInviteUrl || '');
      setFeedback(null);
    }
  }, [open, initialTab, store.id]);

  const storeProducts = useMemo(
    () => products.filter((p) => p.storeId === store.id),
    [products, store.id]
  );

  const storeActiveOffers = useMemo(
    () =>
      offers.filter(
        (o) =>
          o.storeId === store.id &&
          (o.status === 'active' || o.publishedToStorefront)
      ),
    [offers, store.id]
  );

  const mainCategories = useMemo(
    () =>
      getMainCategories(categories, {
        activeOnly: true,
        vendorType: store.vendorType,
      }),
    [categories, store.vendorType]
  );

  // Exportable catalog entries (offers first + products)
  const exportCatalog = useMemo(() => {
    const entries: Array<{ key: string; entry: WhatsAppExportEntry }> = [];
    for (const offer of storeActiveOffers) {
      const prod = storeProducts.find((p) => p.id === offer.productId);
      if (prod) {
        entries.push({
          key: `offer:${offer.id}`,
          entry: { kind: 'offer', product: prod, offer },
        });
      }
    }
    for (const prod of storeProducts) {
      entries.push({
        key: `product:${prod.id}`,
        entry: { kind: 'product', product: prod },
      });
    }
    return entries;
  }, [storeActiveOffers, storeProducts]);

  // Default select up to 3 distinct products/offers when opening Export tab
  useEffect(() => {
    if (!open) return;
    if (selectedExportKeys.length === 0 && exportCatalog.length > 0) {
      const seenProductIds = new Set<string>();
      const initialKeys: string[] = [];
      for (const item of exportCatalog) {
        if (seenProductIds.has(item.entry.product.id)) continue;
        seenProductIds.add(item.entry.product.id);
        initialKeys.push(item.key);
        if (initialKeys.length >= 3) break;
      }
      setSelectedExportKeys(initialKeys);
    }
  }, [open, exportCatalog]);

  const filteredExportCatalog = useMemo(() => {
    const q = exportSearch.trim().toLowerCase();
    return exportCatalog.filter(({ entry }) => {
      if (exportFilter === 'offers' && entry.kind !== 'offer') return false;
      if (exportFilter === 'video' && !entry.product.videoUrl) return false;
      if (exportFilter === 'image' && !entry.product.image) return false;
      if (!q) return true;
      return (
        entry.product.title.toLowerCase().includes(q) ||
        (entry.offer?.title || '').toLowerCase().includes(q) ||
        entry.product.category.toLowerCase().includes(q)
      );
    });
  }, [exportCatalog, exportSearch, exportFilter]);

  const selectedEntries = useMemo(() => {
    const keySet = new Set(selectedExportKeys);
    return exportCatalog.filter((x) => keySet.has(x.key)).map((x) => x.entry);
  }, [exportCatalog, selectedExportKeys]);

  const originUrl =
    typeof window !== 'undefined' ? window.location.origin : '';

  const generatedExportMessage = useMemo(() => {
    if (selectedEntries.length === 0) return '';
    return buildWhatsAppGroupExportText({
      store,
      entries: selectedEntries,
      originUrl,
      customHeader,
      groupName,
      includeMediaLinks,
    });
  }, [store, selectedEntries, originUrl, customHeader, groupName, includeMediaLinks]);

  useEffect(() => {
    if (!messageManuallyEdited) {
      setCustomExportMessage(generatedExportMessage);
    }
  }, [generatedExportMessage, messageManuallyEdited]);

  const selectedMediaSummary = useMemo(() => {
    const seen = new Set<string>();
    const images: Array<{ url: string; title: string }> = [];
    const videos: Array<{ url: string; title: string }> = [];
    for (const { product } of selectedEntries) {
      if (product.image && !seen.has(`img:${product.image}`)) {
        seen.add(`img:${product.image}`);
        images.push({ url: product.image, title: product.title });
      }
      if (product.videoUrl && !seen.has(`vid:${product.videoUrl}`)) {
        seen.add(`vid:${product.videoUrl}`);
        videos.push({ url: product.videoUrl, title: product.title });
      }
    }
    return { images, videos };
  }, [selectedEntries]);

  if (!open || typeof document === 'undefined') return null;

  const hydrateParsedItemsWithFiles = async (
    textInput: string,
    candidateFiles: File[]
  ) => {
    const parsed = parseWhatsAppGroupMessages(textInput);
    const { matchedByIndex, unmatchedFiles } = matchWhatsAppMediaFiles(
      parsed,
      candidateFiles
    );
    setPendingMediaFiles(unmatchedFiles);

    const editable: EditableImportItem[] = await Promise.all(
      parsed.map(async (item, idx) => {
        const matched = matchedByIndex[idx];
        let imageDataUrl = item.imageUrls[0] || '';
        let videoUrlInput = item.videoUrls[0] || '';

        if (matched?.imageFile) {
          try {
            const compressed = await compressImageToDataUrl(matched.imageFile);
            imageDataUrl = await uploadMediaDataUrl(compressed);
          } catch {
            // ignore broken file
          }
        }
        if (matched?.videoFile) {
          try {
            const dataUrl = await readVideoToDataUrl(matched.videoFile);
            videoUrlInput = await uploadMediaDataUrl(dataUrl);
          } catch {
            // ignore oversized video
          }
        }

        return {
          ...item,
          selected: true,
          priceInput: item.price > 0 ? String(item.price) : '',
          offerPriceInput: item.offerPrice ? String(item.offerPrice) : '',
          stockQtyInput: '25',
          categoryId: store.categoryId || mainCategories[0]?.id || '',
          subCategoryId: store.subCategoryId || '',
          imageDataUrl,
          videoUrlInput,
        };
      })
    );

    if (editable.length === 0 && candidateFiles.length > 0) {
      // Create direct draft items from standalone dropped photos/videos
      const mediaDrafts: EditableImportItem[] = [];
      for (let i = 0; i < candidateFiles.length; i += 1) {
        const f = candidateFiles[i];
        let img = '';
        let vid = '';
        if (isImageMediaFile(f)) {
          try {
            img = await uploadMediaDataUrl(await compressImageToDataUrl(f));
          } catch {
            // ignore
          }
        } else if (isVideoMediaFile(f)) {
          try {
            vid = await uploadMediaDataUrl(await readVideoToDataUrl(f));
          } catch {
            // ignore
          }
        }
        if (img || vid) {
          mediaDrafts.push({
            id: `wa-media-${Date.now()}-${i}`,
            title: f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
            description: `منتج مستورد من ملف وسائط المجموعة (${f.name})`,
            price: 0,
            unitLabel: 'قطعة',
            itemMode: 'product',
            attachedFilenames: [f.name],
            imageUrls: img ? [img] : [],
            videoUrls: vid ? [vid] : [],
            rawBlock: '',
            selected: true,
            priceInput: '',
            offerPriceInput: '',
            stockQtyInput: '25',
            categoryId: store.categoryId || mainCategories[0]?.id || '',
            subCategoryId: store.subCategoryId || '',
            imageDataUrl: img,
            videoUrlInput: vid,
          });
        }
      }
      setImportItems(mediaDrafts);
      setPendingMediaFiles([]);
      setFeedback({
        type: 'info',
        text: `تم إنشاء ${mediaDrafts.length} مسودة من الصور والفيديوهات المرفوعة — أدخل الاسم والسعر لكل صنف.`,
      });
      return;
    }

    setImportItems(editable);
    setFeedback(
      editable.length > 0
        ? {
            type: 'success',
            text: `تم تحليل ${editable.length} منتج/إعلان من رسائل المجموعة وربط الصور والفيديوهات المرفقة.`,
          }
        : {
            type: 'error',
            text: 'لم يتم العثور على منتجات بأسعار واضحة في النص المدخل. يمكنك لصق نص يحتوي على اسم المنتج والسعر.',
          }
    );
  };

  const handleBatchFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setReadingFiles(true);
    setFeedback(null);
    try {
      let combinedText = rawTranscript.trim();
      const collectedMedia: File[] = [...pendingMediaFiles];

      for (const file of Array.from(fileList)) {
        const lowerName = file.name.toLowerCase();
        if (lowerName.endsWith('.zip')) {
          const buf = await file.arrayBuffer();
          const entries = await extractWhatsAppZipArchive(buf);
          for (const entry of entries) {
            if (entry.isTextChat) {
              const txt = new TextDecoder('utf-8').decode(entry.bytes);
              combinedText = combinedText ? `${combinedText}\n${txt}` : txt;
            } else if (entry.isImage || entry.isVideo) {
              const copied = new Uint8Array(entry.bytes.byteLength);
              copied.set(entry.bytes);
              collectedMedia.push(
                new File([copied], entry.basename, { type: entry.mimeType })
              );
            }
          }
        } else if (lowerName.endsWith('.txt') || file.type === 'text/plain') {
          const txt = await file.text();
          combinedText = combinedText ? `${combinedText}\n${txt}` : txt;
        } else if (isImageMediaFile(file) || isVideoMediaFile(file)) {
          collectedMedia.push(file);
        }
      }

      setRawTranscript(combinedText);
      await hydrateParsedItemsWithFiles(combinedText, collectedMedia);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر قراءة ملفات الواتساب المرفوعة.',
      });
    } finally {
      setReadingFiles(false);
      if (batchFileInputRef.current) batchFileInputRef.current.value = '';
    }
  };

  const handleAnalyzeTranscript = async () => {
    if (!rawTranscript.trim() && pendingMediaFiles.length === 0) {
      setFeedback({
        type: 'error',
        text: 'ألصق رسائل مجموعة الواتساب أو ارفع ملف التصدير (.txt أو .zip) أولاً.',
      });
      return;
    }
    setReadingFiles(true);
    setFeedback(null);
    try {
      await hydrateParsedItemsWithFiles(rawTranscript, pendingMediaFiles);
    } finally {
      setReadingFiles(false);
    }
  };

  const handleItemMediaUpload = async (
    itemId: string,
    file: File | undefined,
    kind: 'image' | 'video'
  ) => {
    if (!file) return;
    setImportItems((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, mediaUploading: true } : it))
    );
    try {
      const dataUrl =
        kind === 'image'
          ? await compressImageToDataUrl(file)
          : await readVideoToDataUrl(file);
      const hostedUrl = await uploadMediaDataUrl(dataUrl);
      setImportItems((prev) =>
        prev.map((it) =>
          it.id === itemId
            ? {
                ...it,
                imageDataUrl: kind === 'image' ? hostedUrl : it.imageDataUrl,
                videoUrlInput: kind === 'video' ? hostedUrl : it.videoUrlInput,
                mediaUploading: false,
              }
            : it
        )
      );
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر تحميل ملف الوسائط.',
      });
      setImportItems((prev) =>
        prev.map((it) => (it.id === itemId ? { ...it, mediaUploading: false } : it))
      );
    }
  };

  const handleSaveGroupProfile = async () => {
    const cleanInvite = groupInviteUrl.trim();
    if (cleanInvite && !sanitizeWhatsAppGroupUrl(cleanInvite)) {
      setFeedback({
        type: 'error',
        text: 'رابط مجموعة الواتساب يجب أن يبدأ بـ https://chat.whatsapp.com/ أو https://wa.me/.',
      });
      return;
    }
    setSavingGroupInfo(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/stores/${encodeURIComponent(store.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          businessSettings: {
            whatsappGroupName: groupName.trim(),
            whatsappGroupInviteUrl: cleanInvite,
          },
        }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(d.error || 'تعذر حفظ إعدادات المجموعة.');
      }
      setFeedback({
        type: 'success',
        text: 'تم حفظ بيانات مجموعة الواتساب للمتجر بنجاح.',
      });
      await onStoreUpdated?.();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر حفظ إعدادات المجموعة.',
      });
    } finally {
      setSavingGroupInfo(false);
    }
  };

  const handleCommitImport = async () => {
    const chosen = importItems.filter((it) => it.selected);
    if (chosen.length === 0) {
      setFeedback({ type: 'error', text: 'اختر منتجاً أو إعلاناً واحداً على الأقل للاستيراد.' });
      return;
    }

    for (const item of chosen) {
      const numericPrice = Math.round(Number(item.priceInput) || 0);
      if (!item.title.trim() || numericPrice <= 0) {
        setFeedback({
          type: 'error',
          text: `يرجى إكمال الاسم والسعر الصحيح للصنف: ${item.title || 'بدون اسم'}`,
        });
        return;
      }
      if (item.itemMode === 'product_and_offer') {
        const numericOffer = Math.round(Number(item.offerPriceInput) || 0);
        if (numericOffer <= 0 || numericOffer >= numericPrice) {
          setFeedback({
            type: 'error',
            text: `سعر العرض للصنف "${item.title}" يجب أن يكون أقل من السعر الأصلي (${numericPrice}).`,
          });
          return;
        }
      }
    }

    setImportingBusy(true);
    setFeedback(null);
    try {
      const payloadItems = chosen.map((it) => {
        const price = Math.round(Number(it.priceInput) || 0);
        const offerPrice = Math.round(Number(it.offerPriceInput) || 0);
        const stockQty = Math.max(1, Math.round(Number(it.stockQtyInput) || 25));
        const createOffer =
          it.itemMode === 'product_and_offer' &&
          offerPrice > 0 &&
          offerPrice < price;

        return {
          title: it.title.trim(),
          description: it.description.trim() || it.title.trim(),
          price,
          offerPrice: createOffer ? offerPrice : undefined,
          unitLabel: it.unitLabel.trim() || 'قطعة',
          barcode: it.barcode?.trim() || undefined,
          categoryId: it.categoryId || undefined,
          subCategoryId: it.subCategoryId || undefined,
          image: it.imageDataUrl.trim() || undefined,
          videoUrl: it.videoUrlInput.trim() || undefined,
          stockQty,
          createOffer,
          offerTitle: it.adHeadline || `عرض ${it.title.trim()}`,
          offerMaxQuantity: Math.min(stockQty, 20),
          offerHours: 168,
          publishOfferNow: publishOffersNow,
        };
      });

      const res = await fetch(
        `/api/stores/${encodeURIComponent(store.id)}/whatsapp-import`,
        {
          method: 'POST',
          credentials: 'include',
          headers: getAuthHeaders(),
          body: JSON.stringify({
            items: payloadItems,
            whatsappGroupName: groupName.trim() || undefined,
            whatsappGroupInviteUrl: groupInviteUrl.trim() || undefined,
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        createdProducts?: ProductItem[];
        createdOffers?: BusinessOffer[];
      };
      if (!res.ok) {
        throw new Error(data.error || 'تعذر استيراد الأصناف إلى المتجر.');
      }

      const createdCount = data.createdProducts?.length || payloadItems.length;
      const offersCount = data.createdOffers?.length || 0;
      setFeedback({
        type: 'success',
        text: `تم استيراد ${createdCount} منتج${offersCount > 0 ? ` و${offersCount} إعلان عرض ترويجي` : ''} مع الصور والفيديوهات إلى متجر ${store.name} بنجاح.`,
      });
      setImportItems((prev) => prev.filter((it) => !it.selected));
      setSelectedExportKeys([]);
      setMessageManuallyEdited(false);
      await onImported?.({ createdCount, offersCount });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر إتمام الاستيراد.',
      });
    } finally {
      setImportingBusy(false);
    }
  };

  const handleCopyExportMessage = async (silent = false) => {
    const text = customExportMessage.trim() || generatedExportMessage;
    if (!text) return false;
    try {
      await navigator.clipboard.writeText(text);
      if (!silent) {
        setFeedback({
          type: 'success',
          text: 'تم نسخ رسالة التصدير الإعلانية مع الروابط إلى الحافظة.',
        });
      }
      return true;
    } catch {
      return false;
    }
  };

  const handleNativeShareWithMedia = async () => {
    if (selectedEntries.length === 0) {
      setFeedback({ type: 'error', text: 'اختر منتجاً أو عرضاً واحداً على الأقل للتصدير.' });
      return;
    }
    setExportBusy(true);
    setFeedback(null);
    try {
      const files: File[] = [];
      for (const img of selectedMediaSummary.images.slice(0, 6)) {
        const f = await mediaUrlToShareFile(img.url, `img-${img.title}`, 'image');
        if (f) files.push(f);
      }
      for (const vid of selectedMediaSummary.videos.slice(0, 3)) {
        const parsedVid = parseSocialVideoUrl(vid.url);
        if (parsedVid && !parsedVid.isDirectVideo) continue;
        const f = await mediaUrlToShareFile(vid.url, `vid-${vid.title}`, 'video');
        if (f) files.push(f);
      }

      const text = customExportMessage.trim() || generatedExportMessage;
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };

      if (typeof nav.share === 'function') {
        if (files.length > 0 && nav.canShare?.({ files })) {
          await nav.share({
            files,
            title: `عروض ومنتجات ${store.name}`,
            text,
          });
          setFeedback({
            type: 'success',
            text: `تمت مشاركة ${files.length} ملف صور وفيديو مع النص إلى الواتساب/التطبيقات.`,
          });
          return;
        }
        await nav.share({
          title: `عروض ومنتجات ${store.name}`,
          text,
        });
        setFeedback({
          type: 'info',
          text: 'تم فتح نافذة المشاركة بالنص والروابط. لإرفاق الصور والفيديوهات يدوياً على الكمبيوتر اضغط "تنزيل الصور والفيديوهات".',
        });
        return;
      }

      await handleCopyExportMessage(true);
      setFeedback({
        type: 'info',
        text: 'تم نسخ نص الإعلان والروابط؛ استخدم زر "تنزيل الصور والفيديوهات" لإفلاتها مباشرة في مجموعة واتساب ويب.',
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setFeedback({
        type: 'error',
        text: 'تعذر فتح المشاركة التلقائية في هذا المتصفح؛ يمكنك استخدام زر "فتح الواتساب" أو "تنزيل الصور والفيديوهات".',
      });
    } finally {
      setExportBusy(false);
    }
  };

  const handleDownloadMediaBundle = async () => {
    if (selectedEntries.length === 0) {
      setFeedback({ type: 'error', text: 'اختر منتجاً أو عرضاً واحداً على الأقل.' });
      return;
    }
    setExportBusy(true);
    setFeedback(null);
    try {
      await handleCopyExportMessage(true);
      let downloaded = 0;

      const triggerDownload = (url: string, filename: string) => {
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
      };

      for (let i = 0; i < selectedMediaSummary.images.length; i += 1) {
        const img = selectedMediaSummary.images[i];
        const file = await mediaUrlToShareFile(img.url, `img-${i + 1}-${img.title}`, 'image');
        if (file) {
          const objUrl = URL.createObjectURL(file);
          triggerDownload(objUrl, file.name);
          window.setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
          downloaded += 1;
        }
      }
      for (let i = 0; i < selectedMediaSummary.videos.length; i += 1) {
        const vid = selectedMediaSummary.videos[i];
        const parsedVid = parseSocialVideoUrl(vid.url);
        if (parsedVid && !parsedVid.isDirectVideo) continue;
        const file = await mediaUrlToShareFile(vid.url, `vid-${i + 1}-${vid.title}`, 'video');
        if (file) {
          const objUrl = URL.createObjectURL(file);
          triggerDownload(objUrl, file.name);
          window.setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
          downloaded += 1;
        }
      }

      setFeedback({
        type: 'success',
        text:
          downloaded > 0
            ? `تم نسخ نص الإعلان وتنزيل ${downloaded} ملف صورة/فيديو لإرسالها مباشرة لمجموعة الواتساب.`
            : 'تم نسخ نص الإعلان والروابط إلى الحافظة.',
      });
    } finally {
      setExportBusy(false);
    }
  };

  const waShareLink = buildWhatsAppGroupShareUrl(
    customExportMessage.trim() || generatedExportMessage
  );
  const validInviteUrl = sanitizeWhatsAppGroupUrl(groupInviteUrl);
  const selectedImportCount = importItems.filter((it) => it.selected).length;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="مزامنة متجر ومجموعة واتساب"
      dir="rtl"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white border border-[#E2DFD7] rounded-t-2xl sm:rounded-2xl w-full max-w-5xl max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-[#E2DFD7] bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#0E7C5B]/10 border border-[#0E7C5B]/25 flex items-center justify-center text-[#0E7C5B] shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#121619]">
                مزامنة مجموعة واتساب المتجر (صور وفيديوهات)
              </h2>
              <p className="text-xs text-[#4B5563]">
                {store.name} · استيراد المنتجات والإعلانات من المجموعة أو تصدير تشكيلة المتجر إليها
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة مجموعة واتساب"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-[#E2DFD7] bg-white text-[#4B5563] hover:text-[#121619] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs (kept compact and responsive on mobile) */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-[#E2DFD7] bg-white shrink-0">
          <div className="grid grid-cols-2 sm:inline-flex p-1 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl gap-1 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveTab('import')}
              className={`min-h-[38px] px-2.5 sm:px-4 py-1.5 text-[11px] sm:text-sm font-bold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'import'
                  ? 'bg-[#0E7C5B] text-white shadow-xs'
                  : 'text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              <Upload className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="truncate">استيراد من مجموعة واتساب</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('export')}
              className={`min-h-[38px] px-2.5 sm:px-4 py-1.5 text-[11px] sm:text-sm font-bold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'export'
                  ? 'bg-[#121619] text-white shadow-xs'
                  : 'text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="truncate">تصدير لمجموعة واتساب</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 overscroll-contain bg-[#FAF9F6]">
          {/* WhatsApp Group Link Settings Bar */}
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-2">
            <span className="text-xs font-bold text-[#121619] shrink-0">
              ربط مجموعة الواتساب:
            </span>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="اسم مجموعة الواتساب (اختياري)"
              aria-label="اسم مجموعة الواتساب"
              className="min-h-[38px] px-3 py-1.5 text-xs border border-[#D1CEC5] rounded-xl bg-[#FAF9F6] flex-1 min-w-0"
            />
            <input
              type="url"
              value={groupInviteUrl}
              onChange={(e) => setGroupInviteUrl(e.target.value)}
              placeholder="https://chat.whatsapp.com/..."
              aria-label="رابط دعوة مجموعة الواتساب"
              dir="ltr"
              className="min-h-[38px] px-3 py-1.5 text-xs border border-[#D1CEC5] rounded-xl bg-[#FAF9F6] flex-1 min-w-0"
            />
            <button
              type="button"
              disabled={savingGroupInfo}
              onClick={handleSaveGroupProfile}
              className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold border border-[#0E7C5B]/40 text-[#0E7C5B] bg-[#ECFDF5] rounded-xl hover:bg-[#D1FAE5] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {savingGroupInfo ? 'جاري الحفظ...' : 'حفظ المجموعة'}
            </button>
          </div>
          {feedback && (
            <div
              role="status"
              className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex items-start justify-between gap-2 ${
                feedback.type === 'success'
                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                  : feedback.type === 'error'
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-white border-[#D1CEC5] text-[#121619]'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="إخفاء التنبيه"
                className="text-current opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab === 'import' ? (
            <div className="space-y-5">
              {/* Step 1: Upload chat export / ZIP / media OR paste messages */}
              <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#121619]">
                      1. جلب منشورات وإعلانات مجموعة الواتساب
                    </h3>
                    <p className="text-xs text-[#4B5563]">
                      ارفع ملف تصدير المحادثة مع الوسائط (.zip أو .txt + الصور والفيديوهات) أو ألصق منشورات المجموعة مباشرة.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRawTranscript(SAMPLE_WHATSAPP_GROUP_MESSAGE);
                        void hydrateParsedItemsWithFiles(
                          SAMPLE_WHATSAPP_GROUP_MESSAGE,
                          pendingMediaFiles
                        );
                      }}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold border border-[#D1CEC5] bg-[#FAF9F6] text-[#121619] rounded-xl hover:border-[#0E7C5B] whitespace-nowrap cursor-pointer flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#0E7C5B]" />
                      <span>تعبئة نموذج رسالة</span>
                    </button>
                    <input
                      ref={batchFileInputRef}
                      type="file"
                      multiple
                      accept=".zip,.txt,text/plain,image/*,video/mp4,video/webm,video/ogg,video/quicktime"
                      className="hidden"
                      onChange={(e) => void handleBatchFilesSelected(e.target.files)}
                    />
                    <button
                      type="button"
                      disabled={readingFiles}
                      onClick={() => batchFileInputRef.current?.click()}
                      className="min-h-[38px] px-3.5 py-1.5 text-xs font-bold bg-[#0E7C5B] text-white rounded-xl hover:bg-[#0B6449] whitespace-nowrap cursor-pointer flex items-center gap-1.5"
                    >
                      <FileArchive className="w-4 h-4" />
                      <span>
                        {readingFiles
                          ? 'جاري قراءة الملفات...'
                          : 'رفع ملف واتساب (ZIP / TXT + صور وفيديو)'}
                      </span>
                    </button>
                  </div>
                </div>

                <textarea
                  rows={5}
                  value={rawTranscript}
                  onChange={(e) => setRawTranscript(e.target.value)}
                  placeholder="ألصق هنا رسائل أو عروض مجموعة الواتساب (افصل بين كل منتج وآخر بسطر --- أو الصق سجل الدردشة المصدر مباشرة)..."
                  aria-label="نص رسائل مجموعة الواتساب"
                  className="w-full p-3 text-xs sm:text-sm border border-[#D1CEC5] rounded-xl bg-[#FAF9F6] focus:outline-none focus:border-[#0E7C5B]"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-[#4B5563]">
                    {pendingMediaFiles.length > 0
                      ? `ملفات وسائط غير مربوطة تلقائياً: ${pendingMediaFiles.map((f) => f.name).join(' · ')}`
                      : 'يدعم استخراج الصور والفيديوهات وروابط يوتيوب وعروض الخصم تلقائياً.'}
                  </div>
                  <button
                    type="button"
                    disabled={readingFiles}
                    onClick={() => void handleAnalyzeTranscript()}
                    className="min-h-[42px] px-5 py-2 bg-[#121619] text-white text-xs sm:text-sm font-bold rounded-xl hover:bg-black/90 whitespace-nowrap cursor-pointer flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>تحليل واستخراج المنتجات والإعلانات</span>
                  </button>
                </div>
              </div>

              {/* Step 2: Preview & Edit Parsed Items */}
              {importItems.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-[#121619]">
                      2. مراجعة الأصناف والإعلانات قبل النشر ({selectedImportCount} / {importItems.length} محدد)
                    </h3>
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#121619] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={publishOffersNow}
                        onChange={(e) => setPublishOffersNow(e.target.checked)}
                        className="w-4 h-4 accent-[#0E7C5B]"
                      />
                      <span>نشر الإعلانات الترويجية في المتجر العام فوراً</span>
                    </label>
                  </div>

                  <div className="space-y-3">
                    {importItems.map((item, idx) => {
                      const subCats = getSubCategories(categories, item.categoryId, {
                        activeOnly: true,
                      });
                      const parsedSocialVid = parseSocialVideoUrl(item.videoUrlInput);
                      return (
                        <div
                          key={item.id}
                          className={`bg-white border rounded-2xl p-4 space-y-3 transition-colors ${
                            item.selected
                              ? 'border-[#0E7C5B]'
                              : 'border-[#E2DFD7] opacity-75'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E2DFD7]">
                            <label className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#121619] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={item.selected}
                                onChange={(e) =>
                                  setImportItems((prev) =>
                                    prev.map((it) =>
                                      it.id === item.id
                                        ? { ...it, selected: e.target.checked }
                                        : it
                                    )
                                  )
                                }
                                className="w-4 h-4 accent-[#0E7C5B]"
                              />
                              <span>صنف #{idx + 1}</span>
                              {item.senderName && (
                                <span className="text-xs font-normal text-[#6B7280]">
                                  · {item.senderName}
                                </span>
                              )}
                            </label>

                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={item.itemMode}
                                onChange={(e) =>
                                  setImportItems((prev) =>
                                    prev.map((it) =>
                                      it.id === item.id
                                        ? {
                                            ...it,
                                            itemMode: e.target.value as
                                              | 'product'
                                              | 'product_and_offer',
                                          }
                                        : it
                                    )
                                  )
                                }
                                aria-label="نوع الاستيراد"
                                className="min-h-[36px] px-2.5 py-1 text-xs font-semibold border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                              >
                                <option value="product">منتج عادي في المتجر</option>
                                <option value="product_and_offer">
                                  منتج + إعلان عرض خصم
                                </option>
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  setImportItems((prev) =>
                                    prev.filter((it) => it.id !== item.id)
                                  )
                                }
                                aria-label={`حذف ${item.title}`}
                                className="min-h-[36px] px-2.5 text-red-600 hover:bg-red-50 rounded-xl cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                            {/* Editable Details */}
                            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div className="sm:col-span-2">
                                <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                                  اسم المنتج *
                                </label>
                                <input
                                  type="text"
                                  value={item.title}
                                  onChange={(e) =>
                                    setImportItems((prev) =>
                                      prev.map((it) =>
                                        it.id === item.id
                                          ? { ...it, title: e.target.value }
                                          : it
                                      )
                                    )
                                  }
                                  className="w-full min-h-[40px] px-3 text-xs sm:text-sm font-semibold border border-[#D1CEC5] rounded-xl"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                                  السعر الأصلي (ر.ي) *
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  value={item.priceInput}
                                  onChange={(e) =>
                                    setImportItems((prev) =>
                                      prev.map((it) =>
                                        it.id === item.id
                                          ? { ...it, priceInput: e.target.value }
                                          : it
                                      )
                                    )
                                  }
                                  className="w-full min-h-[40px] px-3 text-xs sm:text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                                />
                              </div>

                              {item.itemMode === 'product_and_offer' && (
                                <div>
                                  <label className="block text-[11px] font-semibold text-[#0E7C5B] mb-1">
                                    سعر العرض الترويجي (ر.ي) *
                                  </label>
                                  <input
                                    type="number"
                                    min={1}
                                    value={item.offerPriceInput}
                                    onChange={(e) =>
                                      setImportItems((prev) =>
                                        prev.map((it) =>
                                          it.id === item.id
                                            ? { ...it, offerPriceInput: e.target.value }
                                            : it
                                        )
                                      )
                                    }
                                    className="w-full min-h-[40px] px-3 text-xs sm:text-sm font-mono-num border border-[#0E7C5B] bg-[#ECFDF5]/40 rounded-xl"
                                  />
                                </div>
                              )}

                              <div>
                                <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                                  الكمية الافتتاحية
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  value={item.stockQtyInput}
                                  onChange={(e) =>
                                    setImportItems((prev) =>
                                      prev.map((it) =>
                                        it.id === item.id
                                          ? { ...it, stockQtyInput: e.target.value }
                                          : it
                                      )
                                    )
                                  }
                                  className="w-full min-h-[40px] px-3 text-xs sm:text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                                  الوحدة · الباركود
                                </label>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <input
                                    type="text"
                                    value={item.unitLabel}
                                    onChange={(e) =>
                                      setImportItems((prev) =>
                                        prev.map((it) =>
                                          it.id === item.id
                                            ? { ...it, unitLabel: e.target.value }
                                            : it
                                        )
                                      )
                                    }
                                    placeholder="قطعة"
                                    className="w-full min-h-[38px] px-2.5 text-xs border border-[#D1CEC5] rounded-xl"
                                  />
                                  <input
                                    type="text"
                                    value={item.barcode || ''}
                                    onChange={(e) =>
                                      setImportItems((prev) =>
                                        prev.map((it) =>
                                          it.id === item.id
                                            ? { ...it, barcode: e.target.value }
                                            : it
                                        )
                                      )
                                    }
                                    placeholder="باركود"
                                    className="w-full min-h-[38px] px-2.5 text-xs font-mono-num border border-[#D1CEC5] rounded-xl"
                                  />
                                </div>
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                                  القسم الرئيسي والفرعي
                                </label>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <select
                                    value={item.categoryId}
                                    onChange={(e) =>
                                      setImportItems((prev) =>
                                        prev.map((it) =>
                                          it.id === item.id
                                            ? {
                                                ...it,
                                                categoryId: e.target.value,
                                                subCategoryId: '',
                                              }
                                            : it
                                        )
                                      )
                                    }
                                    className="w-full min-h-[38px] px-2 text-xs border border-[#D1CEC5] rounded-xl bg-white"
                                  >
                                    <option value="">القسم</option>
                                    {mainCategories.map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {c.name}
                                      </option>
                                    ))}
                                  </select>
                                  <select
                                    value={item.subCategoryId}
                                    onChange={(e) =>
                                      setImportItems((prev) =>
                                        prev.map((it) =>
                                          it.id === item.id
                                            ? { ...it, subCategoryId: e.target.value }
                                            : it
                                        )
                                      )
                                    }
                                    className="w-full min-h-[38px] px-2 text-xs border border-[#D1CEC5] rounded-xl bg-white"
                                  >
                                    <option value="">فرعي</option>
                                    {subCats.map((sc) => (
                                      <option key={sc.id} value={sc.id}>
                                        {sc.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>

                              <div className="sm:col-span-2">
                                <textarea
                                  rows={2}
                                  value={item.description}
                                  onChange={(e) =>
                                    setImportItems((prev) =>
                                      prev.map((it) =>
                                        it.id === item.id
                                          ? { ...it, description: e.target.value }
                                          : it
                                      )
                                    )
                                  }
                                  placeholder="وصف المنتج / نص الإعلان الترويجي..."
                                  className="w-full px-3 py-2 text-xs border border-[#D1CEC5] rounded-xl"
                                />
                              </div>
                            </div>

                            {/* Image & Video Slot */}
                            <div className="lg:col-span-4 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl p-3 space-y-2.5">
                              <div className="text-xs font-bold text-[#121619] flex items-center justify-between">
                                <span>صورة وفيديو المنتج</span>
                                {item.mediaUploading && (
                                  <span className="text-[11px] text-[#0E7C5B]">
                                    جاري الرفع...
                                  </span>
                                )}
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <div className="aspect-square rounded-lg border border-[#D1CEC5] bg-white overflow-hidden flex items-center justify-center">
                                  {item.imageDataUrl ? (
                                    <img
                                      src={item.imageDataUrl}
                                      alt={item.title}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <ImageIcon className="w-6 h-6 text-[#9CA3AF]" />
                                  )}
                                </div>
                                <div className="aspect-square rounded-lg border border-[#D1CEC5] bg-[#121619] overflow-hidden flex items-center justify-center">
                                  {item.videoUrlInput ? (
                                    parsedSocialVid && !parsedSocialVid.isDirectVideo ? (
                                      <span className="text-[11px] text-white font-semibold px-2 text-center">
                                        فيديو {parsedSocialVid.shortLabel} مرفق
                                      </span>
                                    ) : (
                                      <video
                                        src={item.videoUrlInput}
                                        controls
                                        muted
                                        playsInline
                                        className="w-full h-full object-cover"
                                      />
                                    )
                                  ) : (
                                    <Film className="w-6 h-6 text-[#6B7280]" />
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <label className="flex-1 min-h-[36px] px-2.5 py-1.5 border border-[#0E7C5B] text-[#0E7C5B] bg-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer">
                                  <ImageIcon className="w-3.5 h-3.5" />
                                  <span>صورة</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      void handleItemMediaUpload(
                                        item.id,
                                        e.target.files?.[0],
                                        'image'
                                      );
                                      e.currentTarget.value = '';
                                    }}
                                  />
                                </label>
                                <label className="flex-1 min-h-[36px] px-2.5 py-1.5 bg-[#121619] text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer">
                                  <Video className="w-3.5 h-3.5" />
                                  <span>فيديو</span>
                                  <input
                                    type="file"
                                    accept="video/mp4,video/webm,video/ogg,video/quicktime"
                                    className="hidden"
                                    onChange={(e) => {
                                      void handleItemMediaUpload(
                                        item.id,
                                        e.target.files?.[0],
                                        'video'
                                      );
                                      e.currentTarget.value = '';
                                    }}
                                  />
                                </label>
                              </div>

                              <input
                                type="text"
                                value={item.videoUrlInput}
                                onChange={(e) =>
                                  setImportItems((prev) =>
                                    prev.map((it) =>
                                      it.id === item.id
                                        ? { ...it, videoUrlInput: e.target.value }
                                        : it
                                    )
                                  )
                                }
                                placeholder="أو رابط فيديو YouTube / TikTok / Instagram / Facebook / X..."
                                dir="ltr"
                                className="w-full min-h-[34px] px-2.5 text-[11px] bg-white border border-[#D1CEC5] rounded-lg"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      disabled={importingBusy || selectedImportCount === 0}
                      onClick={() => void handleCommitImport()}
                      className="min-h-[46px] px-6 py-2.5 bg-[#0E7C5B] text-white text-sm font-bold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer flex items-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {importingBusy
                          ? 'جاري النشر في المتجر...'
                          : `استيراد ونشر المحدد في المتجر (${selectedImportCount})`}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* TAB 2: Export Products & Offers to WhatsApp Group with Images & Videos */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Selection Column */}
              <div className="lg:col-span-6 bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-[#121619]">
                    1. اختر المنتجات والإعلانات للتصدير ({selectedExportKeys.length})
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedExportKeys(
                          filteredExportCatalog.map((x) => x.key)
                        )
                      }
                      className="px-2.5 py-1 text-[11px] font-semibold border border-[#D1CEC5] rounded-lg hover:border-[#0E7C5B] cursor-pointer"
                    >
                      تحديد الكل
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedExportKeys([])}
                      className="px-2.5 py-1 text-[11px] font-semibold border border-[#D1CEC5] rounded-lg hover:border-red-400 cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={exportSearch}
                    onChange={(e) => setExportSearch(e.target.value)}
                    placeholder="بحث في منتجات وعروض المتجر..."
                    className="w-full min-h-[40px] pr-9 pl-3 text-xs border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', 'الكل'],
                      ['offers', 'العروض والإعلانات'],
                      ['video', 'تحتوي فيديو'],
                      ['image', 'تحتوي صورة'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setExportFilter(id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                        exportFilter === id
                          ? 'bg-[#121619] text-white border-[#121619]'
                          : 'bg-[#FAF9F6] text-[#4B5563] border-[#E2DFD7]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="max-h-[380px] overflow-y-auto space-y-2 pr-0.5">
                  {filteredExportCatalog.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#6B7280] border border-dashed border-[#D1CEC5] rounded-xl">
                      لا توجد منتجات أو عروض مطابقة للتصفية.
                    </div>
                  ) : (
                    filteredExportCatalog.map(({ key, entry }) => {
                      const checked = selectedExportKeys.includes(key);
                      const { product, offer, kind } = entry;
                      const isOffer = kind === 'offer' && Boolean(offer);
                      return (
                        <label
                          key={key}
                          className={`p-2.5 rounded-xl border flex items-center gap-3 cursor-pointer transition-colors ${
                            checked
                              ? 'border-[#0E7C5B] bg-[#ECFDF5]/40'
                              : 'border-[#E2DFD7] bg-[#FAF9F6]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setSelectedExportKeys((prev) =>
                                e.target.checked
                                  ? [...prev, key]
                                  : prev.filter((k) => k !== key)
                              );
                            }}
                            className="w-4 h-4 accent-[#0E7C5B] shrink-0"
                          />
                          {product.image && !brokenImgUrls[product.image] ? (
                            <img
                              src={product.image}
                              alt={product.title}
                              onError={() =>
                                setBrokenImgUrls((prev) => ({
                                  ...prev,
                                  [product.image]: true,
                                }))
                              }
                              className="w-11 h-11 rounded-lg object-cover border border-[#E2DFD7] shrink-0 bg-white"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-lg border border-[#E2DFD7] bg-white flex items-center justify-center shrink-0">
                              <Package className="w-4 h-4 text-[#9CA3AF]" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs sm:text-sm font-bold text-[#121619] truncate flex items-center gap-1.5">
                              {isOffer && (
                                <Tag className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                              )}
                              <span className="truncate">
                                {isOffer && offer ? offer.title : product.title}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#4B5563] font-mono-num">
                              {isOffer && offer
                                ? `${formatYER(offer.offerPrice)} (بدلاً من ${formatYER(offer.originalPrice)})`
                                : formatYER(product.price)}{' '}
                              · {product.image ? 'صورة' : 'بدون صورة'}
                              {product.videoUrl ? ' · فيديو مرفق' : ''}
                            </div>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Message & Media Export Actions Column */}
              <div className="lg:col-span-6 bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-[#121619]">
                    2. معاينة الرسالة والصور والفيديوهات المرفقة
                  </h3>
                  {messageManuallyEdited && (
                    <button
                      type="button"
                      onClick={() => setMessageManuallyEdited(false)}
                      className="text-[11px] font-semibold text-[#0E7C5B] hover:underline cursor-pointer"
                    >
                      تحديث النص تلقائياً
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customHeader}
                    onChange={(e) => setCustomHeader(e.target.value)}
                    placeholder="عنوان الإعلان للمجموعة (اختياري)"
                    className="min-h-[38px] px-3 text-xs border border-[#D1CEC5] rounded-xl"
                  />
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#121619] px-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeMediaLinks}
                      onChange={(e) => setIncludeMediaLinks(e.target.checked)}
                      className="w-4 h-4 accent-[#0E7C5B]"
                    />
                    <span>تضمين روابط الصور والفيديوهات في النص</span>
                  </label>
                </div>

                <textarea
                  rows={8}
                  value={customExportMessage}
                  onChange={(e) => {
                    setCustomExportMessage(e.target.value);
                    setMessageManuallyEdited(true);
                  }}
                  placeholder="اختر منتجاً أو إعلاناً من القائمة ليتم تنسيق منشور الواتساب تلقائياً..."
                  aria-label="نص رسالة التصدير إلى مجموعة واتساب"
                  className="w-full p-3 text-xs sm:text-sm border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                />

                {/* Media Strip Summary */}
                <div className="p-3 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] space-y-2">
                  <div className="text-xs font-bold text-[#121619]">
                    الوسائط الجاهزة للإرسال: {selectedMediaSummary.images.length} صورة ·{' '}
                    {selectedMediaSummary.videos.length} فيديو
                  </div>
                  {(selectedMediaSummary.images.length > 0 ||
                    selectedMediaSummary.videos.length > 0) && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {selectedMediaSummary.images.map((img, i) =>
                        brokenImgUrls[img.url] ? (
                          <div
                            key={`exp-img-fb-${i}`}
                            className="w-14 h-14 rounded-lg border border-[#D1CEC5] bg-white flex items-center justify-center shrink-0"
                          >
                            <ImageIcon className="w-5 h-5 text-[#9CA3AF]" />
                          </div>
                        ) : (
                          <img
                            key={`exp-img-${i}`}
                            src={img.url}
                            alt={img.title}
                            onError={() =>
                              setBrokenImgUrls((prev) => ({
                                ...prev,
                                [img.url]: true,
                              }))
                            }
                            className="w-14 h-14 rounded-lg object-cover border border-[#D1CEC5] shrink-0 bg-white"
                          />
                        )
                      )}
                      {selectedMediaSummary.videos.map((vid, i) => (
                        <div
                          key={`exp-vid-${i}`}
                          className="w-14 h-14 rounded-lg border border-[#0E7C5B] bg-[#121619] text-white flex flex-col items-center justify-center text-[10px] font-semibold shrink-0 px-1 text-center"
                        >
                          <Film className="w-4 h-4 text-[#A7F3D0] mb-0.5" />
                          <span className="truncate w-full">فيديو</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Real Export Actions */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={exportBusy || selectedEntries.length === 0}
                    onClick={() => void handleNativeShareWithMedia()}
                    className="sm:col-span-2 min-h-[46px] px-4 py-2.5 bg-[#0E7C5B] text-white text-xs sm:text-sm font-bold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>
                      {exportBusy
                        ? 'جاري تجهيز الصور والفيديوهات...'
                        : 'مشاركة مباشرة للواتساب بالصور والفيديوهات والنص'}
                    </span>
                  </button>

                  <a
                    href={selectedEntries.length > 0 ? waShareLink : '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      if (selectedEntries.length === 0) {
                        e.preventDefault();
                        return;
                      }
                      void handleCopyExportMessage(true);
                    }}
                    className={`min-h-[42px] px-3 py-2 border border-[#0E7C5B] text-[#0E7C5B] bg-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                      selectedEntries.length === 0
                        ? 'opacity-50 pointer-events-none'
                        : 'hover:bg-[#ECFDF5]'
                    }`}
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>إرسال النص عبر واتساب</span>
                  </a>

                  <button
                    type="button"
                    disabled={exportBusy || selectedEntries.length === 0}
                    onClick={() => void handleDownloadMediaBundle()}
                    className="min-h-[42px] px-3 py-2 bg-[#121619] text-white rounded-xl text-xs font-bold hover:bg-black/90 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>تنزيل الصور والفيديوهات + نسخ النص</span>
                  </button>

                  {validInviteUrl && (
                    <a
                      href={validInviteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void handleCopyExportMessage(true)}
                      className="sm:col-span-2 min-h-[40px] px-3 py-2 border border-[#D1CEC5] bg-[#FAF9F6] text-[#121619] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 hover:border-[#0E7C5B]"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[#0E7C5B]" />
                      <span>
                        نسخ النص وفتح مجموعة الواتساب ({groupName || 'مجموعة المتجر'})
                      </span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
