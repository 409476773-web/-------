import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  GripVertical,
  Loader2,
  Maximize2,
  MoreHorizontal,
  Navigation,
  PanelRight,
  RefreshCcw,
  RefreshCw,
  Replace,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  WrapText,
  X,
} from 'lucide-react';
import { useEditorMedia } from '../../context/EditorMediaContext';
import type {
  AspectRatioPreset,
  ImageAlign,
  ImageCropRect,
  ImageWrapMode,
} from '../../types/editor';
import {
  DEFAULT_CROP_RECT,
  flipEditParams,
  getBaseCanvasSize,
  isEditParamsModified,
} from '../../utils/imageProcessor';
import {
  CROP_ASPECT_PRESETS,
  InPlaceCropOverlay,
  computeAspectLockedCrop,
  isCropModified,
} from '../../components/InPlaceCropOverlay';
import { MagneticRotateOverlay } from '../../components/MagneticRotateOverlay';

const SIZE_PRESETS = [
  { label: '25%', width: 210 },
  { label: '50%', width: 420 },
  { label: '75%', width: 630 },
  { label: '100%', width: 840 },
];

const WRAP_OPTIONS: Array<{
  mode: ImageWrapMode;
  label: string;
  desc: string;
}> = [
  { mode: 'block', label: '独占一行', desc: '图片单独成行，支持左/中/右对齐' },
  { mode: 'inline', label: '行内嵌入', desc: '随正文文字同行混排' },
  { mode: 'float-left', label: '左侧环绕文字', desc: '图片居左，右侧文字自动环绕' },
  { mode: 'float-right', label: '右侧环绕文字', desc: '图片居右，左侧文字自动环绕' },
];

const WRAP_SHORT_LABEL: Record<ImageWrapMode, string> = {
  block: '独占一行',
  inline: '行内',
  'float-left': '左环绕文字',
  'float-right': '右环绕文字',
};

export const AnswerImageNodeView: React.FC<NodeViewProps> = ({
  node,
  selected,
  updateAttributes,
  deleteNode,
  editor,
  getPos,
}) => {
  const {
    assets,
    totalImageCount,
    activeScheme,
    documentBlocks,
    activeCustomDrag,
    isCompactViewForced,
    recentlyMovedAssetId,
    openImageEditor,
    openLightbox,
    quickRotate90,
    applyImageEditInline,
    resetImageToOriginal,
    triggerReplaceAsset,
    retryUploadAsset,
    openSideOutline,
    startCustomImageDrag,
    moveImageToBlock,
    moveImageToOrderSlot,
  } = useEditorMedia();

  const isInlineNode = node.type.name === 'inlineAnswerImage';
  const assetId = node.attrs.assetId as string;
  const wrapMode: ImageWrapMode = isInlineNode
    ? 'inline'
    : ((node.attrs.wrapMode as ImageWrapMode) || 'block');
  const align: ImageAlign = (node.attrs.align as ImageAlign) || 'center';
  const storedWidth: number =
    (node.attrs.displayWidth as number) || (isInlineNode ? 180 : 480);
  const caption: string = (node.attrs.caption as string) || '';

  const asset = assets[assetId];

  const [liveWidth, setLiveWidth] = useState<number>(storedWidth);
  const [isResizing, setIsResizing] = useState(false);
  const [openMenu, setOpenMenu] = useState<
    'size' | 'align' | 'wrap' | 'move' | 'layout' | 'more' | 'cropAspect' | null
  >(null);
  const [isCropping, setIsCropping] = useState(false);
  const [draftCrop, setDraftCrop] = useState<ImageCropRect>({ ...DEFAULT_CROP_RECT });
  const [draftAspect, setDraftAspect] = useState<AspectRatioPreset>('free');
  const [isApplyingCrop, setIsApplyingCrop] = useState(false);
  const [isStraightening, setIsStraightening] = useState(false);
  const [toolbarBelow, setToolbarBelow] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const [customWidthInput, setCustomWidthInput] = useState(String(storedWidth));

  const containerRef = useRef<HTMLDivElement>(null);
  const resizeStateRef = useRef<{
    corner: 'nw' | 'ne' | 'sw' | 'se';
    startX: number;
    startWidth: number;
  } | null>(null);

  useEffect(() => {
    if (!isResizing) {
      setLiveWidth(storedWidth);
      setCustomWidthInput(String(Math.round(storedWidth)));
    }
  }, [storedWidth, isResizing]);

  useEffect(() => {
    if (!selected) {
      setOpenMenu(null);
      return;
    }
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setToolbarBelow(rect.top < 190);
    }
  }, [selected, wrapMode, align]);

  // Close in-place crop if user switches away from inline-edit/combined schemes
  useEffect(() => {
    if (activeScheme !== 'inline-edit' && activeScheme !== 'combined') {
      setIsCropping(false);
    }
  }, [activeScheme]);

  const enterInPlaceCrop = useCallback(() => {
    if (!asset || asset.status !== 'ready') return;
    setOpenMenu(null);
    setDraftCrop({ ...asset.editParams.crop });
    setDraftAspect(asset.editParams.aspectPreset);
    setIsCropping(true);
  }, [asset]);

  const commitInPlaceCrop = useCallback(async () => {
    if (!asset || isApplyingCrop) return;
    setIsApplyingCrop(true);
    setOpenMenu(null);
    try {
      await applyImageEditInline(assetId, {
        ...asset.editParams,
        crop: { ...draftCrop },
        aspectPreset: draftAspect,
        outputWidth: null,
        outputHeight: null,
      });
      setIsCropping(false);
    } finally {
      setIsApplyingCrop(false);
    }
  }, [asset, assetId, applyImageEditInline, draftAspect, draftCrop, isApplyingCrop]);

  const cancelInPlaceCrop = useCallback(() => {
    setOpenMenu(null);
    setIsCropping(false);
  }, []);

  // Google Docs / Figma ergonomics: Enter or click outside commits crop; Escape cancels
  useEffect(() => {
    if (!isCropping) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelInPlaceCrop();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        void commitInPlaceCrop();
      }
    };

    const handlePointerDownOutside = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        void commitInPlaceCrop();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointerdown', handlePointerDownOutside, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointerdown', handlePointerDownOutside, true);
    };
  }, [isCropping, cancelInPlaceCrop, commitInPlaceCrop]);

  const myBlockMeta = useMemo(() => {
    const pos = typeof getPos === 'function' ? (getPos() ?? -1) : -1;
    if (isInlineNode) {
      for (const blk of documentBlocks) {
        const hit = blk.inlineImages?.find((im) => im.assetId === assetId);
        if (hit) {
          return { blockIndex: blk.blockIndex, orderIndex: hit.orderIndex, pos };
        }
      }
      return { blockIndex: -1, orderIndex: 1, pos };
    }
    const found = documentBlocks.find(
      (b) => b.type === 'answerImage' && (b.pos === pos || b.assetId === assetId)
    );
    return {
      blockIndex: found?.blockIndex ?? -1,
      orderIndex: found?.imageOrderIndex ?? 1,
      pos,
    };
  }, [documentBlocks, assetId, isInlineNode, getPos]);

  const textParagraphBlocks = useMemo(
    () =>
      documentBlocks.filter(
        (b) => b.type === 'heading' || b.type === 'paragraph' || b.type === 'list'
      ),
    [documentBlocks]
  );

  const isProgressiveInlineMode =
    activeScheme === 'inline-edit' || activeScheme === 'combined';

  const isCompactMode =
    !isInlineNode &&
    !isCropping &&
    (isCompactViewForced || activeCustomDrag?.mode === 'collapse');
  const isBeingDragged =
    activeCustomDrag !== null && activeCustomDrag.assetId === assetId;
  const isRecentlyMoved = recentlyMovedAssetId === assetId;

  const useCollapseDrag = activeScheme === 'collapse';
  const useWrapAnchorDrag =
    activeScheme === 'wrap-anchor' || activeScheme === 'combined';
  const highlightQuickJump = activeScheme === 'quick-jump';
  const showWrapAnchorBadge =
    (activeScheme === 'wrap-anchor' || activeScheme === 'combined') &&
    (wrapMode === 'float-left' || wrapMode === 'float-right');

  const aspectRatio =
    asset && asset.processedHeight > 0
      ? asset.processedWidth / asset.processedHeight
      : 4 / 3;
  const computedHeight = Math.max(40, Math.round(liveWidth / aspectRatio));

  const handleResizePointerDown = (
    e: React.PointerEvent,
    corner: 'nw' | 'ne' | 'sw' | 'se'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setIsResizing(true);
    setOpenMenu(null);
    resizeStateRef.current = {
      corner,
      startX: e.clientX,
      startWidth: liveWidth,
    };
  };

  const handleResizePointerMove = (e: React.PointerEvent) => {
    if (!isResizing || !resizeStateRef.current) return;
    e.preventDefault();
    const { corner, startX, startWidth } = resizeStateRef.current;
    const dx = e.clientX - startX;
    const direction = corner === 'ne' || corner === 'se' ? 1 : -1;
    const maxW = isInlineNode ? 420 : wrapMode === 'block' ? 840 : 540;
    const minW = isInlineNode ? 64 : 120;
    const nextW = Math.max(minW, Math.min(maxW, Math.round(startWidth + dx * direction)));
    setLiveWidth(nextW);
    setCustomWidthInput(String(nextW));
  };

  const handleResizePointerUp = (e: React.PointerEvent) => {
    if (!isResizing) return;
    e.preventDefault();
    setIsResizing(false);
    resizeStateRef.current = null;
    updateAttributes({ displayWidth: liveWidth });
  };

  const handleStartSchemeDrag = (
    e: React.PointerEvent,
    explicitMode?: 'collapse' | 'wrap-anchor'
  ) => {
    const pos = typeof getPos === 'function' ? (getPos() ?? -1) : -1;
    if (pos < 0) return;

    const mode: 'collapse' | 'wrap-anchor' | null =
      explicitMode ??
      (useWrapAnchorDrag
        ? 'wrap-anchor'
        : useCollapseDrag
        ? 'collapse'
        : null);

    if (!mode) return;

    e.preventDefault();
    e.stopPropagation();
    setOpenMenu(null);
    startCustomImageDrag({
      mode,
      sourceType: isInlineNode ? 'inlineAnswerImage' : 'answerImage',
      sourcePos: pos,
      sourceBlockIndex: myBlockMeta.blockIndex,
      assetId,
      label: `图 ${myBlockMeta.orderIndex} · ${asset?.name || '图片'}`,
      pointerX: e.clientX,
      pointerY: e.clientY,
    });
  };

  const handleWrapModeChange = (nextMode: ImageWrapMode) => {
    setOpenMenu(null);
    if (nextMode === wrapMode) return;
    const pos = typeof getPos === 'function' ? getPos() : undefined;
    if (typeof pos !== 'number') {
      updateAttributes({ wrapMode: nextMode });
      return;
    }

    if (!isInlineNode && nextMode === 'inline') {
      const targetWidth = Math.min(storedWidth, 240);
      const { state } = editor;
      const inlineNode = state.schema.nodes.inlineAnswerImage?.create({
        assetId,
        displayWidth: targetWidth,
        caption,
      });
      if (!inlineNode) return;

      const tr = state.tr;
      const $pos = state.doc.resolve(pos);
      const afterPos = pos + node.nodeSize;
      const nextSibling = $pos.parent.maybeChild($pos.index() + 1);

      if (nextSibling && nextSibling.type.name === 'paragraph') {
        tr.insert(afterPos + 1, inlineNode);
        tr.delete(pos, afterPos);
      } else {
        const para = state.schema.nodes.paragraph.create(null, [
          inlineNode,
          state.schema.text(' '),
        ]);
        tr.replaceWith(pos, afterPos, para);
      }
      editor.view.dispatch(tr);
      editor.commands.focus();
      return;
    }

    if (isInlineNode && nextMode !== 'inline') {
      const targetWidth = Math.max(storedWidth, nextMode === 'block' ? 420 : 320);
      const { state } = editor;
      const blockNode = state.schema.nodes.answerImage?.create({
        assetId,
        wrapMode: nextMode,
        align: 'center',
        displayWidth: targetWidth,
        caption,
      });
      if (!blockNode) return;

      const tr = state.tr;
      const $pos = state.doc.resolve(pos);
      const parentStart = $pos.before($pos.depth);
      tr.delete(pos, pos + node.nodeSize);
      const mappedParentStart = tr.mapping.map(parentStart);
      tr.insert(mappedParentStart, blockNode);
      editor.view.dispatch(tr);
      editor.commands.focus();
      return;
    }

    const adjustedWidth =
      nextMode === 'float-left' || nextMode === 'float-right'
        ? Math.min(storedWidth, 380)
        : storedWidth;
    updateAttributes({ wrapMode: nextMode, displayWidth: adjustedWidth });
  };

  const handleMoveBlockStep = (direction: -1 | 1) => {
    if (isInlineNode) return;
    const pos = typeof getPos === 'function' ? getPos() : undefined;
    if (typeof pos !== 'number') return;

    const { state } = editor;
    const $pos = state.doc.resolve(pos);
    const parent = $pos.parent;
    const index = $pos.index();
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= parent.childCount) return;

    const currentNode = parent.child(index);
    const siblingNode = parent.child(targetIndex);
    const tr = state.tr;

    if (direction === -1) {
      const siblingPos = pos - siblingNode.nodeSize;
      tr.delete(pos, pos + currentNode.nodeSize);
      tr.insert(siblingPos, currentNode);
    } else {
      const afterSiblingPos = pos + currentNode.nodeSize + siblingNode.nodeSize;
      tr.insert(afterSiblingPos, currentNode);
      tr.delete(pos, pos + currentNode.nodeSize);
    }

    editor.view.dispatch(tr);
    editor.commands.focus();
  };

  const handleQuickRotate = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!asset || isRotating) return;
    setIsRotating(true);
    try {
      await quickRotate90(assetId);
    } finally {
      setIsRotating(false);
    }
  };

  const handleApplyCustomWidth = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(customWidthInput, 10);
    if (!Number.isNaN(parsed)) {
      const maxW = isInlineNode ? 420 : wrapMode === 'block' ? 840 : 540;
      const clamped = Math.max(64, Math.min(maxW, parsed));
      setLiveWidth(clamped);
      setCustomWidthInput(String(clamped));
      updateAttributes({ displayWidth: clamped });
      setOpenMenu(null);
    }
  };

  const alignJustifyClass =
    wrapMode === 'block'
      ? align === 'left'
        ? 'justify-start'
        : align === 'right'
        ? 'justify-end'
        : 'justify-center'
      : '';

  const isModified = asset ? isEditParamsModified(asset.editParams) : false;

  const handleFlipInstant = async (axis: 'h' | 'v') => {
    if (!asset) return;
    setOpenMenu(null);
    await applyImageEditInline(assetId, flipEditParams(asset.editParams, axis));
  };

  const handleCommitFineAngle = useCallback(
    async (nextFineAngle: number) => {
      if (!asset) return;
      await applyImageEditInline(assetId, {
        ...asset.editParams,
        fineAngle: nextFineAngle,
      });
    },
    [asset, assetId, applyImageEditInline]
  );

  const handleSelectCropAspect = (preset: AspectRatioPreset) => {
    setDraftAspect(preset);
    setOpenMenu(null);
    if (!asset) return;
    const base = getBaseCanvasSize(
      asset.originalWidth,
      asset.originalHeight,
      asset.editParams.rotation90
    );
    setDraftCrop((prev) =>
      computeAspectLockedCrop(prev, preset, base.width, base.height)
    );
  };

  // Scheme 2 Compact Collapsed Strip View
  if (isCompactMode && asset && asset.status === 'ready') {
    return (
      <NodeViewWrapper as="div" data-wrap="block" className="my-2">
        <div
          onPointerDown={(e) => handleStartSchemeDrag(e, 'collapse')}
          className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-3 cursor-grab active:cursor-grabbing select-none transition-all ${
            isBeingDragged
              ? 'border-blue-400 border-dashed bg-blue-50/60 opacity-50'
              : 'border-blue-200 bg-blue-50/35 hover:border-blue-400 hover:bg-blue-50/70'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <GripVertical className="w-4 h-4 text-blue-600 shrink-0" />
            <img
              src={asset.processedUrl}
              alt={asset.name}
              className="w-12 h-12 rounded object-cover border border-gray-200 bg-white shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-gray-900">
                <span className="tabular-nums">图 {myBlockMeta.orderIndex}</span>
                <span className="text-gray-300">·</span>
                <span className="text-blue-700 font-medium">
                  {WRAP_SHORT_LABEL[wrapMode]}
                </span>
              </div>
              <div className="text-xs text-gray-500 truncate mt-0.5">
                {caption || asset.name}
              </div>
            </div>
          </div>

          <span className="text-[11px] text-blue-600 font-medium whitespace-nowrap shrink-0">
            按住拖动调整位置
          </span>
        </div>
      </NodeViewWrapper>
    );
  }

  const renderMovePopover = () => (
    <div className="absolute left-0 top-full mt-1.5 w-80 bg-white border border-gray-200 rounded-xl shadow-xl p-2.5 z-50 text-left whitespace-normal">
      <div className="pb-2 mb-2 border-b border-gray-100">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-semibold text-gray-500">
            快捷调整顺序（当前第 {myBlockMeta.orderIndex} / {totalImageCount} 张）
          </span>
          {(activeScheme === 'outline' || activeScheme === 'combined') && (
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                openSideOutline('outline');
              }}
              className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline"
            >
              <PanelRight className="w-3 h-3" />
              侧栏拖排
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1">
          <button
            type="button"
            disabled={myBlockMeta.orderIndex <= 1}
            onClick={() => {
              moveImageToOrderSlot(assetId, 1);
              setOpenMenu(null);
            }}
            className="px-2 py-1 text-[11px] font-medium text-gray-700 bg-gray-50 hover:bg-blue-50 hover:text-blue-700 border border-gray-200 rounded disabled:opacity-35"
          >
            置顶第1张
          </button>
          <button
            type="button"
            onClick={() => {
              handleMoveBlockStep(-1);
              setOpenMenu(null);
            }}
            className="inline-flex items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-medium text-gray-700 bg-gray-50 hover:bg-blue-50 hover:text-blue-700 border border-gray-200 rounded"
          >
            <ArrowUp className="w-3 h-3" />
            上移
          </button>
          <button
            type="button"
            onClick={() => {
              handleMoveBlockStep(1);
              setOpenMenu(null);
            }}
            className="inline-flex items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-medium text-gray-700 bg-gray-50 hover:bg-blue-50 hover:text-blue-700 border border-gray-200 rounded"
          >
            <ArrowDown className="w-3 h-3" />
            下移
          </button>
          <button
            type="button"
            disabled={myBlockMeta.orderIndex >= totalImageCount}
            onClick={() => {
              moveImageToOrderSlot(assetId, totalImageCount);
              setOpenMenu(null);
            }}
            className="px-2 py-1 text-[11px] font-medium text-gray-700 bg-gray-50 hover:bg-blue-50 hover:text-blue-700 border border-gray-200 rounded disabled:opacity-35"
          >
            移至最后
          </button>
        </div>
      </div>

      <div>
        <div className="text-[11px] font-semibold text-gray-500 mb-1.5">
          跨大段精准落位（免拖拽直达目标段落）
        </div>
        <div className="max-h-56 overflow-y-auto space-y-1.5 pr-0.5">
          {textParagraphBlocks.map((blk) => {
            const canWrapTarget = blk.type === 'paragraph' || blk.type === 'list';
            const pos = typeof getPos === 'function' ? (getPos() ?? -1) : -1;
            return (
              <div
                key={blk.id}
                className="p-2 rounded-lg border border-gray-100 bg-gray-50/70 hover:border-blue-200 transition-colors"
              >
                <div className="text-[11px] font-medium text-gray-800 truncate mb-1.5">
                  {blk.type === 'heading' ? '标题：' : `段落 ${blk.blockIndex + 1}：`}
                  {blk.previewText}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (pos >= 0) {
                        moveImageToBlock(pos, blk.blockIndex, 'before', assetId);
                      }
                      setOpenMenu(null);
                    }}
                    className="px-2 py-0.5 text-[11px] text-gray-700 bg-white hover:bg-blue-600 hover:text-white border border-gray-200 rounded transition-colors"
                  >
                    插在上方
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (pos >= 0) {
                        moveImageToBlock(pos, blk.blockIndex, 'after', assetId);
                      }
                      setOpenMenu(null);
                    }}
                    className="px-2 py-0.5 text-[11px] text-gray-700 bg-white hover:bg-blue-600 hover:text-white border border-gray-200 rounded transition-colors"
                  >
                    插在下方
                  </button>
                  {canWrapTarget && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (pos >= 0) {
                            moveImageToBlock(pos, blk.blockIndex, 'float-left', assetId);
                          }
                          setOpenMenu(null);
                        }}
                        className="px-2 py-0.5 text-[11px] text-blue-700 bg-blue-50 hover:bg-blue-600 hover:text-white border border-blue-200 rounded transition-colors"
                      >
                        左环绕此段
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (pos >= 0) {
                            moveImageToBlock(pos, blk.blockIndex, 'float-right', assetId);
                          }
                          setOpenMenu(null);
                        }}
                        className="px-2 py-0.5 text-[11px] text-blue-700 bg-blue-50 hover:bg-blue-600 hover:text-white border border-blue-200 rounded transition-colors"
                      >
                        右环绕此段
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  const renderContent = () => {
    if (!asset) {
      return (
        <div
          style={{ width: `${liveWidth}px` }}
          className="h-36 rounded-lg border border-dashed border-gray-300 bg-gray-50 flex flex-col items-center justify-center gap-2 text-xs text-gray-500"
        >
          <AlertCircle className="w-5 h-5 text-gray-400" />
          <span>图片资源未找到</span>
        </div>
      );
    }

    if (asset.status === 'uploading') {
      return (
        <div
          style={{ width: `${Math.min(liveWidth, 420)}px` }}
          className="rounded-lg border border-blue-200 bg-blue-50/40 p-5 flex flex-col items-center justify-center gap-2.5 select-none"
        >
          <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
          <div className="text-xs font-medium text-gray-700 truncate max-w-full">
            正在上传 {asset.name}
          </div>
          <div className="w-48 h-1.5 bg-blue-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-600 transition-all duration-150"
              style={{ width: `${Math.max(12, asset.progress)}%` }}
            />
          </div>
          <div className="text-[11px] text-gray-500 tabular-nums">
            {asset.progress}% · 可继续输入文字
          </div>
        </div>
      );
    }

    if (asset.status === 'error') {
      return (
        <div
          style={{ width: `${Math.min(liveWidth, 440)}px` }}
          className="rounded-lg border border-red-200 bg-red-50/60 p-4 flex items-center justify-between gap-4 select-none"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-medium text-red-900 truncate">
                {asset.name} 上传失败
              </div>
              <div className="text-xs text-red-700 mt-0.5">
                {asset.errorMessage || '网络连接波动，请重试上传（不影响其他已成功图片）'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                retryUploadAsset(assetId);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              重试
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                deleteNode();
              }}
              className="px-2 py-1.5 text-xs text-gray-600 hover:text-gray-900 hover:bg-white rounded-md transition-colors whitespace-nowrap"
            >
              移除
            </button>
          </div>
        </div>
      );
    }

    return (
      <div
        ref={containerRef}
        className={`relative inline-block max-w-full group/img ${
          selected || isCropping || isStraightening ? 'z-30' : 'z-0'
        } ${isBeingDragged ? 'opacity-40' : ''}`}
        style={{ width: `${liveWidth}px` }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (isProgressiveInlineMode) {
            if (!isCropping) enterInPlaceCrop();
          } else {
            openLightbox(assetId);
          }
        }}
      >
        {/* Single Morphing Floating Toolbar (Fades out while dragging magnetic rotate handle) */}
        {(selected || isCropping) && !isResizing && !activeCustomDrag && (
          <div
            contentEditable={false}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className={`absolute left-1/2 -translate-x-1/2 ${
              toolbarBelow ? 'top-full mt-9' : 'bottom-full mb-2.5'
            } z-40 flex items-center gap-0.5 px-1.5 py-1 bg-white border border-gray-200 rounded-lg shadow-lg shadow-gray-900/10 whitespace-nowrap select-none transition-opacity duration-150 ${
              isStraightening ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          >
            {isProgressiveInlineMode && isCropping ? (
              /* SCHEME 5 MORPHED BAR: Ultra-minimal single-row in-place crop bar */
              <>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenMenu(openMenu === 'cropAspect' ? null : 'cropAspect')
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100 rounded-md transition-colors whitespace-nowrap"
                  >
                    <span>
                      {CROP_ASPECT_PRESETS.find((p) => p.id === draftAspect)?.label ||
                        '自由比例'}
                    </span>
                    <ChevronDown className="w-3 h-3 text-gray-400" />
                  </button>
                  {openMenu === 'cropAspect' && (
                    <div className="absolute left-0 top-full mt-1.5 w-32 bg-white border border-gray-200 rounded-lg shadow-xl p-1 z-50">
                      {CROP_ASPECT_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleSelectCropAspect(p.id)}
                          className={`w-full text-left px-2.5 py-1.5 text-xs rounded transition-colors ${
                            draftAspect === p.id
                              ? 'bg-blue-50 text-blue-700 font-medium'
                              : 'text-gray-700 hover:bg-gray-50'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {isCropModified(draftCrop) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftAspect('free');
                      setDraftCrop({ ...DEFAULT_CROP_RECT });
                    }}
                    className="px-2 py-1 text-xs text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors whitespace-nowrap"
                    title="选区恢复为整张图"
                  >
                    全选
                  </button>
                )}

                <div className="w-px h-4 bg-gray-200 mx-0.5" />

                <button
                  type="button"
                  onClick={cancelInPlaceCrop}
                  disabled={isApplyingCrop}
                  className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors"
                  title="取消裁切 (Esc)"
                >
                  <X className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  disabled={isApplyingCrop}
                  onClick={() => void commitInPlaceCrop()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap disabled:opacity-60"
                  title="应用裁切（也可按 Enter 或点击图片外空白处）"
                >
                  {isApplyingCrop ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  完成
                </button>
              </>
            ) : isProgressiveInlineMode ? (
              /* SCHEME 5 LAYER 1: Ultra-Clean Progressive-Disclosure Toolbar (4 calm controls) */
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    enterInPlaceCrop();
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-gray-800 hover:bg-blue-50 hover:text-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0"
                  title="原位直接裁切（不变尺寸，点击空白处即存）"
                >
                  <Crop className="w-3.5 h-3.5 text-blue-600" />
                  裁切
                </button>

                <button
                  type="button"
                  disabled={isRotating}
                  onClick={handleQuickRotate}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-gray-800 hover:bg-blue-50 hover:text-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  title="一键顺时针旋转 90°（原地即时生效）；微调角度请拖动图片下方旋转手柄"
                >
                  <RotateCw
                    className={`w-3.5 h-3.5 text-blue-600 ${
                      isRotating ? 'animate-spin' : ''
                    }`}
                  />
                  旋转
                </button>

                <div className="w-px h-4 bg-gray-200 mx-0.5" />

                {/* Combined Layout Popover (Wrap + Align + Quick Size progressively disclosed) */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenMenu(openMenu === 'layout' ? null : 'layout');
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      openMenu === 'layout'
                        ? 'bg-gray-100 text-gray-900'
                        : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <WrapText className="w-3.5 h-3.5" />
                    排版
                  </button>

                  {openMenu === 'layout' && (
                    <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 w-64 bg-white border border-gray-200 rounded-xl shadow-xl p-3 z-50 text-left whitespace-normal space-y-3">
                      <div>
                        <div className="text-[11px] font-medium text-gray-400 mb-1.5">
                          图文环绕
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          {WRAP_OPTIONS.map((opt) => (
                            <button
                              key={opt.mode}
                              type="button"
                              onClick={() => handleWrapModeChange(opt.mode)}
                              className={`px-2 py-1.5 text-xs rounded-md border text-left transition-colors ${
                                wrapMode === opt.mode
                                  ? 'bg-blue-50 border-blue-400 text-blue-700 font-medium'
                                  : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {wrapMode === 'block' && (
                        <div className="pt-2 border-t border-gray-100">
                          <div className="text-[11px] font-medium text-gray-400 mb-1.5">
                            图片对齐
                          </div>
                          <div className="grid grid-cols-3 gap-1">
                            {(
                              [
                                { id: 'left', label: '左对齐', Icon: AlignLeft },
                                { id: 'center', label: '居中', Icon: AlignCenter },
                                { id: 'right', label: '右对齐', Icon: AlignRight },
                              ] as const
                            ).map(({ id, label, Icon }) => (
                              <button
                                key={id}
                                type="button"
                                onClick={() => {
                                  updateAttributes({ align: id });
                                  setOpenMenu(null);
                                }}
                                className={`inline-flex items-center justify-center gap-1 py-1.5 text-xs rounded-md border transition-colors ${
                                  align === id
                                    ? 'bg-blue-50 border-blue-400 text-blue-700 font-medium'
                                    : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="pt-2 border-t border-gray-100">
                        <div className="text-[11px] font-medium text-gray-400 mb-1.5">
                          显示大小（也可直接拖四角缩放）
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                          {SIZE_PRESETS.map((p) => (
                            <button
                              key={p.label}
                              type="button"
                              onClick={() => {
                                const maxW = isInlineNode
                                  ? 420
                                  : wrapMode === 'block'
                                  ? 840
                                  : 540;
                                const clamped = Math.min(p.width, maxW);
                                setLiveWidth(clamped);
                                setCustomWidthInput(String(clamped));
                                updateAttributes({ displayWidth: clamped });
                                setOpenMenu(null);
                              }}
                              className="py-1 text-xs font-medium text-gray-700 bg-gray-50 hover:bg-blue-50 hover:text-blue-700 border border-gray-200 rounded tabular-nums"
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Progressive Overflow Menu (···) — keeps secondary tools out of the way */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenMenu(openMenu === 'more' ? null : 'more');
                    }}
                    className={`p-1.5 rounded-md transition-colors ${
                      openMenu === 'more' || openMenu === 'move'
                        ? 'bg-gray-100 text-gray-900'
                        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                    }`}
                    title="更多操作（移动段落、放大查看、替换、恢复原图、删除）"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>

                  {openMenu === 'more' && (
                    <div className="absolute right-0 top-full mt-1.5 w-48 bg-white border border-gray-200 rounded-xl shadow-xl p-1.5 z-50 text-left">
                      <button
                        type="button"
                        onClick={() => void handleFlipInstant('h')}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-gray-700 hover:bg-gray-50 rounded-md"
                      >
                        <FlipHorizontal2 className="w-3.5 h-3.5 text-gray-500" />
                        水平翻转（镜像纠正）
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleFlipInstant('v')}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-gray-700 hover:bg-gray-50 rounded-md"
                      >
                        <FlipVertical2 className="w-3.5 h-3.5 text-gray-500" />
                        垂直翻转
                      </button>

                      <div className="my-1 border-t border-gray-100" />

                      <button
                        type="button"
                        onClick={() => setOpenMenu('move')}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-gray-700 hover:bg-gray-50 rounded-md"
                      >
                        <Navigation className="w-3.5 h-3.5 text-gray-500" />
                        移动到指定段落…
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          openLightbox(assetId);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-gray-700 hover:bg-gray-50 rounded-md"
                      >
                        <Maximize2 className="w-3.5 h-3.5 text-gray-500" />
                        高清放大查看
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          triggerReplaceAsset(assetId);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-gray-700 hover:bg-gray-50 rounded-md"
                      >
                        <Replace className="w-3.5 h-3.5 text-gray-500" />
                        替换图片
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          openImageEditor(assetId, {
                            displayWidth: liveWidth,
                            onDisplayWidthChange: (w) =>
                              updateAttributes({ displayWidth: w }),
                          });
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-gray-700 hover:bg-gray-50 rounded-md"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 text-gray-500" />
                        高级像素设置弹窗
                      </button>

                      {isModified && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenu(null);
                            void resetImageToOriginal(assetId);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-blue-700 hover:bg-blue-50 rounded-md"
                        >
                          <RefreshCcw className="w-3.5 h-3.5" />
                          恢复原图
                        </button>
                      )}

                      <div className="my-1 border-t border-gray-100" />

                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          deleteNode();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50 rounded-md"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        删除图片
                      </button>
                    </div>
                  )}

                  {openMenu === 'move' && renderMovePopover()}
                </div>
              </>
            ) : (
              /* SCHEMES 1–4 FULL CONTEXTUAL TOOLBAR (Preserved cleanly for comparison) */
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openImageEditor(assetId, {
                      displayWidth: liveWidth,
                      onDisplayWidthChange: (w) => updateAttributes({ displayWidth: w }),
                    });
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap shrink-0"
                  title="打开高级图片编辑器（裁切、旋转微调、翻转、尺寸）"
                >
                  <Crop className="w-3.5 h-3.5" />
                  编辑
                </button>

                <button
                  type="button"
                  disabled={isRotating}
                  onClick={handleQuickRotate}
                  className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  title="顺时针旋转 90°"
                >
                  <RotateCw
                    className={`w-3.5 h-3.5 ${isRotating ? 'animate-spin' : ''}`}
                  />
                  90°
                </button>

                <div className="w-px h-4 bg-gray-200 mx-0.5" />

                <div className="relative">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenMenu(openMenu === 'move' ? null : 'move');
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      openMenu === 'move' || highlightQuickJump
                        ? 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                        : 'text-gray-700 hover:bg-gray-100'
                    }`}
                    title="零拖拽精准移动：一键调序或直接跳转至指定段落"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    移动到
                  </button>
                  {openMenu === 'move' && renderMovePopover()}
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenMenu(openMenu === 'size' ? null : 'size');
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      openMenu === 'size'
                        ? 'bg-gray-100 text-gray-900'
                        : 'text-gray-700 hover:bg-gray-100'
                    }`}
                    title="调整正文显示尺寸"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    尺寸
                  </button>
                  {openMenu === 'size' && (
                    <div className="absolute left-0 top-full mt-1.5 w-52 bg-white border border-gray-200 rounded-lg shadow-lg p-2.5 z-50">
                      <div className="text-[11px] font-medium text-gray-500 mb-1.5">
                        正文显示宽度快捷预设
                      </div>
                      <div className="grid grid-cols-4 gap-1 mb-2.5">
                        {SIZE_PRESETS.map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => {
                              const maxW = isInlineNode
                                ? 420
                                : wrapMode === 'block'
                                ? 840
                                : 540;
                              const clamped = Math.min(p.width, maxW);
                              setLiveWidth(clamped);
                              setCustomWidthInput(String(clamped));
                              updateAttributes({ displayWidth: clamped });
                              setOpenMenu(null);
                            }}
                            className="px-1.5 py-1 text-xs font-medium text-gray-700 bg-gray-50 hover:bg-blue-50 hover:text-blue-700 border border-gray-200 rounded transition-colors tabular-nums"
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                      <form
                        onSubmit={handleApplyCustomWidth}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="number"
                          min={64}
                          max={840}
                          value={customWidthInput}
                          onChange={(e) => setCustomWidthInput(e.target.value)}
                          className="w-full px-2 py-1 text-xs border border-gray-200 rounded focus:outline-none focus:border-blue-500 tabular-nums"
                        />
                        <span className="text-xs text-gray-400">px</span>
                        <button
                          type="submit"
                          className="px-2 py-1 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded whitespace-nowrap"
                        >
                          应用
                        </button>
                      </form>
                    </div>
                  )}
                </div>

                {wrapMode === 'block' && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenu(openMenu === 'align' ? null : 'align');
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        openMenu === 'align'
                          ? 'bg-gray-100 text-gray-900'
                          : 'text-gray-700 hover:bg-gray-100'
                      }`}
                      title="图片对齐方式（独立于文字段落对齐）"
                    >
                      {align === 'left' ? (
                        <AlignLeft className="w-3.5 h-3.5" />
                      ) : align === 'right' ? (
                        <AlignRight className="w-3.5 h-3.5" />
                      ) : (
                        <AlignCenter className="w-3.5 h-3.5" />
                      )}
                      对齐
                    </button>
                    {openMenu === 'align' && (
                      <div className="absolute left-0 top-full mt-1.5 w-36 bg-white border border-gray-200 rounded-lg shadow-lg p-1.5 z-50">
                        <div className="px-2 py-1 text-[11px] text-gray-400">图片对齐</div>
                        {(
                          [
                            { id: 'left', label: '图片左对齐', Icon: AlignLeft },
                            { id: 'center', label: '图片居中', Icon: AlignCenter },
                            { id: 'right', label: '图片右对齐', Icon: AlignRight },
                          ] as const
                        ).map(({ id, label, Icon }) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              updateAttributes({ align: id });
                              setOpenMenu(null);
                            }}
                            className={`w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded-md transition-colors ${
                              align === id
                                ? 'bg-blue-50 text-blue-700 font-medium'
                                : 'text-gray-700 hover:bg-gray-50'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="relative">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenMenu(openMenu === 'wrap' ? null : 'wrap');
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      openMenu === 'wrap'
                        ? 'bg-gray-100 text-gray-900'
                        : 'text-gray-700 hover:bg-gray-100'
                    }`}
                    title="设置图片与正文的环绕关系"
                  >
                    <WrapText className="w-3.5 h-3.5" />
                    环绕
                  </button>
                  {openMenu === 'wrap' && (
                    <div className="absolute right-0 top-full mt-1.5 w-56 bg-white border border-gray-200 rounded-lg shadow-lg p-1.5 z-50">
                      <div className="px-2 py-1 text-[11px] text-gray-400">
                        图文排版方式
                      </div>
                      {WRAP_OPTIONS.map((opt) => (
                        <button
                          key={opt.mode}
                          type="button"
                          onClick={() => handleWrapModeChange(opt.mode)}
                          className={`w-full text-left px-2 py-1.5 rounded-md transition-colors ${
                            wrapMode === opt.mode
                              ? 'bg-blue-50 text-blue-700'
                              : 'text-gray-700 hover:bg-gray-50'
                          }`}
                        >
                          <div className="text-xs font-medium">{opt.label}</div>
                          <div className="text-[11px] text-gray-500 mt-0.5">
                            {opt.desc}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="w-px h-4 bg-gray-200 mx-0.5" />

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openLightbox(assetId);
                  }}
                  className="p-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors"
                  title="高清放大预览"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerReplaceAsset(assetId);
                  }}
                  className="p-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors"
                  title="替换图片"
                >
                  <Replace className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteNode();
                  }}
                  className="p-1.5 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                  title="删除图片"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        )}

        {/* Tight Image Box Wrapper: Resize Handles + Magnetic Rotate Handle hug ONLY the image itself */}
        <div className="relative">
          {/* Image Frame */}
          <div
            className={`relative rounded-md transition-shadow select-none ${
              isCropping ? 'overflow-visible' : 'overflow-hidden'
            } ${
              isCropping
                ? ''
                : selected
                ? 'ring-2 ring-blue-600 ring-offset-1'
                : isRecentlyMoved
                ? 'ring-2 ring-blue-500 ring-offset-2 animate-arrival-pulse'
                : 'hover:ring-1 hover:ring-gray-300'
            }`}
          >
            {/* Top-Left Drag Handle (Hidden in pure Scheme 5 or while cropping/rotating) */}
            {!isInlineNode &&
              activeScheme !== 'inline-edit' &&
              !isCropping &&
              !isStraightening && (
                <>
                  {useCollapseDrag || useWrapAnchorDrag ? (
                    <button
                      type="button"
                      onPointerDown={(e) => handleStartSchemeDrag(e)}
                      title={
                        useWrapAnchorDrag
                          ? '按住拖动至任意段落的上/下/左/右侧（一步完成定位与环绕）'
                          : '按住拖动：大图自动折叠为紧凑条，轻松跨图跨段落排序'
                      }
                      className={`absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md shadow-sm border transition-opacity cursor-grab active:cursor-grabbing ${
                        selected
                          ? 'opacity-100 bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                          : 'opacity-0 group-hover/img:opacity-100 bg-white/95 text-gray-800 border-gray-200 hover:border-blue-400 hover:text-blue-700'
                      }`}
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                      <span>
                        {activeScheme === 'collapse'
                          ? '按住折叠拖动'
                          : activeScheme === 'wrap-anchor'
                          ? '环绕落区拖动'
                          : '拖动定位/环绕'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (activeScheme === 'outline') {
                          openSideOutline('outline');
                        } else {
                          setOpenMenu('move');
                        }
                      }}
                      title={
                        activeScheme === 'outline'
                          ? '在右侧图文大纲中短距离拖拽排序'
                          : '打开精准移动菜单'
                      }
                      className="absolute top-2 left-2 z-10 opacity-0 group-hover/img:opacity-100 transition-opacity inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-white/95 hover:bg-white text-gray-700 border border-gray-200 rounded-md shadow-xs"
                    >
                      <ArrowUpDown className="w-3 h-3 text-blue-600" />
                      <span>{activeScheme === 'outline' ? '大纲排序' : '移动到…'}</span>
                    </button>
                  )}
                </>
              )}

            {/* Quick Zoom affordance on hover when not selected */}
            {!selected && !isCropping && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openLightbox(assetId);
                }}
                title="点击高清放大查看"
                className="absolute top-2 right-2 z-10 opacity-0 group-hover/img:opacity-100 transition-opacity bg-white/90 hover:bg-white text-gray-700 border border-gray-200 rounded p-1 shadow-xs"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            )}

            <img
              src={asset.processedUrl}
              alt={caption || asset.name}
              referrerPolicy="no-referrer"
              draggable={false}
              className="block w-full h-auto object-contain bg-gray-50 cursor-pointer"
            />

            {/* Scheme 5 True In-Place Crop Overlay (Exact same size & position, 0px layout shift) */}
            {isProgressiveInlineMode && isCropping && (
              <InPlaceCropOverlay
                asset={asset}
                draftCrop={draftCrop}
                aspectPreset={draftAspect}
                onChangeCrop={setDraftCrop}
                allowGhostOverflow={true}
              />
            )}

            {isResizing && (
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-gray-900/85 text-white text-[11px] font-mono tabular-nums px-2 py-0.5 rounded shadow">
                {liveWidth} × {computedHeight} px
              </div>
            )}
          </div>

          {/* 4 Corner Resize Handles: Tightly anchored to the exact 4 corners of the image */}
          {selected && !isCropping && !isStraightening && !activeCustomDrag && (
            <>
              {(
                [
                  { corner: 'nw', pos: '-top-1.5 -left-1.5 cursor-nwse-resize' },
                  { corner: 'ne', pos: '-top-1.5 -right-1.5 cursor-nesw-resize' },
                  { corner: 'sw', pos: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
                  { corner: 'se', pos: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
                ] as const
              ).map(({ corner, pos }) => (
                <div
                  key={corner}
                  onPointerDown={(e) => handleResizePointerDown(e, corner)}
                  onPointerMove={handleResizePointerMove}
                  onPointerUp={handleResizePointerUp}
                  title="拖动四角等比缩放图片显示尺寸"
                  className={`absolute ${pos} w-3 h-3 bg-white border-2 border-blue-600 rounded-[2px] shadow-xs z-30 hover:scale-125 transition-transform`}
                />
              ))}
            </>
          )}

          {/* Style B: Magnetic Straighten Rotation Handle right below the image frame */}
          {isProgressiveInlineMode &&
            selected &&
            !isCropping &&
            !isResizing &&
            !activeCustomDrag && (
              <MagneticRotateOverlay
                asset={asset}
                onDragStateChange={setIsStraightening}
                onCommitFineAngle={handleCommitFineAngle}
              />
            )}
        </div>

        {/* Quiet Caption, Wrap Anchor Indicator & Edited State (Strictly outside image handles) */}
        {!isInlineNode && (caption || isModified || showWrapAnchorBadge) && (
          <div
            className={`mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500 transition-opacity duration-150 ${
              isProgressiveInlineMode && (selected || isCropping)
                ? 'opacity-30 pointer-events-none'
                : 'opacity-100'
            }`}
          >
            <span className="truncate">{caption || asset.name}</span>
            <div className="flex items-center gap-2 shrink-0">
              {showWrapAnchorBadge && (
                <span className="text-[11px] text-blue-700 font-medium whitespace-nowrap">
                  {wrapMode === 'float-left' ? '锚定：左侧环绕相邻段落' : '锚定：右侧环绕相邻段落'}
                </span>
              )}
              {isModified && (
                <span className="text-[11px] text-gray-500 tabular-nums whitespace-nowrap">
                  已编辑 · {asset.processedWidth}×{asset.processedHeight}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  if (isInlineNode) {
    return (
      <NodeViewWrapper
        as="span"
        data-wrap="inline"
        className="answer-image-node-wrapper inline-block align-middle mx-1.5 my-1"
      >
        {renderContent()}
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper
      as="div"
      data-wrap={wrapMode}
      className={`answer-image-node-wrapper ${
        wrapMode === 'block' ? `flex ${alignJustifyClass}` : ''
      }`}
    >
      {renderContent()}
    </NodeViewWrapper>
  );
};
