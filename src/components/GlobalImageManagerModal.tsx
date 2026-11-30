import React, { useEffect, useState } from 'react';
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
  ArrowUpDown,
  Crop,
  GripVertical,
  ImagePlus,
  Maximize2,
  Replace,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import type { ImageAssetRuntime } from '../types/editor';
import { MAX_IMAGES_PER_QUESTION } from '../types/editor';

interface GlobalImageManagerModalProps {
  orderedAssetIds: string[];
  assets: Record<string, ImageAssetRuntime>;
  onClose: () => void;
  onReorder: (nextOrderedIds: string[]) => void;
  onView: (assetId: string) => void;
  onEdit: (assetId: string) => void;
  onRotate: (assetId: string) => Promise<void>;
  onReplace: (assetId: string) => void;
  onDelete: (assetId: string) => void;
  onAppend: () => void;
}

interface SortableModalCardProps {
  id: string;
  index: number;
  asset: ImageAssetRuntime | undefined;
  onView: () => void;
  onEdit: () => void;
  onRotate: () => void;
  onReplace: () => void;
  onDelete: () => void;
}

const SortableModalCard: React.FC<SortableModalCardProps> = ({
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
        className="rounded-xl border-2 border-dashed border-blue-500 bg-blue-50/70 min-h-[240px] flex flex-col items-center justify-center gap-2 text-blue-700"
      >
        <ArrowUpDown className="w-5 h-5" />
        <span className="text-xs font-semibold tabular-nums">
          插入到第 {index + 1} 张位置
        </span>
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="group rounded-xl border border-gray-200 bg-white hover:border-blue-400 transition-colors overflow-hidden flex flex-col shadow-2xs"
    >
      <div
        {...attributes}
        {...listeners}
        className="px-3 py-2 bg-gray-50 border-b border-gray-100 flex items-center justify-between cursor-grab active:cursor-grabbing"
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-900 tabular-nums">
          <GripVertical className="w-4 h-4 text-gray-400 group-hover:text-blue-600" />
          <span>第 {index + 1} 张</span>
        </div>
        <span className="text-[11px] text-gray-400">按住拖拽</span>
      </div>

      <div
        {...attributes}
        {...listeners}
        className="h-44 bg-gray-100/70 flex items-center justify-center p-3 cursor-grab active:cursor-grabbing overflow-hidden"
      >
        {asset?.processedUrl ? (
          <img
            src={asset.processedUrl}
            alt={asset.name}
            draggable={false}
            className="max-w-full max-h-full object-contain rounded-xs shadow-2xs"
          />
        ) : (
          <span className="text-xs text-gray-400">加载中...</span>
        )}
      </div>

      <div className="px-2.5 py-2 border-t border-gray-100 flex items-center justify-between gap-1 bg-white">
        <span className="text-xs text-gray-500 truncate" title={asset?.name}>
          {asset?.name || '图片'}
        </span>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onView}
            className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
            title="高清放大查看"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
            title="编辑图片"
          >
            <Crop className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRotate}
            className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
            title="顺时针旋转 90°"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onReplace}
            className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
            title="替换图片"
          >
            <Replace className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
            title="删除图片"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const GlobalImageManagerModal: React.FC<GlobalImageManagerModalProps> = ({
  orderedAssetIds,
  assets,
  onClose,
  onReorder,
  onView,
  onEdit,
  onRotate,
  onReplace,
  onDelete,
  onAppend,
}) => {
  const [items, setItems] = useState<string[]>(orderedAssetIds);
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    setItems(orderedAssetIds);
  }, [orderedAssetIds]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = items.indexOf(String(active.id));
    const newIndex = items.indexOf(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;
    const next = arrayMove(items, oldIndex, newIndex);
    setItems(next);
    onReorder(next);
  };

  const activeAsset = activeId ? assets[activeId] : undefined;
  const activeIndex = activeId ? items.indexOf(activeId) : -1;

  return (
    <div
      className="fixed inset-0 z-50 bg-gray-950/60 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="作答图片管理与排序"
    >
      <div className="w-full max-w-[920px] max-h-[86vh] bg-white rounded-xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-gray-900">
              图片管理与顺序调整
            </h2>
            <p className="text-xs text-gray-500 mt-0.5 tabular-nums">
              已上传 {items.length} / {MAX_IMAGES_PER_QUESTION} 张 · 拖拽缩略图卡片即可实时同步正文顺序
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onAppend}
              disabled={items.length >= MAX_IMAGES_PER_QUESTION}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 border border-gray-200 rounded-lg transition-colors disabled:opacity-45 whitespace-nowrap"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              追加上传
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
            >
              完成
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sortable Grid */}
        <div className="flex-1 overflow-y-auto p-6 bg-[#F8FAFC]">
          {items.length === 0 ? (
            <div className="py-16 text-center text-sm text-gray-500">
              当前作答尚未上传图片，可点击右上角“追加上传”或直接在正文中粘贴、拖拽图片。
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
            >
              <SortableContext items={items} strategy={rectSortingStrategy}>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {items.map((id, idx) => (
                    <SortableModalCard
                      key={id}
                      id={id}
                      index={idx}
                      asset={assets[id]}
                      onView={() => onView(id)}
                      onEdit={() => onEdit(id)}
                      onRotate={() => {
                        void onRotate(id);
                      }}
                      onReplace={() => onReplace(id)}
                      onDelete={() => onDelete(id)}
                    />
                  ))}
                </div>
              </SortableContext>

              <DragOverlay adjustScale={false}>
                {activeId ? (
                  <div className="rounded-xl border-2 border-blue-600 bg-white shadow-2xl overflow-hidden w-64 opacity-95">
                    <div className="px-3 py-2 bg-blue-600 text-white text-xs font-semibold flex items-center justify-between tabular-nums">
                      <span>正在拖动 · 第 {activeIndex + 1} 张</span>
                      <GripVertical className="w-4 h-4" />
                    </div>
                    <div className="h-40 bg-gray-50 flex items-center justify-center p-2">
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
          )}
        </div>
      </div>
    </div>
  );
};
