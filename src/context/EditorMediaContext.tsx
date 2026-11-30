import React, { createContext, useContext } from 'react';
import type {
  ActiveCustomDrag,
  DocumentBlockSummary,
  ImageAssetRuntime,
  SortSchemeId,
  WrapDropPlacement,
} from '../types/editor';

export interface EditorMediaContextValue {
  assets: Record<string, ImageAssetRuntime>;
  totalImageCount: number;
  remainingSlots: number;
  activeScheme: SortSchemeId;
  documentBlocks: DocumentBlockSummary[];
  activeCustomDrag: ActiveCustomDrag | null;
  isCompactViewForced: boolean;
  recentlyMovedAssetId: string | null;
  openImageEditor: (
    assetId: string,
    options?: {
      displayWidth?: number;
      onDisplayWidthChange?: (width: number) => void;
    }
  ) => void;
  openLightbox: (assetId: string, orderedAssetIds?: string[]) => void;
  quickRotate90: (assetId: string) => Promise<void>;
  applyImageEditInline: (
    assetId: string,
    nextParams: import('../types/editor').ImageEditParams
  ) => Promise<void>;
  resetImageToOriginal: (assetId: string) => Promise<void>;
  triggerReplaceAsset: (assetId: string) => void;
  retryUploadAsset: (assetId: string) => void;
  triggerAppendImages: (onInserted: (assetIds: string[]) => void) => void;
  openGlobalSortModal: () => void;
  openSideOutline: (tab?: 'outline' | 'images') => void;
  startCustomImageDrag: (drag: ActiveCustomDrag) => void;
  moveImageToBlock: (
    sourcePos: number,
    targetBlockIndex: number,
    placement: WrapDropPlacement,
    assetId?: string
  ) => void;
  moveImageToOrderSlot: (assetId: string, targetOrder1Based: number) => void;
  notifyMessage: (msg: string, tone?: 'info' | 'warning' | 'error' | 'success') => void;
}

const EditorMediaContext = createContext<EditorMediaContextValue | null>(null);

export const EditorMediaProvider: React.FC<{
  value: EditorMediaContextValue;
  children: React.ReactNode;
}> = ({ value, children }) => {
  return (
    <EditorMediaContext.Provider value={value}>
      {children}
    </EditorMediaContext.Provider>
  );
};

export function useEditorMedia(): EditorMediaContextValue {
  const ctx = useContext(EditorMediaContext);
  if (!ctx) {
    throw new Error('useEditorMedia must be used within EditorMediaProvider');
  }
  return ctx;
}
