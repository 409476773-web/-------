import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AspectRatioPreset,
  ImageAssetRuntime,
  ImageCropRect,
} from '../types/editor';
import {
  getAspectRatioValue,
  getBaseCanvasSize,
  loadImageFromBlob,
  renderTransformedBaseCanvas,
} from '../utils/imageProcessor';

export const CROP_ASPECT_PRESETS: Array<{
  id: AspectRatioPreset;
  label: string;
  shortLabel: string;
}> = [
  { id: 'free', label: '自由比例', shortLabel: '自由' },
  { id: 'original', label: '原图比例', shortLabel: '原图' },
  { id: '1:1', label: '1 : 1', shortLabel: '1:1' },
  { id: '16:9', label: '16 : 9', shortLabel: '16:9' },
  { id: '9:16', label: '9 : 16', shortLabel: '9:16' },
  { id: 'a4', label: 'A4 纸张', shortLabel: 'A4' },
];

type DragHandle =
  | 'move'
  | 'nw'
  | 'ne'
  | 'sw'
  | 'se'
  | 'n'
  | 's'
  | 'w'
  | 'e';

const MIN_CROP_FRAC = 0.08;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function isCropModified(crop: ImageCropRect): boolean {
  return (
    crop.x > 0.002 ||
    crop.y > 0.002 ||
    crop.width < 0.998 ||
    crop.height < 0.998
  );
}

export function computeAspectLockedCrop(
  currentCrop: ImageCropRect,
  preset: AspectRatioPreset,
  baseWidth: number,
  baseHeight: number
): ImageCropRect {
  const targetRatio = getAspectRatioValue(preset, baseWidth, baseHeight);
  if (!targetRatio || baseWidth <= 0 || baseHeight <= 0) {
    return currentCrop;
  }

  const stageRatio = baseWidth / baseHeight;
  const normRatio = targetRatio / stageRatio;

  const cx = currentCrop.x + currentCrop.width / 2;
  const cy = currentCrop.y + currentCrop.height / 2;

  let nextW = currentCrop.width;
  let nextH = nextW / normRatio;
  if (nextH > 1) {
    nextH = 1;
    nextW = nextH * normRatio;
  }
  if (nextW > 1) {
    nextW = 1;
    nextH = nextW / normRatio;
  }

  return {
    x: clamp(cx - nextW / 2, 0, 1 - nextW),
    y: clamp(cy - nextH / 2, 0, 1 - nextH),
    width: nextW,
    height: nextH,
  };
}

interface InPlaceCropOverlayProps {
  asset: ImageAssetRuntime;
  draftCrop: ImageCropRect;
  aspectPreset: AspectRatioPreset;
  onChangeCrop: (next: ImageCropRect) => void;
  /**
   * When true (standalone document images), previously cropped-out margins softly
   * peek out via overflow-visible at exact 1:1 scale so 0px layout shift occurs
   * and users can drag handles back outward to recover trimmed edges (Google Docs style).
   * When false (small math grid cards), strictly stays within the card box.
   */
  allowGhostOverflow?: boolean;
  /** Compact handles for smaller math grid cards */
  compact?: boolean;
}

export const InPlaceCropOverlay: React.FC<InPlaceCropOverlayProps> = ({
  asset,
  draftCrop,
  aspectPreset,
  onChangeCrop,
  allowGhostOverflow = true,
  compact = false,
}) => {
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Capture initial crop when entering crop mode so ghost-overflow anchor stays stable
  const initialCropRef = useRef<ImageCropRect>({ ...asset.editParams.crop });

  const fullCanvasRef = useRef<HTMLCanvasElement>(null);
  const fullStageRef = useRef<HTMLDivElement>(null);

  const dragRef = useRef<{
    handle: DragHandle;
    startClientX: number;
    startClientY: number;
    startCrop: ImageCropRect;
    stagePixelW: number;
    stagePixelH: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadImageFromBlob(asset.originalBlob)
      .then((img) => {
        if (!cancelled) setSourceImg(img);
      })
      .catch((err) => {
        console.error('Failed to load original image for in-place crop:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [asset.originalBlob]);

  const baseSize = useMemo(() => {
    const srcW = sourceImg?.naturalWidth || asset.originalWidth;
    const srcH = sourceImg?.naturalHeight || asset.originalHeight;
    return getBaseCanvasSize(srcW, srcH, asset.editParams.rotation90);
  }, [
    sourceImg,
    asset.originalWidth,
    asset.originalHeight,
    asset.editParams.rotation90,
  ]);

  // Draw the full straightened base image onto the background canvas
  useEffect(() => {
    if (!sourceImg || !fullCanvasRef.current) return;
    const baseCanvas = renderTransformedBaseCanvas(
      sourceImg,
      asset.editParams,
      1200
    );
    const target = fullCanvasRef.current;
    target.width = baseCanvas.width;
    target.height = baseCanvas.height;
    const ctx = target.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, target.width, target.height);
      ctx.drawImage(baseCanvas, 0, 0);
    }
  }, [
    sourceImg,
    asset.editParams.rotation90,
    asset.editParams.fineAngle,
    asset.editParams.flipH,
    asset.editParams.flipV,
  ]);

  const initCrop = initialCropRef.current;
  const wasAlreadyCropped = isCropModified(initCrop);

  // Use 1:1 ghost overflow when uncropped OR when standalone image has moderate prior crop
  const useDirectAlignMode =
    !wasAlreadyCropped ||
    (allowGhostOverflow && initCrop.width >= 0.35 && initCrop.height >= 0.35);

  const startDrag = (e: React.PointerEvent, handle: DragHandle) => {
    e.preventDefault();
    e.stopPropagation();
    if (!fullStageRef.current) return;
    const rect = fullStageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragRef.current = {
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCrop: { ...draftCrop },
      stagePixelW: rect.width,
      stagePixelH: rect.height,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    e.preventDefault();
    e.stopPropagation();

    const dx = (e.clientX - drag.startClientX) / drag.stagePixelW;
    const dy = (e.clientY - drag.startClientY) / drag.stagePixelH;
    const s = drag.startCrop;
    const targetRatio = getAspectRatioValue(
      aspectPreset,
      baseSize.width,
      baseSize.height
    );
    const stageRatio =
      baseSize.height > 0 ? baseSize.width / baseSize.height : 1;
    const normRatio = targetRatio ? targetRatio / stageRatio : null;

    if (drag.handle === 'move') {
      onChangeCrop({
        x: clamp(s.x + dx, 0, 1 - s.width),
        y: clamp(s.y + dy, 0, 1 - s.height),
        width: s.width,
        height: s.height,
      });
      return;
    }

    let left = s.x;
    let right = s.x + s.width;
    let top = s.y;
    let bottom = s.y + s.height;

    if (drag.handle.includes('w')) left = clamp(s.x + dx, 0, right - MIN_CROP_FRAC);
    if (drag.handle.includes('e'))
      right = clamp(s.x + s.width + dx, left + MIN_CROP_FRAC, 1);
    if (drag.handle.includes('n')) top = clamp(s.y + dy, 0, bottom - MIN_CROP_FRAC);
    if (drag.handle.includes('s'))
      bottom = clamp(s.y + s.height + dy, top + MIN_CROP_FRAC, 1);

    let nextW = right - left;
    let nextH = bottom - top;

    if (normRatio) {
      if (drag.handle === 'n' || drag.handle === 's') {
        nextW = nextH * normRatio;
        const cx = s.x + s.width / 2;
        left = clamp(cx - nextW / 2, 0, 1 - nextW);
        if (left + nextW > 1) {
          nextW = 1 - left;
          nextH = nextW / normRatio;
        }
      } else {
        nextH = nextW / normRatio;
        if (drag.handle.includes('n')) {
          top = bottom - nextH;
          if (top < 0) {
            top = 0;
            nextH = bottom;
            nextW = nextH * normRatio;
            if (drag.handle.includes('w')) left = right - nextW;
          }
        } else {
          if (top + nextH > 1) {
            nextH = 1 - top;
            nextW = nextH * normRatio;
            if (drag.handle.includes('w')) left = right - nextW;
          }
        }
      }
    }

    nextW = clamp(nextW, MIN_CROP_FRAC, 1);
    nextH = clamp(nextH, MIN_CROP_FRAC, 1);
    left = clamp(left, 0, 1 - nextW);
    top = clamp(top, 0, 1 - nextH);

    onChangeCrop({ x: left, y: top, width: nextW, height: nextH });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    e.stopPropagation();
    dragRef.current = null;
    setIsDragging(false);
  };

  const cornerSize = compact ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const cornerThick = compact ? 'border-[2.5px]' : 'border-[3px]';

  const renderStageInner = () => (
    <div
      ref={fullStageRef}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="relative w-full h-full select-none touch-none"
    >
      {/* Full straightened base image (hidden softly behind scrim outside crop box) */}
      <canvas
        ref={fullCanvasRef}
        className="block w-full h-full object-fill pointer-events-none"
      />

      {/* Translucent scrim covering only the cropped-out regions (4 clean strips) */}
      <div
        className="absolute inset-x-0 top-0 bg-slate-950/50 pointer-events-none transition-opacity"
        style={{ height: `${draftCrop.y * 100}%` }}
      />
      <div
        className="absolute inset-x-0 bottom-0 bg-slate-950/50 pointer-events-none transition-opacity"
        style={{ height: `${(1 - draftCrop.y - draftCrop.height) * 100}%` }}
      />
      <div
        className="absolute left-0 bg-slate-950/50 pointer-events-none transition-opacity"
        style={{
          top: `${draftCrop.y * 100}%`,
          height: `${draftCrop.height * 100}%`,
          width: `${draftCrop.x * 100}%`,
        }}
      />
      <div
        className="absolute right-0 bg-slate-950/50 pointer-events-none transition-opacity"
        style={{
          top: `${draftCrop.y * 100}%`,
          height: `${draftCrop.height * 100}%`,
          width: `${(1 - draftCrop.x - draftCrop.width) * 100}%`,
        }}
      />

      {/* Active Crop Box with Google Docs / Figma L-Shaped Handles */}
      <div
        onPointerDown={(e) => startDrag(e, 'move')}
        style={{
          left: `${draftCrop.x * 100}%`,
          top: `${draftCrop.y * 100}%`,
          width: `${draftCrop.width * 100}%`,
          height: `${draftCrop.height * 100}%`,
        }}
        className="absolute cursor-move ring-1 ring-white/90 shadow-[0_0_0_1px_rgba(15,23,42,0.55)]"
      >
        {/* Rule-of-thirds guides: progressively revealed ONLY while actively dragging */}
        <div
          className={`absolute inset-0 pointer-events-none transition-opacity duration-150 ${
            isDragging ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="absolute inset-y-0 left-1/3 w-px bg-white/75 shadow-[0_0_2px_rgba(0,0,0,0.45)]" />
          <div className="absolute inset-y-0 left-2/3 w-px bg-white/75 shadow-[0_0_2px_rgba(0,0,0,0.45)]" />
          <div className="absolute inset-x-0 top-1/3 h-px bg-white/75 shadow-[0_0_2px_rgba(0,0,0,0.45)]" />
          <div className="absolute inset-x-0 top-2/3 h-px bg-white/75 shadow-[0_0_2px_rgba(0,0,0,0.45)]" />
        </div>

        {/* 4 Corner L-Shaped Crop Brackets (High contrast dark + white halo) */}
        <div
          onPointerDown={(e) => startDrag(e, 'nw')}
          className="absolute -top-2 -left-2 w-6 h-6 cursor-nwse-resize flex items-start justify-start p-1.5 z-20"
        >
          <span
            className={`block ${cornerSize} ${cornerThick} border-r-0 border-b-0 border-gray-950 drop-shadow-[0_0_1.5px_rgba(255,255,255,0.95)]`}
          />
        </div>
        <div
          onPointerDown={(e) => startDrag(e, 'ne')}
          className="absolute -top-2 -right-2 w-6 h-6 cursor-nesw-resize flex items-start justify-end p-1.5 z-20"
        >
          <span
            className={`block ${cornerSize} ${cornerThick} border-l-0 border-b-0 border-gray-950 drop-shadow-[0_0_1.5px_rgba(255,255,255,0.95)]`}
          />
        </div>
        <div
          onPointerDown={(e) => startDrag(e, 'sw')}
          className="absolute -bottom-2 -left-2 w-6 h-6 cursor-nesw-resize flex items-end justify-start p-1.5 z-20"
        >
          <span
            className={`block ${cornerSize} ${cornerThick} border-r-0 border-t-0 border-gray-950 drop-shadow-[0_0_1.5px_rgba(255,255,255,0.95)]`}
          />
        </div>
        <div
          onPointerDown={(e) => startDrag(e, 'se')}
          className="absolute -bottom-2 -right-2 w-6 h-6 cursor-nwse-resize flex items-end justify-end p-1.5 z-20"
        >
          <span
            className={`block ${cornerSize} ${cornerThick} border-l-0 border-t-0 border-gray-950 drop-shadow-[0_0_1.5px_rgba(255,255,255,0.95)]`}
          />
        </div>

        {/* 4 Edge Bar Handles */}
        <div
          onPointerDown={(e) => startDrag(e, 'n')}
          className="absolute -top-2 left-1/2 -translate-x-1/2 w-9 h-4 cursor-ns-resize flex items-center justify-center z-20"
        >
          <span className="block w-5 h-[3px] rounded-full bg-gray-950 ring-1 ring-white/95" />
        </div>
        <div
          onPointerDown={(e) => startDrag(e, 's')}
          className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-9 h-4 cursor-ns-resize flex items-center justify-center z-20"
        >
          <span className="block w-5 h-[3px] rounded-full bg-gray-950 ring-1 ring-white/95" />
        </div>
        <div
          onPointerDown={(e) => startDrag(e, 'w')}
          className="absolute top-1/2 -left-2 -translate-y-1/2 w-4 h-9 cursor-ew-resize flex items-center justify-center z-20"
        >
          <span className="block h-5 w-[3px] rounded-full bg-gray-950 ring-1 ring-white/95" />
        </div>
        <div
          onPointerDown={(e) => startDrag(e, 'e')}
          className="absolute top-1/2 -right-2 -translate-y-1/2 w-4 h-9 cursor-ew-resize flex items-center justify-center z-20"
        >
          <span className="block h-5 w-[3px] rounded-full bg-gray-950 ring-1 ring-white/95" />
        </div>
      </div>
    </div>
  );

  if (useDirectAlignMode) {
    // Exact 1:1 overlay anchored to the fixed displayed image box (0px document layout shift!)
    return (
      <div className="absolute inset-0 z-30 overflow-visible">
        <div
          style={{
            position: 'absolute',
            left: `${(-initCrop.x / initCrop.width) * 100}%`,
            top: `${(-initCrop.y / initCrop.height) * 100}%`,
            width: `${(1 / initCrop.width) * 100}%`,
            height: `${(1 / initCrop.height) * 100}%`,
          }}
          className={
            wasAlreadyCropped
              ? 'shadow-[0_8px_28px_rgba(15,23,42,0.18)] rounded-[2px]'
              : ''
          }
        >
          {renderStageInner()}
        </div>
      </div>
    );
  }

  // Strictly contained inside exact container box (for small math grid cards or deep re-crops)
  const baseAspect =
    baseSize.height > 0 ? baseSize.width / baseSize.height : 4 / 3;
  return (
    <div className="absolute inset-0 z-30 bg-slate-900/10 flex items-center justify-center overflow-hidden rounded-[inherit]">
      <div
        style={{
          aspectRatio: `${baseAspect}`,
          maxWidth: '100%',
          maxHeight: '100%',
          width: baseAspect >= 1 ? '100%' : 'auto',
          height: baseAspect >= 1 ? 'auto' : '100%',
        }}
        className="relative"
      >
        {renderStageInner()}
      </div>
    </div>
  );
};
