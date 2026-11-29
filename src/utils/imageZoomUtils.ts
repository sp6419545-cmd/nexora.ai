export const MIN_IMAGE_ZOOM = 0.5;
export const MAX_IMAGE_ZOOM = 4.0;
export const DEFAULT_IMAGE_ZOOM = 1.0;
export const ZOOM_STEP = 0.25;

export function clampZoom(scale: number): number {
  if (!Number.isFinite(scale)) return DEFAULT_IMAGE_ZOOM;
  const rounded = Math.round(scale * 100) / 100;
  return Math.max(MIN_IMAGE_ZOOM, Math.min(MAX_IMAGE_ZOOM, rounded));
}

export function computeZoomStep(currentZoom: number, delta: number): number {
  return clampZoom(currentZoom + delta);
}

export function toggleDoubleClickZoom(currentZoom: number): number {
  return currentZoom > 1.05 ? DEFAULT_IMAGE_ZOOM : 2.25;
}

export interface PanOffset {
  x: number;
  y: number;
}

export function clampPanOffset(
  offset: PanOffset,
  zoom: number,
  containerWidth: number = 800,
  containerHeight: number = 600
): PanOffset {
  if (zoom <= 1) return { x: 0, y: 0 };
  const maxX = Math.max(80, ((zoom - 1) * containerWidth) / 1.4);
  const maxY = Math.max(80, ((zoom - 1) * containerHeight) / 1.4);
  return {
    x: Math.max(-maxX, Math.min(maxX, Math.round(offset.x))),
    y: Math.max(-maxY, Math.min(maxY, Math.round(offset.y))),
  };
}

export function getPinchDistance(
  p1: { clientX: number; clientY: number },
  p2: { clientX: number; clientY: number }
): number {
  const dx = p1.clientX - p2.clientX;
  const dy = p1.clientY - p2.clientY;
  return Math.hypot(dx, dy);
}
