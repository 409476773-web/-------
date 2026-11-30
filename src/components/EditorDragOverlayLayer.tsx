import React, { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { GripVertical, Image as ImageIcon } from 'lucide-react';
import type {
  ActiveCustomDrag,
  DocumentBlockSummary,
  ImageAssetRuntime,
  WrapDropPlacement,
} from '../types/editor';

interface EditorDragOverlayLayerProps {
  editor: Editor | null;
  activeDrag: ActiveCustomDrag | null;
  documentBlocks: DocumentBlockSummary[];
  assets: Record<string, ImageAssetRuntime>;
  onCancel: () => void;
  onDropGap: (fromBlockIndex: number, targetGapIndex: number) => void;
  onDropWrapAnchor: (
    sourcePos: number,
    targetBlockIndex: number,
    placement: WrapDropPlacement,
    assetId?: string
  ) => void;
}

interface GapTarget {
  gapIndex: number;
  y: number;
  left: number;
  width: number;
}

interface WrapAnchorTarget {
  blockIndex: number;
  rect: DOMRect;
  placement: WrapDropPlacement;
  canWrap: boolean;
  previewText: string;
}

const PLACEMENT_LABELS: Record<WrapDropPlacement, string> = {
  before: '松手：独占一行 · 插在此段上方',
  after: '松手：独占一行 · 插在此段下方',
  'float-left': '松手：左侧环绕此段文字',
  'float-right': '松手：右侧环绕此段文字',
};

export const EditorDragOverlayLayer: React.FC<EditorDragOverlayLayerProps> = ({
  editor,
  activeDrag,
  documentBlocks,
  assets,
  onCancel,
  onDropGap,
  onDropWrapAnchor,
}) => {
  const [pointer, setPointer] = useState<{ x: number; y: number }>({
    x: activeDrag?.pointerX ?? 0,
    y: activeDrag?.pointerY ?? 0,
  });
  const [gapTarget, setGapTarget] = useState<GapTarget | null>(null);
  const [wrapTarget, setWrapTarget] = useState<WrapAnchorTarget | null>(null);

  useEffect(() => {
    if (!activeDrag || !editor) return;

    setPointer({ x: activeDrag.pointerX, y: activeDrag.pointerY });
    const proseMirrorEl = editor.view.dom as HTMLElement;

    let rafAutoScroll: number | null = null;
    let latestClientX = activeDrag.pointerX;
    let latestClientY = activeDrag.pointerY;

    const computeTargets = (clientX: number, clientY: number) => {
      const children = Array.from(proseMirrorEl.children) as HTMLElement[];
      if (children.length === 0) return;

      const editorRect = proseMirrorEl.getBoundingClientRect();

      if (activeDrag.mode === 'collapse') {
        // Snap to exact gap between top-level blocks (0..children.length)
        const candidates: Array<{ gapIndex: number; y: number }> = [];
        for (let i = 0; i < children.length; i++) {
          const r = children[i].getBoundingClientRect();
          if (i === 0) {
            candidates.push({ gapIndex: 0, y: r.top - 4 });
          } else {
            const prevR = children[i - 1].getBoundingClientRect();
            candidates.push({ gapIndex: i, y: (prevR.bottom + r.top) / 2 });
          }
          if (i === children.length - 1) {
            candidates.push({ gapIndex: children.length, y: r.bottom + 4 });
          }
        }

        let best = candidates[0];
        let minDist = Math.abs(clientY - best.y);
        for (const c of candidates) {
          const d = Math.abs(clientY - c.y);
          if (d < minDist) {
            minDist = d;
            best = c;
          }
        }

        setGapTarget({
          gapIndex: best.gapIndex,
          y: best.y,
          left: editorRect.left + 24,
          width: Math.max(200, editorRect.width - 48),
        });
        setWrapTarget(null);
        return;
      }

      // Scheme 4: Wrap Anchor mode — find hovered block & compute 4-zone spatial placement
      let hoveredIndex = -1;
      let nearestIndex = 0;
      let minCenterDist = Infinity;

      for (let i = 0; i < children.length; i++) {
        const r = children[i].getBoundingClientRect();
        if (clientY >= r.top - 8 && clientY <= r.bottom + 8) {
          hoveredIndex = i;
          break;
        }
        const centerY = (r.top + r.bottom) / 2;
        const dist = Math.abs(clientY - centerY);
        if (dist < minCenterDist) {
          minCenterDist = dist;
          nearestIndex = i;
        }
      }

      const targetIdx = hoveredIndex !== -1 ? hoveredIndex : nearestIndex;
      const targetEl = children[targetIdx];
      const rect = targetEl.getBoundingClientRect();
      const summary = documentBlocks[targetIdx];

      const isSingleImageDrag = activeDrag.sourceType !== 'imageGroup';
      const isTextParagraph =
        summary?.type === 'paragraph' || summary?.type === 'list';
      const canWrap = isSingleImageDrag && isTextParagraph;

      const relY = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
      const relX = rect.width > 0 ? (clientX - rect.left) / rect.width : 0.5;

      let placement: WrapDropPlacement;
      if (!canWrap) {
        placement = relY < 0.5 ? 'before' : 'after';
      } else if (relY < 0.24) {
        placement = 'before';
      } else if (relY > 0.76) {
        placement = 'after';
      } else if (relX < 0.5) {
        placement = 'float-left';
      } else {
        placement = 'float-right';
      }

      setWrapTarget({
        blockIndex: targetIdx,
        rect,
        placement,
        canWrap,
        previewText: summary?.previewText || `第 ${targetIdx + 1} 块`,
      });
      setGapTarget(null);
    };

    const tickAutoScroll = () => {
      const edge = 76;
      const vh = window.innerHeight;
      if (latestClientY < edge) {
        window.scrollBy(0, -10);
        computeTargets(latestClientX, latestClientY);
      } else if (latestClientY > vh - edge) {
        window.scrollBy(0, 10);
        computeTargets(latestClientX, latestClientY);
      }
      rafAutoScroll = window.requestAnimationFrame(tickAutoScroll);
    };

    // Wait 1 frame so CSS compact collapse finishes before initial measurement
    const initTimer = window.requestAnimationFrame(() => {
      computeTargets(latestClientX, latestClientY);
      rafAutoScroll = window.requestAnimationFrame(tickAutoScroll);
    });

    const handlePointerMove = (e: PointerEvent) => {
      latestClientX = e.clientX;
      latestClientY = e.clientY;
      setPointer({ x: e.clientX, y: e.clientY });
      computeTargets(e.clientX, e.clientY);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.cancelAnimationFrame(initTimer);
      if (rafAutoScroll !== null) window.cancelAnimationFrame(rafAutoScroll);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeDrag, editor, documentBlocks, onCancel]);

  // Separate pointerup listener with fresh gapTarget / wrapTarget closure
  useEffect(() => {
    if (!activeDrag) return;
    const handlePointerUp = () => {
      if (activeDrag.mode === 'collapse' && gapTarget) {
        onDropGap(activeDrag.sourceBlockIndex, gapTarget.gapIndex);
      } else if (activeDrag.mode === 'wrap-anchor' && wrapTarget) {
        onDropWrapAnchor(
          activeDrag.sourcePos,
          wrapTarget.blockIndex,
          wrapTarget.placement,
          activeDrag.assetId
        );
      } else {
        onCancel();
      }
    };

    window.addEventListener('pointerup', handlePointerUp, { once: true });
    window.addEventListener('pointercancel', onCancel, { once: true });
    return () => {
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [activeDrag, gapTarget, wrapTarget, onDropGap, onDropWrapAnchor, onCancel]);

  if (!activeDrag) return null;

  const dragAsset = activeDrag.assetId ? assets[activeDrag.assetId] : undefined;

  return (
    <div className="fixed inset-0 z-50 pointer-events-none select-none">
      {/* Top Banner Hint */}
      <div className="fixed top-16 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-gray-900/90 text-white text-xs font-medium shadow-lg flex items-center gap-2">
        <span>
          {activeDrag.mode === 'collapse'
            ? '紧凑折叠模式：大图已自动收起，拖至蓝色插入线松手即可排序'
            : '环绕落区定位：悬停任意段落的上/下/左/右侧，松手一步完成定位与环绕'}
        </span>
        <span className="text-gray-400">· Esc 取消</span>
      </div>

      {/* Scheme 2: Crisp Inter-Block Blue Drop Line */}
      {activeDrag.mode === 'collapse' && gapTarget && (
        <div
          style={{
            position: 'fixed',
            top: `${gapTarget.y}px`,
            left: `${gapTarget.left}px`,
            width: `${gapTarget.width}px`,
          }}
          className="-translate-y-1/2 flex items-center"
        >
          <div className="w-2.5 h-2.5 rounded-full bg-blue-600 ring-2 ring-white shadow-xs shrink-0" />
          <div className="h-[3px] flex-1 bg-blue-600 shadow-xs" />
          <div className="px-2 py-0.5 rounded bg-blue-600 text-white text-[11px] font-medium shadow-sm whitespace-nowrap">
            松手插入到此处
          </div>
          <div className="h-[3px] flex-1 bg-blue-600 shadow-xs" />
          <div className="w-2.5 h-2.5 rounded-full bg-blue-600 ring-2 ring-white shadow-xs shrink-0" />
        </div>
      )}

      {/* Scheme 4: 4-Zone Paragraph Wrap Blueprint Overlay */}
      {activeDrag.mode === 'wrap-anchor' && wrapTarget && (
        <div
          style={{
            position: 'fixed',
            top: `${wrapTarget.rect.top - 4}px`,
            left: `${wrapTarget.rect.left - 4}px`,
            width: `${wrapTarget.rect.width + 8}px`,
            height: `${wrapTarget.rect.height + 8}px`,
          }}
          className="rounded-lg border border-blue-300/90 bg-blue-50/15 transition-all duration-75"
        >
          {/* Top Block Insertion Strip */}
          <div
            className={`absolute inset-x-0 top-0 h-[24%] min-h-[18px] rounded-t-lg flex items-center justify-center transition-colors ${
              wrapTarget.placement === 'before'
                ? 'bg-blue-600/20 border-t-[3px] border-blue-600'
                : 'border-t border-dashed border-blue-300/60'
            }`}
          >
            {wrapTarget.placement === 'before' && (
              <span className="px-2 py-0.5 rounded bg-blue-600 text-white text-[11px] font-medium shadow-sm">
                {PLACEMENT_LABELS.before}
              </span>
            )}
          </div>

          {/* Left & Right Float Wrap Zones (only for text paragraphs) */}
          {wrapTarget.canWrap && (
            <>
              <div
                className={`absolute left-0 top-[24%] bottom-[24%] w-[44%] flex items-center justify-center transition-colors ${
                  wrapTarget.placement === 'float-left'
                    ? 'bg-blue-600/20 border-2 border-blue-600 rounded-md'
                    : 'border border-dashed border-blue-300/50 rounded-md'
                }`}
              >
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                    wrapTarget.placement === 'float-left'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-white/80 text-blue-700/75'
                  }`}
                >
                  左侧环绕此段
                </span>
              </div>

              <div
                className={`absolute right-0 top-[24%] bottom-[24%] w-[44%] flex items-center justify-center transition-colors ${
                  wrapTarget.placement === 'float-right'
                    ? 'bg-blue-600/20 border-2 border-blue-600 rounded-md'
                    : 'border border-dashed border-blue-300/50 rounded-md'
                }`}
              >
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                    wrapTarget.placement === 'float-right'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-white/80 text-blue-700/75'
                  }`}
                >
                  右侧环绕此段
                </span>
              </div>
            </>
          )}

          {/* Bottom Block Insertion Strip */}
          <div
            className={`absolute inset-x-0 bottom-0 h-[24%] min-h-[18px] rounded-b-lg flex items-center justify-center transition-colors ${
              wrapTarget.placement === 'after'
                ? 'bg-blue-600/20 border-b-[3px] border-blue-600'
                : 'border-b border-dashed border-blue-300/60'
            }`}
          >
            {wrapTarget.placement === 'after' && (
              <span className="px-2 py-0.5 rounded bg-blue-600 text-white text-[11px] font-medium shadow-sm">
                {PLACEMENT_LABELS.after}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Compact Floating Drag Ghost Card following pointer */}
      <div
        style={{
          position: 'fixed',
          left: `${Math.min(window.innerWidth - 230, pointer.x + 16)}px`,
          top: `${Math.max(12, pointer.y - 24)}px`,
        }}
        className="w-52 rounded-lg bg-white/95 border-2 border-blue-600 shadow-xl px-2.5 py-2 flex items-center gap-2.5"
      >
        <GripVertical className="w-3.5 h-3.5 text-blue-600 shrink-0" />
        <div className="w-9 h-9 rounded border border-gray-200 bg-gray-50 overflow-hidden shrink-0 flex items-center justify-center">
          {dragAsset?.processedUrl ? (
            <img
              src={dragAsset.processedUrl}
              alt=""
              className="w-full h-full object-cover"
            />
          ) : (
            <ImageIcon className="w-4 h-4 text-blue-500" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-gray-900 truncate">
            {activeDrag.label}
          </div>
          <div className="text-[10px] text-blue-600 truncate">
            {activeDrag.mode === 'wrap-anchor' && wrapTarget
              ? PLACEMENT_LABELS[wrapTarget.placement].replace('松手：', '')
              : '拖动到目标位置松手'}
          </div>
        </div>
      </div>
    </div>
  );
};
