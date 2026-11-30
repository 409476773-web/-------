export type QuestionId = 'essay' | 'math';

export type SortSchemeId =
  | 'inline-edit'
  | 'outline'
  | 'collapse'
  | 'quick-jump'
  | 'wrap-anchor'
  | 'combined';

export type ImageWrapMode = 'block' | 'inline' | 'float-left' | 'float-right';

export type ImageAlign = 'left' | 'center' | 'right';

export type AspectRatioPreset = 'free' | 'original' | '1:1' | '16:9' | '9:16' | 'a4';

export interface ImageCropRect {
  /** Normalized 0..1 coordinates relative to the rotated/flipped full bounding canvas */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImageEditParams {
  rotation90: 0 | 90 | 180 | 270;
  fineAngle: number; // -45 to +45 degrees
  flipH: boolean;
  flipV: boolean;
  crop: ImageCropRect;
  aspectPreset: AspectRatioPreset;
  outputWidth: number | null;
  outputHeight: number | null;
  lockAspect: boolean;
}

export type ImageUploadStatus = 'uploading' | 'ready' | 'error';

export interface ImageAssetRecord {
  id: string;
  name: string;
  mimeType: string;
  originalBlob: Blob;
  originalWidth: number;
  originalHeight: number;
  processedBlob: Blob;
  processedWidth: number;
  processedHeight: number;
  editParams: ImageEditParams;
  status: ImageUploadStatus;
  progress: number;
  errorMessage?: string;
  createdAt: number;
}

export interface ImageAssetRuntime extends ImageAssetRecord {
  processedUrl: string;
  originalUrl: string;
}

export interface SavedAnswerState {
  questionId: QuestionId;
  docJson: Record<string, unknown>;
  updatedAt: number;
  submittedAt: number | null;
}

export interface QuestionDefinition {
  id: QuestionId;
  tabLabel: string;
  numberLabel: string;
  typeLabel: string;
  points: number;
  courseName: string;
  title: string;
  promptBlocks: string[];
  subQuestions?: { label: string; text: string }[];
  submissionTip: string;
}

export interface DocumentImageRef {
  assetId: string;
  orderIndex: number; // 1-based global order in document
  sourceType: 'single' | 'group';
  groupId?: string;
  nodePos: number;
  displayWidth?: number;
}

export interface DocumentBlockSummary {
  id: string;
  blockIndex: number;
  pos: number;
  nodeSize: number;
  type: 'paragraph' | 'heading' | 'list' | 'answerImage' | 'imageGroup' | 'other';
  previewText: string;
  headingLevel?: number;
  assetId?: string;
  assetIds?: string[];
  wrapMode?: ImageWrapMode;
  align?: ImageAlign;
  caption?: string;
  /** 1-based image order index for single images or start index for groups */
  imageOrderIndex?: number;
  /** Any inline images embedded inside this paragraph */
  inlineImages?: Array<{
    assetId: string;
    pos: number;
    orderIndex: number;
  }>;
}

export type WrapDropPlacement = 'before' | 'after' | 'float-left' | 'float-right';

export interface ActiveCustomDrag {
  mode: 'collapse' | 'wrap-anchor';
  sourceType: 'answerImage' | 'inlineAnswerImage' | 'imageGroup';
  sourcePos: number;
  sourceBlockIndex: number;
  assetId?: string;
  assetIds?: string[];
  label: string;
  pointerX: number;
  pointerY: number;
}

export const MAX_IMAGES_PER_QUESTION = 9;
