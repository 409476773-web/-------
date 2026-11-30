import React, { useMemo, useState } from 'react';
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
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Crop,
  FileText,
  GripVertical,
  Heading as HeadingIcon,
  Image as ImageIcon,
  ImagePlus,
  Images,
  Maximize2,
  RotateCw,
  X,
} from 'lucide-react';
import type {
  DocumentBlockSummary,
  DocumentImageRef,
  ImageAssetRuntime,
  ImageWrapMode,
} from '../types/editor';
import { MAX_IMAGES_PER_QUESTION } from '../types/editor';

interface SideOutlinePanelProps {
  tab: 'outline' | 'images';
  onChangeTab: (tab: 'outline' | 'images') => void;
  blocks: DocumentBlockSummary[];
  documentImages: DocumentImageRef[];
  assets: Record<string, ImageAssetRuntime>;
  onClose: () => void;
  onMoveBlock: (fromIndex: number, toGapIndex: number) => void;
  onReorderImagesOnly: (nextOrderedIds: string[]) => void;
  onSelectBlockPos: (pos: number, assetId?: string) => void;
  onCycleWrapMode: (pos: number, nextWrap: ImageWrapMode) => void;
  onViewImage: (assetId: string) => void;
  onEditImage: (assetId: string) => void;
  onRotateImage: (assetId: string) => Promise<void>;
  onUploadMore: () => void;
}

const WRAP_LABELS: Record<ImageWrapMode, string> = {
  block: '独占一行',
  inline: '行内',
  'float-left': '左环绕',
  'float-right': '右环绕',
};

const NEXT_WRAP_CYCLE: Record<ImageWrapMode, ImageWrapMode> = {
  block: 'float-right',
  'float-right': 'float-left',
  'float-left': 'block',
  inline: 'block',
};

const SortableOutlineBlockRow: React.FC<{
  block: DocumentBlockSummary;
  assets: Record<string, ImageAssetRuntime>;
  onSelect: () => void;
  onCycleWrap: (next: ImageWrapMode) => void;
}> = ({ block, assets, onSelect, onCycleWrap }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: block.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isMedia = block.type === 'answerImage' || block.type === 'imageGroup';
  const asset = block.assetId ? assets[block.assetId] : undefined;

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="rounded-lg border-2 border-dashed border-blue-500 bg-blue-50/70 h-12 flex items-center justify-center text-xs font-medium text-blue-700"
      >
        释放鼠标放置到此处
      </div>
    );
  }

  if (block.type === 'answerImage') {
    const wrapMode = block.wrapMode || 'block';
    return (
      <div
        ref={setNodeRef}
        style={style}
        onClick={onSelect}
        className="group rounded-lg border border-blue-200/80 bg-blue-50/35 hover:bg-blue-50/70 hover:border-blue-400 transition-colors p-2 flex items-center gap-2 cursor-pointer select-none"
      >
        <button
          type="button"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          className="p-1 text-blue-500 hover:text-blue-700 cursor-grab active:cursor-grabbing shrink-0"
          title="拖动此图片至任意段落前后"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </button>

        <div className="w-10 h-10 rounded border border-gray-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
          {asset?.processedUrl ? (
            <img
              src={asset.processedUrl}
              alt={asset.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <ImageIcon className="w-4 h-4 text-gray-300" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-semibold text-gray-900 tabular-nums whitespace-nowrap">
              图 {block.imageOrderIndex}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCycleWrap(NEXT_WRAP_CYCLE[wrapMode]);
              }}
              className="px-1.5 py-0.5 text-[10px] font-medium text-blue-700 bg-white hover:bg-blue-100 border border-blue-200 rounded transition-colors whitespace-nowrap"
              title="点击快速切换图文环绕方式（独占一行 / 右环绕 / 左环绕）"
            >
              {WRAP_LABELS[wrapMode]}
            </button>
          </div>
          <div className="text-[11px] text-gray-500 truncate mt-0.5">
            {block.caption || asset?.name || '正文图片'}
          </div>
        </div>
      </div>
    );
  }

  if (block.type === 'imageGroup') {
    const ids = block.assetIds || [];
    return (
      <div
        ref={setNodeRef}
        style={style}
        onClick={onSelect}
        className="group rounded-lg border border-blue-200/80 bg-blue-50/35 hover:bg-blue-50/70 hover:border-blue-400 transition-colors p-2 flex items-center gap-2 cursor-pointer select-none"
      >
        <button
          type="button"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          className="p-1 text-blue-500 hover:text-blue-700 cursor-grab active:cursor-grabbing shrink-0"
          title="拖动整组图片调整位置"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </button>

        <div className="flex -space-x-2 shrink-0">
          {ids.slice(0, 3).map((id) => (
            <div
              key={id}
              className="w-8 h-8 rounded border border-white bg-gray-100 overflow-hidden shadow-2xs"
            >
              {assets[id]?.processedUrl && (
                <img
                  src={assets[id].processedUrl}
                  alt=""
                  className="w-full h-full object-cover"
                />
              )}
            </div>
          ))}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <Images className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span className="text-xs font-semibold text-gray-900 truncate">
              {block.previewText}
            </span>
          </div>
          <div className="text-[11px] text-gray-500 tabular-nums mt-0.5">
            共 {ids.length} 张 · 切至「仅看图片」可组内排序
          </div>
        </div>
      </div>
    );
  }

  // Heading / Paragraph / List compact structural row
  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      className={`group rounded-md px-2 py-1.5 flex items-center gap-2 hover:bg-gray-100/80 transition-colors cursor-pointer select-none ${
        block.type === 'heading' ? 'bg-gray-50/80' : ''
      }`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
        className="p-0.5 text-gray-300 group-hover:text-gray-500 cursor-grab active:cursor-grabbing shrink-0"
        title="拖动调整段落位置"
      >
        <GripVertical className="w-3 h-3" />
      </button>

      {block.type === 'heading' ? (
        <HeadingIcon className="w-3.5 h-3.5 text-gray-500 shrink-0" />
      ) : (
        <FileText className="w-3.5 h-3.5 text-gray-400 shrink-0" />
      )}

      <div className="flex-1 min-w-0">
        <div
          className={`text-xs truncate ${
            block.type === 'heading'
              ? 'font-semibold text-gray-900'
              : 'text-gray-600'
          }`}
        >
          {block.previewText}
        </div>
        {block.inlineImages && block.inlineImages.length > 0 && (
          <div className="text-[10px] text-blue-600 mt-0.5 tabular-nums">
            含 {block.inlineImages.length} 张行内图片
          </div>
        )}
      </div>

      {!isMedia && (
        <span className="text-[10px] text-gray-400 tabular-nums shrink-0">
          P{block.blockIndex + 1}
        </span>
      )}
    </div>
  );
};

const SortableImageOnlyRow: React.FC<{
  assetId: string;
  orderIndex: number;
  asset: ImageAssetRuntime | undefined;
  onSelect: () => void;
  onView: () => void;
  onEdit: () => void;
  onRotate: () => void;
}> = ({ assetId, orderIndex, asset, onSelect, onView, onEdit, onRotate }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: assetId });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="rounded-lg border-2 border-dashed border-blue-500 bg-blue-50/70 h-16 flex items-center justify-center text-xs font-medium text-blue-700 tabular-nums"
      >
        放置到第 {orderIndex} 张位置
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      className="group rounded-lg border border-gray-200 bg-white hover:border-blue-400 transition-colors p-2 flex items-center gap-2.5 cursor-pointer select-none shadow-2xs"
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
        className="p-1 text-gray-400 hover:text-blue-600 cursor-grab active:cursor-grabbing shrink-0"
        title="按住上下拖动调换图片顺序"
      >
        <GripVertical className="w-4 h-4" />
      </button>

      <div className="relative w-12 h-12 rounded border border-gray-200 bg-gray-50 overflow-hidden shrink-0 flex items-center justify-center">
        {asset?.processedUrl ? (
          <img
            src={asset.processedUrl}
            alt={asset.name}
            className="w-full h-full object-contain"
          />
        ) : (
          <ImageIcon className="w-4 h-4 text-gray-300" />
        )}
        <span className="absolute top-0 left-0 px-1 bg-gray-900/75 text-white text-[10px] font-mono tabular-nums rounded-br">
          {orderIndex}
        </span>
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-xs font-semibold text-gray-900 tabular-nums">
          第 {orderIndex} 张
        </div>
        <div className="text-[11px] text-gray-500 truncate mt-0.5">
          {asset?.name || '图片'}
        </div>
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onView();
          }}
          className="p-1 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded"
          title="放大检查"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
          className="p-1 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded"
          title="编辑裁切"
        >
          <Crop className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRotate();
          }}
          className="p-1 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded"
          title="旋转 90°"
        >
          <RotateCw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export const SideOutlinePanel: React.FC<SideOutlinePanelProps> = ({
  tab,
  onChangeTab,
  blocks,
  documentImages,
  assets,
  onClose,
  onMoveBlock,
  onReorderImagesOnly,
  onSelectBlockPos,
  onCycleWrapMode,
  onViewImage,
  onEditImage,
  onRotateImage,
  onUploadMore,
}) => {
  const [activeBlockDragId, setActiveBlockDragId] = useState<string | null>(null);
  const [activeImgDragId, setActiveImgDragId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const blockIds = useMemo(() => blocks.map((b) => b.id), [blocks]);
  const imageIds = useMemo(
    () => documentImages.map((img) => img.assetId),
    [documentImages]
  );

  const handleOutlineDragEnd = (event: DragEndEvent) => {
    setActiveBlockDragId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const fromIdx = blocks.findIndex((b) => b.id === String(active.id));
    const overIdx = blocks.findIndex((b) => b.id === String(over.id));
    if (fromIdx === -1 || overIdx === -1) return;
    // Map array move index to gap index cleanly
    const targetGap = overIdx > fromIdx ? overIdx + 1 : overIdx;
    onMoveBlock(fromIdx, targetGap);
  };

  const handleImagesOnlyDragEnd = (event: DragEndEvent) => {
    setActiveImgDragId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = imageIds.indexOf(String(active.id));
    const newIdx = imageIds.indexOf(String(over.id));
    if (oldIdx === -1 || newIdx === -1) return;
    onReorderImagesOnly(arrayMove(imageIds, oldIdx, newIdx));
  };

  const draggedBlock = activeBlockDragId
    ? blocks.find((b) => b.id === activeBlockDragId)
    : undefined;
  const draggedAsset = activeImgDragId ? assets[activeImgDragId] : undefined;

  return (
    <aside className="w-full xl:w-[316px] shrink-0 bg-white rounded-xl border border-gray-200 flex flex-col xl:sticky xl:top-[76px] xl:max-h-[calc(100vh-148px)] overflow-hidden">
      {/* Header */}
      <div className="px-3.5 py-3 border-b border-gray-200 flex items-center justify-between gap-2 shrink-0">
        <div>
          <h2 className="text-xs font-semibold text-gray-900">
            图文结构与排序
          </h2>
          <p className="text-[11px] text-gray-500 mt-0.5 tabular-nums">
            一屏纵览全篇 · 短距离精准拖排
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-md transition-colors"
          title="收起侧边大纲"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Dual View Tabs */}
      <div className="px-3 py-2 border-b border-gray-100 bg-gray-50/70 shrink-0">
        <div className="grid grid-cols-2 gap-1 p-0.5 bg-gray-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => onChangeTab('outline')}
            className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'outline'
                ? 'bg-white text-gray-900 shadow-2xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            图文大纲 ({blocks.length})
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('images')}
            className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
              tab === 'images'
                ? 'bg-white text-gray-900 shadow-2xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            仅看图片 ({documentImages.length})
          </button>
        </div>
      </div>

      {/* Scrollable Rail Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
        {tab === 'outline' ? (
          <>
            <p className="text-[11px] text-gray-400 px-1 pb-1">
              拖动蓝色图片项跨越长段落；点击“右环绕/独占一行”可快速切换环绕。
            </p>
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={(e: DragStartEvent) =>
                setActiveBlockDragId(String(e.active.id))
              }
              onDragEnd={handleOutlineDragEnd}
            >
              <SortableContext
                items={blockIds}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-1.5">
                  {blocks.map((block) => (
                    <SortableOutlineBlockRow
                      key={block.id}
                      block={block}
                      assets={assets}
                      onSelect={() => onSelectBlockPos(block.pos, block.assetId)}
                      onCycleWrap={(nextWrap) =>
                        onCycleWrapMode(block.pos, nextWrap)
                      }
                    />
                  ))}
                </div>
              </SortableContext>

              <DragOverlay adjustScale={false}>
                {draggedBlock ? (
                  <div className="rounded-lg border-2 border-blue-600 bg-white shadow-lg px-3 py-2 text-xs font-medium text-gray-900 flex items-center gap-2">
                    <GripVertical className="w-3.5 h-3.5 text-blue-600" />
                    <span className="truncate max-w-[200px]">
                      {draggedBlock.type === 'answerImage'
                        ? `图 ${draggedBlock.imageOrderIndex} · ${
                            draggedBlock.caption ||
                            assets[draggedBlock.assetId || '']?.name ||
                            '图片'
                          }`
                        : draggedBlock.previewText}
                    </span>
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>
          </>
        ) : (
          <>
            <p className="text-[11px] text-gray-400 px-1 pb-1">
              拖动交换图片先后顺序（保留正文中原有文字段落位置不动）。
            </p>
            {documentImages.length === 0 ? (
              <div className="py-10 text-center text-xs text-gray-400">
                当前尚无图片
              </div>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragStart={(e: DragStartEvent) =>
                  setActiveImgDragId(String(e.active.id))
                }
                onDragEnd={handleImagesOnlyDragEnd}
              >
                <SortableContext
                  items={imageIds}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-2">
                    {documentImages.map((ref) => (
                      <SortableImageOnlyRow
                        key={ref.assetId}
                        assetId={ref.assetId}
                        orderIndex={ref.orderIndex}
                        asset={assets[ref.assetId]}
                        onSelect={() => onSelectBlockPos(ref.nodePos, ref.assetId)}
                        onView={() => onViewImage(ref.assetId)}
                        onEdit={() => onEditImage(ref.assetId)}
                        onRotate={() => {
                          void onRotateImage(ref.assetId);
                        }}
                      />
                    ))}
                  </div>
                </SortableContext>

                <DragOverlay adjustScale={false}>
                  {draggedAsset ? (
                    <div className="rounded-lg border-2 border-blue-600 bg-white shadow-xl p-2 flex items-center gap-2.5 w-64">
                      <img
                        src={draggedAsset.processedUrl}
                        alt=""
                        className="w-10 h-10 object-cover rounded border border-gray-200"
                      />
                      <span className="text-xs font-semibold text-gray-900 truncate">
                        {draggedAsset.name}
                      </span>
                    </div>
                  ) : null}
                </DragOverlay>
              </DndContext>
            )}
          </>
        )}
      </div>

      {/* Footer Quick Append */}
      <div className="px-3 py-2.5 border-t border-gray-100 bg-gray-50/70 flex items-center justify-between gap-2 shrink-0">
        <span className="text-[11px] text-gray-500 tabular-nums">
          已传 {documentImages.length} / {MAX_IMAGES_PER_QUESTION} 张
        </span>
        <button
          type="button"
          onClick={onUploadMore}
          disabled={documentImages.length >= MAX_IMAGES_PER_QUESTION}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors disabled:opacity-40 whitespace-nowrap"
        >
          <ImagePlus className="w-3.5 h-3.5" />
          上传图片
        </button>
      </div>
    </aside>
  );
};
