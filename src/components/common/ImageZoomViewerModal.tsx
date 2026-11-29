import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
  Minimize2,
  Download,
  Loader2,
  Calendar,
} from 'lucide-react';
import { SubjectId } from '../../types';
import {
  clampPanOffset,
  clampZoom,
  computeZoomStep,
  DEFAULT_IMAGE_ZOOM,
  getPinchDistance,
  MAX_IMAGE_ZOOM,
  MIN_IMAGE_ZOOM,
  toggleDoubleClickZoom,
  ZOOM_STEP,
} from '../../utils/imageZoomUtils';
import { downloadImageFile } from '../../utils/downloadUtils';
import { formatClassTrackLabel, formatSubjectLabel } from '../../utils/xpEngine';
import { resolveMediaPlayableUrl } from '../../utils/imageUpload';

export interface ZoomableImageItem {
  title: string;
  imageUrl: string;
  description?: string;
  fileName?: string;
  classLevel?: string;
  subjectId?: SubjectId;
  chapter?: string;
  topic?: string;
  uploadedAt?: string;
  fileSize?: string;
}

interface ImageZoomViewerModalProps {
  image: ZoomableImageItem | null;
  onClose: () => void;
}

export const ImageZoomViewerModal: React.FC<ImageZoomViewerModalProps> = ({ image, onClose }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const [zoom, setZoom] = useState<number>(DEFAULT_IMAGE_ZOOM);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [resolvedUrl, setResolvedUrl] = useState<string>('');
  const [resolving, setResolving] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const pinchRef = useRef<{ initialDistance: number; initialZoom: number } | null>(null);

  useEffect(() => {
    if (!image) return;
    setZoom(DEFAULT_IMAGE_ZOOM);
    setPan({ x: 0, y: 0 });
    let active = true;
    setResolving(true);
    resolveMediaPlayableUrl(image.imageUrl)
      .then((res) => {
        if (active) setResolvedUrl(res.url || image.imageUrl);
      })
      .catch(() => {
        if (active) setResolvedUrl(image.imageUrl);
      })
      .finally(() => {
        if (active) setResolving(false);
      });
    return () => {
      active = false;
    };
  }, [image]);

  useEffect(() => {
    if (!image) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        } else {
          onClose();
        }
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => computeZoomStep(z, ZOOM_STEP));
      } else if (e.key === '-' || e.key === '_') {
        setZoom((z) => {
          const next = computeZoomStep(z, -ZOOM_STEP);
          if (next <= 1) setPan({ x: 0, y: 0 });
          return next;
        });
      } else if (e.key === '0') {
        setZoom(DEFAULT_IMAGE_ZOOM);
        setPan({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [image, onClose]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  if (!image) return null;

  const getStageSize = () => ({
    w: stageRef.current?.clientWidth || 800,
    h: stageRef.current?.clientHeight || 560,
  });

  const handleZoomIn = () => {
    setZoom((z) => computeZoomStep(z, ZOOM_STEP));
  };

  const handleZoomOut = () => {
    setZoom((z) => {
      const next = computeZoomStep(z, -ZOOM_STEP);
      const { w, h } = getStageSize();
      setPan((p) => clampPanOffset(p, next, w, h));
      return next;
    });
  };

  const handleResetZoom = () => {
    setZoom(DEFAULT_IMAGE_ZOOM);
    setPan({ x: 0, y: 0 });
  };

  const handleToggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else {
        setIsFullscreen((prev) => !prev);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
    setZoom((z) => {
      const next = computeZoomStep(z, delta);
      const { w, h } = getStageSize();
      setPan((p) => clampPanOffset(p, next, w, h));
      return next;
    });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoom <= 1) return;
    e.preventDefault();
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const { w, h } = getStageSize();
    setPan(
      clampPanOffset(
        { x: dragStartRef.current.panX + dx, y: dragStartRef.current.panY + dy },
        zoom,
        w,
        h
      )
    );
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      pinchRef.current = {
        initialDistance: getPinchDistance(e.touches[0], e.touches[1]),
        initialZoom: zoom,
      };
      dragStartRef.current = null;
    } else if (e.touches.length === 1 && zoom > 1) {
      dragStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        panX: pan.x,
        panY: pan.y,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const currentDist = getPinchDistance(e.touches[0], e.touches[1]);
      if (pinchRef.current.initialDistance > 0) {
        const scaleFactor = currentDist / pinchRef.current.initialDistance;
        const nextZoom = clampZoom(pinchRef.current.initialZoom * scaleFactor);
        setZoom(nextZoom);
        if (nextZoom <= 1) setPan({ x: 0, y: 0 });
      }
    } else if (e.touches.length === 1 && dragStartRef.current && zoom > 1) {
      const dx = e.touches[0].clientX - dragStartRef.current.x;
      const dy = e.touches[0].clientY - dragStartRef.current.y;
      const { w, h } = getStageSize();
      setPan(
        clampPanOffset(
          { x: dragStartRef.current.panX + dx, y: dragStartRef.current.panY + dy },
          zoom,
          w,
          h
        )
      );
    }
  };

  const handleTouchEnd = () => {
    pinchRef.current = null;
    dragStartRef.current = null;
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadImageFile(resolvedUrl || image.imageUrl, image.fileName || image.title);
    } finally {
      setDownloading(false);
    }
  };

  const zoomPct = Math.round(zoom * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Image viewer: ${image.title}`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-sm animate-fade-in"
    >
      <div
        ref={containerRef}
        onClick={(e) => e.stopPropagation()}
        className={`flex flex-col bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden text-white ${
          isFullscreen
            ? 'w-screen h-screen rounded-none'
            : 'w-full max-w-5xl h-[90vh] sm:h-[86vh] rounded-3xl'
        }`}
      >
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-800 bg-slate-950/90 shrink-0">
          <div className="min-w-0 flex-1">
            <h3 className="text-xs sm:text-sm font-extrabold text-white truncate">{image.title}</h3>
            <p className="text-[11px] text-slate-400 truncate">
              {image.classLevel ? formatClassTrackLabel(image.classLevel) : 'ICSE'}
              {image.subjectId ? ` • ${formatSubjectLabel(image.subjectId)}` : ''}
              {image.chapter ? ` • ${image.chapter}` : ''}
              {image.uploadedAt ? ` • ${image.uploadedAt}` : ''}
            </p>
          </div>

          {/* Interactive Zoom Controls */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="flex items-center bg-slate-800 rounded-xl p-1 border border-slate-700">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoom <= MIN_IMAGE_ZOOM}
                aria-label="Zoom out"
                title="Zoom Out (-)"
                className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span
                data-testid="image-zoom-percentage"
                className="px-2 text-xs font-mono font-bold text-indigo-300 tabular-nums min-w-[3.2rem] text-center"
              >
                {zoomPct}%
              </span>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoom >= MAX_IMAGE_ZOOM}
                aria-label="Zoom in"
                title="Zoom In (+)"
                className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleResetZoom}
                aria-label="Reset zoom"
                title="Reset Zoom (0)"
                className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title="Toggle Fullscreen"
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors disabled:opacity-60 cursor-pointer"
            >
              {downloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Download</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close image viewer"
              className="p-2 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Viewport Stage (Wheel Zoom, Drag Pan, Pinch Zoom, Double-Click Toggle) */}
        <div
          ref={stageRef}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onDoubleClick={() => {
            const next = toggleDoubleClickZoom(zoom);
            setZoom(next);
            if (next <= 1) setPan({ x: 0, y: 0 });
          }}
          className={`flex-1 relative overflow-hidden flex items-center justify-center bg-slate-950 select-none touch-none ${
            zoom > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
          }`}
        >
          {resolving ? (
            <div className="flex flex-col items-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
              <span>Loading high-resolution diagram...</span>
            </div>
          ) : (
            <img
              src={resolvedUrl || image.imageUrl}
              alt={image.title}
              draggable={false}
              style={{
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              }}
              className="max-h-full max-w-full object-contain transition-transform duration-100 ease-out"
            />
          )}
        </div>

        {/* Bottom Caption */}
        <div className="px-4 py-2.5 border-t border-slate-800 bg-slate-950/90 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <p className="text-slate-300 line-clamp-2 flex-1">
            {image.description || 'Double-click or scroll to zoom. Drag to pan when zoomed in.'}
          </p>
          <span className="text-[11px] text-slate-400 flex items-center gap-1.5 shrink-0">
            <Calendar className="w-3 h-3" />
            <span>Scroll / Pinch to Zoom • Drag to Pan</span>
          </span>
        </div>
      </div>
    </div>
  );
};
