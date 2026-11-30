import React from 'react';
import {
  ArrowDownUp,
  Crop,
  Layers,
  Minimize2,
  MousePointerClick,
  PanelRight,
  WrapText,
} from 'lucide-react';
import type { SortSchemeId } from '../types/editor';

interface SchemeComparisonBarProps {
  activeScheme: SortSchemeId;
  onChangeScheme: (scheme: SortSchemeId) => void;
  isOutlineOpen: boolean;
  onToggleOutline: () => void;
  isCompactPreview: boolean;
  onToggleCompactPreview: () => void;
}

export const SCHEME_META: Record<
  SortSchemeId,
  {
    shortLabel: string;
    title: string;
    howToTest: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  'inline-edit': {
    shortLabel: '方案 5 · 正文内轻编辑',
    title: '原位直操裁切 · 一键转 90° · 磁吸旋转手柄（自动缩放填满）',
    howToTest:
      '体验方式：点击图片后，点「旋转」原地直转 90°；拖动图片底部磁吸旋转手柄可微调角度并自动缩放填满画布（松手即存、双击归零）；双击图片或点「裁切」直接原尺寸拖角框选（点击空白处即存）。',
    Icon: Crop,
  },
  outline: {
    shortLabel: '方案 1 · 侧边图文大纲',
    title: '右侧「图文结构大纲 & 仅看图片」双视图侧栏',
    howToTest:
      '体验方式：在右侧面板直接跨段落短距离拖拽图片（支持切换「图文大纲 / 仅看图片」），左侧正文实时同步重排并定位。',
    Icon: PanelRight,
  },
  collapse: {
    shortLabel: '方案 2 · 拖拽自动折叠',
    title: '正文内拖拽触发「紧凑折叠视图」（Drag-to-Collapse）',
    howToTest:
      '体验方式：按住任意图片左上角「按住折叠拖动」手柄开始移动，所有大图瞬间折叠为紧凑条、消除长距离滚屏，松手即恢复原尺寸。',
    Icon: Minimize2,
  },
  'quick-jump': {
    shortLabel: '方案 3 · 悬浮栏精准直达',
    title: '选中图片悬浮栏「零拖拽精准移动」菜单',
    howToTest:
      '体验方式：点击任意图片，打开悬浮工具栏中的「移动到」菜单，一键置顶/调序或直达指定段落前/后，完全无需按住拖动。',
    Icon: MousePointerClick,
  },
  'wrap-anchor': {
    shortLabel: '方案 4 · 段落环绕落区',
    title: '段落级「左/右环绕 + 独占一行」空间落区直拖',
    howToTest:
      '体验方式：按住图片上的「环绕落区拖动」手柄滑过任意正文段落，直接拖入段落左侧、右侧、上方或下方，一步完成移位与环绕设置。',
    Icon: WrapText,
  },
  combined: {
    shortLabel: '综合方案 · 全部融合',
    title: '完整融合方案（原位轻编辑 + 侧边大纲 + 精准直达 + 环绕落区）',
    howToTest:
      '体验方式：同时体验原位裁切/一键转 90°/磁吸手柄微调、右侧大纲短距拖排、以及段落环绕落区直拖。',
    Icon: Layers,
  },
};

const SCHEME_ORDER: SortSchemeId[] = [
  'inline-edit',
  'outline',
  'collapse',
  'quick-jump',
  'wrap-anchor',
  'combined',
];

export const SchemeComparisonBar: React.FC<SchemeComparisonBarProps> = ({
  activeScheme,
  onChangeScheme,
  isOutlineOpen,
  onToggleOutline,
  isCompactPreview,
  onToggleCompactPreview,
}) => {
  const current = SCHEME_META[activeScheme];
  const supportsOutline = activeScheme === 'outline' || activeScheme === 'combined';
  const supportsCompact = activeScheme === 'collapse' || activeScheme === 'combined';

  return (
    <div className="bg-white border-b border-gray-200 px-4 sm:px-6 py-2.5">
      <div className="max-w-[1260px] mx-auto space-y-2">
        {/* Top Row: Scheme Switcher Tabs + Quick Auxiliary Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0 overflow-x-auto pb-0.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-900 whitespace-nowrap shrink-0">
              <ArrowDownUp className="w-3.5 h-3.5 text-blue-600" />
              交互方案对比
            </span>
            <div
              className="flex items-center gap-1 p-0.5 bg-gray-100 rounded-lg shrink-0"
              role="tablist"
              aria-label="切换交互优化方案"
            >
              {SCHEME_ORDER.map((id) => {
                const meta = SCHEME_META[id];
                const active = activeScheme === id;
                const Icon = meta.Icon;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onChangeScheme(id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-blue-700 shadow-2xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{meta.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {supportsCompact && (
              <button
                type="button"
                onClick={onToggleCompactPreview}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                  isCompactPreview
                    ? 'bg-blue-50 border-blue-300 text-blue-700'
                    : 'bg-white border-gray-200 text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                }`}
                title="手动切换紧凑折叠视图，便于预览折叠效果并快速拖拽"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                {isCompactPreview ? '退出紧凑视图' : '手动折叠大图'}
              </button>
            )}

            {supportsOutline && (
              <button
                type="button"
                onClick={onToggleOutline}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                  isOutlineOpen
                    ? 'bg-blue-50 border-blue-300 text-blue-700'
                    : 'bg-white border-gray-200 text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                <PanelRight className="w-3.5 h-3.5" />
                {isOutlineOpen ? '收起侧边大纲' : '展开侧边大纲'}
              </button>
            )}
          </div>
        </div>

        {/* Bottom Row: Concise 1-line Operational Hint */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
          <span className="font-medium text-gray-800">{current.title}</span>
          <span className="text-gray-300" aria-hidden="true">
            ·
          </span>
          <span>{current.howToTest}</span>
        </div>
      </div>
    </div>
  );
};
