import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import FontFamily from '@tiptap/extension-font-family';
import Color from '@tiptap/extension-color';
import Placeholder from '@tiptap/extension-placeholder';
import {
  AlertCircle,
  Check,
  ChevronDown,
  CloudUpload,
  Eye,
  FileWarning,
  Loader2,
  RotateCcw,
  Send,
  Upload,
} from 'lucide-react';
import {
  MAX_IMAGES_PER_QUESTION,
  type ActiveCustomDrag,
  type DocumentBlockSummary,
  type DocumentImageRef,
  type ImageAssetRecord,
  type ImageAssetRuntime,
  type ImageEditParams,
  type QuestionId,
  type SavedAnswerState,
  type SortSchemeId,
  type WrapDropPlacement,
} from './types/editor';
import {
  DEMO_ASSET_IDS,
  QUESTIONS,
  createInitialEssayDocJson,
  createInitialMathDocJson,
  seedDemoAssets,
} from './data/demoQuestions';
import {
  createDefaultEditParams,
  loadImageFromBlob,
  renderEditedImage,
  rotateEditParams90,
} from './utils/imageProcessor';
import {
  clearAllStorage,
  getAllAssetRecords,
  getAnswerState,
  saveAnswerState,
  saveAssetRecord,
} from './utils/storage';
import {
  applyGlobalImageOrderToEditor,
  countTextCharacters,
  extractDocumentBlocks,
  extractDocumentImages,
  moveImageToBlockWithWrap,
  moveImageToOrderSlot as moveImageToOrderSlotInDoc,
  moveTopLevelBlockToGap,
  removeAssetFromEditor,
  scrollToEditorPos,
  updateBlockImageWrapMode,
} from './utils/docHelpers';
import { FontSize } from './editor/extensions/FontSizeExtension';
import {
  AnswerImage,
  InlineAnswerImage,
} from './editor/extensions/AnswerImageExtension';
import { ImageGroup } from './editor/extensions/ImageGroupExtension';
import {
  EditorMediaProvider,
  type EditorMediaContextValue,
} from './context/EditorMediaContext';
import { EditorToolbar } from './components/EditorToolbar';
import { SchemeComparisonBar } from './components/SchemeComparisonBar';
import { SideOutlinePanel } from './components/SideOutlinePanel';
import { EditorDragOverlayLayer } from './components/EditorDragOverlayLayer';
import { ImageEditorModal } from './components/ImageEditorModal';
import { ImageLightboxModal } from './components/ImageLightboxModal';
import { GlobalImageManagerModal } from './components/GlobalImageManagerModal';
import { SubmitPreviewModal } from './components/SubmitPreviewModal';

function toRuntimeAsset(record: ImageAssetRecord): ImageAssetRuntime {
  return {
    ...record,
    processedUrl: URL.createObjectURL(record.processedBlob),
    originalUrl: URL.createObjectURL(record.originalBlob),
  };
}

function revokeAssetUrls(asset?: ImageAssetRuntime) {
  if (!asset) return;
  try {
    URL.revokeObjectURL(asset.processedUrl);
    URL.revokeObjectURL(asset.originalUrl);
  } catch {
    // ignore
  }
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const WRAP_FEEDBACK_TEXT: Record<WrapDropPlacement, string> = {
  before: '已移动至目标段落上方（独占一行）',
  after: '已移动至目标段落下方（独占一行）',
  'float-left': '已移动并设置为左侧环绕目标段落',
  'float-right': '已移动并设置为右侧环绕目标段落',
};

export default function App() {
  const [activeQuestionId, setActiveQuestionId] = useState<QuestionId>(() => {
    try {
      const saved = window.localStorage.getItem('edu_subjective_active_q');
      return saved === 'math' ? 'math' : 'essay';
    } catch {
      return 'essay';
    }
  });

  // Switchable image-reordering & editing UX schemes
  const [activeScheme, setActiveScheme] = useState<SortSchemeId>(() => {
    try {
      const saved = window.localStorage.getItem('edu_subjective_sort_scheme');
      if (
        saved === 'inline-edit' ||
        saved === 'outline' ||
        saved === 'collapse' ||
        saved === 'quick-jump' ||
        saved === 'wrap-anchor' ||
        saved === 'combined'
      ) {
        return saved;
      }
      return 'inline-edit';
    } catch {
      return 'inline-edit';
    }
  });

  const [isOutlineOpen, setIsOutlineOpen] = useState<boolean>(
    activeScheme === 'outline' || activeScheme === 'combined'
  );
  const [outlineTab, setOutlineTab] = useState<'outline' | 'images'>('outline');
  const [isCompactViewForced, setIsCompactViewForced] = useState(false);
  const [activeCustomDrag, setActiveCustomDrag] = useState<ActiveCustomDrag | null>(
    null
  );
  const [recentlyMovedAssetId, setRecentlyMovedAssetId] = useState<string | null>(
    null
  );

  const [isInitializing, setIsInitializing] = useState(true);
  const [assets, setAssets] = useState<Record<string, ImageAssetRuntime>>({});
  const [answerStates, setAnswerStates] = useState<
    Record<QuestionId, SavedAnswerState>
  >({
    essay: {
      questionId: 'essay',
      docJson: createInitialEssayDocJson(),
      updatedAt: Date.now(),
      submittedAt: null,
    },
    math: {
      questionId: 'math',
      docJson: createInitialMathDocJson(),
      updatedAt: Date.now(),
      submittedAt: null,
    },
  });

  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<number>(Date.now());
  const [docVersion, setDocVersion] = useState(0);
  const [isDragOverFile, setIsDragOverFile] = useState(false);

  // Modals & notifications
  const [editingModal, setEditingModal] = useState<{
    assetId: string;
    displayWidth?: number;
    onDisplayWidthChange?: (w: number) => void;
  } | null>(null);

  const [lightboxState, setLightboxState] = useState<{
    assetId: string;
    orderedAssetIds: string[];
  } | null>(null);

  const [showGlobalSort, setShowGlobalSort] = useState(false);
  const [showSubmitPreview, setShowSubmitPreview] = useState(false);
  const [showDemoMenu, setShowDemoMenu] = useState(false);
  const [toast, setToast] = useState<{
    id: number;
    message: string;
    tone: 'info' | 'warning' | 'error' | 'success';
  } | null>(null);

  // Hidden file input refs
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const replaceTargetAssetIdRef = useRef<string | null>(null);
  const appendCallbackRef = useRef<((ids: string[]) => void) | null>(null);

  // Latest state refs so ProseMirror callbacks never go stale or force editor recreation
  const assetsRef = useRef(assets);
  assetsRef.current = assets;
  const activeQuestionRef = useRef(activeQuestionId);
  activeQuestionRef.current = activeQuestionId;
  const answerStatesRef = useRef(answerStates);
  answerStatesRef.current = answerStates;
  const saveTimerRef = useRef<number | null>(null);
  const moveHighlightTimerRef = useRef<number | null>(null);
  const dragCounterRef = useRef(0);
  const suppressSaveRef = useRef(false);

  const notifyMessage = useCallback(
    (message: string, tone: 'info' | 'warning' | 'error' | 'success' = 'info') => {
      const id = Date.now();
      setToast({ id, message, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 3600);
    },
    []
  );

  const flashMovedAsset = useCallback((assetId?: string) => {
    if (!assetId) return;
    setRecentlyMovedAssetId(assetId);
    if (moveHighlightTimerRef.current) {
      window.clearTimeout(moveHighlightTimerRef.current);
    }
    moveHighlightTimerRef.current = window.setTimeout(() => {
      setRecentlyMovedAssetId(null);
    }, 1400);
  }, []);

  const handleChangeScheme = useCallback((nextScheme: SortSchemeId) => {
    setActiveScheme(nextScheme);
    setActiveCustomDrag(null);
    setIsCompactViewForced(false);

    if (nextScheme === 'outline' || nextScheme === 'combined') {
      setIsOutlineOpen(true);
    } else {
      setIsOutlineOpen(false);
    }

    try {
      window.localStorage.setItem('edu_subjective_sort_scheme', nextScheme);
    } catch {
      // ignore
    }
  }, []);

  // Close demo menu when clicking outside
  useEffect(() => {
    if (!showDemoMenu) return;
    const onDocClick = () => setShowDemoMenu(false);
    window.addEventListener('click', onDocClick);
    return () => window.removeEventListener('click', onDocClick);
  }, [showDemoMenu]);

  // Ref to hold uploadFiles function for ProseMirror paste/drop handlers
  const uploadFilesRef = useRef<
    (
      files: File[],
      options?: {
        appendToGroupCallback?: (ids: string[]) => void;
        simulateFailure?: boolean;
      }
    ) => Promise<void>
  >(async () => {});

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      TextStyle,
      FontFamily,
      FontSize,
      Color,
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      Placeholder.configure({
        placeholder:
          '在此输入您的作答内容，支持直接 Ctrl/Cmd + V 粘贴截图、拖入本地图片，或点击工具栏「图片」按钮上传…',
      }),
      AnswerImage,
      InlineAnswerImage,
      ImageGroup,
    ],
    content: createInitialEssayDocJson(),
    editorProps: {
      attributes: {
        class: 'answer-editor-content px-6 sm:px-9 py-7',
      },
      handlePaste: (_view, event) => {
        const clipboard = event.clipboardData;
        if (!clipboard) return false;

        const imageFiles: File[] = [];
        if (clipboard.files && clipboard.files.length > 0) {
          for (let i = 0; i < clipboard.files.length; i++) {
            const f = clipboard.files[i];
            if (f.type.startsWith('image/')) {
              imageFiles.push(f);
            }
          }
        }
        if (imageFiles.length === 0 && clipboard.items) {
          for (let i = 0; i < clipboard.items.length; i++) {
            const item = clipboard.items[i];
            if (item.kind === 'file' && item.type.startsWith('image/')) {
              const f = item.getAsFile();
              if (f) imageFiles.push(f);
            }
          }
        }

        if (imageFiles.length > 0) {
          event.preventDefault();
          void uploadFilesRef.current(imageFiles);
          return true;
        }
        return false;
      },
      handleDrop: (_view, event) => {
        const dt = event.dataTransfer;
        if (!dt || !dt.files || dt.files.length === 0) {
          return false;
        }
        const imageFiles: File[] = [];
        for (let i = 0; i < dt.files.length; i++) {
          const f = dt.files[i];
          if (f.type.startsWith('image/')) {
            imageFiles.push(f);
          }
        }
        if (imageFiles.length > 0) {
          event.preventDefault();
          dragCounterRef.current = 0;
          setIsDragOverFile(false);
          void uploadFilesRef.current(imageFiles);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      setDocVersion((v) => v + 1);
      if (suppressSaveRef.current) return;

      const qId = activeQuestionRef.current;
      const docJson = ed.getJSON() as Record<string, unknown>;
      const now = Date.now();

      setSaveStatus('saving');
      setAnswerStates((prev) => ({
        ...prev,
        [qId]: {
          ...prev[qId],
          questionId: qId,
          docJson,
          updatedAt: now,
        },
      }));

      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        const latest = answerStatesRef.current[qId];
        void saveAnswerState({
          questionId: qId,
          docJson,
          updatedAt: now,
          submittedAt: latest?.submittedAt ?? null,
        }).then(() => {
          setSaveStatus('saved');
          setLastSavedAt(now);
        });
      }, 380);
    },
    onSelectionUpdate: () => {
      setDocVersion((v) => v + 1);
    },
  });

  // Load persisted data from IndexedDB or seed demo data on initial mount
  const bootstrapWorkspace = useCallback(
    async (forceReset = false) => {
      setIsInitializing(true);
      try {
        if (forceReset) {
          await clearAllStorage();
        }

        let storedAssets = forceReset ? [] : await getAllAssetRecords();
        let essaySaved = forceReset ? undefined : await getAnswerState('essay');
        let mathSaved = forceReset ? undefined : await getAnswerState('math');

        const hasChartAsset = storedAssets.some(
          (a) => a.id === DEMO_ASSET_IDS.essayChart
        );

        if (storedAssets.length === 0 || !essaySaved || !mathSaved || !hasChartAsset) {
          const seeded = await seedDemoAssets();
          const existingIds = new Set(storedAssets.map((a) => a.id));
          for (const rec of seeded) {
            if (!existingIds.has(rec.id)) {
              await saveAssetRecord(rec);
              storedAssets.push(rec);
            }
          }

          if (!essaySaved || !hasChartAsset) {
            essaySaved = {
              questionId: 'essay',
              docJson: createInitialEssayDocJson(),
              updatedAt: Date.now(),
              submittedAt: null,
            };
            await saveAnswerState(essaySaved);
          }

          if (!mathSaved) {
            mathSaved = {
              questionId: 'math',
              docJson: createInitialMathDocJson(),
              updatedAt: Date.now(),
              submittedAt: null,
            };
            await saveAnswerState(mathSaved);
          }
        }

        Object.values(assetsRef.current).forEach(revokeAssetUrls);

        const runtimeMap: Record<string, ImageAssetRuntime> = {};
        for (const rec of storedAssets) {
          runtimeMap[rec.id] = toRuntimeAsset(rec);
        }

        setAssets(runtimeMap);
        const nextAnswers: Record<QuestionId, SavedAnswerState> = {
          essay: essaySaved,
          math: mathSaved,
        };
        setAnswerStates(nextAnswers);
        setLastSavedAt(
          Math.max(essaySaved.updatedAt, mathSaved.updatedAt, Date.now())
        );
        setSaveStatus('saved');

        if (editor) {
          suppressSaveRef.current = true;
          editor.commands.setContent(
            nextAnswers[activeQuestionRef.current].docJson,
            { emitUpdate: false }
          );
          suppressSaveRef.current = false;
          setDocVersion((v) => v + 1);
        }
      } catch (err) {
        console.error('Failed to initialize editor workspace:', err);
        notifyMessage('加载本地存档时出现异常，已回退至初始演示数据。', 'warning');
      } finally {
        setIsInitializing(false);
      }
    },
    [editor, notifyMessage]
  );

  const didBootstrapRef = useRef(false);
  useEffect(() => {
    if (!editor || didBootstrapRef.current) return;
    didBootstrapRef.current = true;
    void bootstrapWorkspace(false);
  }, [editor, bootstrapWorkspace]);

  useEffect(() => {
    return () => {
      Object.values(assetsRef.current).forEach(revokeAssetUrls);
    };
  }, []);

  // Derived document structures (single source of truth)
  const documentImages: DocumentImageRef[] = useMemo(() => {
    void docVersion;
    return extractDocumentImages(editor);
  }, [editor, docVersion]);

  const documentBlocks: DocumentBlockSummary[] = useMemo(() => {
    void docVersion;
    return extractDocumentBlocks(editor);
  }, [editor, docVersion]);

  const totalImageCount = documentImages.length;
  const remainingSlots = Math.max(0, MAX_IMAGES_PER_QUESTION - totalImageCount);
  const wordCount = useMemo(() => {
    void docVersion;
    return countTextCharacters(editor);
  }, [editor, docVersion]);

  const uploadingCount = useMemo(
    () =>
      documentImages.filter((r) => assets[r.assetId]?.status === 'uploading').length,
    [documentImages, assets]
  );

  const failedCount = useMemo(
    () =>
      documentImages.filter((r) => assets[r.assetId]?.status === 'error').length,
    [documentImages, assets]
  );

  // Switch between Question A (Essay) and Question B (Math) without losing edits
  const handleSwitchQuestion = async (nextId: QuestionId) => {
    if (nextId === activeQuestionId || !editor) return;

    const currentId = activeQuestionId;
    const currentJson = editor.getJSON() as Record<string, unknown>;
    const now = Date.now();
    const updatedCurrent: SavedAnswerState = {
      questionId: currentId,
      docJson: currentJson,
      updatedAt: now,
      submittedAt: answerStates[currentId]?.submittedAt ?? null,
    };

    setAnswerStates((prev) => ({ ...prev, [currentId]: updatedCurrent }));
    await saveAnswerState(updatedCurrent);

    setActiveQuestionId(nextId);
    activeQuestionRef.current = nextId;
    try {
      window.localStorage.setItem('edu_subjective_active_q', nextId);
    } catch {
      // ignore
    }

    // Automatically favor "仅看图片" tab on math question if outline is open, and "图文大纲" on essay
    setOutlineTab(nextId === 'math' ? 'images' : 'outline');

    suppressSaveRef.current = true;
    editor.commands.setContent(answerStates[nextId].docJson, { emitUpdate: false });
    suppressSaveRef.current = false;
    setDocVersion((v) => v + 1);
  };

  // Core Image Upload Pipeline
  const uploadFiles = useCallback(
    async (
      files: File[],
      options?: {
        appendToGroupCallback?: (ids: string[]) => void;
        simulateFailure?: boolean;
      }
    ) => {
      if (!editor) return;
      const validImages = files.filter((f) => f.type.startsWith('image/'));
      if (validImages.length === 0) {
        notifyMessage('请选择有效的图片文件（JPG / PNG / WebP 等）。', 'warning');
        return;
      }

      const currentCount = extractDocumentImages(editor).length;
      const slots = Math.max(0, MAX_IMAGES_PER_QUESTION - currentCount);
      if (slots <= 0) {
        notifyMessage(
          `当前题目最多上传 ${MAX_IMAGES_PER_QUESTION} 张图片，请删除部分图片后再试。`,
          'warning'
        );
        return;
      }

      const acceptedFiles = validImages.slice(0, slots);
      if (acceptedFiles.length < validImages.length) {
        notifyMessage(
          `最多支持 ${MAX_IMAGES_PER_QUESTION} 张图片，已为您上传前 ${acceptedFiles.length} 张。`,
          'warning'
        );
      }

      const newIds: string[] = [];
      const placeholderMap: Record<string, ImageAssetRuntime> = {};
      const now = Date.now();

      for (let i = 0; i < acceptedFiles.length; i++) {
        const file = acceptedFiles[i];
        const id = `img-${now}-${i}-${Math.random().toString(36).slice(2, 7)}`;
        newIds.push(id);
        const tempUrl = URL.createObjectURL(file);
        placeholderMap[id] = {
          id,
          name: file.name || `粘贴图片_${i + 1}.png`,
          mimeType: file.type || 'image/png',
          originalBlob: file,
          originalWidth: 800,
          originalHeight: 600,
          processedBlob: file,
          processedWidth: 800,
          processedHeight: 600,
          editParams: createDefaultEditParams(),
          status: 'uploading',
          progress: 22,
          createdAt: now + i,
          processedUrl: tempUrl,
          originalUrl: tempUrl,
        };
      }

      setAssets((prev) => ({ ...prev, ...placeholderMap }));

      if (options?.appendToGroupCallback) {
        options.appendToGroupCallback(newIds);
      } else if (newIds.length === 1) {
        editor
          .chain()
          .focus()
          .insertContent([
            {
              type: 'answerImage',
              attrs: {
                assetId: newIds[0],
                wrapMode: 'block',
                align: 'center',
                displayWidth: 480,
                caption: '',
              },
            },
            { type: 'paragraph' },
          ])
          .run();
      } else {
        editor
          .chain()
          .focus()
          .insertContent([
            {
              type: 'imageGroup',
              attrs: {
                groupId: `grp-${now}`,
                assetIds: newIds,
                title: '批量上传图片组',
              },
            },
            { type: 'paragraph' },
          ])
          .run();
      }

      await Promise.all(
        acceptedFiles.map(async (file, idx) => {
          const id = newIds[idx];
          try {
            await new Promise((r) => window.setTimeout(r, 160 + idx * 90));
            setAssets((prev) =>
              prev[id] ? { ...prev, [id]: { ...prev[id], progress: 68 } } : prev
            );
            await new Promise((r) => window.setTimeout(r, 160));

            if (options?.simulateFailure) {
              setAssets((prev) =>
                prev[id]
                  ? {
                      ...prev,
                      [id]: {
                        ...prev[id],
                        status: 'error',
                        progress: 0,
                        errorMessage: '模拟网络超时，请点击「重试」恢复上传',
                      },
                    }
                  : prev
              );
              return;
            }

            const img = await loadImageFromBlob(file);
            const natW = img.naturalWidth || img.width || 800;
            const natH = img.naturalHeight || img.height || 600;

            const record: ImageAssetRecord = {
              id,
              name: file.name || `粘贴图片_${idx + 1}.png`,
              mimeType: file.type || 'image/png',
              originalBlob: file,
              originalWidth: natW,
              originalHeight: natH,
              processedBlob: file,
              processedWidth: natW,
              processedHeight: natH,
              editParams: createDefaultEditParams(),
              status: 'ready',
              progress: 100,
              createdAt: now + idx,
            };

            await saveAssetRecord(record);
            const runtime = toRuntimeAsset(record);

            setAssets((prev) => {
              const old = prev[id];
              if (old) revokeAssetUrls(old);
              return { ...prev, [id]: runtime };
            });
          } catch {
            setAssets((prev) =>
              prev[id]
                ? {
                    ...prev,
                    [id]: {
                      ...prev[id],
                      status: 'error',
                      progress: 0,
                      errorMessage: '图片解码或存储失败，请重试',
                    },
                  }
                : prev
            );
          }
        })
      );
    },
    [editor, notifyMessage]
  );

  uploadFilesRef.current = uploadFiles;

  const handleRetryUpload = useCallback(
    async (assetId: string) => {
      const target = assetsRef.current[assetId];
      if (!target) return;

      setAssets((prev) => ({
        ...prev,
        [assetId]: {
          ...prev[assetId],
          status: 'uploading',
          progress: 40,
          errorMessage: undefined,
        },
      }));

      try {
        await new Promise((r) => window.setTimeout(r, 320));
        const img = await loadImageFromBlob(target.originalBlob);
        const natW = img.naturalWidth || img.width || 800;
        const natH = img.naturalHeight || img.height || 600;

        const record: ImageAssetRecord = {
          id: target.id,
          name: target.name,
          mimeType: target.mimeType,
          originalBlob: target.originalBlob,
          originalWidth: natW,
          originalHeight: natH,
          processedBlob: target.originalBlob,
          processedWidth: natW,
          processedHeight: natH,
          editParams: target.editParams,
          status: 'ready',
          progress: 100,
          createdAt: target.createdAt,
        };

        await saveAssetRecord(record);
        const runtime = toRuntimeAsset(record);
        setAssets((prev) => {
          revokeAssetUrls(prev[assetId]);
          return { ...prev, [assetId]: runtime };
        });
        notifyMessage(`「${target.name}」已重新上传成功`, 'success');
      } catch {
        setAssets((prev) => ({
          ...prev,
          [assetId]: {
            ...prev[assetId],
            status: 'error',
            progress: 0,
            errorMessage: '重试失败，请检查文件格式',
          },
        }));
      }
    },
    [notifyMessage]
  );

  const handleApplyImageEdit = useCallback(
    async (
      assetId: string,
      nextParams: ImageEditParams,
      nextDisplayWidth?: number,
      onDisplayWidthChange?: (w: number) => void
    ) => {
      const target = assetsRef.current[assetId];
      if (!target) return;

      const rendered = await renderEditedImage(
        target.originalBlob,
        nextParams,
        target.mimeType
      );

      const updatedRecord: ImageAssetRecord = {
        id: target.id,
        name: target.name,
        mimeType: rendered.blob.type || target.mimeType,
        originalBlob: target.originalBlob,
        originalWidth: target.originalWidth,
        originalHeight: target.originalHeight,
        processedBlob: rendered.blob,
        processedWidth: rendered.width,
        processedHeight: rendered.height,
        editParams: {
          ...nextParams,
          crop: { ...nextParams.crop },
        },
        status: 'ready',
        progress: 100,
        createdAt: target.createdAt,
      };

      await saveAssetRecord(updatedRecord);
      const nextRuntime: ImageAssetRuntime = {
        ...updatedRecord,
        processedUrl: URL.createObjectURL(rendered.blob),
        originalUrl: target.originalUrl,
      };

      setAssets((prev) => {
        const old = prev[assetId];
        if (old && old.processedUrl !== old.originalUrl) {
          try {
            URL.revokeObjectURL(old.processedUrl);
          } catch {
            // ignore
          }
        }
        return { ...prev, [assetId]: nextRuntime };
      });

      if (typeof nextDisplayWidth === 'number' && onDisplayWidthChange) {
        onDisplayWidthChange(nextDisplayWidth);
      }

      setLastSavedAt(Date.now());
      setSaveStatus('saved');
    },
    []
  );

  const handleQuickRotate90 = useCallback(
    async (assetId: string) => {
      const target = assetsRef.current[assetId];
      if (!target || target.status !== 'ready') return;
      const nextParams = rotateEditParams90(target.editParams, 1);
      await handleApplyImageEdit(assetId, nextParams);
    },
    [handleApplyImageEdit]
  );

  const handleApplyImageEditInline = useCallback(
    async (assetId: string, nextParams: ImageEditParams) => {
      await handleApplyImageEdit(assetId, nextParams);
      notifyMessage('图片修改已就地应用并自动保存。', 'success');
    },
    [handleApplyImageEdit, notifyMessage]
  );

  const handleResetImageToOriginal = useCallback(
    async (assetId: string) => {
      await handleApplyImageEdit(assetId, createDefaultEditParams());
      notifyMessage('已恢复原始上传图片。', 'info');
    },
    [handleApplyImageEdit, notifyMessage]
  );

  const handleTriggerReplaceAsset = useCallback((assetId: string) => {
    replaceTargetAssetIdRef.current = assetId;
    if (replaceInputRef.current) {
      replaceInputRef.current.value = '';
      replaceInputRef.current.click();
    }
  }, []);

  const handleReplaceFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    const targetId = replaceTargetAssetIdRef.current;
    replaceTargetAssetIdRef.current = null;
    if (!file || !targetId) return;

    if (!file.type.startsWith('image/')) {
      notifyMessage('请选择图片文件进行替换。', 'warning');
      return;
    }

    try {
      const img = await loadImageFromBlob(file);
      const natW = img.naturalWidth || img.width || 800;
      const natH = img.naturalHeight || img.height || 600;
      const prevAsset = assetsRef.current[targetId];

      const record: ImageAssetRecord = {
        id: targetId,
        name: file.name || '替换图片.jpg',
        mimeType: file.type || 'image/jpeg',
        originalBlob: file,
        originalWidth: natW,
        originalHeight: natH,
        processedBlob: file,
        processedWidth: natW,
        processedHeight: natH,
        editParams: createDefaultEditParams(),
        status: 'ready',
        progress: 100,
        createdAt: prevAsset?.createdAt ?? Date.now(),
      };

      await saveAssetRecord(record);
      const runtime = toRuntimeAsset(record);

      setAssets((prev) => {
        revokeAssetUrls(prev[targetId]);
        return { ...prev, [targetId]: runtime };
      });
      notifyMessage(`已替换为「${record.name}」`, 'success');
    } catch {
      notifyMessage('替换图片失败，请确认文件未损坏。', 'error');
    }
  };

  const triggerFilePicker = useCallback(
    (appendCallback?: (ids: string[]) => void) => {
      appendCallbackRef.current = appendCallback ?? null;
      if (uploadInputRef.current) {
        uploadInputRef.current.value = '';
        uploadInputRef.current.click();
      }
    },
    []
  );

  const handleUploadFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const cb = appendCallbackRef.current;
    appendCallbackRef.current = null;
    void uploadFiles(files, cb ? { appendToGroupCallback: cb } : undefined);
  };

  const handleSimulateUploadError = async () => {
    setShowDemoMenu(false);
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, 720, 480);
      ctx.strokeStyle = '#E5E7EB';
      ctx.lineWidth = 4;
      ctx.strokeRect(20, 20, 680, 440);
      ctx.fillStyle = '#111827';
      ctx.font = '600 28px sans-serif';
      ctx.fillText('补充推导草稿（上传重试恢复演示）', 56, 120);
      ctx.fillStyle = '#374151';
      ctx.font = '22px monospace';
      ctx.fillText("f(x) = ∫_0^x e^(-t²) dt   =>   f'(x) = e^(-x²)", 56, 220);
      ctx.fillStyle = '#2563EB';
      ctx.font = '18px sans-serif';
      ctx.fillText('单张上传失败不会影响其他图片，重试成功后可正常编辑与排序。', 56, 320);
    }
    const blob = await new Promise<Blob | null>((res) =>
      canvas.toBlob((b) => res(b), 'image/png')
    );
    if (!blob) return;
    const file = new File([blob], '手写草稿_重试演示.png', { type: 'image/png' });
    await uploadFiles([file], { simulateFailure: true });
    notifyMessage('已插入 1 张模拟上传失败的图片，点击其「重试」按钮可恢复。', 'info');
  };

  // Reorder handlers powering all 4 schemes
  const handleMoveBlockToGap = useCallback(
    (fromIndex: number, targetGapIndex: number) => {
      if (!editor) return;
      const movedBlock = documentBlocks[fromIndex];
      const moved = moveTopLevelBlockToGap(editor, fromIndex, targetGapIndex);
      setActiveCustomDrag(null);
      if (moved) {
        setDocVersion((v) => v + 1);
        flashMovedAsset(movedBlock?.assetId);
        notifyMessage('已同步更新正文排版顺序', 'success');
      }
    },
    [editor, documentBlocks, flashMovedAsset, notifyMessage]
  );

  const handleMoveImageToBlock = useCallback(
    (
      sourcePos: number,
      targetBlockIndex: number,
      placement: WrapDropPlacement,
      assetId?: string
    ) => {
      if (!editor) return;
      const result = moveImageToBlockWithWrap(
        editor,
        sourcePos,
        targetBlockIndex,
        placement
      );
      setActiveCustomDrag(null);
      if (result.moved) {
        setDocVersion((v) => v + 1);
        flashMovedAsset(assetId);
        window.requestAnimationFrame(() => {
          const updatedBlocks = extractDocumentBlocks(editor);
          const landed = assetId
            ? updatedBlocks.find((b) => b.assetId === assetId)
            : updatedBlocks[Math.min(targetBlockIndex, updatedBlocks.length - 1)];
          if (landed) {
            scrollToEditorPos(editor, landed.pos);
          }
        });
        if (result.wrapProtected) {
          notifyMessage('目标为标题行，已自动以「独占一行」安全落位（避免环绕挤乱标题）', 'info');
        } else {
          notifyMessage(WRAP_FEEDBACK_TEXT[placement], 'success');
        }
      }
    },
    [editor, flashMovedAsset, notifyMessage]
  );

  const handleMoveImageToOrderSlot = useCallback(
    (assetId: string, targetOrder1Based: number) => {
      if (!editor) return;
      const changed = moveImageToOrderSlotInDoc(editor, assetId, targetOrder1Based);
      if (changed) {
        setDocVersion((v) => v + 1);
        flashMovedAsset(assetId);
        notifyMessage(`已调整至第 ${targetOrder1Based} 张位置`, 'success');
      }
    },
    [editor, flashMovedAsset, notifyMessage]
  );

  // Drag-over file highlighting (strictly external OS files)
  const hasFilesInDrag = (e: React.DragEvent) =>
    Array.from(e.dataTransfer?.types || []).includes('Files');

  const handleDragEnter = (e: React.DragEvent) => {
    if (!hasFilesInDrag(e)) return;
    e.preventDefault();
    dragCounterRef.current += 1;
    setIsDragOverFile(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!hasFilesInDrag(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!hasFilesInDrag(e)) return;
    e.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) {
      setIsDragOverFile(false);
    }
  };

  const handleDropOnContainer = (e: React.DragEvent) => {
    if (!hasFilesInDrag(e)) return;
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDragOverFile(false);
    const files = Array.from(e.dataTransfer.files || []).filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length > 0) {
      void uploadFiles(files);
    }
  };

  const handleConfirmSubmit = async () => {
    if (!editor) return;
    const qId = activeQuestionId;
    const now = Date.now();
    const docJson = editor.getJSON() as Record<string, unknown>;
    const nextState: SavedAnswerState = {
      questionId: qId,
      docJson,
      updatedAt: now,
      submittedAt: now,
    };
    setAnswerStates((prev) => ({ ...prev, [qId]: nextState }));
    await saveAnswerState(nextState);
    setLastSavedAt(now);
    setSaveStatus('saved');
  };

  const orderedDocAssetIds = useMemo(
    () => documentImages.map((r) => r.assetId),
    [documentImages]
  );

  const showSideOutline =
    (activeScheme === 'outline' || activeScheme === 'combined') && isOutlineOpen;

  const isCompactDragClassActive =
    isCompactViewForced || activeCustomDrag?.mode === 'collapse';
  const isWrapAnchorDragClassActive = activeCustomDrag?.mode === 'wrap-anchor';

  // Memoize media context value cleanly
  const mediaContextValue = useMemo<EditorMediaContextValue>(
    () => ({
      assets,
      totalImageCount,
      remainingSlots,
      activeScheme,
      documentBlocks,
      activeCustomDrag,
      isCompactViewForced,
      recentlyMovedAssetId,
      openImageEditor: (assetId, options) => {
        setEditingModal({
          assetId,
          displayWidth: options?.displayWidth,
          onDisplayWidthChange: options?.onDisplayWidthChange,
        });
      },
      openLightbox: (assetId, siblingIds) => {
        setLightboxState({
          assetId,
          orderedAssetIds:
            siblingIds && siblingIds.length > 0 ? siblingIds : orderedDocAssetIds,
        });
      },
      quickRotate90: handleQuickRotate90,
      applyImageEditInline: handleApplyImageEditInline,
      resetImageToOriginal: handleResetImageToOriginal,
      triggerReplaceAsset: handleTriggerReplaceAsset,
      retryUploadAsset: (id) => {
        void handleRetryUpload(id);
      },
      triggerAppendImages: (onInserted) => {
        triggerFilePicker(onInserted);
      },
      openGlobalSortModal: () => setShowGlobalSort(true),
      openSideOutline: (tab) => {
        if (tab) setOutlineTab(tab);
        setIsOutlineOpen(true);
      },
      startCustomImageDrag: (drag) => {
        setActiveCustomDrag(drag);
      },
      moveImageToBlock: handleMoveImageToBlock,
      moveImageToOrderSlot: handleMoveImageToOrderSlot,
      notifyMessage,
    }),
    [
      assets,
      totalImageCount,
      remainingSlots,
      activeScheme,
      documentBlocks,
      activeCustomDrag,
      isCompactViewForced,
      recentlyMovedAssetId,
      orderedDocAssetIds,
      handleQuickRotate90,
      handleApplyImageEditInline,
      handleResetImageToOriginal,
      handleTriggerReplaceAsset,
      handleRetryUpload,
      triggerFilePicker,
      handleMoveImageToBlock,
      handleMoveImageToOrderSlot,
      notifyMessage,
    ]
  );

  const activeQuestion = QUESTIONS[activeQuestionId];
  const currentAnswerMeta = answerStates[activeQuestionId];

  return (
    <EditorMediaProvider value={mediaContextValue}>
      <div className="min-h-screen flex flex-col bg-[#F6F8FA] text-[#111827]">
        {/* Hidden Native File Inputs */}
        <input
          ref={uploadInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handleUploadFileChange}
        />
        <input
          ref={replaceInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleReplaceFileChange}
        />

        {/* Top Clean 3-Zone University SaaS Navigation Bar */}
        <header className="sticky top-0 z-40 h-14 bg-white border-b border-gray-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="text-sm sm:text-[15px] font-semibold tracking-tight text-gray-900 whitespace-nowrap shrink-0">
            主观题在线作答
          </div>

          <div
            className="flex items-center gap-1 p-1 bg-gray-100 rounded-lg shrink-0"
            role="tablist"
            aria-label="切换测试题目"
          >
            {(['essay', 'math'] as const).map((qId) => {
              const q = QUESTIONS[qId];
              const active = activeQuestionId === qId;
              return (
                <button
                  key={qId}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => void handleSwitchQuestion(qId)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-gray-900 shadow-2xs'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {q.tabLabel}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-1.5 text-xs text-gray-500 tabular-nums whitespace-nowrap">
              {saveStatus === 'saving' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                  <span>保存中…</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 text-green-600" />
                  <span>已自动保存 {formatTime(lastSavedAt)}</span>
                </>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowDemoMenu((v) => !v);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <span>演示工具</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {showDemoMenu && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-full mt-1.5 w-56 bg-white border border-gray-200 rounded-lg shadow-lg p-1.5 z-50"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setShowDemoMenu(false);
                      void bootstrapWorkspace(true).then(() => {
                        notifyMessage('已重置两道测试题为初始演示数据。', 'info');
                      });
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-gray-700 hover:bg-gray-50 rounded-md transition-colors text-left"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                    <span>重置演示数据</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSimulateUploadError()}
                    className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-gray-700 hover:bg-gray-50 rounded-md transition-colors text-left"
                  >
                    <FileWarning className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>模拟单张上传失败（测试重试）</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Interactive UX Scheme Comparison Switcher Bar */}
        <SchemeComparisonBar
          activeScheme={activeScheme}
          onChangeScheme={handleChangeScheme}
          isOutlineOpen={isOutlineOpen}
          onToggleOutline={() => setIsOutlineOpen((v) => !v)}
          isCompactPreview={isCompactViewForced}
          onToggleCompactPreview={() => setIsCompactViewForced((v) => !v)}
        />

        {/* Non-blocking Floating Notification Banner */}
        {toast && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
            <div
              className={`px-4 py-2 rounded-lg shadow-lg border text-xs font-medium flex items-center gap-2 ${
                toast.tone === 'error'
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : toast.tone === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : toast.tone === 'success'
                  ? 'bg-green-50 border-green-200 text-green-800'
                  : 'bg-gray-900 border-gray-800 text-white'
              }`}
            >
              <span>{toast.message}</span>
            </div>
          </div>
        )}

        {/* Main Academic Answer Workspace (Adapts smoothly when Side Outline Panel is open) */}
        <main
          className={`flex-1 w-full mx-auto px-4 sm:px-6 pt-6 pb-28 transition-[max-width] duration-200 ${
            showSideOutline ? 'max-w-[1260px]' : 'max-w-[920px]'
          }`}
        >
          <div className="flex flex-col xl:flex-row items-start gap-6">
            {/* Primary 880-920px Reading & Writing Column */}
            <div className="w-full flex-1 min-w-0">
              {/* Question Header Block */}
              <section className="mb-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-gray-900">
                      {activeQuestion.numberLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeQuestion.typeLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      满分 {activeQuestion.points} 分
                    </span>
                  </div>
                  <span className="text-gray-400">{activeQuestion.courseName}</span>
                </div>

                <h1 className="text-xl sm:text-[22px] font-semibold text-gray-900 tracking-tight leading-snug mb-3">
                  {activeQuestion.title}
                </h1>

                <div className="space-y-2 text-[14px] text-gray-700 leading-relaxed">
                  {activeQuestion.promptBlocks.map((block, i) => (
                    <p key={i}>{block}</p>
                  ))}
                </div>

                {activeQuestion.subQuestions && (
                  <ol className="mt-3 pt-3 border-t border-gray-200/80 space-y-1.5 text-[14px] text-gray-800">
                    {activeQuestion.subQuestions.map((sq) => (
                      <li
                        key={sq.label}
                        className="flex items-baseline gap-2 leading-relaxed"
                      >
                        <span className="font-mono text-xs font-semibold text-blue-700 shrink-0">
                          {sq.label}
                        </span>
                        <span>{sq.text}</span>
                      </li>
                    ))}
                  </ol>
                )}

                <p className="mt-3 text-xs text-gray-500">
                  {activeQuestion.submissionTip}
                </p>
              </section>

              {/* Rich Text Answer Paper Container */}
              <section
                onDragEnter={handleDragEnter}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDropOnContainer}
                className={`relative bg-white rounded-xl border transition-colors ${
                  isDragOverFile
                    ? 'border-blue-500 ring-4 ring-blue-500/15'
                    : 'border-gray-200'
                } ${isCompactDragClassActive ? 'editor-compact-drag-mode' : ''} ${
                  isWrapAnchorDragClassActive ? 'editor-wrap-anchor-drag-mode' : ''
                }`}
              >
                <EditorToolbar
                  editor={editor}
                  totalImageCount={totalImageCount}
                  onTriggerUpload={() => triggerFilePicker()}
                  onOpenGlobalSort={() => {
                    if (activeScheme === 'outline' || activeScheme === 'combined') {
                      setIsOutlineOpen(true);
                      setOutlineTab('images');
                    } else {
                      setShowGlobalSort(true);
                    }
                  }}
                />

                {/* Compact View Banner when manually toggled in Scheme 2 */}
                {isCompactViewForced && !activeCustomDrag && (
                  <div className="px-5 py-2 bg-blue-50 border-b border-blue-100 flex items-center justify-between gap-2 text-xs text-blue-800">
                    <span>
                      当前处于「紧凑折叠视图」：大图与长段落已自动压缩，按住任意图片卡片即可轻松跨越长文拖拽排序。
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsCompactViewForced(false)}
                      className="text-blue-700 font-medium hover:underline whitespace-nowrap"
                    >
                      恢复正常阅读视图
                    </button>
                  </div>
                )}

                {/* Drag-and-drop File Overlay */}
                {isDragOverFile && (
                  <div className="absolute inset-0 z-40 rounded-xl bg-blue-50/90 border-2 border-dashed border-blue-500 flex flex-col items-center justify-center gap-2.5 pointer-events-none">
                    <div className="w-12 h-12 rounded-full bg-white shadow-xs flex items-center justify-center text-blue-600">
                      <CloudUpload className="w-6 h-6" />
                    </div>
                    <div className="text-sm font-semibold text-blue-900">
                      松开鼠标，立即将本地图片插入作答区域
                    </div>
                    <div className="text-xs text-blue-700 tabular-nums">
                      当前还可上传 {remainingSlots} 张（单题上限 {MAX_IMAGES_PER_QUESTION} 张）
                    </div>
                  </div>
                )}

                {/* Editor Surface */}
                {isInitializing ? (
                  <div className="min-h-[460px] flex flex-col items-center justify-center gap-2.5 text-sm text-gray-500">
                    <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                    <span>正在恢复您的作答内容与本地图片存档…</span>
                  </div>
                ) : (
                  <EditorContent editor={editor} />
                )}

                {/* Quiet Editor Footer Hint Strip */}
                <div className="px-6 py-2.5 border-t border-gray-100 bg-[#FAFBFD] rounded-b-xl flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>支持 Ctrl/Cmd + V 直接粘贴图片</span>
                    <span className="text-gray-300" aria-hidden="true">
                      ·
                    </span>
                    <span>拖拽本地照片至编辑区上传</span>
                    <span className="text-gray-300" aria-hidden="true">
                      ·
                    </span>
                    <span>点击图片可拖拽缩放、裁切与图文环绕</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => triggerFilePicker()}
                    disabled={remainingSlots <= 0}
                    className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-medium disabled:opacity-40 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    选择本地图片
                  </button>
                </div>
              </section>
            </div>

            {/* Scheme 1 & Combined: Docked Right Side Outline & Media Rail */}
            {showSideOutline && editor && (
              <SideOutlinePanel
                tab={outlineTab}
                onChangeTab={setOutlineTab}
                blocks={documentBlocks}
                documentImages={documentImages}
                assets={assets}
                onClose={() => setIsOutlineOpen(false)}
                onMoveBlock={handleMoveBlockToGap}
                onReorderImagesOnly={(nextOrderedIds) => {
                  applyGlobalImageOrderToEditor(editor, nextOrderedIds);
                  setDocVersion((v) => v + 1);
                  notifyMessage('已同步更新图片顺序', 'success');
                }}
                onSelectBlockPos={(pos, assetId) => {
                  scrollToEditorPos(editor, pos);
                  if (assetId) {
                    flashMovedAsset(assetId);
                  }
                }}
                onCycleWrapMode={(pos, nextWrap) => {
                  updateBlockImageWrapMode(editor, pos, nextWrap);
                  setDocVersion((v) => v + 1);
                }}
                onViewImage={(id) =>
                  setLightboxState({
                    assetId: id,
                    orderedAssetIds: orderedDocAssetIds,
                  })
                }
                onEditImage={(id) => setEditingModal({ assetId: id })}
                onRotateImage={handleQuickRotate90}
                onUploadMore={() => triggerFilePicker()}
              />
            )}
          </div>
        </main>

        {/* Scheme 2 & Scheme 4 Spatial Drag Overlay Engine */}
        <EditorDragOverlayLayer
          editor={editor}
          activeDrag={activeCustomDrag}
          documentBlocks={documentBlocks}
          assets={assets}
          onCancel={() => setActiveCustomDrag(null)}
          onDropGap={handleMoveBlockToGap}
          onDropWrapAnchor={handleMoveImageToBlock}
        />

        {/* Bottom Sticky Answer Status & Submit Bar */}
        <footer className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-xs border-t border-gray-200 px-4 sm:px-6 py-3">
          <div
            className={`mx-auto flex items-center justify-between gap-4 transition-[max-width] duration-200 ${
              showSideOutline ? 'max-w-[1260px]' : 'max-w-[920px]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600 min-w-0">
              <span className="tabular-nums whitespace-nowrap">
                正文 <strong className="font-semibold text-gray-900">{wordCount}</strong> 字
              </span>
              <span className="text-gray-300" aria-hidden="true">
                ·
              </span>
              <span className="tabular-nums whitespace-nowrap">
                图片{' '}
                <strong className="font-semibold text-gray-900">
                  {totalImageCount}
                </strong>{' '}
                / {MAX_IMAGES_PER_QUESTION} 张
              </span>

              {uploadingCount > 0 && (
                <>
                  <span className="text-gray-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 text-blue-700 font-medium whitespace-nowrap">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {uploadingCount} 张上传中
                  </span>
                </>
              )}

              {failedCount > 0 && (
                <>
                  <span className="text-gray-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 text-red-600 font-medium whitespace-nowrap">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {failedCount} 张上传失败
                  </span>
                </>
              )}

              {currentAnswerMeta?.submittedAt && failedCount === 0 && (
                <>
                  <span className="hidden sm:inline text-gray-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="hidden sm:inline text-green-700 tabular-nums whitespace-nowrap">
                    已于 {formatTime(currentAnswerMeta.submittedAt)} 提交
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowSubmitPreview(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 border border-gray-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" />
                预览答案
              </button>
              <button
                type="button"
                onClick={() => setShowSubmitPreview(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shadow-xs"
              >
                <Send className="w-3.5 h-3.5" />
                提交答案
              </button>
            </div>
          </div>
        </footer>

        {/* Modal 1: High-Fidelity Non-Destructive Image Editor */}
        {editingModal && assets[editingModal.assetId] && (
          <ImageEditorModal
            asset={assets[editingModal.assetId]}
            displayWidth={editingModal.displayWidth}
            onClose={() => setEditingModal(null)}
            onApply={async (nextParams, nextDisplayWidth) => {
              await handleApplyImageEdit(
                editingModal.assetId,
                nextParams,
                nextDisplayWidth,
                editingModal.onDisplayWidthChange
              );
              notifyMessage('图片编辑已应用并保存。', 'success');
            }}
          />
        )}

        {/* Modal 2: High-Resolution Image Lightbox Inspector */}
        {lightboxState && assets[lightboxState.assetId] && (
          <ImageLightboxModal
            assetId={lightboxState.assetId}
            orderedAssetIds={lightboxState.orderedAssetIds}
            assets={assets}
            onClose={() => setLightboxState(null)}
            onSelectAsset={(nextId) =>
              setLightboxState((prev) =>
                prev ? { ...prev, assetId: nextId } : null
              )
            }
            onEditAsset={(id) => setEditingModal({ assetId: id })}
            onQuickRotate={handleQuickRotate90}
          />
        )}

        {/* Modal 3: Document-Wide Global Image Sorting & Management */}
        {showGlobalSort && editor && (
          <GlobalImageManagerModal
            orderedAssetIds={orderedDocAssetIds}
            assets={assets}
            onClose={() => setShowGlobalSort(false)}
            onReorder={(nextOrderedIds) => {
              applyGlobalImageOrderToEditor(editor, nextOrderedIds);
              setDocVersion((v) => v + 1);
            }}
            onView={(id) =>
              setLightboxState({
                assetId: id,
                orderedAssetIds: orderedDocAssetIds,
              })
            }
            onEdit={(id) => setEditingModal({ assetId: id })}
            onRotate={handleQuickRotate90}
            onReplace={handleTriggerReplaceAsset}
            onDelete={(id) => {
              removeAssetFromEditor(editor, id);
              setDocVersion((v) => v + 1);
            }}
            onAppend={() => triggerFilePicker()}
          />
        )}

        {/* Modal 4: Pre-Submit Full Answer Preview & Confirmation */}
        {showSubmitPreview && editor && (
          <SubmitPreviewModal
            question={activeQuestion}
            docJson={editor.getJSON() as Record<string, unknown>}
            documentImages={documentImages}
            assets={assets}
            wordCount={wordCount}
            alreadySubmittedAt={currentAnswerMeta?.submittedAt ?? null}
            onClose={() => setShowSubmitPreview(false)}
            onConfirmSubmit={handleConfirmSubmit}
            onInspectImage={(id) =>
              setLightboxState({
                assetId: id,
                orderedAssetIds: orderedDocAssetIds,
              })
            }
            onRetryUpload={(id) => {
              void handleRetryUpload(id);
            }}
          />
        )}
      </div>
    </EditorMediaProvider>
  );
}
