import React, { useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import type { ImageAssetRuntime } from '../types/editor';
import {
  drawCroppedStraightenedPreview,
  loadImageFromBlob,
} from '../utils/imageProcessor';

interface MagneticRotateOverlayProps {
  asset: ImageAssetRuntime;
  /** Compact visual size for small math grid cards */
  compact?: boolean;
  /** Notifies parent when dragging starts/stops so floating toolbar can fade out cleanly */
  onDragStateChange?: (isDragging: boolean) => void;
  /** Commits the new fineAngle immediately on release (no Done button needed) */
  onCommitFineAngle: (nextFineAngle: number) => Promise<void> | void;
}

const MAGNETIC_DETENTS = [-45, -30, -15, 15, 30, 45];

function normalizeAngleDelta(deg: number): number {
  let d = deg;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function applyMagneticSnap(
  rawDeg: number,
  bypassSnap: boolean
): { angle: number; snappedToZero: boolean; snappedDetent: boolean } {
  const clamped = clamp(rawDeg, -45, 45);
  if (!bypassSnap) {
    // Strong magnetic snap to 0 degrees for effortless straightening of skewed paper photos
    if (Math.abs(clamped) <= 1.8) {
      return { angle: 0, snappedToZero: true, snappedDetent: true };
    }
    for (const detent of MAGNETIC_DETENTS) {
      if (Math.abs(clamped - detent) <= 1.0) {
        return { angle: detent, snappedToZero: false, snappedDetent: true };
      }
    }
  }
  return {
    angle: Math.round(clamped * 10) / 10,
    snappedToZero: false,
    snappedDetent: false,
  };
}

/**
 * Style B: Direct-manipulation magnetic rotation handle anchored right below the image.
 * Dragging rotates in-place with automatic fill-frame scaling (zero blank corners,
 * zero layout shift) and commits automatically on release.
 */
export const MagneticRotateOverlay: React.FC<MagneticRotateOverlayProps> = ({
  asset,
  compact = false,
  onDragStateChange,
  onCommitFineAngle,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [liveAngle, setLiveAngle] = useState<number>(asset.editParams.fineAngle);
  const [snappedToZero, setSnappedToZero] = useState(false);

  const sourceImgRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayAnchorRef = useRef<HTMLDivElement>(null);

  const dragRef = useRef<{
    centerX: number;
    centerY: number;
    startPointerAngle: number;
    startFineAngle: number;
    latestAngle: number;
  } | null>(null);

  // Lazily preload original unmodified image while handle is mounted so drag starts at 0ms
  useEffect(() => {
    let cancelled = false;
    loadImageFromBlob(asset.originalBlob)
      .then((img) => {
        if (!cancelled) sourceImgRef.current = img;
      })
      .catch(() => {
        // Ignore silent preload failure
      });
    return () => {
      cancelled = true;
    };
  }, [asset.originalBlob]);

  useEffect(() => {
    if (!isDragging) {
      setLiveAngle(asset.editParams.fineAngle);
    }
  }, [asset.editParams.fineAngle, isDragging]);

  // Draw crisp 60fps auto-scale fill-frame preview onto the exact image frame canvas while dragging
  const renderLiveFrame = (angleDeg: number) => {
    const canvas = canvasRef.current;
    const img = sourceImgRef.current;
    if (!canvas || !img) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(1, Math.round(rect.width * dpr));
    const targetH = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    drawCroppedStraightenedPreview(
      ctx,
      img,
      {
        rotation90: asset.editParams.rotation90,
        fineAngle: angleDeg,
        flipH: asset.editParams.flipH,
        flipV: asset.editParams.flipV,
        crop: asset.editParams.crop,
      },
      targetW,
      targetH
    );
  };

  useEffect(() => {
    if (isDragging) {
      renderLiveFrame(liveAngle);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDragging, liveAngle]);

  // Allow Escape key to cancel mid-drag
  useEffect(() => {
    if (!isDragging) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        dragRef.current = null;
        setIsDragging(false);
        setLiveAngle(asset.editParams.fineAngle);
        onDragStateChange?.(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDragging, asset.editParams.fineAngle, onDragStateChange]);

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const frameEl = overlayAnchorRef.current?.parentElement;
    if (!frameEl) return;
    const rect = frameEl.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const startPointerAngle =
      (Math.atan2(e.clientY - centerY, e.clientX - centerX) * 180) / Math.PI;

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

    const startFine = asset.editParams.fineAngle;
    dragRef.current = {
      centerX,
      centerY,
      startPointerAngle,
      startFineAngle: startFine,
      latestAngle: startFine,
    };

    setLiveAngle(startFine);
    setSnappedToZero(Math.abs(startFine) < 0.05);
    setIsDragging(true);
    onDragStateChange?.(true);

    // Ensure original image is loaded if user dragged instantaneously
    if (!sourceImgRef.current) {
      void loadImageFromBlob(asset.originalBlob).then((img) => {
        sourceImgRef.current = img;
        if (dragRef.current) {
          renderLiveFrame(dragRef.current.latestAngle);
        }
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    e.preventDefault();
    e.stopPropagation();

    const currPointerAngle =
      (Math.atan2(e.clientY - drag.centerY, e.clientX - drag.centerX) * 180) /
      Math.PI;
    const delta = normalizeAngleDelta(currPointerAngle - drag.startPointerAngle);
    const { angle, snappedToZero: isZero } = applyMagneticSnap(
      drag.startFineAngle + delta,
      e.altKey
    );

    drag.latestAngle = angle;
    setLiveAngle(angle);
    setSnappedToZero(isZero);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    e.preventDefault();
    e.stopPropagation();

    const finalAngle = drag.latestAngle;
    const initialAngle = drag.startFineAngle;
    dragRef.current = null;
    setIsDragging(false);
    onDragStateChange?.(false);

    if (Math.abs(finalAngle - initialAngle) >= 0.05) {
      void onCommitFineAngle(finalAngle);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (Math.abs(asset.editParams.fineAngle) >= 0.05) {
      void onCommitFineAngle(0);
    }
  };

  const formattedAngle =
    Math.abs(liveAngle) < 0.05
      ? '0°'
      : `${liveAngle > 0 ? '+' : ''}${liveAngle.toFixed(1)}°`;

  const hasSavedTilt = Math.abs(asset.editParams.fineAngle) >= 0.05;

  return (
    <div
      ref={overlayAnchorRef}
      className="absolute inset-0 pointer-events-none z-20"
    >
      {/* Live Auto-Scale Fill-Frame Canvas + Alignment Grid (ONLY mounted while actively dragging) */}
      {isDragging && (
        <div className="absolute inset-0 overflow-hidden rounded-[inherit] pointer-events-none">
          <canvas
            ref={canvasRef}
            className="block w-full h-full"
          />
          {/* Subtle straightening grid & center crosshair */}
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute inset-x-0 top-1/4 h-px bg-white/45" />
            <div className="absolute inset-x-0 top-3/4 h-px bg-white/45" />
            <div className="absolute inset-y-0 left-1/4 w-px bg-white/45" />
            <div className="absolute inset-y-0 left-3/4 w-px bg-white/45" />
            <div
              className={`absolute inset-x-0 top-1/2 h-px transition-colors ${
                snappedToZero
                  ? 'bg-emerald-400/95 shadow-[0_0_4px_rgba(16,185,129,0.75)]'
                  : 'bg-blue-400/85'
              }`}
            />
            <div
              className={`absolute inset-y-0 left-1/2 w-px transition-colors ${
                snappedToZero
                  ? 'bg-emerald-400/95 shadow-[0_0_4px_rgba(16,185,129,0.75)]'
                  : 'bg-blue-400/85'
              }`}
            />
          </div>
        </div>
      )}

      {/* Sleek Lollipop Magnetic Rotation Handle right below the bottom edge */}
      <div
        className="absolute left-1/2 -translate-x-1/2 top-full flex flex-col items-center pointer-events-auto z-30"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`w-px transition-colors ${
            compact ? 'h-2' : 'h-3'
          } ${isDragging ? 'bg-blue-600' : 'bg-blue-400/75'}`}
        />
        <div className="relative flex items-center justify-center">
          <button
            type="button"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onDoubleClick={handleDoubleClick}
            title={
              hasSavedTilt
                ? `拖动微调角度（当前 ${asset.editParams.fineAngle > 0 ? '+' : ''}${asset.editParams.fineAngle.toFixed(1)}°，双击归零，松手自动保存）`
                : '按住拖动微调倾斜角度（靠近 0° 自动磁吸，松手即存）'
            }
            className={`${
              compact ? 'w-5 h-5' : 'w-6 h-6'
            } rounded-full flex items-center justify-center border shadow-md transition-all cursor-grab active:cursor-grabbing select-none touch-none ${
              isDragging
                ? 'bg-blue-600 text-white border-blue-600 scale-110 ring-4 ring-blue-500/20'
                : hasSavedTilt
                ? 'bg-blue-50 text-blue-700 border-blue-400 hover:bg-blue-600 hover:text-white hover:border-blue-600'
                : 'bg-white text-gray-600 border-gray-300 hover:text-blue-600 hover:border-blue-500 hover:scale-105'
            }`}
          >
            <RotateCw className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
          </button>

          {/* Compact Floating Angle Pill — ONLY visible while actively dragging */}
          {isDragging && (
            <div
              className={`absolute left-full ml-2 px-2 py-0.5 rounded-md text-[11px] font-mono font-medium tabular-nums whitespace-nowrap shadow-md pointer-events-none ${
                snappedToZero
                  ? 'bg-emerald-600 text-white'
                  : 'bg-gray-900/90 text-white'
              }`}
            >
              {formattedAngle}
              {snappedToZero ? ' · 已水平' : ''}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
