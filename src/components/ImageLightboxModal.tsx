import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crop,
  Maximize,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ImageAssetRuntime } from '../types/editor';

interface ImageLightboxModalProps {
  assetId: string;
  orderedAssetIds: string[];
  assets: Record<string, ImageAssetRuntime>;
  onClose: () => void;
  onSelectAsset: (assetId: string) => void;
  onEditAsset: (assetId: string) => void;
  onQuickRotate: (assetId: string) => Promise<void>;
}

export const ImageLightboxModal: React.FC<ImageLightboxModalProps> = ({
  assetId,
  orderedAssetIds,
  assets,
  onClose,
  onSelectAsset,
  onEditAsset,
  onQuickRotate,
}) => {
  const [zoomMode, setZoomMode] = useState<'fit' | 'custom'>('fit');
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isRotating, setIsRotating] = useState(false);

  const panDragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const validIds = orderedAssetIds.filter((id) => Boolean(assets[id]));
  const currentIndex = validIds.indexOf(assetId);
  const asset = assets[assetId];

  // Reset zoom/pan when switching images
  useEffect(() => {
    setZoomMode('fit');
    setZoomScale(1);
    setPan({ x: 0, y: 0 });
  }, [assetId]);

  const handlePrev = () => {
    if (validIds.length <= 1 || currentIndex <= 0) return;
    onSelectAsset(validIds[currentIndex - 1]);
  };

  const handleNext = () => {
    if (validIds.length <= 1 || currentIndex >= validIds.length - 1) return;
    onSelectAsset(validIds[currentIndex + 1]);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') handlePrev();
      if (e.key === 'ArrowRight') handleNext();
      if (e.key === '+' || e.key === '=') {
        setZoomMode('custom');
        setZoomScale((s) => Math.min(4, Number((s + 0.25).toFixed(2))));
      }
      if (e.key === '-') {
        setZoomMode('custom');
        setZoomScale((s) => Math.max(0.25, Number((s - 0.25).toFixed(2))));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!asset) return null;

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.2 : -0.2;
    setZoomMode('custom');
    setZoomScale((prev) => Math.max(0.3, Math.min(4, Number((prev + delta).toFixed(2)))));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (zoomMode === 'fit' && zoomScale <= 1) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    panDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!panDragRef.current) return;
    setPan({
      x: panDragRef.current.origX + (e.clientX - panDragRef.current.startX),
      y: panDragRef.current.origY + (e.clientY - panDragRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    panDragRef.current = null;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-gray-950/92 flex flex-col select-none"
      role="dialog"
      aria-modal="true"
      aria-label="高清图片预览"
    >
      {/* Top Bar */}
      <div className="px-5 py-3 bg-gray-950/80 border-b border-white/10 flex items-center justify-between gap-4 text-white shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {validIds.length > 1 && currentIndex >= 0 && (
            <span className="text-xs font-medium text-blue-400 tabular-nums whitespace-nowrap">
              第 {currentIndex + 1} / {validIds.length} 张
            </span>
          )}
          <span className="text-sm font-medium truncate">{asset.name}</span>
          <span className="hidden sm:inline text-xs text-gray-400 font-mono tabular-nums whitespace-nowrap">
            {asset.processedWidth} × {asset.processedHeight} px
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onEditAsset(asset.id);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors whitespace-nowrap"
          >
            <Crop className="w-3.5 h-3.5" />
            编辑图片
          </button>
          <button
            type="button"
            disabled={isRotating}
            onClick={async () => {
              setIsRotating(true);
              try {
                await onQuickRotate(asset.id);
              } finally {
                setIsRotating(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isRotating ? 'animate-spin' : ''}`} />
            旋转 90°
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭预览"
            className="p-2 text-gray-300 hover:text-white hover:bg-white/15 rounded-lg transition-colors ml-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Viewport */}
      <div
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className={`relative flex-1 min-h-0 overflow-hidden flex items-center justify-center p-6 ${
          zoomMode === 'custom' ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        {/* Left/Right Navigation Arrows */}
        {validIds.length > 1 && currentIndex > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handlePrev();
            }}
            className="absolute left-4 z-20 p-3 rounded-full bg-black/50 hover:bg-black/75 text-white border border-white/15 transition-colors"
            title="上一张（←）"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        {validIds.length > 1 && currentIndex < validIds.length - 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleNext();
            }}
            className="absolute right-4 z-20 p-3 rounded-full bg-black/50 hover:bg-black/75 text-white border border-white/15 transition-colors"
            title="下一张（→）"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}

        <img
          src={asset.processedUrl}
          alt={asset.name}
          referrerPolicy="no-referrer"
          draggable={false}
          style={
            zoomMode === 'fit'
              ? { maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }
              : {
                  width: `${Math.round(asset.processedWidth * zoomScale)}px`,
                  height: `${Math.round(asset.processedHeight * zoomScale)}px`,
                  maxWidth: 'none',
                  maxHeight: 'none',
                  transform: `translate(${pan.x}px, ${pan.y}px)`,
                }
          }
          className="rounded shadow-2xl transition-[max-width,max-height] duration-150"
        />
      </div>

      {/* Bottom Zoom Controls & Multi-image Strip */}
      <div className="px-5 py-3 bg-gray-950/85 border-t border-white/10 flex flex-col items-center gap-3 shrink-0">
        <div className="flex items-center gap-1.5 text-xs text-gray-200">
          <button
            type="button"
            onClick={() => {
              setZoomMode('custom');
              setZoomScale((s) => Math.max(0.25, Number((s - 0.25).toFixed(2))));
            }}
            className="p-1.5 hover:bg-white/10 rounded-md transition-colors"
            title="缩小"
          >
            <ZoomOut className="w-4 h-4" />
          </button>

          <span className="w-16 text-center font-mono tabular-nums">
            {zoomMode === 'fit' ? '适应窗口' : `${Math.round(zoomScale * 100)}%`}
          </span>

          <button
            type="button"
            onClick={() => {
              setZoomMode('custom');
              setZoomScale((s) => Math.min(4, Number((s + 0.25).toFixed(2))));
            }}
            className="p-1.5 hover:bg-white/10 rounded-md transition-colors"
            title="放大查看公式细节"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <div className="w-px h-4 bg-white/15 mx-1.5" />

          <button
            type="button"
            onClick={() => {
              setZoomMode('fit');
              setZoomScale(1);
              setPan({ x: 0, y: 0 });
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
              zoomMode === 'fit'
                ? 'bg-blue-600 text-white'
                : 'hover:bg-white/10 text-gray-200'
            }`}
          >
            <Maximize className="w-3.5 h-3.5" />
            适应窗口
          </button>

          <button
            type="button"
            onClick={() => {
              setZoomMode('custom');
              setZoomScale(1);
              setPan({ x: 0, y: 0 });
            }}
            className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
              zoomMode === 'custom' && zoomScale === 1
                ? 'bg-blue-600 text-white'
                : 'hover:bg-white/10 text-gray-200'
            }`}
          >
            1:1 原始清晰度
          </button>
        </div>

        {validIds.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-0.5">
            {validIds.map((id, idx) => {
              const item = assets[id];
              const active = id === assetId;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectAsset(id)}
                  className={`relative w-14 h-14 rounded-md overflow-hidden border-2 transition-all shrink-0 bg-gray-900 ${
                    active
                      ? 'border-blue-500 ring-2 ring-blue-500/40'
                      : 'border-transparent opacity-60 hover:opacity-100'
                  }`}
                >
                  <img
                    src={item.processedUrl}
                    alt={item.name}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute bottom-0 inset-x-0 bg-black/70 text-[10px] text-white text-center tabular-nums">
                    {idx + 1}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
