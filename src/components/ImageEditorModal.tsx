import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FlipHorizontal2,
  FlipVertical2,
  Loader2,
  Lock,
  Maximize,
  RotateCcw,
  RotateCw,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
  RefreshCcw,
} from 'lucide-react';
import type {
  AspectRatioPreset,
  ImageAssetRuntime,
  ImageCropRect,
  ImageEditParams,
} from '../types/editor';
import {
  DEFAULT_CROP_RECT,
  createDefaultEditParams,
  flipEditParams,
  getAspectRatioValue,
  getBaseCanvasSize,
  isEditParamsModified,
  loadImageFromBlob,
  renderTransformedBaseCanvas,
  rotateEditParams90,
} from '../utils/imageProcessor';

interface ImageEditorModalProps {
  asset: ImageAssetRuntime;
  displayWidth?: number;
  onClose: () => void;
  onApply: (
    nextParams: ImageEditParams,
    nextDisplayWidth?: number
  ) => Promise<void>;
}

const ASPECT_PRESETS: Array<{ id: AspectRatioPreset; label: string }> = [
  { id: 'free', label: '自由裁切' },
  { id: 'original', label: '原图比例' },
  { id: '1:1', label: '1 : 1' },
  { id: '16:9', label: '16 : 9' },
  { id: '9:16', label: '9 : 16' },
  { id: 'a4', label: 'A4 纸张' },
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

const MIN_CROP_FRAC = 0.06;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const ImageEditorModal: React.FC<ImageEditorModalProps> = ({
  asset,
  displayWidth,
  onClose,
  onApply,
}) => {
  const [params, setParams] = useState<ImageEditParams>(() => ({
    ...asset.editParams,
    crop: { ...asset.editParams.crop },
  }));
  const [draftDisplayWidth, setDraftDisplayWidth] = useState<number | undefined>(
    displayWidth
  );
  const [canvasZoom, setCanvasZoom] = useState<number>(1);
  const [isApplying, setIsApplying] = useState(false);
  const [isAdjustingAngle, setIsAdjustingAngle] = useState(false);
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({
    w: 520,
    h: 400,
  });

  const stageWrapRef = useRef<HTMLDivElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const cropBoxRef = useRef<HTMLDivElement>(null);

  const dragRef = useRef<{
    handle: DragHandle;
    startClientX: number;
    startClientY: number;
    startCrop: ImageCropRect;
    boxPixelW: number;
    boxPixelH: number;
  } | null>(null);

  // Load original unmodified image blob for non-destructive editing
  useEffect(() => {
    let cancelled = false;
    loadImageFromBlob(asset.originalBlob)
      .then((img) => {
        if (!cancelled) setSourceImg(img);
      })
      .catch((err) => {
        console.error('Failed to load original image for editor:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [asset.originalBlob]);

  // Measure available dark studio viewport to compute "Fit" stage size
  const updateStageBounds = useCallback(() => {
    if (!stageWrapRef.current || !sourceImg) return;
    const rect = stageWrapRef.current.getBoundingClientRect();
    const availW = Math.max(240, rect.width - 64);
    const availH = Math.max(220, rect.height - 88);

    const rotBound = getBaseCanvasSize(
      sourceImg.naturalWidth || asset.originalWidth,
      sourceImg.naturalHeight || asset.originalHeight,
      params.rotation90
    );
    const scale = Math.min(availW / rotBound.width, availH / rotBound.height, 1.25);
    setStageSize({
      w: Math.max(120, Math.round(rotBound.width * scale)),
      h: Math.max(120, Math.round(rotBound.height * scale)),
    });
  }, [
    sourceImg,
    asset.originalWidth,
    asset.originalHeight,
    params.rotation90,
  ]);

  useEffect(() => {
    updateStageBounds();
    window.addEventListener('resize', updateStageBounds);
    return () => window.removeEventListener('resize', updateStageBounds);
  }, [updateStageBounds]);

  // Full resolution base dimensions (aspect ratio preserved during fine-angle straightening)
  const rotatedFullSize = useMemo(() => {
    const srcW = sourceImg?.naturalWidth || asset.originalWidth;
    const srcH = sourceImg?.naturalHeight || asset.originalHeight;
    return getBaseCanvasSize(srcW, srcH, params.rotation90);
  }, [
    sourceImg,
    asset.originalWidth,
    asset.originalHeight,
    params.rotation90,
  ]);

  // Real-time natural cropped pixel dimensions
  const croppedNaturalPx = useMemo(() => {
    return {
      width: Math.max(16, Math.round(params.crop.width * rotatedFullSize.width)),
      height: Math.max(16, Math.round(params.crop.height * rotatedFullSize.height)),
    };
  }, [params.crop.width, params.crop.height, rotatedFullSize]);

  const effectiveOutputW = params.outputWidth ?? croppedNaturalPx.width;
  const effectiveOutputH = params.outputHeight ?? croppedNaturalPx.height;

  const [widthDraft, setWidthDraft] = useState<string>(String(effectiveOutputW));
  const [heightDraft, setHeightDraft] = useState<string>(String(effectiveOutputH));

  useEffect(() => {
    setWidthDraft(String(effectiveOutputW));
    setHeightDraft(String(effectiveOutputH));
  }, [effectiveOutputW, effectiveOutputH]);

  // Draw live rotated & flipped image on preview canvas
  useEffect(() => {
    if (!sourceImg || !previewCanvasRef.current) return;
    const baseCanvas = renderTransformedBaseCanvas(sourceImg, params, 1280);
    const target = previewCanvasRef.current;
    target.width = baseCanvas.width;
    target.height = baseCanvas.height;
    const ctx = target.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, target.width, target.height);
      ctx.drawImage(baseCanvas, 0, 0);
    }
  }, [
    sourceImg,
    params.rotation90,
    params.fineAngle,
    params.flipH,
    params.flipV,
  ]);

  // Keyboard Escape to close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const applyAspectPreset = (preset: AspectRatioPreset) => {
    const targetRatio = getAspectRatioValue(
      preset,
      rotatedFullSize.width,
      rotatedFullSize.height
    );
    if (!targetRatio) {
      setParams((prev) => ({ ...prev, aspectPreset: preset }));
      return;
    }

    // Fit largest centered crop rectangle matching targetRatio inside current crop center
    const stageRatio = rotatedFullSize.width / rotatedFullSize.height;
    // Normalized w_norm / h_norm = targetRatio / stageRatio
    const normRatio = targetRatio / stageRatio;

    setParams((prev) => {
      const cx = prev.crop.x + prev.crop.width / 2;
      const cy = prev.crop.y + prev.crop.height / 2;

      let nextW = prev.crop.width;
      let nextH = nextW / normRatio;
      if (nextH > 1) {
        nextH = 1;
        nextW = nextH * normRatio;
      }
      if (nextW > 1) {
        nextW = 1;
        nextH = nextW / normRatio;
      }

      const nextX = clamp(cx - nextW / 2, 0, 1 - nextW);
      const nextY = clamp(cy - nextH / 2, 0, 1 - nextH);

      return {
        ...prev,
        aspectPreset: preset,
        crop: { x: nextX, y: nextY, width: nextW, height: nextH },
        outputWidth: null,
        outputHeight: null,
      };
    });
  };

  const handleCropPointerDown = (e: React.PointerEvent, handle: DragHandle) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const boxRect = cropBoxRef.current?.getBoundingClientRect();
    if (!boxRect || boxRect.width <= 0 || boxRect.height <= 0) return;

    dragRef.current = {
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCrop: { ...params.crop },
      boxPixelW: boxRect.width,
      boxPixelH: boxRect.height,
    };
  };

  const handleCropPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    e.preventDefault();

    const dxNorm = (e.clientX - drag.startClientX) / drag.boxPixelW;
    const dyNorm = (e.clientY - drag.startClientY) / drag.boxPixelH;
    const sc = drag.startCrop;

    if (drag.handle === 'move') {
      const nextX = clamp(sc.x + dxNorm, 0, 1 - sc.width);
      const nextY = clamp(sc.y + dyNorm, 0, 1 - sc.height);
      setParams((prev) => ({
        ...prev,
        crop: { ...prev.crop, x: nextX, y: nextY },
      }));
      return;
    }

    const lockedRatio = getAspectRatioValue(
      params.aspectPreset,
      rotatedFullSize.width,
      rotatedFullSize.height
    );
    const stageRatio = rotatedFullSize.width / rotatedFullSize.height;
    const normRatio = lockedRatio ? lockedRatio / stageRatio : null;

    let left = sc.x;
    let right = sc.x + sc.width;
    let top = sc.y;
    let bottom = sc.y + sc.height;

    if (drag.handle.includes('w')) {
      left = clamp(sc.x + dxNorm, 0, right - MIN_CROP_FRAC);
    }
    if (drag.handle.includes('e')) {
      right = clamp(sc.x + sc.width + dxNorm, left + MIN_CROP_FRAC, 1);
    }
    if (drag.handle.includes('n')) {
      top = clamp(sc.y + dyNorm, 0, bottom - MIN_CROP_FRAC);
    }
    if (drag.handle.includes('s')) {
      bottom = clamp(sc.y + sc.height + dyNorm, top + MIN_CROP_FRAC, 1);
    }

    if (normRatio) {
      let w = right - left;
      let h = bottom - top;

      if (drag.handle === 'n' || drag.handle === 's') {
        w = h * normRatio;
        const cx = (left + right) / 2;
        left = clamp(cx - w / 2, 0, 1 - MIN_CROP_FRAC);
        right = Math.min(1, left + w);
        w = right - left;
        h = w / normRatio;
        if (drag.handle === 'n') top = bottom - h;
        else bottom = top + h;
      } else {
        h = w / normRatio;
        if (drag.handle.includes('n')) {
          top = bottom - h;
          if (top < 0) {
            top = 0;
            h = bottom;
            w = h * normRatio;
            if (drag.handle.includes('w')) left = right - w;
            else right = left + w;
          }
        } else {
          bottom = top + h;
          if (bottom > 1) {
            bottom = 1;
            h = 1 - top;
            w = h * normRatio;
            if (drag.handle.includes('w')) left = right - w;
            else right = left + w;
          }
        }
      }
    }

    setParams((prev) => ({
      ...prev,
      crop: {
        x: clamp(left, 0, 1 - MIN_CROP_FRAC),
        y: clamp(top, 0, 1 - MIN_CROP_FRAC),
        width: clamp(right - left, MIN_CROP_FRAC, 1),
        height: clamp(bottom - top, MIN_CROP_FRAC, 1),
      },
      outputWidth: null,
      outputHeight: null,
    }));
  };

  const handleCropPointerUp = () => {
    dragRef.current = null;
  };

  const handleOutputWidthChange = (valStr: string) => {
    const val = parseInt(valStr, 10);
    if (Number.isNaN(val) || val <= 0) return;
    const clampedW = clamp(val, 32, 4096);
    setParams((prev) => {
      if (prev.lockAspect) {
        const ratio = croppedNaturalPx.width / Math.max(1, croppedNaturalPx.height);
        return {
          ...prev,
          outputWidth: clampedW,
          outputHeight: Math.max(32, Math.round(clampedW / ratio)),
        };
      }
      return {
        ...prev,
        outputWidth: clampedW,
        outputHeight: prev.outputHeight ?? croppedNaturalPx.height,
      };
    });
  };

  const handleOutputHeightChange = (valStr: string) => {
    const val = parseInt(valStr, 10);
    if (Number.isNaN(val) || val <= 0) return;
    const clampedH = clamp(val, 32, 4096);
    setParams((prev) => {
      if (prev.lockAspect) {
        const ratio = croppedNaturalPx.width / Math.max(1, croppedNaturalPx.height);
        return {
          ...prev,
          outputHeight: clampedH,
          outputWidth: Math.max(32, Math.round(clampedH * ratio)),
        };
      }
      return {
        ...prev,
        outputHeight: clampedH,
        outputWidth: prev.outputWidth ?? croppedNaturalPx.width,
      };
    });
  };

  const handleResetToOriginal = () => {
    setParams(createDefaultEditParams());
    setCanvasZoom(1);
  };

  const handleConfirmApply = async () => {
    setIsApplying(true);
    try {
      await onApply(params, draftDisplayWidth);
      onClose();
    } finally {
      setIsApplying(false);
    }
  };

  const modified = isEditParamsModified(params);
  const zoomedW = Math.round(stageSize.w * canvasZoom);
  const zoomedH = Math.round(stageSize.h * canvasZoom);

  return (
    <div
      className="fixed inset-0 z-50 bg-gray-950/70 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="图片编辑工作台"
    >
      <div className="w-full max-w-[1180px] h-[88vh] max-h-[860px] bg-white rounded-xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between gap-4 bg-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="text-base font-semibold text-gray-900 whitespace-nowrap">
              图片编辑
            </h2>
            <span className="text-gray-300" aria-hidden="true">
              /
            </span>
            <span className="text-sm text-gray-500 truncate">{asset.name}</span>
            <span className="hidden md:inline text-xs text-gray-400 tabular-nums whitespace-nowrap">
              原图 {asset.originalWidth} × {asset.originalHeight} px
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetToOriginal}
              disabled={!modified && canvasZoom === 1}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 border border-gray-200 rounded-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              title="清除全部裁切、旋转与缩放修改，恢复上传原图"
            >
              <RefreshCcw className="w-3.5 h-3.5" />
              恢复原图
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors whitespace-nowrap"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleConfirmApply}
              disabled={isApplying || !sourceImg}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shadow-xs"
            >
              {isApplying ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  正在处理...
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  应用修改
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭弹窗"
              className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors ml-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Workspace Split: Left Dark Canvas + Right Controls */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          {/* Left / Center Dark Interactive Canvas */}
          <div
            ref={stageWrapRef}
            className="relative flex-1 min-h-[300px] bg-[#14171F] overflow-auto flex items-center justify-center p-8 select-none"
          >
            {!sourceImg ? (
              <div className="flex flex-col items-center gap-2 text-gray-400 text-xs">
                <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
                <span>正在加载原图画布...</span>
              </div>
            ) : (
              <div
                ref={cropBoxRef}
                style={{ width: `${zoomedW}px`, height: `${zoomedH}px` }}
                className="relative shrink-0 shadow-2xl ring-1 ring-white/10 bg-white"
              >
                {/* Live Rotated & Flipped Preview Canvas */}
                <canvas
                  ref={previewCanvasRef}
                  className="block w-full h-full pointer-events-none"
                />

                {/* 4 Translucent Scrim Regions Outside Crop Area */}
                <div
                  className="absolute left-0 right-0 top-0 bg-black/60 pointer-events-none"
                  style={{ height: `${params.crop.y * 100}%` }}
                />
                <div
                  className="absolute left-0 right-0 bottom-0 bg-black/60 pointer-events-none"
                  style={{
                    height: `${Math.max(0, (1 - params.crop.y - params.crop.height) * 100)}%`,
                  }}
                />
                <div
                  className="absolute left-0 bg-black/60 pointer-events-none"
                  style={{
                    top: `${params.crop.y * 100}%`,
                    height: `${params.crop.height * 100}%`,
                    width: `${params.crop.x * 100}%`,
                  }}
                />
                <div
                  className="absolute right-0 bg-black/60 pointer-events-none"
                  style={{
                    top: `${params.crop.y * 100}%`,
                    height: `${params.crop.height * 100}%`,
                    width: `${Math.max(0, (1 - params.crop.x - params.crop.width) * 100)}%`,
                  }}
                />

                {/* Interactive Crop Frame */}
                <div
                  onPointerDown={(e) => handleCropPointerDown(e, 'move')}
                  onPointerMove={handleCropPointerMove}
                  onPointerUp={handleCropPointerUp}
                  style={{
                    left: `${params.crop.x * 100}%`,
                    top: `${params.crop.y * 100}%`,
                    width: `${params.crop.width * 100}%`,
                    height: `${params.crop.height * 100}%`,
                  }}
                  className="absolute border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.35)] cursor-move"
                >
                  {/* Rule of Thirds Grid (and extra straightening grid while rotating) */}
                  <div className="absolute inset-0 pointer-events-none">
                    <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/35" />
                    <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/35" />
                    <div className="absolute top-1/3 left-0 right-0 h-px bg-white/35" />
                    <div className="absolute top-2/3 left-0 right-0 h-px bg-white/35" />

                    {isAdjustingAngle && (
                      <>
                        <div className="absolute left-1/6 top-0 bottom-0 w-px bg-blue-300/35" />
                        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-blue-300/45" />
                        <div className="absolute left-5/6 top-0 bottom-0 w-px bg-blue-300/35" />
                        <div className="absolute top-1/6 left-0 right-0 h-px bg-blue-300/35" />
                        <div className="absolute top-1/2 left-0 right-0 h-px bg-blue-300/45" />
                        <div className="absolute top-5/6 left-0 right-0 h-px bg-blue-300/35" />
                      </>
                    )}
                  </div>

                  {/* Live Cropped Dimension Chip inside top-left of crop box */}
                  <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/65 text-white text-[10px] font-mono tabular-nums pointer-events-none">
                    {croppedNaturalPx.width} × {croppedNaturalPx.height} px
                  </div>

                  {/* 4 Corner Handles (Pintura L-style crisp white grips) */}
                  {(
                    [
                      { h: 'nw', cls: '-top-2 -left-2 cursor-nwse-resize' },
                      { h: 'ne', cls: '-top-2 -right-2 cursor-nesw-resize' },
                      { h: 'sw', cls: '-bottom-2 -left-2 cursor-nesw-resize' },
                      { h: 'se', cls: '-bottom-2 -right-2 cursor-nwse-resize' },
                    ] as const
                  ).map(({ h, cls }) => (
                    <div
                      key={h}
                      onPointerDown={(e) => handleCropPointerDown(e, h)}
                      onPointerMove={handleCropPointerMove}
                      onPointerUp={handleCropPointerUp}
                      className={`absolute ${cls} w-4 h-4 bg-white border-2 border-blue-600 rounded-[2px] shadow-md z-20`}
                    />
                  ))}

                  {/* 4 Edge Midpoint Handles */}
                  {(
                    [
                      { h: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2 w-8 h-2.5 cursor-ns-resize' },
                      { h: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2 w-8 h-2.5 cursor-ns-resize' },
                      { h: 'w', cls: '-left-1.5 top-1/2 -translate-y-1/2 w-2.5 h-8 cursor-ew-resize' },
                      { h: 'e', cls: '-right-1.5 top-1/2 -translate-y-1/2 w-2.5 h-8 cursor-ew-resize' },
                    ] as const
                  ).map(({ h, cls }) => (
                    <div
                      key={h}
                      onPointerDown={(e) => handleCropPointerDown(e, h)}
                      onPointerMove={handleCropPointerMove}
                      onPointerUp={handleCropPointerUp}
                      className={`absolute ${cls} bg-white border border-blue-600 rounded-full shadow z-10`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Floating Bottom Canvas Zoom Bar (explicitly separated from export pixel size!) */}
            <div className="fixed lg:absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1F2430]/95 border border-white/10 text-gray-200 shadow-lg text-xs select-none">
              <span className="text-[11px] text-gray-400 pr-1.5 border-r border-white/10 whitespace-nowrap">
                画布预览缩放
              </span>
              <button
                type="button"
                onClick={() => setCanvasZoom((z) => clamp(Number((z - 0.25).toFixed(2)), 0.5, 2.5))}
                className="p-1 hover:bg-white/10 rounded transition-colors"
                title="缩小画布"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="w-11 text-center font-mono tabular-nums text-[11px]">
                {Math.round(canvasZoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setCanvasZoom((z) => clamp(Number((z + 0.25).toFixed(2)), 0.5, 2.5))}
                className="p-1 hover:bg-white/10 rounded transition-colors"
                title="放大画布"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCanvasZoom(1)}
                className="inline-flex items-center gap-1 px-2 py-0.5 ml-1 text-[11px] hover:bg-white/10 rounded transition-colors whitespace-nowrap"
                title="恢复适应画布窗口"
              >
                <Maximize className="w-3 h-3" />
                适应
              </button>
            </div>
          </div>

          {/* Right Inspector Sidebar */}
          <aside className="w-full lg:w-[340px] border-t lg:border-t-0 lg:border-l border-gray-200 bg-white overflow-y-auto shrink-0 divide-y divide-gray-100">
            {/* Section 1: Crop Ratio */}
            <div className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-semibold text-gray-900">裁切比例</h3>
                <button
                  type="button"
                  onClick={() =>
                    setParams((prev) => ({
                      ...prev,
                      aspectPreset: 'free',
                      crop: { ...DEFAULT_CROP_RECT },
                      outputWidth: null,
                      outputHeight: null,
                    }))
                  }
                  className="text-[11px] text-blue-600 hover:text-blue-700 font-medium"
                >
                  重置选区
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {ASPECT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyAspectPreset(preset.id)}
                    className={`px-2 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      params.aspectPreset === preset.id
                        ? 'bg-blue-50 border-blue-500 text-blue-700'
                        : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <p className="mt-2.5 text-[11px] text-gray-500 leading-relaxed">
                默认自由裁切：拖动白色四角或四边即可裁去桌面边缘，拖动框内可微调取景位置。
              </p>
            </div>

            {/* Section 2: Rotation, Straightening & Flip */}
            <div className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-semibold text-gray-900">旋转与纠偏</h3>
                <button
                  type="button"
                  onClick={() =>
                    setParams((prev) => ({
                      ...prev,
                      rotation90: 0,
                      fineAngle: 0,
                      flipH: false,
                      flipV: false,
                    }))
                  }
                  className="text-[11px] text-blue-600 hover:text-blue-700 font-medium"
                >
                  重置角度与翻转
                </button>
              </div>

              {/* 90-degree & Flip Quick Buttons */}
              <div className="grid grid-cols-4 gap-1.5 mb-4">
                <button
                  type="button"
                  onClick={() => setParams((prev) => rotateEditParams90(prev, -1))}
                  className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-700 transition-colors"
                  title="向左旋转 90°"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span className="text-[11px]">左旋 90°</span>
                </button>
                <button
                  type="button"
                  onClick={() => setParams((prev) => rotateEditParams90(prev, 1))}
                  className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-700 transition-colors"
                  title="向右旋转 90°"
                >
                  <RotateCw className="w-4 h-4" />
                  <span className="text-[11px]">右旋 90°</span>
                </button>
                <button
                  type="button"
                  onClick={() => setParams((prev) => flipEditParams(prev, 'h'))}
                  className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border transition-colors ${
                    params.flipH
                      ? 'bg-blue-50 border-blue-500 text-blue-700'
                      : 'border-gray-200 hover:bg-gray-50 text-gray-700'
                  }`}
                  title="水平镜像翻转（修复自拍镜像反字）"
                >
                  <FlipHorizontal2 className="w-4 h-4" />
                  <span className="text-[11px]">水平翻转</span>
                </button>
                <button
                  type="button"
                  onClick={() => setParams((prev) => flipEditParams(prev, 'v'))}
                  className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border transition-colors ${
                    params.flipV
                      ? 'bg-blue-50 border-blue-500 text-blue-700'
                      : 'border-gray-200 hover:bg-gray-50 text-gray-700'
                  }`}
                  title="垂直上下翻转"
                >
                  <FlipVertical2 className="w-4 h-4" />
                  <span className="text-[11px]">垂直翻转</span>
                </button>
              </div>

              {/* Fine Angle Straightening Slider + Numeric Input */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="fine-angle-slider"
                    className="text-xs text-gray-600"
                  >
                    任意角度微调
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={-45}
                      max={45}
                      step={0.5}
                      value={params.fineAngle}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v)) {
                          setParams((prev) => ({
                            ...prev,
                            fineAngle: clamp(v, -45, 45),
                          }));
                        }
                      }}
                      className="w-16 px-2 py-1 text-xs text-right font-mono tabular-nums border border-gray-200 rounded-md focus:outline-none focus:border-blue-500"
                    />
                    <span className="text-xs text-gray-400">°</span>
                    {params.fineAngle !== 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setParams((prev) => ({ ...prev, fineAngle: 0 }))
                        }
                        className="text-[11px] text-blue-600 hover:underline ml-1"
                      >
                        归零
                      </button>
                    )}
                  </div>
                </div>
                <input
                  id="fine-angle-slider"
                  type="range"
                  min={-45}
                  max={45}
                  step={0.5}
                  value={params.fineAngle}
                  onPointerDown={() => setIsAdjustingAngle(true)}
                  onPointerUp={() => setIsAdjustingAngle(false)}
                  onChange={(e) =>
                    setParams((prev) => ({
                      ...prev,
                      fineAngle: parseFloat(e.target.value),
                    }))
                  }
                  className="w-full precision-slider"
                />
                <div className="flex justify-between text-[10px] text-gray-400 font-mono tabular-nums">
                  <span>-45°</span>
                  <span>0°</span>
                  <span>+45°</span>
                </div>
                <p className="text-[11px] text-gray-500 leading-relaxed">
                  微调倾斜角度时自动扩展纸面边界，避免裁断角落的题号与公式步骤。
                </p>
              </div>
            </div>

            {/* Section 3: Actual Export Pixel Dimensions vs Rich Text Display Width */}
            <div className="p-5 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-semibold text-gray-900">
                    导出图片实际像素尺寸
                  </h3>
                  {(params.outputWidth !== null || params.outputHeight !== null) && (
                    <button
                      type="button"
                      onClick={() =>
                        setParams((prev) => ({
                          ...prev,
                          outputWidth: null,
                          outputHeight: null,
                        }))
                      }
                      className="text-[11px] text-blue-600 hover:underline"
                    >
                      恢复裁切尺寸
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <label className="block text-[11px] text-gray-500 mb-1">
                      宽度 (px)
                    </label>
                    <input
                      type="number"
                      min={32}
                      max={4096}
                      value={widthDraft}
                      onChange={(e) => {
                        setWidthDraft(e.target.value);
                        const n = parseInt(e.target.value, 10);
                        if (!Number.isNaN(n) && n >= 32) {
                          handleOutputWidthChange(e.target.value);
                        }
                      }}
                      onBlur={() => {
                        const n = parseInt(widthDraft, 10);
                        if (Number.isNaN(n) || n < 32) {
                          setWidthDraft(String(effectiveOutputW));
                        } else {
                          handleOutputWidthChange(widthDraft);
                        }
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-gray-200 rounded-md focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setParams((prev) => ({ ...prev, lockAspect: !prev.lockAspect }))
                    }
                    className={`mt-5 p-2 rounded-md border transition-colors ${
                      params.lockAspect
                        ? 'bg-blue-50 border-blue-200 text-blue-700'
                        : 'bg-amber-50 border-amber-300 text-amber-700'
                    }`}
                    title={
                      params.lockAspect
                        ? '已锁定宽高比（点击可解除，进入高级不等比缩放）'
                        : '已解除宽高比锁定（不等比拉伸模式）'
                    }
                  >
                    {params.lockAspect ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : (
                      <Unlock className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <div className="flex-1">
                    <label className="block text-[11px] text-gray-500 mb-1">
                      高度 (px)
                    </label>
                    <input
                      type="number"
                      min={32}
                      max={4096}
                      value={heightDraft}
                      onChange={(e) => {
                        setHeightDraft(e.target.value);
                        const n = parseInt(e.target.value, 10);
                        if (!Number.isNaN(n) && n >= 32) {
                          handleOutputHeightChange(e.target.value);
                        }
                      }}
                      onBlur={() => {
                        const n = parseInt(heightDraft, 10);
                        if (Number.isNaN(n) || n < 32) {
                          setHeightDraft(String(effectiveOutputH));
                        } else {
                          handleOutputHeightChange(heightDraft);
                        }
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-gray-200 rounded-md focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="mt-1.5 text-[11px] text-gray-500">
                  {params.lockAspect
                    ? '默认锁定等比缩放，防止手写字迹与图表变形。'
                    : '高级选项：已解除宽高比锁定，可自定义不等比像素尺寸。'}
                </div>
              </div>

              {/* Editor Display Size (separate from actual pixel size and canvas zoom) */}
              {typeof draftDisplayWidth === 'number' && (
                <div className="pt-3 border-t border-gray-100">
                  <div className="flex items-center justify-between mb-1.5">
                    <h4 className="text-xs font-semibold text-gray-900">
                      正文排版显示宽度
                    </h4>
                    <span className="text-xs font-mono tabular-nums text-gray-600">
                      {draftDisplayWidth} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={120}
                    max={840}
                    step={10}
                    value={draftDisplayWidth}
                    onChange={(e) =>
                      setDraftDisplayWidth(parseInt(e.target.value, 10))
                    }
                    className="w-full precision-slider"
                  />
                  <div className="mt-1 text-[11px] text-gray-400">
                    仅影响在富文本中的排版占位宽度，不降低导出清晰度。
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
