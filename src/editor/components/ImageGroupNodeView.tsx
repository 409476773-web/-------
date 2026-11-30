import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertCircle,
  ArrowUpDown,
  Check,
  ChevronDown,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  GripVertical,
  ImagePlus,
  LayoutGrid,
  Loader2,
  Maximize2,
  MoreHorizontal,
  RefreshCcw,
  RefreshCw,
  Replace,
  RotateCw,
  Rows3,
  SplitSquareVertical,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { useEditorMedia } from '../../context/EditorMediaContext';
import type {
  AspectRatioPreset,
  ImageAssetRuntime,
  ImageCropRect,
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

interface SortableThumbCardProps {
  id: string;
  index: number;
  asset: ImageAssetRuntime | undefined;
  onView: () => void;
  onEdit: () => void;
  onRotate: () => void;
  onReplace: () => void;
  onDelete: () => void;
}

const SortableThumbCard: React.FC<SortableThumbCardProps> = ({
  id,
  index,
  asset,
  onView,
  onEdit,
  onRotate,
  onReplace,
  onDelete,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="rounded-lg border-2 border-dashed border-blue-500 bg-blue-50/70 min-h-[220px] flex flex-col items-center justify-center gap-1.5 text-blue-700 select-none"
      >
        <ArrowUpDown className="w-5 h-5" />
        <span className="text-xs font-medium tabular-nums">
          放置到第 {index + 1} 张位置
        </span>
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="group rounded-lg border border-gray-200 bg-white hover:border-blue-400 transition-colors overflow-hidden flex flex-col select-none shadow-2xs"
    >
      <div
        {...attributes}
        {...listeners}
        className="flex items-center justify-between px-2.5 py-2 bg-gray-50 border-b border-gray-100 cursor-grab active:cursor-grabbing"
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800 tabular-nums">
          <GripVertical className="w-3.5 h-3.5 text-gray-400 group-hover:text-blue-600" />
          <span>第 {index + 1} 张</span>
        </div>
        <span className="text-[11px] text-gray-400">拖动排序</span>
      </div>

      <div
        {...attributes}
        {...listeners}
        className="relative h-40 bg-gray-100/70 flex items-center justify-center p-2 cursor-grab active:cursor-grabbing overflow-hidden"
      >
        {asset && asset.status === 'ready' ? (
          <img
            src={asset.processedUrl}
            alt={asset.name}
            referrerPolicy="no-referrer"
            draggable={false}
            className="max-w-full max-h-full object-contain rounded-xs shadow-2xs"
          />
        ) : (
          <div className="text-xs text-gray-400">
            {asset?.status === 'uploading' ? '上传中...' : '加载失败'}
          </div>
        )}
      </div>

      <div className="px-2 py-1.5 border-t border-gray-100 bg-white flex items-center justify-between gap-1">
        <span className="text-[11px] text-gray-500 truncate max-w-[90px]" title={asset?.name}>
          {asset?.name || '未命名图片'}
        </span>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onView();
            }}
            className="p-1 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
            title="放大查看"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            className="p-1 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
            title="编辑图片"
          >
            <Crop className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRotate();
            }}
            className="p-1 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
            title="顺时针旋转 90°"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onReplace();
            }}
            className="p-1 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
            title="替换图片"
          >
            <Replace className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="p-1 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
            title="删除图片"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const ImageGroupNodeView: React.FC<NodeViewProps> = ({
  node,
  selected,
  updateAttributes,
  deleteNode,
  editor,
  getPos,
}) => {
  const {
    assets,
    remainingSlots,
    activeScheme,
    documentBlocks,
    activeCustomDrag,
    isCompactViewForced,
    openImageEditor,
    openLightbox,
    quickRotate90,
    applyImageEditInline,
    resetImageToOriginal,
    triggerReplaceAsset,
    retryUploadAsset,
    triggerAppendImages,
    startCustomImageDrag,
    notifyMessage,
  } = useEditorMedia();

  const assetIds: string[] = useMemo(
    () => (Array.isArray(node.attrs.assetIds) ? (node.attrs.assetIds as string[]) : []),
    [node.attrs.assetIds]
  );
  const title: string = (node.attrs.title as string) || '多图图片组';

  const [isSorting, setIsSorting] = useState(false);
  const [viewLayout, setViewLayout] = useState<'grid' | 'stack'>('grid');
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [rotatingId, setRotatingId] = useState<string | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [croppingCardId, setCroppingCardId] = useState<string | null>(null);
  const [draftCrop, setDraftCrop] = useState<ImageCropRect>({ ...DEFAULT_CROP_RECT });
  const [draftAspect, setDraftAspect] = useState<AspectRatioPreset>('free');
  const [isApplyingCrop, setIsApplyingCrop] = useState(false);
  const [openAspectForCardId, setOpenAspectForCardId] = useState<string | null>(null);
  const [openCardMenuId, setOpenCardMenuId] = useState<string | null>(null);

  const croppingCardElRef = useRef<HTMLDivElement | null>(null);

  const isProgressiveInlineMode =
    activeScheme === 'inline-edit' || activeScheme === 'combined';

  useEffect(() => {
    if (!isProgressiveInlineMode) {
      setCroppingCardId(null);
      setSelectedCardId(null);
      setOpenCardMenuId(null);
      setOpenAspectForCardId(null);
    }
  }, [isProgressiveInlineMode]);

  const enterCardCrop = useCallback(
    (targetId: string) => {
      const targetAsset = assets[targetId];
      if (!targetAsset || targetAsset.status !== 'ready') return;
      setOpenCardMenuId(null);
      setOpenAspectForCardId(null);
      setSelectedCardId(targetId);
      setDraftCrop({ ...targetAsset.editParams.crop });
      setDraftAspect(targetAsset.editParams.aspectPreset);
      setCroppingCardId(targetId);
    },
    [assets]
  );

  const commitCardCrop = useCallback(async () => {
    if (!croppingCardId || isApplyingCrop) return;
    const targetAsset = assets[croppingCardId];
    if (!targetAsset) {
      setCroppingCardId(null);
      return;
    }
    setIsApplyingCrop(true);
    setOpenAspectForCardId(null);
    try {
      await applyImageEditInline(croppingCardId, {
        ...targetAsset.editParams,
        crop: { ...draftCrop },
        aspectPreset: draftAspect,
        outputWidth: null,
        outputHeight: null,
      });
      setCroppingCardId(null);
    } finally {
      setIsApplyingCrop(false);
    }
  }, [
    croppingCardId,
    isApplyingCrop,
    assets,
    applyImageEditInline,
    draftCrop,
    draftAspect,
  ]);

  const cancelCardCrop = useCallback(() => {
    setOpenAspectForCardId(null);
    setCroppingCardId(null);
  }, []);

  // Enter or click outside cropping card commits crop; Escape cancels
  useEffect(() => {
    if (!croppingCardId) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelCardCrop();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        void commitCardCrop();
      }
    };

    const handlePointerDownOutside = (e: PointerEvent) => {
      if (
        croppingCardElRef.current &&
        !croppingCardElRef.current.contains(e.target as Node)
      ) {
        void commitCardCrop();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointerdown', handlePointerDownOutside, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointerdown', handlePointerDownOutside, true);
    };
  }, [croppingCardId, cancelCardCrop, commitCardCrop]);

  const myBlockIndex = useMemo(() => {
    const pos = typeof getPos === 'function' ? (getPos() ?? -1) : -1;
    const found = documentBlocks.find(
      (b) => b.type === 'imageGroup' && b.pos === pos
    );
    return found?.blockIndex ?? -1;
  }, [documentBlocks, getPos]);

  const isCompactMode =
    croppingCardId === null &&
    (isCompactViewForced || activeCustomDrag?.mode === 'collapse');
  const useCustomGroupDrag =
    activeScheme === 'collapse' ||
    activeScheme === 'wrap-anchor' ||
    activeScheme === 'combined';

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleStartGroupDrag = (e: React.PointerEvent) => {
    if (!useCustomGroupDrag) return;
    const pos = typeof getPos === 'function' ? (getPos() ?? -1) : -1;
    if (pos < 0) return;
    e.preventDefault();
    e.stopPropagation();
    startCustomImageDrag({
      mode: activeScheme === 'wrap-anchor' ? 'wrap-anchor' : 'collapse',
      sourceType: 'imageGroup',
      sourcePos: pos,
      sourceBlockIndex: myBlockIndex,
      assetId: assetIds[0],
      assetIds,
      label: `${title}（共 ${assetIds.length} 张）`,
      pointerX: e.clientX,
      pointerY: e.clientY,
    });
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = assetIds.indexOf(String(active.id));
    const newIndex = assetIds.indexOf(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;

    const nextIds = arrayMove(assetIds, oldIndex, newIndex);
    updateAttributes({ assetIds: nextIds });
  };

  const handleRemoveImage = (targetId: string) => {
    if (croppingCardId === targetId) {
      setCroppingCardId(null);
    }
    if (selectedCardId === targetId) {
      setSelectedCardId(null);
    }
    const nextIds = assetIds.filter((id) => id !== targetId);
    if (nextIds.length === 0) {
      deleteNode();
    } else {
      updateAttributes({ assetIds: nextIds });
    }
  };

  const handleFlipCard = async (targetId: string, axis: 'h' | 'v') => {
    const targetAsset = assets[targetId];
    if (!targetAsset) return;
    setOpenCardMenuId(null);
    await applyImageEditInline(targetId, flipEditParams(targetAsset.editParams, axis));
  };

  const handleCommitCardFineAngle = useCallback(
    async (targetId: string, nextFineAngle: number) => {
      const targetAsset = assets[targetId];
      if (!targetAsset) return;
      await applyImageEditInline(targetId, {
        ...targetAsset.editParams,
        fineAngle: nextFineAngle,
      });
    },
    [assets, applyImageEditInline]
  );

  const handleSelectCardCropAspect = (targetId: string, preset: AspectRatioPreset) => {
    setDraftAspect(preset);
    setOpenAspectForCardId(null);
    const targetAsset = assets[targetId];
    if (!targetAsset) return;
    const base = getBaseCanvasSize(
      targetAsset.originalWidth,
      targetAsset.originalHeight,
      targetAsset.editParams.rotation90
    );
    setDraftCrop((prev) =>
      computeAspectLockedCrop(prev, preset, base.width, base.height)
    );
  };

  const handleRotate = async (targetId: string) => {
    if (rotatingId) return;
    setRotatingId(targetId);
    try {
      await quickRotate90(targetId);
    } finally {
      setRotatingId(null);
    }
  };

  const handleAppend = () => {
    if (remainingSlots <= 0) {
      notifyMessage('当前题目已达到最多 9 张图片上限，请删除部分图片后再上传。', 'warning');
      return;
    }
    triggerAppendImages((newIds) => {
      if (newIds.length > 0) {
        updateAttributes({ assetIds: [...assetIds, ...newIds] });
      }
    });
  };

  const handleSplitAllToBlocks = () => {
    const pos = typeof getPos === 'function' ? getPos() : undefined;
    if (typeof pos !== 'number') return;

    const { schema } = editor.state;
    const nodesToInsert: Array<ReturnType<typeof schema.node>> = [];

    assetIds.forEach((id, idx) => {
      const imgNode = schema.nodes.answerImage?.create({
        assetId: id,
        wrapMode: 'block',
        align: 'center',
        displayWidth: 500,
        caption: assets[id]?.name || `第 ${idx + 1} 张`,
      });
      if (imgNode) nodesToInsert.push(imgNode);
      nodesToInsert.push(
        schema.nodes.paragraph.create(null, [
          schema.text(`（第 ${idx + 1} 问文字补充说明区域，可直接编辑）`),
        ])
      );
    });

    const tr = editor.state.tr.replaceWith(pos, pos + node.nodeSize, nodesToInsert);
    editor.view.dispatch(tr);
    editor.commands.focus();
    notifyMessage('已拆分为独立大图与说明段落，现在可直接体验正文内轻编辑与跨图排序。', 'info');
  };

  const handleInsertTextAfterIndex = (splitAfterIndex: number) => {
    const pos = typeof getPos === 'function' ? getPos() : undefined;
    if (typeof pos !== 'number') return;

    const beforeIds = assetIds.slice(0, splitAfterIndex + 1);
    const afterIds = assetIds.slice(splitAfterIndex + 1);
    const { schema } = editor.state;
    const replacementNodes: Array<ReturnType<typeof schema.node>> = [];

    const pushGroupOrSingle = (ids: string[], suffix: string) => {
      if (ids.length === 1) {
        const single = schema.nodes.answerImage?.create({
          assetId: ids[0],
          wrapMode: 'block',
          align: 'center',
          displayWidth: 520,
          caption: assets[ids[0]]?.name || '',
        });
        if (single) replacementNodes.push(single);
      } else if (ids.length > 1) {
        const grp = schema.nodes.imageGroup?.create({
          groupId: `grp-${Date.now()}-${suffix}`,
          assetIds: ids,
          title: '图片组',
        });
        if (grp) replacementNodes.push(grp);
      }
    };

    pushGroupOrSingle(beforeIds, 'a');
    replacementNodes.push(
      schema.nodes.paragraph.create(null, [schema.text('补充说明：')])
    );
    pushGroupOrSingle(afterIds, 'b');

    const tr = editor.state.tr.replaceWith(pos, pos + node.nodeSize, replacementNodes);
    editor.view.dispatch(tr);
    editor.commands.focus();
    notifyMessage('已在图片后插入文字说明段落。', 'info');
  };

  if (isCompactMode) {
    const isBeingDragged =
      activeCustomDrag?.sourceType === 'imageGroup' &&
      activeCustomDrag.sourceBlockIndex === myBlockIndex;
    return (
      <NodeViewWrapper as="div" contentEditable={false} className="my-2">
        <div
          onPointerDown={handleStartGroupDrag}
          className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-3 cursor-grab active:cursor-grabbing select-none ${
            isBeingDragged
              ? 'border-blue-400 border-dashed bg-blue-50/60 opacity-50'
              : 'border-blue-200 bg-blue-50/35 hover:border-blue-400'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <GripVertical className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="flex -space-x-2 shrink-0">
              {assetIds.slice(0, 4).map((id) => (
                <img
                  key={id}
                  src={assets[id]?.processedUrl}
                  alt=""
                  className="w-10 h-10 rounded object-cover border-2 border-white bg-gray-100 shadow-2xs"
                />
              ))}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-gray-900 truncate">
                {title} · 共 {assetIds.length} 张
              </div>
              <div className="text-[11px] text-gray-500">
                紧凑折叠态：按住可整体拖动图片组跨越文字段落
              </div>
            </div>
          </div>
          <span className="text-[11px] text-blue-600 font-medium whitespace-nowrap shrink-0">
            按住拖动整组
          </span>
        </div>
      </NodeViewWrapper>
    );
  }

  const activeAsset = activeDragId ? assets[activeDragId] : undefined;
  const activeDragIndex = activeDragId ? assetIds.indexOf(activeDragId) : -1;

  return (
    <NodeViewWrapper
      as="div"
      contentEditable={false}
      onClick={() => {
        setOpenCardMenuId(null);
        setOpenAspectForCardId(null);
      }}
      className={`my-5 rounded-xl border transition-colors bg-[#FAFBFD] select-none ${
        selected
          ? 'border-blue-500 ring-2 ring-blue-500/15'
          : isSorting
          ? 'border-blue-400'
          : 'border-gray-200'
      }`}
    >
      {/* Group Header */}
      <div className="px-4 py-3 border-b border-gray-200/80 bg-white rounded-t-xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onPointerDown={handleStartGroupDrag}
            title="拖动图片组调整在正文中的位置"
            className="text-gray-400 hover:text-blue-600 cursor-grab active:cursor-grabbing p-0.5 rounded"
          >
            <GripVertical className="w-4 h-4" />
          </button>
          <span className="text-sm font-semibold text-gray-900 truncate">{title}</span>
          <span className="text-xs text-gray-400" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-gray-600 tabular-nums whitespace-nowrap">
            共 {assetIds.length} 张
          </span>

          {!isSorting && (
            <div className="hidden sm:flex items-center gap-0.5 ml-2 p-0.5 bg-gray-100 rounded-md">
              <button
                type="button"
                onClick={() => setViewLayout('grid')}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  viewLayout === 'grid'
                    ? 'bg-white text-gray-900 shadow-2xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <LayoutGrid className="w-3 h-3" />
                网格
              </button>
              <button
                type="button"
                onClick={() => setViewLayout('stack')}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  viewLayout === 'stack'
                    ? 'bg-white text-gray-900 shadow-2xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Rows3 className="w-3 h-3" />
                大图逐页
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setCroppingCardId(null);
              setIsSorting((prev) => !prev);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              isSorting
                ? 'bg-blue-600 text-white hover:bg-blue-700'
                : 'bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200/80'
            }`}
          >
            {isSorting ? (
              <>
                <Check className="w-3.5 h-3.5" />
                完成排序
              </>
            ) : (
              <>
                <ArrowUpDown className="w-3.5 h-3.5" />
                调整顺序
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleAppend}
            disabled={remainingSlots <= 0}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 border border-gray-200 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
            title={remainingSlots <= 0 ? '已达到 9 张图片上限' : '继续追加上传图片到此图片组'}
          >
            <ImagePlus className="w-3.5 h-3.5" />
            追加图片
          </button>

          <button
            type="button"
            onClick={handleSplitAllToBlocks}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            title="将图片组拆分为独立大图与说明段落"
          >
            <SplitSquareVertical className="w-3.5 h-3.5" />
            拆分为独立图片
          </button>
        </div>
      </div>

      {/* Sort Mode Instruction Strip */}
      {isSorting && (
        <div className="px-4 py-2 bg-blue-50/70 border-b border-blue-100 flex items-center justify-between gap-2 text-xs text-blue-800">
          <span>
            排序模式已开启：按住任意缩略图拖拽至目标位置，松手后立即同步正文顺序。
          </span>
          <span className="text-[11px] text-blue-600 tabular-nums whitespace-nowrap">
            当前顺序：1 → {assetIds.length}
          </span>
        </div>
      )}

      {/* Body Area */}
      <div className="p-4">
        {isSorting ? (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={assetIds} strategy={rectSortingStrategy}>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                {assetIds.map((id, idx) => (
                  <SortableThumbCard
                    key={id}
                    id={id}
                    index={idx}
                    asset={assets[id]}
                    onView={() => openLightbox(id, assetIds)}
                    onEdit={() => {
                      if (isProgressiveInlineMode) {
                        setIsSorting(false);
                        enterCardCrop(id);
                      } else {
                        openImageEditor(id);
                      }
                    }}
                    onRotate={() => handleRotate(id)}
                    onReplace={() => triggerReplaceAsset(id)}
                    onDelete={() => handleRemoveImage(id)}
                  />
                ))}
              </div>
            </SortableContext>

            <DragOverlay adjustScale={false}>
              {activeDragId ? (
                <div className="rounded-lg border-2 border-blue-600 bg-white shadow-xl overflow-hidden opacity-95 w-60">
                  <div className="px-2.5 py-1.5 bg-blue-600 text-white text-xs font-semibold flex items-center justify-between tabular-nums">
                    <span>移动中 · 原第 {activeDragIndex + 1} 张</span>
                    <GripVertical className="w-3.5 h-3.5" />
                  </div>
                  <div className="h-36 bg-gray-50 flex items-center justify-center p-2">
                    {activeAsset?.processedUrl && (
                      <img
                        src={activeAsset.processedUrl}
                        alt={activeAsset.name}
                        className="max-w-full max-h-full object-contain"
                      />
                    )}
                  </div>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        ) : (
          <div
            className={
              viewLayout === 'grid'
                ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4'
                : 'flex flex-col gap-5'
            }
          >
            {assetIds.map((id, idx) => {
              const asset = assets[id];
              const isModified = asset ? isEditParamsModified(asset.editParams) : false;
              const isThisCropping =
                isProgressiveInlineMode && croppingCardId === id;
              const isThisSelected =
                isProgressiveInlineMode && selectedCardId === id;

              return (
                <div
                  key={id}
                  ref={(el) => {
                    if (isThisCropping) {
                      croppingCardElRef.current = el;
                    }
                  }}
                  onClick={(e) => {
                    if (isProgressiveInlineMode) {
                      e.stopPropagation();
                      setOpenCardMenuId(null);
                      setSelectedCardId(id);
                    }
                  }}
                  className={`rounded-lg border bg-white overflow-visible flex flex-col transition-colors ${
                    isThisCropping
                      ? 'border-blue-500 ring-2 ring-blue-500/15 z-20'
                      : isThisSelected
                      ? 'border-blue-400 ring-1 ring-blue-500/20 z-10'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="px-3 py-2 border-b border-gray-100 flex items-center justify-between gap-2 bg-gray-50/60 rounded-t-lg">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-semibold text-gray-900 tabular-nums whitespace-nowrap">
                        第 {idx + 1} 张
                      </span>
                      <span className="text-gray-300" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className="text-xs text-gray-500 truncate"
                        title={asset?.name}
                      >
                        {asset?.name || '图片'}
                      </span>
                    </div>
                    {isModified && (
                      <span className="text-[11px] text-blue-600 whitespace-nowrap shrink-0">
                        已编辑
                      </span>
                    )}
                  </div>

                  {/* Strictly Preserved Original Card Size (Zero Expansion / Zero Layout Shift) */}
                  <div
                    className={`relative bg-[#F3F4F6]/60 flex items-center justify-center group/cardimg ${
                      viewLayout === 'grid'
                        ? isProgressiveInlineMode
                          ? 'h-56 px-2.5 pt-2.5 pb-6 overflow-visible'
                          : 'h-56 p-2.5 overflow-hidden'
                        : isProgressiveInlineMode
                        ? 'max-h-[540px] px-4 pt-4 pb-8 overflow-visible'
                        : 'max-h-[540px] p-4 overflow-hidden'
                    }`}
                  >
                    {!asset ? (
                      <div className="text-xs text-gray-400">图片未加载</div>
                    ) : asset.status === 'uploading' ? (
                      <div className="flex flex-col items-center gap-2 text-xs text-gray-600">
                        <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                        <span className="tabular-nums">上传中 {asset.progress}%</span>
                      </div>
                    ) : asset.status === 'error' ? (
                      <div className="flex flex-col items-center gap-2 p-3 text-center">
                        <AlertCircle className="w-5 h-5 text-red-500" />
                        <span className="text-xs text-red-700">
                          {asset.errorMessage || '上传失败'}
                        </span>
                        <button
                          type="button"
                          onClick={() => retryUploadAsset(id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md"
                        >
                          <RefreshCw className="w-3 h-3" />
                          重试上传
                        </button>
                      </div>
                    ) : (
                      <>
                        {/* Subtle top-right zoom button in Scheme 5 so single-click selects card cleanly */}
                        {isProgressiveInlineMode && !isThisCropping && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openLightbox(id, assetIds);
                            }}
                            title="高清放大检查公式清晰度"
                            className="absolute top-2 right-2 z-20 opacity-0 group-hover/cardimg:opacity-100 transition-opacity p-1 bg-white/90 hover:bg-white text-gray-600 hover:text-gray-900 border border-gray-200 rounded shadow-2xs"
                          >
                            <Maximize2 className="w-3 h-3" />
                          </button>
                        )}

                        {/* Tight Image Frame hugging the exact rendered image bounds */}
                        <div className="relative inline-flex items-center justify-center max-w-full max-h-full">
                          <img
                            src={asset.processedUrl}
                            alt={asset.name}
                            referrerPolicy="no-referrer"
                            draggable={false}
                            onClick={(e) => {
                              if (isProgressiveInlineMode) {
                                e.stopPropagation();
                                setSelectedCardId(id);
                              } else {
                                openLightbox(id, assetIds);
                              }
                            }}
                            onDoubleClick={(e) => {
                              if (isProgressiveInlineMode && !isThisCropping) {
                                e.stopPropagation();
                                enterCardCrop(id);
                              }
                            }}
                            className={`block max-w-full object-contain rounded-xs shadow-2xs ${
                              viewLayout === 'grid'
                                ? 'max-h-[188px]'
                                : 'max-h-[480px]'
                            } ${
                              isProgressiveInlineMode
                                ? 'cursor-pointer'
                                : 'cursor-zoom-in transition-transform duration-150 hover:scale-[1.01]'
                            }`}
                            title={
                              isProgressiveInlineMode
                                ? '单击选中（显示底部磁吸旋转手柄），双击直接原地裁切'
                                : '点击放大检查清晰度与公式细节'
                            }
                          />

                          {/* True In-Place Crop strictly inside original card dimensions */}
                          {isThisCropping && (
                            <InPlaceCropOverlay
                              asset={asset}
                              draftCrop={draftCrop}
                              aspectPreset={draftAspect}
                              onChangeCrop={setDraftCrop}
                              allowGhostOverflow={false}
                              compact={viewLayout === 'grid'}
                            />
                          )}

                          {/* Style B Magnetic Straighten Rotation Handle right below card image */}
                          {isProgressiveInlineMode &&
                            isThisSelected &&
                            !isThisCropping && (
                              <MagneticRotateOverlay
                                asset={asset}
                                compact={viewLayout === 'grid'}
                                onCommitFineAngle={(angle) =>
                                  handleCommitCardFineAngle(id, angle)
                                }
                              />
                            )}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Action Footer: Morphs in-place during crop; 1-click 90° rotate when idle */}
                  <div className="px-2.5 py-2 border-t border-gray-100 bg-white rounded-b-lg flex items-center justify-between gap-1">
                    {isProgressiveInlineMode && isThisCropping ? (
                      <>
                        <div className="flex items-center gap-1">
                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenAspectForCardId(
                                  openAspectForCardId === id ? null : id
                                );
                              }}
                              className="inline-flex items-center gap-0.5 px-1.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100 rounded transition-colors whitespace-nowrap"
                            >
                              <span>
                                {CROP_ASPECT_PRESETS.find((p) => p.id === draftAspect)
                                  ?.shortLabel || '自由'}
                              </span>
                              <ChevronDown className="w-3 h-3 text-gray-400" />
                            </button>
                            {openAspectForCardId === id && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute left-0 bottom-full mb-1.5 w-28 bg-white border border-gray-200 rounded-lg shadow-xl p-1 z-40"
                              >
                                {CROP_ASPECT_PRESETS.map((p) => (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() =>
                                      handleSelectCardCropAspect(id, p.id)
                                    }
                                    className={`w-full text-left px-2 py-1 text-xs rounded transition-colors ${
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
                              onClick={(e) => {
                                e.stopPropagation();
                                setDraftAspect('free');
                                setDraftCrop({ ...DEFAULT_CROP_RECT });
                              }}
                              className="px-1.5 py-1 text-[11px] text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors whitespace-nowrap"
                              title="选区恢复为整张图"
                            >
                              全选
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              cancelCardCrop();
                            }}
                            disabled={isApplyingCrop}
                            className="p-1 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
                            title="取消 (Esc)"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isApplyingCrop}
                            onClick={(e) => {
                              e.stopPropagation();
                              void commitCardCrop();
                            }}
                            className="inline-flex items-center gap-0.5 px-2 py-1 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors whitespace-nowrap disabled:opacity-60"
                            title="完成裁切（也可点击外部或按 Enter）"
                          >
                            {isApplyingCrop ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Check className="w-3 h-3" />
                            )}
                            完成
                          </button>
                        </div>
                      </>
                    ) : isProgressiveInlineMode ? (
                      <>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!asset || asset.status !== 'ready'}
                            onClick={(e) => {
                              e.stopPropagation();
                              enterCardCrop(id);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-gray-800 hover:bg-blue-50 hover:text-blue-700 rounded transition-colors disabled:opacity-40 whitespace-nowrap"
                            title="在当前卡片原尺寸直接裁切（不变大、不弹窗）"
                          >
                            <Crop className="w-3.5 h-3.5 text-blue-600" />
                            裁切
                          </button>
                          <button
                            type="button"
                            disabled={
                              !asset || asset.status !== 'ready' || rotatingId === id
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenCardMenuId(null);
                              void handleRotate(id);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-gray-800 hover:bg-blue-50 hover:text-blue-700 rounded transition-colors disabled:opacity-40 whitespace-nowrap"
                            title="一键顺时针旋转 90°（即时生效）；选中卡片可拖动下方手柄微调角度"
                          >
                            <RotateCw
                              className={`w-3.5 h-3.5 text-blue-600 ${
                                rotatingId === id ? 'animate-spin' : ''
                              }`}
                            />
                            旋转
                          </button>
                        </div>

                        <div className="relative">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenCardMenuId(openCardMenuId === id ? null : id);
                            }}
                            className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
                            title="更多操作"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                          {openCardMenuId === id && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-0 bottom-full mb-1.5 w-44 bg-white border border-gray-200 rounded-lg shadow-xl p-1 z-40 text-left"
                            >
                              <button
                                type="button"
                                onClick={() => void handleFlipCard(id, 'h')}
                                className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-gray-700 hover:bg-gray-50 rounded"
                              >
                                <FlipHorizontal2 className="w-3.5 h-3.5 text-gray-500" />
                                水平翻转（镜像纠正）
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleFlipCard(id, 'v')}
                                className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-gray-700 hover:bg-gray-50 rounded"
                              >
                                <FlipVertical2 className="w-3.5 h-3.5 text-gray-500" />
                                垂直翻转
                              </button>
                              <div className="my-1 border-t border-gray-100" />
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenCardMenuId(null);
                                  openLightbox(id, assetIds);
                                }}
                                className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-gray-700 hover:bg-gray-50 rounded"
                              >
                                <Maximize2 className="w-3.5 h-3.5 text-gray-500" />
                                高清放大查看
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenCardMenuId(null);
                                  handleInsertTextAfterIndex(idx);
                                }}
                                className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-gray-700 hover:bg-gray-50 rounded"
                              >
                                <Type className="w-3.5 h-3.5 text-gray-500" />
                                此图后插文字
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenCardMenuId(null);
                                  triggerReplaceAsset(id);
                                }}
                                className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-gray-700 hover:bg-gray-50 rounded"
                              >
                                <Replace className="w-3.5 h-3.5 text-gray-500" />
                                替换图片
                              </button>
                              {isModified && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenCardMenuId(null);
                                    void resetImageToOriginal(id);
                                  }}
                                  className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-blue-700 hover:bg-blue-50 rounded"
                                >
                                  <RefreshCcw className="w-3.5 h-3.5" />
                                  恢复原图
                                </button>
                              )}
                              <div className="my-1 border-t border-gray-100" />
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenCardMenuId(null);
                                  handleRemoveImage(id);
                                }}
                                className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-red-600 hover:bg-red-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                删除图片
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openImageEditor(id)}
                            disabled={!asset || asset.status !== 'ready'}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded transition-colors disabled:opacity-40 whitespace-nowrap"
                            title="裁切、纠偏旋转、翻转"
                          >
                            <Crop className="w-3.5 h-3.5" />
                            编辑
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRotate(id)}
                            disabled={
                              !asset || asset.status !== 'ready' || rotatingId === id
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100 rounded transition-colors disabled:opacity-40 whitespace-nowrap"
                            title="顺时针旋转 90°"
                          >
                            <RotateCw
                              className={`w-3.5 h-3.5 ${
                                rotatingId === id ? 'animate-spin' : ''
                              }`}
                            />
                            旋转
                          </button>
                        </div>

                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => openLightbox(id, assetIds)}
                            disabled={!asset || asset.status !== 'ready'}
                            className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors disabled:opacity-40"
                            title="高清放大查看"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleInsertTextAfterIndex(idx)}
                            className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
                            title="在此图后拆分并插入文字说明"
                          >
                            <Type className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerReplaceAsset(id)}
                            className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors"
                            title="替换此图片"
                          >
                            <Replace className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(id)}
                            className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                            title="删除此图片"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </NodeViewWrapper>
  );
};
