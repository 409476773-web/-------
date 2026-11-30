import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Maximize2,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import type {
  DocumentImageRef,
  ImageAssetRuntime,
  QuestionDefinition,
} from '../types/editor';
import { MAX_IMAGES_PER_QUESTION } from '../types/editor';

interface SubmitPreviewModalProps {
  question: QuestionDefinition;
  docJson: Record<string, unknown>;
  documentImages: DocumentImageRef[];
  assets: Record<string, ImageAssetRuntime>;
  wordCount: number;
  alreadySubmittedAt: number | null;
  onClose: () => void;
  onConfirmSubmit: () => Promise<void>;
  onInspectImage: (assetId: string) => void;
  onRetryUpload: (assetId: string) => void;
}

interface TiptapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

interface TiptapNodeJson {
  type: string;
  attrs?: Record<string, unknown>;
  text?: string;
  marks?: TiptapMark[];
  content?: TiptapNodeJson[];
}

function renderMarks(text: string, marks?: TiptapMark[]): React.ReactNode {
  if (!marks || marks.length === 0) return text;
  return marks.reduce<React.ReactNode>((acc, mark, idx) => {
    if (mark.type === 'bold') return <strong key={idx}>{acc}</strong>;
    if (mark.type === 'italic') return <em key={idx}>{acc}</em>;
    if (mark.type === 'underline') return <u key={idx}>{acc}</u>;
    if (mark.type === 'textStyle') {
      const style: React.CSSProperties = {};
      if (typeof mark.attrs?.fontFamily === 'string') {
        style.fontFamily = mark.attrs.fontFamily;
      }
      if (typeof mark.attrs?.fontSize === 'string') {
        style.fontSize = mark.attrs.fontSize;
      }
      if (typeof mark.attrs?.color === 'string') {
        style.color = mark.attrs.color;
      }
      return (
        <span key={idx} style={style}>
          {acc}
        </span>
      );
    }
    return acc;
  }, text);
}

export const SubmitPreviewModal: React.FC<SubmitPreviewModalProps> = ({
  question,
  docJson,
  documentImages,
  assets,
  wordCount,
  alreadySubmittedAt,
  onClose,
  onConfirmSubmit,
  onInspectImage,
  onRetryUpload,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [submittedNow, setSubmittedNow] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const uploadingImages = documentImages.filter(
    (ref) => assets[ref.assetId]?.status === 'uploading'
  );
  const failedImages = documentImages.filter(
    (ref) => assets[ref.assetId]?.status === 'error'
  );
  const hasBlockingIssue = uploadingImages.length > 0 || failedImages.length > 0;
  const isEmpty = wordCount === 0 && documentImages.length === 0;

  const renderNode = (node: TiptapNodeJson, key: string): React.ReactNode => {
    const alignStyle: React.CSSProperties | undefined =
      typeof node.attrs?.textAlign === 'string'
        ? { textAlign: node.attrs.textAlign as React.CSSProperties['textAlign'] }
        : undefined;

    switch (node.type) {
      case 'doc':
        return (
          <div key={key} className="answer-editor-content min-h-0">
            {node.content?.map((child, i) => renderNode(child, `${key}-${i}`))}
          </div>
        );

      case 'paragraph':
        return (
          <p key={key} style={alignStyle}>
            {node.content && node.content.length > 0
              ? node.content.map((child, i) => renderNode(child, `${key}-${i}`))
              : '\u00A0'}
          </p>
        );

      case 'heading': {
        const level = Number(node.attrs?.level || 3);
        const children = node.content?.map((child, i) =>
          renderNode(child, `${key}-${i}`)
        );
        if (level === 1) return <h1 key={key} style={alignStyle}>{children}</h1>;
        if (level === 2) return <h2 key={key} style={alignStyle}>{children}</h2>;
        return <h3 key={key} style={alignStyle}>{children}</h3>;
      }

      case 'bulletList':
        return (
          <ul key={key}>
            {node.content?.map((child, i) => renderNode(child, `${key}-${i}`))}
          </ul>
        );

      case 'orderedList':
        return (
          <ol key={key}>
            {node.content?.map((child, i) => renderNode(child, `${key}-${i}`))}
          </ol>
        );

      case 'listItem':
        return (
          <li key={key}>
            {node.content?.map((child, i) => renderNode(child, `${key}-${i}`))}
          </li>
        );

      case 'blockquote':
        return (
          <blockquote key={key}>
            {node.content?.map((child, i) => renderNode(child, `${key}-${i}`))}
          </blockquote>
        );

      case 'hardBreak':
        return <br key={key} />;

      case 'text':
        return (
          <React.Fragment key={key}>
            {renderMarks(node.text || '', node.marks)}
          </React.Fragment>
        );

      case 'inlineAnswerImage': {
        const assetId = String(node.attrs?.assetId || '');
        const asset = assets[assetId];
        const width = Number(node.attrs?.displayWidth || 180);
        if (!asset) return null;
        return (
          <span
            key={key}
            className="inline-block align-middle mx-1.5 my-1"
            style={{ width: `${width}px`, maxWidth: '100%' }}
          >
            <img
              src={asset.processedUrl}
              alt={asset.name}
              onClick={() => onInspectImage(assetId)}
              className="w-full h-auto rounded border border-gray-200 cursor-zoom-in"
            />
          </span>
        );
      }

      case 'answerImage': {
        const assetId = String(node.attrs?.assetId || '');
        const asset = assets[assetId];
        const wrapMode = String(node.attrs?.wrapMode || 'block');
        const align = String(node.attrs?.align || 'center');
        const width = Number(node.attrs?.displayWidth || 480);
        const caption = String(node.attrs?.caption || '');
        if (!asset) return null;

        const wrapperClass =
          wrapMode === 'float-left'
            ? 'float-left mr-5 mb-3 mt-1 max-w-[65%]'
            : wrapMode === 'float-right'
            ? 'float-right ml-5 mb-3 mt-1 max-w-[65%]'
            : `clear-both my-4 flex ${
                align === 'left'
                  ? 'justify-start'
                  : align === 'right'
                  ? 'justify-end'
                  : 'justify-center'
              }`;

        return (
          <div key={key} className={wrapperClass}>
            <figure style={{ width: `${width}px`, maxWidth: '100%' }}>
              <img
                src={asset.processedUrl}
                alt={caption || asset.name}
                onClick={() => onInspectImage(assetId)}
                className="w-full h-auto rounded-md border border-gray-200 cursor-zoom-in"
              />
              {caption && (
                <figcaption className="mt-1.5 text-xs text-gray-500 text-center">
                  {caption}
                </figcaption>
              )}
            </figure>
          </div>
        );
      }

      case 'imageGroup': {
        const assetIds = Array.isArray(node.attrs?.assetIds)
          ? (node.attrs?.assetIds as string[])
          : [];
        return (
          <div
            key={key}
            className="clear-both my-5 space-y-4 rounded-lg border border-gray-200 bg-gray-50/60 p-4"
          >
            <div className="text-xs font-medium text-gray-500 tabular-nums">
              {String(node.attrs?.title || '多图图片组')} · 共 {assetIds.length} 张（按以下顺序提交给阅卷教师）
            </div>
            <div className="space-y-4">
              {assetIds.map((id, idx) => {
                const item = assets[id];
                if (!item) return null;
                return (
                  <figure
                    key={id}
                    className="bg-white border border-gray-200 rounded-lg p-3"
                  >
                    <div className="flex items-center justify-between text-xs text-gray-500 mb-2">
                      <span className="font-semibold text-gray-800 tabular-nums">
                        第 {idx + 1} 张 · {item.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => onInspectImage(id)}
                        className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                      >
                        <Maximize2 className="w-3 h-3" />
                        放大核对
                      </button>
                    </div>
                    <img
                      src={item.processedUrl}
                      alt={item.name}
                      onClick={() => onInspectImage(id)}
                      className="max-w-full max-h-[520px] mx-auto object-contain rounded cursor-zoom-in"
                    />
                  </figure>
                );
              })}
            </div>
          </div>
        );
      }

      default:
        return null;
    }
  };

  const handleSubmitClick = async () => {
    if (hasBlockingIssue || isEmpty) return;
    setSubmitting(true);
    try {
      await onConfirmSubmit();
      setSubmittedNow(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-gray-950/60 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="作答预览与提交核对"
    >
      <div className="w-full max-w-[940px] max-h-[90vh] bg-white rounded-xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-gray-900">
              {submittedNow ? '答案提交成功' : '提交前完整答案预览'}
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              {question.numberLabel} · {question.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submittedNow ? (
          <div className="p-10 text-center flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-green-50 border border-green-200 flex items-center justify-center text-green-600">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-gray-900">
                已成功提交主观题答案
              </h3>
              <p className="text-sm text-gray-500 mt-1 tabular-nums">
                正文 {wordCount} 字 · 附图 {documentImages.length} 张 · 提交内容与预览完全一致
              </p>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
              >
                返回作答页面
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Pre-submit Status & Sequence Verification Strip */}
            <div className="px-6 py-3.5 bg-[#F8FAFC] border-b border-gray-200 space-y-3 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="text-gray-700 tabular-nums">
                    正文统计：<strong className="font-semibold">{wordCount}</strong> 字
                  </span>
                  <span className="text-gray-300" aria-hidden="true">
                    |
                  </span>
                  <span className="text-gray-700 tabular-nums">
                    作答图片：<strong className="font-semibold">{documentImages.length}</strong> / {MAX_IMAGES_PER_QUESTION} 张
                  </span>
                  <span className="text-gray-300" aria-hidden="true">
                    |
                  </span>
                  {failedImages.length > 0 ? (
                    <span className="inline-flex items-center gap-1.5 text-red-700 font-medium">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {failedImages.length} 张图片上传失败，请重试或移除后再提交
                    </span>
                  ) : uploadingImages.length > 0 ? (
                    <span className="inline-flex items-center gap-1.5 text-blue-700 font-medium">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      尚有 {uploadingImages.length} 张图片正在上传中
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-green-700 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      全部图片上传状态正常，可安全提交
                    </span>
                  )}
                </div>
                {alreadySubmittedAt && (
                  <span className="text-gray-500 tabular-nums">
                    上次提交：{new Date(alreadySubmittedAt).toLocaleTimeString('zh-CN')}
                  </span>
                )}
              </div>

              {/* Failed Upload Quick Retry Strip */}
              {failedImages.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {failedImages.map((ref) => {
                    const item = assets[ref.assetId];
                    return (
                      <div
                        key={ref.assetId}
                        className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-red-50 border border-red-200 text-xs text-red-800"
                      >
                        <span className="truncate max-w-[160px]">
                          第 {ref.orderIndex} 张 ({item?.name})
                        </span>
                        <button
                          type="button"
                          onClick={() => onRetryUpload(ref.assetId)}
                          className="inline-flex items-center gap-1 font-medium text-red-700 hover:underline"
                        >
                          <RefreshCw className="w-3 h-3" />
                          立即重试
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Image Sequence Quick Check Strip */}
              {documentImages.length > 0 && (
                <div className="pt-1">
                  <div className="text-[11px] text-gray-500 mb-1.5">
                    图片提交顺序核对（点击任意缩略图可放大检查方向与公式清晰度）：
                  </div>
                  <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                    {documentImages.map((ref) => {
                      const item = assets[ref.assetId];
                      if (!item) return null;
                      return (
                        <button
                          key={`${ref.assetId}-${ref.orderIndex}`}
                          type="button"
                          onClick={() => onInspectImage(ref.assetId)}
                          className="group relative flex items-center gap-2 px-2 py-1.5 rounded-lg bg-white border border-gray-200 hover:border-blue-400 transition-colors shrink-0"
                        >
                          <span className="text-[11px] font-semibold text-gray-700 tabular-nums">
                            {ref.orderIndex}
                          </span>
                          <img
                            src={item.processedUrl}
                            alt={item.name}
                            className="w-9 h-9 object-cover rounded border border-gray-100"
                          />
                          <span className="text-[11px] text-gray-600 max-w-[96px] truncate">
                            {item.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Rendered Final Answer Document Preview */}
            <div className="flex-1 overflow-y-auto px-6 sm:px-10 py-6 bg-white">
              {isEmpty ? (
                <div className="py-12 text-center text-sm text-gray-400">
                  当前作答内容为空，请输入文字或上传图片后再提交。
                </div>
              ) : (
                renderNode(docJson as unknown as TiptapNodeJson, 'preview-root')
              )}
            </div>

            {/* Footer Actions */}
            <div className="px-6 py-3.5 border-t border-gray-200 bg-white flex items-center justify-between gap-4 shrink-0">
              <span className="text-xs text-gray-500">
                阅卷端将完全按照以上图文排版与图片顺序展示您的作答。
              </span>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 border border-gray-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  返回修改
                </button>
                <button
                  type="button"
                  onClick={handleSubmitClick}
                  disabled={hasBlockingIssue || isEmpty || submitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      正在提交...
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      确认提交答案
                    </>
                  )}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
