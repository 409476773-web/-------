import React from 'react';
import type { Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowUpDown,
  Bold,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Redo2,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';
import { MAX_IMAGES_PER_QUESTION } from '../types/editor';

interface EditorToolbarProps {
  editor: Editor | null;
  totalImageCount: number;
  onTriggerUpload: () => void;
  onOpenGlobalSort: () => void;
}

const FONT_FAMILIES = [
  { label: '默认（苹方）', value: '' },
  { label: '苹方 PingFang', value: "'PingFang SC', 'Hiragino Sans GB', sans-serif" },
  { label: '宋体 Serif', value: "'Songti SC', 'STSong', Georgia, serif" },
  { label: '楷体 KaiTi', value: "'Kaiti SC', 'STKaiti', serif" },
  { label: '等宽 Mono', value: "'IBM Plex Mono', Menlo, monospace" },
];

const FONT_SIZES = ['12px', '14px', '15px', '16px', '18px', '20px', '24px'];

export const EditorToolbar: React.FC<EditorToolbarProps> = ({
  editor,
  totalImageCount,
  onTriggerUpload,
  onOpenGlobalSort,
}) => {
  if (!editor) return null;

  const currentFontFamily =
    (editor.getAttributes('textStyle').fontFamily as string | undefined) || '';
  const currentFontSize =
    (editor.getAttributes('textStyle').fontSize as string | undefined) || '15px';

  const isQuotaReached = totalImageCount >= MAX_IMAGES_PER_QUESTION;

  const btnBase =
    'p-1.5 rounded-md transition-colors text-gray-700 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-35 disabled:cursor-not-allowed';
  const btnActive = 'bg-blue-50 text-blue-700 hover:bg-blue-100 hover:text-blue-800';

  return (
    <div className="sticky top-[56px] z-30 px-3 sm:px-4 py-2 bg-white/95 backdrop-blur-xs border-b border-gray-200 flex flex-wrap items-center justify-between gap-2 select-none rounded-t-xl">
      {/* Left Formatting Controls */}
      <div className="flex flex-wrap items-center gap-1">
        {/* Undo / Redo */}
        <button
          type="button"
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          className={btnBase}
          title="撤销 (Ctrl/Cmd + Z)"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          className={btnBase}
          title="重做 (Ctrl/Cmd + Shift + Z)"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <div className="w-px h-4 bg-gray-200 mx-1" />

        {/* Font Family */}
        <select
          aria-label="字体"
          value={currentFontFamily}
          onChange={(e) => {
            const val = e.target.value;
            if (!val) {
              editor.chain().focus().unsetFontFamily().run();
            } else {
              editor.chain().focus().setFontFamily(val).run();
            }
          }}
          className="h-7 px-2 text-xs text-gray-700 bg-white border border-gray-200 rounded-md hover:border-gray-300 focus:outline-none focus:border-blue-500 cursor-pointer"
        >
          {FONT_FAMILIES.map((f) => (
            <option key={f.label} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>

        {/* Font Size */}
        <select
          aria-label="字号"
          value={currentFontSize}
          onChange={(e) => {
            editor.chain().focus().setFontSize(e.target.value).run();
          }}
          className="h-7 px-1.5 text-xs text-gray-700 bg-white border border-gray-200 rounded-md hover:border-gray-300 focus:outline-none focus:border-blue-500 cursor-pointer tabular-nums"
        >
          {FONT_SIZES.map((sz) => (
            <option key={sz} value={sz}>
              {sz}
            </option>
          ))}
        </select>

        <div className="w-px h-4 bg-gray-200 mx-1" />

        {/* Bold / Italic / Underline */}
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBold().run()}
          className={`${btnBase} ${editor.isActive('bold') ? btnActive : ''}`}
          title="加粗 (Ctrl/Cmd + B)"
        >
          <Bold className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleItalic().run()}
          className={`${btnBase} ${editor.isActive('italic') ? btnActive : ''}`}
          title="倾斜 (Ctrl/Cmd + I)"
        >
          <Italic className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          className={`${btnBase} ${editor.isActive('underline') ? btnActive : ''}`}
          title="下划线 (Ctrl/Cmd + U)"
        >
          <UnderlineIcon className="w-4 h-4" />
        </button>

        <div className="w-px h-4 bg-gray-200 mx-1" />

        {/* Paragraph Text Alignment (explicitly distinguished from Image Alignment) */}
        <div
          className="flex items-center gap-0.5"
          role="group"
          aria-label="文字段落对齐"
        >
          <button
            type="button"
            onClick={() => editor.chain().focus().setTextAlign('left').run()}
            className={`${btnBase} ${
              editor.isActive({ textAlign: 'left' }) ? btnActive : ''
            }`}
            title="文字段落左对齐"
          >
            <AlignLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().setTextAlign('center').run()}
            className={`${btnBase} ${
              editor.isActive({ textAlign: 'center' }) ? btnActive : ''
            }`}
            title="文字段落居中"
          >
            <AlignCenter className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().setTextAlign('right').run()}
            className={`${btnBase} ${
              editor.isActive({ textAlign: 'right' }) ? btnActive : ''
            }`}
            title="文字段落右对齐"
          >
            <AlignRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().setTextAlign('justify').run()}
            className={`${btnBase} ${
              editor.isActive({ textAlign: 'justify' }) ? btnActive : ''
            }`}
            title="文字段落两端对齐"
          >
            <AlignJustify className="w-4 h-4" />
          </button>
        </div>

        <div className="w-px h-4 bg-gray-200 mx-1" />

        {/* Lists */}
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          className={`${btnBase} ${editor.isActive('bulletList') ? btnActive : ''}`}
          title="无序列表"
        >
          <List className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          className={`${btnBase} ${editor.isActive('orderedList') ? btnActive : ''}`}
          title="有序列表"
        >
          <ListOrdered className="w-4 h-4" />
        </button>
      </div>

      {/* Right Media Controls (Primary Image Upload & Global Sort) */}
      <div className="flex items-center gap-2 shrink-0">
        {totalImageCount > 0 && (
          <button
            type="button"
            onClick={onOpenGlobalSort}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 border border-gray-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            title="集中管理并拖拽排序当前作答中的全部图片"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-gray-500" />
            图片排序
          </button>
        )}

        <button
          type="button"
          onClick={onTriggerUpload}
          disabled={isQuotaReached}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200/80 rounded-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          title={
            isQuotaReached
              ? '已达到最多 9 张图片上限，请删除部分图片后再上传'
              : '点击选择本地图片（支持同时单选或多选，也可直接粘贴或拖入编辑区）'
          }
        >
          <ImagePlus className="w-3.5 h-3.5" />
          <span>图片</span>
          <span className="text-[11px] font-mono tabular-nums text-blue-600/80">
            {totalImageCount}/{MAX_IMAGES_PER_QUESTION}
          </span>
        </button>
      </div>
    </div>
  );
};
