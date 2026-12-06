import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Image as ImageIcon,
  Upload,
  Download,
  Copy,
  Check,
  Trash2,
  Maximize2,
  X,
  RotateCcw,
  RotateCw,
  ArrowRight,
  ScanText,
  Send,
  Sliders,
  AlertCircle,
  Loader2,
  RefreshCw,
  Wand2,
  Crop,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  deleteImageCreation,
  saveImageCreation,
  subscribeImageCreations,
} from '../../services/imageCreationService';
import {
  fetchGeminiAiStatus,
  generateFreeTierVisualSvg,
  generateGeminiImage,
  GeminiClientApiError,
  reportClientImageStudioEvent,
} from '../../services/geminiAiService';
import { GEMINI_IMAGE_STYLES_UI, isValidImageDataUrl } from '../../utils/geminiAiHelpers';
import {
  buildProceduralEducationalSvg,
  renderSvgToRasterDataUrl,
} from '../../utils/freeVisualGenerator';
import { generateBiologySvgDiagram } from '../../utils/biologyTutorEngine';
import type {
  GeminiAiStatusResponse,
  GeminiImageResponse,
  ImageCreationRecord,
  ImageStudioQualityOption,
  ImageStudioStyleId,
} from '../../types';

type LocalFilterId = 'none' | 'contrast' | 'grayscale' | 'blueprint';

const LOCAL_FILTERS: Array<{ id: LocalFilterId; label: string; css: string }> = [
  { id: 'none', label: 'Original', css: 'none' },
  { id: 'contrast', label: 'Sharp Ink', css: 'contrast(1.35) brightness(1.05)' },
  { id: 'grayscale', label: 'B&W Print', css: 'grayscale(1) contrast(1.25)' },
  { id: 'blueprint', label: 'Blueprint', css: 'sepia(0.5) hue-rotate(175deg) saturate(1.8) contrast(1.15)' },
];

const UNCLEAR_OCR_ERROR =
  'The uploaded image is unclear or has insufficient contrast/text to read reliably. Please try a sharper, high-contrast image.';

async function extractTextViaTesseract(dataUrl: string): Promise<{ text: string; confidence: number }> {
  const mod = await import('tesseract.js');
  const createWorker = mod.createWorker || (mod as any).default?.createWorker;
  if (typeof createWorker === 'function') {
    const worker = await createWorker('eng');
    try {
      const result = await worker.recognize(dataUrl);
      return {
        text: (result?.data?.text || '').trim(),
        confidence: Number(result?.data?.confidence ?? 0),
      };
    } finally {
      await worker.terminate();
    }
  }
  const recognize = (mod as any).recognize || (mod as any).default?.recognize;
  if (typeof recognize === 'function') {
    const res = await recognize(dataUrl, 'eng');
    return {
      text: (res?.data?.text || '').trim(),
      confidence: Number(res?.data?.confidence ?? 0),
    };
  }
  return { text: '', confidence: 0 };
}

async function convertDataUrlFormat(
  sourceDataUrl: string,
  mimeType: 'image/png' | 'image/jpeg',
  maxCharsForFirestore?: number
): Promise<string> {
  if (typeof sourceDataUrl !== 'string' || !sourceDataUrl.trim()) {
    return '';
  }
  if (
    mimeType === 'image/png' &&
    !maxCharsForFirestore &&
    sourceDataUrl.startsWith('data:image/png')
  ) {
    return sourceDataUrl;
  }
  return await new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let w = img.naturalWidth || 1024;
      let h = img.naturalHeight || 1024;
      if (maxCharsForFirestore && Math.max(w, h) > 1080) {
        const s = 1080 / Math.max(w, h);
        w = Math.round(w * s);
        h = Math.round(h * s);
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(sourceDataUrl);
        return;
      }
      if (mimeType === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      let out = canvas.toDataURL(mimeType, mimeType === 'image/jpeg' ? 0.9 : undefined) || '';
      if (maxCharsForFirestore && out.length > maxCharsForFirestore) {
        out = canvas.toDataURL('image/jpeg', 0.72) || '';
      }
      resolve(out || sourceDataUrl);
    };
    img.onerror = () => resolve(sourceDataUrl);
    img.src = sourceDataUrl;
  });
}

type CanvasCropAspect = 'original' | '1:1' | '16:9' | '9:16' | '4:3';

const CANVAS_CROP_OPTIONS: Array<{ id: CanvasCropAspect; label: string; ratio: number | null }> = [
  { id: 'original', label: 'Original', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
];

function downloadDataUrlAsBlob(url: string, filename: string): void {
  if (!url) return;
  if (url.startsWith('data:')) {
    try {
      const commaIdx = url.indexOf(',');
      const header = commaIdx >= 0 ? url.slice(0, commaIdx) : '';
      const base64 = commaIdx >= 0 ? url.slice(commaIdx + 1) : '';
      const mimeMatch = header.match(/data:([^;]+)/);
      const mime = mimeMatch ? mimeMatch[1] : 'image/png';
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mime });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      return;
    } catch {
      // Fallback below
    }
  }
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export const ImageStudioView: React.FC = () => {
  const {
    user,
    isAuthenticated,
    activeClass,
    selectedSubjectId,
    setActiveView,
    setIsAuthModalOpen,
    openAiTutorWithContext,
  } = useApp();
  const uid = user?.uid || (user?.id !== 'guest-student' ? user?.id : '') || '';

  // Uploaded / Canvas image state
  const [uploadedDataUrl, setUploadedDataUrl] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [filterId, setFilterId] = useState<LocalFilterId>('none');
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [cropAspect, setCropAspect] = useState<CanvasCropAspect>('original');
  const [brightnessPct, setBrightnessPct] = useState<number>(100);
  const [contrastPct, setContrastPct] = useState<number>(100);
  const [studyCardCaption, setStudyCardCaption] = useState<string>('');
  const [exportedDataUrl, setExportedDataUrl] = useState<string | null>(null);

  // OCR state
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrText, setOcrText] = useState('');
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Local STEM Diagram Canvas preview
  const [diagramTopic, setDiagramTopic] = useState('Plant Cell');
  const [localSvgPreview, setLocalSvgPreview] = useState<{ title: string; svg: string; caption: string } | null>(
    () => {
      const diag = generateBiologySvgDiagram('Plant Cell');
      return diag ? { title: diag.title, svg: diag.svgMarkup, caption: diag.caption } : null;
    }
  );

  // Image Generation state (Free Visual Studio default; optional Cloud Gemini Image Pro)
  const [aiStatus, setAiStatus] = useState<GeminiAiStatusResponse | null>(null);
  const [generatorEngine, setGeneratorEngine] = useState<'free_visual' | 'cloud_gemini'>('free_visual');
  const [genPrompt, setGenPrompt] = useState<string>(
    'Detailed labeled cross-section of a glowing volcanic mountain showing magma chamber and tectonic layers, clean textbook style'
  );
  const [genStyle, setGenStyle] = useState<ImageStudioStyleId>('educational');
  const [genAspectRatio, setGenAspectRatio] = useState<'1:1' | '16:9' | '9:16' | '4:3'>('1:1');
  const [genQuality, setGenQuality] = useState<ImageStudioQualityOption>('standard');
  const [useUploadedAsReference, setUseUploadedAsReference] = useState<boolean>(false);
  const [genLoading, setGenLoading] = useState<boolean>(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [genNotice, setGenNotice] = useState<string | null>(null);
  const [generatedResult, setGeneratedResult] = useState<GeminiImageResponse | null>(null);
  const [savingGenerated, setSavingGenerated] = useState<boolean>(false);

  // Creations Gallery & Interactive Zoom / Fullscreen Lightbox state
  const [creations, setCreations] = useState<ImageCreationRecord[]>([]);
  const [savingGallery, setSavingGallery] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [previewModalItem, setPreviewModalItem] = useState<ImageCreationRecord | null>(null);
  const [genZoom, setGenZoom] = useState<1 | 1.5 | 2>(1);
  const [uploadZoom, setUploadZoom] = useState<1 | 1.5 | 2>(1);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title: string } | null>(null);
  const [lightboxZoom, setLightboxZoom] = useState<1 | 1.5 | 2>(1);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const isMountedRef = useRef(true);

  const loadGeminiStatus = async () => {
    try {
      const st = await fetchGeminiAiStatus();
      if (isMountedRef.current) setAiStatus(st);
    } catch {}
  };

  useEffect(() => {
    isMountedRef.current = true;
    void loadGeminiStatus();
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !uid) {
      setCreations([]);
      return;
    }
    const unsub = subscribeImageCreations(
      uid,
      (items) => {
        if (isMountedRef.current) setCreations(items);
      },
      () => {}
    );
    return () => unsub();
  }, [isAuthenticated, uid]);

  const handleGenerateGeminiImage = async () => {
    if (genLoading) return;
    const cleanPrompt = (genPrompt || '').trim();
    if (cleanPrompt.length < 3) {
      setGenError('Please enter at least 3 characters describing the image you want to create.');
      return;
    }
    setGenLoading(true);
    setGenError(null);
    setGenNotice(null);
    setSavedNotice(null);

    try {
      if (generatorEngine === 'free_visual') {
        const startedAt = Date.now();
        try {
          const freeRes = await generateFreeTierVisualSvg({
            prompt: cleanPrompt,
            style: genStyle,
            aspectRatio: genAspectRatio,
            quality: genQuality,
          });
          if (freeRes?.svgMarkup) {
            const rasterUrl = await renderSvgToRasterDataUrl(
              freeRes.svgMarkup,
              'image/png',
              genAspectRatio
            );
            if (isValidImageDataUrl(rasterUrl) && isMountedRef.current) {
              setGenZoom(1);
              setGeneratedResult({
                ...freeRes,
                imageDataUrl: rasterUrl,
                sourceType: 'gemini_svg',
                enhancedPrompt: freeRes.enhancedPrompt || cleanPrompt,
              });
              return;
            }
          }
        } catch {
          // Fall back gracefully to local topic-aware vector diagram without faking Gemini output
        }

        const localSvg = buildProceduralEducationalSvg({
          prompt: cleanPrompt,
          style: genStyle,
          aspectRatio: genAspectRatio,
        });
        const localPng = await renderSvgToRasterDataUrl(localSvg, 'image/png', genAspectRatio);
        if (!isValidImageDataUrl(localPng)) {
          throw new Error('Unable to rasterize local visual illustration in this browser.');
        }
        reportClientImageStudioEvent('local_visual');
        if (isMountedRef.current) {
          setGenZoom(1);
          setGeneratedResult({
            ok: true,
            model: 'nexora-local-canvas',
            sourceType: 'local_canvas',
            svgMarkup: localSvg,
            enhancedPrompt: cleanPrompt,
            imageDataUrl: localPng,
            mimeType: 'image/png',
            aspectRatio: genAspectRatio,
            style: genStyle,
            quality: genQuality,
            latencyMs: Math.max(12, Date.now() - startedAt),
            createdAt: new Date().toISOString(),
          });
          setGenNotice(
            'Rendered locally via Free Visual Canvas (0 billing & 0 quota consumed). Export ready in PNG & JPG.'
          );
        }
        return;
      }

      const shouldEdit = useUploadedAsReference && Boolean(uploadedDataUrl);
      let refBase64: string | undefined;
      let refMime: string | undefined;
      if (shouldEdit && uploadedDataUrl) {
        const commaIdx = uploadedDataUrl.indexOf(',');
        refBase64 = commaIdx >= 0 ? uploadedDataUrl.slice(commaIdx + 1) : uploadedDataUrl;
        const mimeMatch = uploadedDataUrl.match(/^data:([^;]+);/);
        refMime = mimeMatch ? mimeMatch[1] : 'image/png';
      }

      const res = await generateGeminiImage({
        prompt: cleanPrompt,
        style: genStyle,
        aspectRatio: genAspectRatio,
        quality: genQuality,
        mode: shouldEdit ? 'edit' : 'generate',
        referenceImageBase64: refBase64,
        referenceImageMimeType: refMime,
      });

      if (!res || !isValidImageDataUrl(res.imageDataUrl)) {
        throw new Error('Image service returned an empty or invalid image response. Please try again.');
      }

      if (isMountedRef.current) {
        setGenZoom(1);
        setGeneratedResult({
          ...res,
          sourceType: 'cloud_gemini_image',
          enhancedPrompt: typeof res.enhancedPrompt === 'string' ? res.enhancedPrompt : cleanPrompt,
        });
      }
    } catch (err: any) {
      if (isMountedRef.current) {
        setGeneratedResult(null);
        const msg =
          err instanceof GeminiClientApiError
            ? err.billingRequired
              ? 'Cloud Gemini image generation requires a billing-enabled Gemini project. Switch to Free Visual Studio above for instant PNG & JPG visuals without billing.'
              : err.message
            : err?.message || 'Image generation failed. Please try again.';
        setGenError(msg);
      }
    } finally {
      if (isMountedRef.current) setGenLoading(false);
      void loadGeminiStatus();
    }
  };

  const handleDownloadGenerated = async (format: 'png' | 'jpg') => {
    const srcUrl = generatedResult?.imageDataUrl;
    if (!srcUrl || !isValidImageDataUrl(srcUrl)) return;
    const outUrl =
      format === 'jpg'
        ? await convertDataUrlFormat(srcUrl, 'image/jpeg')
        : await convertDataUrlFormat(srcUrl, 'image/png');
    if (!outUrl) return;
    downloadDataUrlAsBlob(outUrl, `nexora-image-${Date.now()}.${format}`);
  };

  const handleLoadGeneratedIntoCanvas = () => {
    const srcUrl = generatedResult?.imageDataUrl;
    if (!srcUrl || !isValidImageDataUrl(srcUrl)) return;
    setUploadedDataUrl(srcUrl);
    setUploadedFileName(`${(genPrompt || 'nexora-visual').slice(0, 32)}.png`);
    setExportedDataUrl(null);
    setOcrText('');
    setOcrConfidence(null);
    setStatusError(null);
    setFilterId('none');
    setRotationDeg(0);
    setCropAspect('original');
    setBrightnessPct(100);
    setContrastPct(100);
    reportClientImageStudioEvent('edit');
    document.getElementById('canvas-photo-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSaveGeneratedToGallery = async () => {
    const srcUrl = generatedResult?.imageDataUrl;
    if (!generatedResult || !srcUrl || !isValidImageDataUrl(srcUrl)) return;
    if (!isAuthenticated || !uid) {
      setIsAuthModalOpen(true);
      return;
    }
    setSavingGenerated(true);
    setGenError(null);
    try {
      const firestoreSafeUrl =
        srcUrl.length <= 750000
          ? srcUrl
          : await convertDataUrlFormat(srcUrl, 'image/jpeg', 750000);

      if (!firestoreSafeUrl) {
        throw new Error('Image data could not be prepared for saving.');
      }

      const safePrompt = (genPrompt || '').trim().slice(0, 1150) || 'Generated Visual';
      const safeEnhanced =
        typeof generatedResult.enhancedPrompt === 'string' && generatedResult.enhancedPrompt.trim()
          ? generatedResult.enhancedPrompt.slice(0, 2300)
          : safePrompt;

      await saveImageCreation(uid, {
        id: `creation_${Date.now()}`,
        userId: uid,
        prompt: safePrompt,
        enhancedPrompt: safeEnhanced,
        style: generatedResult.style || genStyle,
        aspectRatio: generatedResult.aspectRatio || genAspectRatio,
        quality: generatedResult.quality || genQuality,
        mode: useUploadedAsReference && uploadedDataUrl ? 'edit' : 'generate',
        providerId: 'gemini_image',
        model: generatedResult.model || 'gemini-image',
        imageUrl: firestoreSafeUrl,
        createdAt: generatedResult.createdAt || new Date().toISOString(),
        createdAtMs: Date.now(),
      });
      if (isMountedRef.current) {
        setSavedNotice('Saved artwork to My Creations.');
        window.setTimeout(() => {
          if (isMountedRef.current) setSavedNotice(null);
        }, 2800);
      }
    } catch (err: any) {
      if (isMountedRef.current) {
        setGenError(err?.message || 'Unable to save artwork to My Creations.');
      }
    } finally {
      if (isMountedRef.current) setSavingGenerated(false);
    }
  };

  const activeFilter = LOCAL_FILTERS.find((f) => f.id === filterId) || LOCAL_FILTERS[0];
  const combinedCanvasFilterCss = [
    brightnessPct !== 100 ? `brightness(${brightnessPct}%)` : '',
    contrastPct !== 100 ? `contrast(${contrastPct}%)` : '',
    activeFilter.css !== 'none' ? activeFilter.css : '',
  ]
    .filter(Boolean)
    .join(' ') || 'none';

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!/^image\/(png|jpeg|jpg|webp|gif|bmp)$/i.test(file.type)) {
      setStatusError('Please upload a PNG, JPG, or WEBP image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setStatusError('Image file must be 10 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && isMountedRef.current) {
        setUploadedDataUrl(reader.result);
        setUploadedFileName(file.name);
        setExportedDataUrl(null);
        setOcrText('');
        setOcrConfidence(null);
        setStatusError(null);
        setFilterId('none');
        setRotationDeg(0);
        setCropAspect('original');
        setBrightnessPct(100);
        setContrastPct(100);
      }
    };
    reader.readAsDataURL(file);
  };

  const renderCanvasExportDataUrl = async (
    exportMime: 'image/png' | 'image/jpeg' = 'image/png'
  ): Promise<string | null> => {
    if (!uploadedDataUrl) return null;
    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const swap = rotationDeg % 180 !== 0;
        const rotW = Math.max(1, swap ? img.height : img.width);
        const rotH = Math.max(1, swap ? img.width : img.height);

        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = rotW;
        tempCanvas.height = rotH;
        const tctx = tempCanvas.getContext('2d');
        if (!tctx) {
          resolve(null);
          return;
        }
        tctx.translate(rotW / 2, rotH / 2);
        tctx.rotate((rotationDeg * Math.PI) / 180);
        tctx.drawImage(img, -img.width / 2, -img.height / 2, img.width, img.height);

        const selectedCrop = CANVAS_CROP_OPTIONS.find((c) => c.id === cropAspect);
        let sx = 0;
        let sy = 0;
        let sw = rotW;
        let sh = rotH;
        if (selectedCrop?.ratio) {
          const targetRatio = selectedCrop.ratio;
          const currentRatio = rotW / rotH;
          if (currentRatio > targetRatio) {
            sw = Math.max(1, Math.round(rotH * targetRatio));
            sx = Math.round((rotW - sw) / 2);
          } else if (currentRatio < targetRatio) {
            sh = Math.max(1, Math.round(rotW / targetRatio));
            sy = Math.round((rotH - sh) / 2);
          }
        }

        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(sw, sh, 1));
        const w = Math.max(120, Math.round(sw * scale));
        const h = Math.max(120, Math.round(sh * scale));
        const bannerH = studyCardCaption.trim() ? 64 : 0;

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h + bannerH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = exportMime === 'image/jpeg' ? '#ffffff' : '#0f172a';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.save();
        ctx.filter = combinedCanvasFilterCss;
        ctx.drawImage(tempCanvas, sx, sy, sw, sh, 0, 0, w, h);
        ctx.restore();

        if (bannerH > 0) {
          ctx.fillStyle = '#1e1b4b';
          ctx.fillRect(0, h, w, bannerH);
          ctx.fillStyle = '#e0e7ff';
          ctx.font = 'bold 20px sans-serif';
          ctx.fillText(studyCardCaption.trim().slice(0, 72), 20, h + 38);
        }

        resolve(canvas.toDataURL(exportMime, exportMime === 'image/jpeg' ? 0.92 : undefined));
      };
      img.onerror = () => resolve(null);
      img.src = uploadedDataUrl;
    });
  };

  const handleRunOcr = async () => {
    if (!uploadedDataUrl) {
      setStatusError('Upload a question photo or diagram first to run OCR.');
      return;
    }
    setOcrLoading(true);
    setStatusError(null);
    setOcrText('');
    setOcrConfidence(null);

    try {
      const processedUrl = (await renderCanvasExportDataUrl()) || uploadedDataUrl;
      const result = await extractTextViaTesseract(processedUrl);
      if (!isMountedRef.current) return;

      const cleaned = result.text.trim();
      if (cleaned.replace(/\s+/g, '').length < 3 || result.confidence < 25) {
        setStatusError(UNCLEAR_OCR_ERROR);
        setOcrText('');
        setOcrConfidence(result.confidence);
      } else {
        setOcrText(cleaned);
        setOcrConfidence(Math.round(result.confidence));
      }
    } catch {
      if (isMountedRef.current) {
        setStatusError(UNCLEAR_OCR_ERROR);
      }
    } finally {
      if (isMountedRef.current) setOcrLoading(false);
    }
  };

  const handleSendOcrToTutor = () => {
    const textToSend = ocrText.trim();
    if (!textToSend) {
      setStatusError('Run OCR extraction or enter text before sending to AI Tutor.');
      return;
    }
    openAiTutorWithContext({
      module: 'image_pro',
      subjectId: selectedSubjectId || undefined,
      classLevel: activeClass,
      prompt: textToSend,
      questionText: textToSend,
      autoSend: true,
    });
  };

  const handleDownloadEdited = async (format: 'png' | 'jpg') => {
    const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
    const outUrl = (await renderCanvasExportDataUrl(mime)) || uploadedDataUrl;
    if (!outUrl) return;
    setExportedDataUrl(outUrl);
    reportClientImageStudioEvent('edit');
    downloadDataUrlAsBlob(outUrl, `nexora-image-pro-${Date.now()}.${format}`);
  };

  const handleSaveToGallery = async () => {
    if (!isAuthenticated || !uid) {
      setIsAuthModalOpen(true);
      return;
    }
    const outUrl = (await renderCanvasExportDataUrl('image/jpeg')) || exportedDataUrl || uploadedDataUrl;
    if (!outUrl) return;

    setSavingGallery(true);
    try {
      reportClientImageStudioEvent('edit');
      await saveImageCreation(uid, {
        id: `creation_${Date.now()}`,
        userId: uid,
        prompt: studyCardCaption.trim() || uploadedFileName || 'NEXORA Image Pro Study Card',
        enhancedPrompt: ocrText.trim() || studyCardCaption.trim() || 'Local Canvas Study Edit',
        style: 'illustration',
        aspectRatio: cropAspect === 'original' ? '1:1' : cropAspect,
        quality: 'standard',
        mode: 'edit',
        providerId: 'huggingface_free',
        model: 'nexora-image-pro-canvas',
        imageUrl: outUrl,
        createdAt: new Date().toISOString(),
        createdAtMs: Date.now(),
      });
      if (isMountedRef.current) {
        setSavedNotice('Saved study card to My Creations.');
        window.setTimeout(() => {
          if (isMountedRef.current) setSavedNotice(null);
        }, 2600);
      }
    } catch (err: any) {
      if (isMountedRef.current) {
        setStatusError(err?.message || 'Unable to save to My Creations.');
      }
    } finally {
      if (isMountedRef.current) setSavingGallery(false);
    }
  };

  const handleDownloadUrl = (url: string, filenamePrefix = 'nexora-image') => {
    const ext = url.startsWith('data:image/jpeg') ? 'jpg' : 'png';
    downloadDataUrlAsBlob(url, `${filenamePrefix}-${Date.now()}.${ext}`);
  };

  const handleDeleteCreation = async (record: ImageCreationRecord) => {
    if (!uid) return;
    try {
      await deleteImageCreation(uid, record);
      if (previewModalItem?.id === record.id) setPreviewModalItem(null);
    } catch (err: any) {
      setStatusError(err?.message || 'Could not delete creation.');
    }
  };

  const handleRenderLocalStemDiagram = (topic: string) => {
    setDiagramTopic(topic);
    const diag = generateBiologySvgDiagram(topic);
    setLocalSvgPreview(
      diag ? { title: diag.title, svg: diag.svgMarkup, caption: diag.caption } : null
    );
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        if (isMountedRef.current) setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {}
  };

  return (
    <div data-testid="image-studio-view" className="space-y-6 pb-12">
      {/* Studio Header Banner */}
      <section className="p-5 sm:p-7 rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white border border-indigo-500/30 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-xs font-bold">
              <ImageIcon className="w-3.5 h-3.5 text-emerald-300" />
              <span>NEXORA IMAGE PRO • Gemini AI Generation + Local OCR &amp; Study Editor</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              NEXORA AI Image Pro
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Generate high-clarity educational visuals, 3D renders, and study illustrations with Google Gemini Image Pro, or upload textbook photos for Canvas editing and OCR solving.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span
              data-testid="image-pro-gemini-status-badge"
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border ${
                aiStatus?.services?.image?.status === 'ready'
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                  : aiStatus?.services?.image?.status === 'error'
                    ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                    : aiStatus?.services?.image?.status === 'disabled'
                      ? 'bg-slate-500/20 border-slate-400/40 text-slate-200'
                      : 'bg-amber-500/20 border-amber-400/40 text-amber-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {!aiStatus
                  ? 'Local Tools Ready'
                  : aiStatus.services?.image?.status === 'ready'
                    ? `Image Service Connected`
                    : aiStatus.services?.image?.status === 'error'
                      ? 'Temporarily Unavailable'
                      : aiStatus.services?.image?.status === 'disabled'
                        ? 'Paused by Admin'
                        : 'Offline Canvas Ready'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void loadGeminiStatus()}
              aria-label="Refresh Gemini Image status"
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveView('chatbot')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Open AI Tutor</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Honest Gemini Key / Status Banner when unconfigured */}
      {aiStatus && !aiStatus.keyConfigured && (
        <div
          data-testid="image-pro-offline-disclosure"
          className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/80 flex items-start gap-3 text-xs"
        >
          <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-extrabold text-amber-950 dark:text-amber-100">
              GEMINI_API_KEY Not Configured — Cloud Image Generation Paused
            </p>
            <p className="text-amber-800 dark:text-amber-200 leading-relaxed">
              Live Gemini Image Pro requests require <code className="font-mono font-bold">GEMINI_API_KEY</code> in server secrets. Meanwhile, Local Photo Upload, Canvas Filters, Biology SVG Diagrams, and Tesseract OCR Question Solving work 100% locally.
            </p>
          </div>
        </div>
      )}

      {/* Gemini AI Image Pro Generation Studio */}
      <section
        data-testid="gemini-image-pro-section"
        className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>AI Image Pro Generator</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Generate educational diagrams &amp; illustrations with Free Visual Studio (No Billing) or Cloud Gemini Image Pro (Paid Tier).
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
            <button
              type="button"
              data-testid="image-engine-free"
              onClick={() => {
                setGeneratorEngine('free_visual');
                setGenError(null);
              }}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                generatorEngine === 'free_visual'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Free Visual Studio
            </button>
            <button
              type="button"
              data-testid="image-engine-cloud"
              onClick={() => {
                setGeneratorEngine('cloud_gemini');
                setGenError(null);
                setGenNotice(null);
              }}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                generatorEngine === 'cloud_gemini'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Cloud Gemini Pro (Paid Tier)
            </button>
          </div>
        </div>

        {generatorEngine === 'cloud_gemini' &&
          aiStatus &&
          (!aiStatus.keyConfigured || aiStatus.services?.image?.tierBlocked || aiStatus.services?.image?.requiresPaidTier) && (
            <div
              data-testid="image-cloud-tier-disclosure"
              className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/80 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <p className="text-amber-900 dark:text-amber-100 font-medium">
                  Cloud raster image generation (<code className="font-mono font-bold">gemini-3.1-flash-lite-image</code>) requires a billing-enabled Google Cloud project. Use Free Visual Studio for zero-cost diagrams &amp; PNG/JPG exports.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setGeneratorEngine('free_visual');
                  setGenError(null);
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shrink-0 cursor-pointer"
              >
                Use Free Visual Studio
              </button>
            </div>
          )}

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] gap-6 items-start">
          {/* Prompt & Controls */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="gemini-image-prompt"
                className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block"
              >
                Image Prompt
              </label>
              <textarea
                id="gemini-image-prompt"
                data-testid="image-pro-prompt-input"
                rows={3}
                value={genPrompt}
                onChange={(e) => setGenPrompt(e.target.value)}
                placeholder="Describe an educational diagram, 3D atom model, historical scene, or illustration..."
                className="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white outline-none focus:border-indigo-500 resize-none"
              />
            </div>

            {uploadedDataUrl && (
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useUploadedAsReference}
                  onChange={(e) => setUseUploadedAsReference(e.target.checked)}
                  className="rounded accent-indigo-600"
                />
                <span>Use uploaded canvas image ({uploadedFileName || 'photo'}) as visual edit reference</span>
              </label>
            )}

            {/* Styles */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
                Art &amp; Visual Style
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {GEMINI_IMAGE_STYLES_UI.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    data-testid={`image-style-${st.id}`}
                    onClick={() => setGenStyle(st.id)}
                    className={`px-3 py-2 rounded-xl text-left border transition-all cursor-pointer ${
                      genStyle === st.id
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                    }`}
                  >
                    <p className="text-xs font-extrabold">{st.label}</p>
                    <p className={`text-[10px] truncate ${genStyle === st.id ? 'text-indigo-100' : 'text-slate-400'}`}>
                      {st.hint}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Aspect Ratio & Quality */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                  Aspect Ratio
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['1:1', '16:9', '9:16', '4:3'] as const).map((ar) => (
                    <button
                      key={ar}
                      type="button"
                      data-testid={`image-aspect-${ar}`}
                      onClick={() => setGenAspectRatio(ar)}
                      className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                        genAspectRatio === ar
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {ar}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="gemini-image-quality"
                  className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1.5"
                >
                  Output Quality
                </label>
                <select
                  id="gemini-image-quality"
                  data-testid="image-quality-select"
                  value={genQuality}
                  onChange={(e) => setGenQuality(e.target.value as ImageStudioQualityOption)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white outline-none"
                >
                  <option value="standard">Standard (Fast Flash Image)</option>
                  <option value="high">High Detail (Balanced)</option>
                  <option value="ultra">Ultra 2K (Nano Banana 2.1)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                data-testid="image-pro-generate-btn"
                disabled={genLoading}
                onClick={() => void handleGenerateGeminiImage()}
                className="flex-1 min-w-[190px] py-3 px-5 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:opacity-95 text-white text-xs sm:text-sm font-extrabold shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {genLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>
                  {genLoading
                    ? 'Generating Visual...'
                    : generatorEngine === 'free_visual'
                      ? 'Generate Free Visual'
                      : 'Generate with Cloud Gemini'}
                </span>
              </button>
              {generatedResult && (
                <button
                  type="button"
                  disabled={genLoading}
                  onClick={() => void handleGenerateGeminiImage()}
                  className="px-4 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Regenerate</span>
                </button>
              )}
            </div>

            {genNotice && (
              <div
                data-testid="gemini-image-notice"
                className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-2"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>{genNotice}</span>
              </div>
            )}

            {genError && (
              <div
                role="alert"
                data-testid="gemini-image-error-alert"
                className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-200 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-start gap-2 flex-1 min-w-[200px]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{genError}</span>
                </div>
                {generatorEngine === 'cloud_gemini' && (
                  <button
                    type="button"
                    onClick={() => {
                      setGeneratorEngine('free_visual');
                      setGenError(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer shrink-0"
                  >
                    Switch to Free Visual Studio
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Generated Result Preview */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 min-h-[290px] flex flex-col justify-between gap-4">
            {generatedResult && isValidImageDataUrl(generatedResult.imageDataUrl) ? (
              <>
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                  <div className="inline-flex items-center gap-1 bg-slate-900 rounded-lg p-1 border border-slate-800">
                    {([1, 1.5, 2] as const).map((z) => (
                      <button
                        key={z}
                        type="button"
                        onClick={() => setGenZoom(z)}
                        className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                          genZoom === z ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {z}x
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    data-testid="image-pro-gen-fullscreen-btn"
                    onClick={() => {
                      setLightboxZoom(1);
                      setLightboxImage({
                        src: generatedResult.imageDataUrl,
                        title: genPrompt || 'Generated Image',
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 font-bold cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Full Screen</span>
                  </button>
                </div>
                <div className="flex-1 flex items-center justify-center overflow-auto rounded-xl bg-black/40 p-2 min-h-[220px]">
                  <img
                    data-testid="gemini-generated-image"
                    src={generatedResult.imageDataUrl}
                    alt={genPrompt || 'Generated image'}
                    style={{ transform: `scale(${genZoom})`, transformOrigin: 'center center' }}
                    onError={() => {
                      setGeneratedResult(null);
                      setGenError('Generated image failed to decode in browser.');
                    }}
                    className="max-h-[340px] max-w-full object-contain rounded-xl transition-transform duration-200"
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                    <span className="font-bold text-indigo-300">
                      {generatedResult.model} • {generatedResult.aspectRatio} • {generatedResult.style}
                    </span>
                    <span>{generatedResult.latencyMs}ms</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      type="button"
                      data-testid="image-pro-download-png-btn"
                      onClick={() => void handleDownloadGenerated('png')}
                      className="py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PNG</span>
                    </button>
                    <button
                      type="button"
                      data-testid="image-pro-download-jpg-btn"
                      onClick={() => void handleDownloadGenerated('jpg')}
                      className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>JPG</span>
                    </button>
                    <button
                      type="button"
                      data-testid="image-pro-edit-in-canvas-btn"
                      onClick={handleLoadGeneratedIntoCanvas}
                      className="py-2 px-3 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingGenerated}
                      onClick={() => void handleSaveGeneratedToGallery()}
                      className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{savingGenerated ? 'Saving...' : 'Save'}</span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center">
                  <ImageIcon className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-slate-200">Visual Preview</p>
                <p className="text-xs text-slate-400 max-w-xs">
                  Choose a style and aspect ratio, then click Generate Free Visual (no billing) to render and export PNG or JPG artwork.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Main Two-Column Studio Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-6 items-start">
        {/* Left Column: Image Upload, Filters & OCR */}
        <div
          id="canvas-photo-editor"
          className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-indigo-600" />
                <span>1. Upload Study Photo / Diagram</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Supports PNG, JPG, and WEBP images up to 10 MB.
              </p>
            </div>
            <input
              ref={fileInputRef}
              data-testid="image-pro-upload-input"
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp"
              className="hidden"
              onChange={handleUploadImage}
            />
            <button
              type="button"
              data-testid="image-pro-upload-btn"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{uploadedDataUrl ? 'Replace Image' : 'Upload Image'}</span>
            </button>
          </div>

          {uploadedDataUrl ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-1 text-xs">
                  {([1, 1.5, 2] as const).map((z) => (
                    <button
                      key={z}
                      type="button"
                      data-testid={`image-pro-upload-zoom-${z}`}
                      onClick={() => setUploadZoom(z)}
                      className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                        uploadZoom === z ? 'bg-indigo-600 text-white' : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {z}x
                    </button>
                  ))}
                  {uploadZoom !== 1 && (
                    <button
                      type="button"
                      onClick={() => setUploadZoom(1)}
                      className="px-2 py-0.5 rounded-md font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  data-testid="image-pro-upload-fullscreen-btn"
                  onClick={() => {
                    setLightboxZoom(1);
                    setLightboxImage({
                      src: uploadedDataUrl,
                      title: studyCardCaption.trim() || uploadedFileName || 'Study Image',
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Full Screen</span>
                </button>
              </div>
              <div
                data-testid="image-pro-preview-box"
                className="rounded-2xl bg-slate-950 border border-slate-800 p-4 flex flex-col items-center justify-center overflow-auto min-h-[240px]"
              >
                <div
                  className="overflow-hidden rounded-xl flex items-center justify-center max-w-full"
                  style={
                    cropAspect !== 'original'
                      ? { aspectRatio: cropAspect.replace(':', ' / '), maxHeight: '340px' }
                      : undefined
                  }
                >
                  <img
                    src={uploadedDataUrl}
                    alt={uploadedFileName || 'Uploaded study image'}
                    style={{
                      filter: combinedCanvasFilterCss,
                      transform: `rotate(${rotationDeg}deg) scale(${uploadZoom})`,
                      transformOrigin: 'center center',
                    }}
                    className={`max-h-[340px] max-w-full rounded-xl transition-all ${
                      cropAspect !== 'original' ? 'w-full h-full object-cover' : 'object-contain'
                    }`}
                  />
                </div>
                {studyCardCaption.trim() && (
                  <p className="mt-3 px-3 py-1.5 rounded-lg bg-indigo-950/90 text-indigo-100 text-xs font-bold text-center">
                    {studyCardCaption}
                  </p>
                )}
              </div>

              {/* Study-Card Canvas Controls */}
              <div className="space-y-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Canvas Crop, Clarity &amp; Study Card Tools</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRotationDeg((d) => (d + 270) % 360)}
                      className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                      aria-label="Rotate left"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotationDeg((d) => (d + 90) % 360)}
                      className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                      aria-label="Rotate right"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Crop Aspect Selector */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-1">
                    <Crop className="w-3 h-3" />
                    Crop:
                  </span>
                  {CANVAS_CROP_OPTIONS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      data-testid={`canvas-crop-${c.id}`}
                      onClick={() => setCropAspect(c.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        cropAspect === c.id
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {LOCAL_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilterId(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        filterId === f.id
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <div className="flex justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      <span>Brightness</span>
                      <span className="tabular-nums">{brightnessPct}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Brightness"
                      min={60}
                      max={160}
                      value={brightnessPct}
                      onChange={(e) => setBrightnessPct(Number(e.target.value))}
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      <span>Contrast</span>
                      <span className="tabular-nums">{contrastPct}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Contrast"
                      min={60}
                      max={180}
                      value={contrastPct}
                      onChange={(e) => setContrastPct(Number(e.target.value))}
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                  </div>
                </div>

                <input
                  type="text"
                  value={studyCardCaption}
                  onChange={(e) => setStudyCardCaption(e.target.value)}
                  placeholder="Optional Study Card Title / Formula Note overlay..."
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                />

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="image-pro-ocr-btn"
                    onClick={() => void handleRunOcr()}
                    disabled={ocrLoading}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {ocrLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanText className="w-4 h-4" />}
                    <span>{ocrLoading ? 'Running Local OCR...' : 'Extract Question Text (OCR)'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="canvas-export-png-btn"
                    onClick={() => void handleDownloadEdited('png')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export PNG</span>
                  </button>
                  <button
                    type="button"
                    data-testid="canvas-export-jpg-btn"
                    onClick={() => void handleDownloadEdited('jpg')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JPG</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingGallery}
                    onClick={() => void handleSaveToGallery()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{savingGallery ? 'Saving...' : 'Save Copy'}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[220px] rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-400 bg-slate-50 dark:bg-slate-800/40 flex flex-col items-center justify-center p-6 text-center space-y-2 cursor-pointer"
            >
              <Upload className="w-8 h-8 text-indigo-500" />
              <p className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                Click to Upload a Question Photo, Worksheet, or Diagram
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                Preview locally, apply Sharp Ink contrast filters for blurry textbook snapshots, extract OCR text, and solve with NEXORA Intelligence Engine.
              </p>
            </button>
          )}

          {statusError && (
            <div
              role="alert"
              data-testid="image-pro-error"
              className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2"
            >
              <span>{statusError}</span>
              <button type="button" onClick={() => setStatusError(null)} className="p-0.5 cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {savedNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-200 flex items-center gap-2">
              <Check className="w-4 h-4" />
              <span>{savedNotice}</span>
            </div>
          )}
        </div>

        {/* Right Column: Extracted OCR Solver + Local SVG STEM Diagram Renderer */}
        <div className="space-y-6">
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <ScanText className="w-4 h-4 text-emerald-600" />
                  <span>2. Extracted Question / OCR Text</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {ocrConfidence !== null
                    ? `Client OCR Confidence: ${ocrConfidence}%`
                    : 'Run OCR on an uploaded photo or paste text to solve directly'}
                </p>
              </div>
              {ocrText && (
                <button
                  type="button"
                  onClick={() => void handleCopyText(ocrText, 'ocr')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                >
                  {copiedKey === 'ocr' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'ocr' ? 'Copied' : 'Copy'}</span>
                </button>
              )}
            </div>

            <textarea
              rows={4}
              data-testid="image-pro-ocr-textarea"
              value={ocrText}
              onChange={(e) => setOcrText(e.target.value)}
              placeholder="Extracted OCR text will appear here (or type/edit a question manually to solve it)..."
              className="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white outline-none focus:border-indigo-500"
            />

            <button
              type="button"
              data-testid="image-pro-send-tutor-btn"
              onClick={handleSendOcrToTutor}
              disabled={!ocrText.trim()}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold shadow-md disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Solve / Send to NEXORA AI Tutor</span>
            </button>
          </div>

          {/* Offline Labeled STEM SVG Diagram Preview */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Local Labeled STEM Diagrams (SVG)
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {['Plant Cell', 'Animal Cell', 'Human Heart', 'Nephron', 'Mitochondria', 'Neuron'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleRenderLocalStemDiagram(t)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      diagramTopic === t
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            {localSvgPreview && (
              <div className="rounded-2xl bg-slate-950 border border-slate-800 p-3 space-y-2">
                <p className="text-xs font-bold text-white text-center">{localSvgPreview.title}</p>
                <div
                  className="w-full overflow-x-auto flex justify-center"
                  dangerouslySetInnerHTML={{ __html: localSvgPreview.svg }}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* My Creations Personal History Gallery */}
      <section className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              My Creations ({(creations ?? []).length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isAuthenticated
                ? 'Your saved study cards and image creations synced privately in Cloud Firestore.'
                : 'Sign in with Google to save and manage your study cards across devices.'}
            </p>
          </div>
          {!isAuthenticated && (
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              Sign In to Sync Gallery
            </button>
          )}
        </div>

        {(creations ?? []).length === 0 ? (
          <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-center text-xs text-slate-500">
            No saved study cards yet. Upload an image above and click Save Copy to store it here.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(creations ?? [])
              .filter((item) => typeof item?.imageUrl === 'string' && item.imageUrl.trim().length > 0)
              .map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 overflow-hidden flex flex-col justify-between"
              >
                <button
                  type="button"
                  onClick={() => setPreviewModalItem(item)}
                  className="relative group block w-full aspect-square bg-slate-900/10 overflow-hidden cursor-pointer"
                >
                  <img
                    src={item.imageUrl}
                    alt={item.prompt || 'Saved image creation'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <span className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/70 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                    <Maximize2 className="w-3.5 h-3.5" />
                  </span>
                </button>
                <div className="p-3 space-y-2">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 line-clamp-2">
                    {item.prompt || 'Saved Artwork'}
                  </p>
                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                    <button
                      type="button"
                      onClick={() => {
                        setUploadedDataUrl(item.imageUrl);
                        setUploadedFileName(item.prompt || 'Saved Artwork');
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Load</span>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDownloadUrl(item.imageUrl, 'nexora-creation')}
                        aria-label="Download creation"
                        className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCreation(item)}
                        aria-label="Delete creation"
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {previewModalItem && (
        <div
          onClick={() => setPreviewModalItem(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                {previewModalItem.prompt}
              </p>
              <button
                type="button"
                aria-label="Close preview"
                onClick={() => setPreviewModalItem(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 bg-slate-950 flex items-center justify-center overflow-auto p-4">
              <img
                src={previewModalItem.imageUrl}
                alt={previewModalItem.prompt}
                className="max-h-[60vh] max-w-full object-contain rounded-xl"
              />
            </div>
            <div className="p-4 flex justify-end gap-2 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleDownloadUrl(previewModalItem.imageUrl, 'nexora-creation')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteCreation(previewModalItem)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Lightbox Viewer with Interactive Zoom */}
      {lightboxImage && (
        <div
          data-testid="image-pro-fullscreen-modal"
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-[70] bg-slate-950/95 backdrop-blur-md flex flex-col"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3.5 border-b border-slate-800 bg-slate-950"
          >
            <p className="text-xs sm:text-sm font-bold text-white truncate max-w-md">
              {lightboxImage.title}
            </p>
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1 bg-slate-900 rounded-lg p-1 border border-slate-800 text-xs">
                {([1, 1.5, 2] as const).map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setLightboxZoom(z)}
                    className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                      lightboxZoom === z ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {z}x
                  </button>
                ))}
                {lightboxZoom !== 1 && (
                  <button
                    type="button"
                    onClick={() => setLightboxZoom(1)}
                    className="px-2 py-1 rounded-md font-bold text-slate-300 hover:bg-slate-800 cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleDownloadUrl(lightboxImage.src, 'nexora-image')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
              <button
                type="button"
                aria-label="Close fullscreen viewer"
                onClick={() => setLightboxImage(null)}
                className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex-1 overflow-auto flex items-center justify-center p-6"
          >
            <img
              src={lightboxImage.src}
              alt={lightboxImage.title}
              style={{ transform: `scale(${lightboxZoom})`, transformOrigin: 'center center' }}
              className="max-h-[82vh] max-w-full object-contain rounded-xl transition-transform duration-200 shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
};
