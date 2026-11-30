import type { AspectRatioPreset, ImageCropRect, ImageEditParams } from '../types/editor';

export const DEFAULT_CROP_RECT: ImageCropRect = {
  x: 0,
  y: 0,
  width: 1,
  height: 1,
};

export function createDefaultEditParams(): ImageEditParams {
  return {
    rotation90: 0,
    fineAngle: 0,
    flipH: false,
    flipV: false,
    crop: { ...DEFAULT_CROP_RECT },
    aspectPreset: 'free',
    outputWidth: null,
    outputHeight: null,
    lockAspect: true,
  };
}

export function isEditParamsModified(params: ImageEditParams): boolean {
  const eps = 0.002;
  const cropModified =
    Math.abs(params.crop.x) > eps ||
    Math.abs(params.crop.y) > eps ||
    Math.abs(params.crop.width - 1) > eps ||
    Math.abs(params.crop.height - 1) > eps;

  return (
    params.rotation90 !== 0 ||
    Math.abs(params.fineAngle) > 0.05 ||
    params.flipH ||
    params.flipV ||
    cropModified ||
    params.outputWidth !== null ||
    params.outputHeight !== null
  );
}

export function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

/**
 * Returns the upright canvas dimensions after 90-degree orthogonal rotation.
 * Fine-angle straightening preserves this exact aspect ratio via auto-cover scaling.
 */
export function getBaseCanvasSize(
  width: number,
  height: number,
  rotation90: 0 | 90 | 180 | 270
): { width: number; height: number } {
  if (rotation90 === 90 || rotation90 === 270) {
    return {
      width: Math.max(1, Math.round(height)),
      height: Math.max(1, Math.round(width)),
    };
  }
  return {
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height)),
  };
}

/**
 * Computes the exact minimal uniform scale factor (>= 1) so that a rectangle of
 * size (baseW x baseH) rotated by fineAngleDeg completely fills the original
 * (baseW x baseH) frame with zero empty corners.
 */
export function getStraightenCoverScale(
  baseW: number,
  baseH: number,
  fineAngleDeg: number
): number {
  const absDeg = Math.abs(fineAngleDeg);
  if (absDeg < 0.001 || baseW <= 0 || baseH <= 0) return 1;
  const rad = (absDeg * Math.PI) / 180;
  const maxRatio = Math.max(baseW / baseH, baseH / baseW);
  // 1.002 safety margin eliminates 1px subpixel anti-aliasing fringe on edges
  return (Math.cos(rad) + maxRatio * Math.sin(rad)) * 1.002;
}

/**
 * Computes full bounding box dimensions for a rotated rectangle (kept for general utilities).
 */
export function getRotatedBoundingSize(
  width: number,
  height: number,
  totalDegrees: number
): { width: number; height: number } {
  const rad = (totalDegrees * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  return {
    width: Math.max(1, Math.round(width * absCos + height * absSin)),
    height: Math.max(1, Math.round(width * absSin + height * absCos)),
  };
}

export function getAspectRatioValue(
  preset: AspectRatioPreset,
  stageWidth: number,
  stageHeight: number
): number | null {
  switch (preset) {
    case 'free':
      return null;
    case 'original':
      return stageHeight > 0 ? stageWidth / stageHeight : 1;
    case '1:1':
      return 1;
    case '16:9':
      return 16 / 9;
    case '9:16':
      return 9 / 16;
    case 'a4':
      return 210 / 297;
  }
}

/**
 * Rotates edit parameters visually 90 degrees CW (+1) or CCW (-1),
 * properly preserving screen-space flip perception and rotating existing crop bounds.
 */
export function rotateEditParams90(
  params: ImageEditParams,
  direction: 1 | -1
): ImageEditParams {
  // If flipped along exactly one axis, internal rotation angle direction inverts visually
  const visualSign = params.flipH !== params.flipV ? -1 : 1;
  const delta = direction * visualSign * 90;
  const nextRot = (((params.rotation90 + delta) % 360) + 360) % 360 as 0 | 90 | 180 | 270;

  // Rotate normalized crop rectangle to match visual 90-degree turn
  const { x, y, width, height } = params.crop;
  let nextCrop: ImageCropRect;
  if (direction === 1) {
    // 90 deg clockwise
    nextCrop = {
      x: clamp01(1 - y - height),
      y: clamp01(x),
      width: clamp01(height),
      height: clamp01(width),
    };
  } else {
    // 90 deg counter-clockwise
    nextCrop = {
      x: clamp01(y),
      y: clamp01(1 - x - width),
      width: clamp01(height),
      height: clamp01(width),
    };
  }

  return {
    ...params,
    rotation90: nextRot,
    crop: nextCrop,
    outputWidth: params.outputHeight,
    outputHeight: params.outputWidth,
  };
}

export function flipEditParams(
  params: ImageEditParams,
  axis: 'h' | 'v'
): ImageEditParams {
  const { x, y, width, height } = params.crop;
  if (axis === 'h') {
    return {
      ...params,
      flipH: !params.flipH,
      crop: {
        x: clamp01(1 - x - width),
        y,
        width,
        height,
      },
    };
  }
  return {
    ...params,
    flipV: !params.flipV,
    crop: {
      x,
      y: clamp01(1 - y - height),
      width,
      height,
    },
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Draws the rotated & flipped image onto an offscreen canvas whose aspect ratio
 * stays locked to the 90-degree-oriented original image. Fine-angle straightening
 * automatically scales up via getStraightenCoverScale so the image ALWAYS fills
 * the frame with zero white corner gaps.
 */
export function renderTransformedBaseCanvas(
  img: HTMLImageElement,
  params: Pick<ImageEditParams, 'rotation90' | 'fineAngle' | 'flipH' | 'flipV'>,
  maxPreviewSide?: number
): HTMLCanvasElement {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const base = getBaseCanvasSize(srcW, srcH, params.rotation90);
  const coverScale = getStraightenCoverScale(base.width, base.height, params.fineAngle);

  let scale = 1;
  if (maxPreviewSide && Math.max(base.width, base.height) > maxPreviewSide) {
    scale = maxPreviewSide / Math.max(base.width, base.height);
  }

  const canvasW = Math.max(1, Math.round(base.width * scale));
  const canvasH = Math.max(1, Math.round(base.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvasW, canvasH);

  ctx.save();
  ctx.translate(canvasW / 2, canvasH / 2);
  ctx.scale(coverScale, coverScale);
  ctx.rotate((params.fineAngle * Math.PI) / 180);
  ctx.scale(params.flipH ? -1 : 1, params.flipV ? -1 : 1);
  ctx.rotate((params.rotation90 * Math.PI) / 180);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    (-srcW * scale) / 2,
    (-srcH * scale) / 2,
    srcW * scale,
    srcH * scale
  );
  ctx.restore();

  return canvas;
}

/**
 * High-speed 60fps direct renderer for live in-place straightening previews.
 * Matches renderEditedImage pixel-for-pixel without allocating offscreen canvases,
 * automatically zooming during rotation to keep the current crop frame 100% filled.
 */
export function drawCroppedStraightenedPreview(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  params: Pick<ImageEditParams, 'rotation90' | 'fineAngle' | 'flipH' | 'flipV' | 'crop'>,
  targetW: number,
  targetH: number
): void {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (srcW <= 0 || srcH <= 0 || targetW <= 0 || targetH <= 0) return;

  const base = getBaseCanvasSize(srcW, srcH, params.rotation90);
  const coverScale = getStraightenCoverScale(base.width, base.height, params.fineAngle);

  const cropX = clamp01(params.crop.x) * base.width;
  const cropY = clamp01(params.crop.y) * base.height;
  const cropW = Math.max(1, clamp01(params.crop.width) * base.width);
  const cropH = Math.max(1, clamp01(params.crop.height) * base.height);

  const sx = targetW / cropW;
  const sy = targetH / cropH;
  const centerX = (base.width / 2 - cropX) * sx;
  const centerY = (base.height / 2 - cropY) * sy;

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);

  ctx.translate(centerX, centerY);
  ctx.scale(sx, sy);
  ctx.scale(coverScale, coverScale);
  ctx.rotate((params.fineAngle * Math.PI) / 180);
  ctx.scale(params.flipH ? -1 : 1, params.flipV ? -1 : 1);
  ctx.rotate((params.rotation90 * Math.PI) / 180);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, -srcW / 2, -srcH / 2, srcW, srcH);
  ctx.restore();
}

/**
 * Renders the actual cropped, rotated, flipped, and scaled output Blob via Canvas API.
 */
export async function renderEditedImage(
  originalBlob: Blob,
  params: ImageEditParams,
  mimeType = 'image/jpeg'
): Promise<{ blob: Blob; width: number; height: number }> {
  const img = await loadImageFromBlob(originalBlob);
  const baseCanvas = renderTransformedBaseCanvas(img, params);

  const cropX = Math.round(clamp01(params.crop.x) * baseCanvas.width);
  const cropY = Math.round(clamp01(params.crop.y) * baseCanvas.height);
  const cropW = Math.max(
    16,
    Math.min(
      baseCanvas.width - cropX,
      Math.round(clamp01(params.crop.width) * baseCanvas.width)
    )
  );
  const cropH = Math.max(
    16,
    Math.min(
      baseCanvas.height - cropY,
      Math.round(clamp01(params.crop.height) * baseCanvas.height)
    )
  );

  const targetW =
    params.outputWidth && params.outputWidth >= 32
      ? Math.round(params.outputWidth)
      : cropW;
  const targetH =
    params.outputHeight && params.outputHeight >= 32
      ? Math.round(params.outputHeight)
      : cropH;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('无法初始化图片画布上下文');
  }

  outCtx.fillStyle = '#FFFFFF';
  outCtx.fillRect(0, 0, targetW, targetH);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(
    baseCanvas,
    cropX,
    cropY,
    cropW,
    cropH,
    0,
    0,
    targetW,
    targetH
  );

  const outputType = mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
  const quality = outputType === 'image/jpeg' ? 0.92 : undefined;

  const blob = await new Promise<Blob>((resolve, reject) => {
    outCanvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('导出编辑后的图片失败'));
      },
      outputType,
      quality
    );
  });

  return { blob, width: targetW, height: targetH };
}

/**
 * Loads an image from a local asset URL and optionally bakes an initial rotation
 * (used for seeding authentic sideways handwritten demo photos).
 */
export async function fetchImageAsBlob(
  url: string,
  initialBakeRotationDeg = 0
): Promise<{ blob: Blob; width: number; height: number }> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to load demo image: ${url}`);
  }
  const rawBlob = await res.blob();
  const img = await loadImageFromBlob(rawBlob);

  if (initialBakeRotationDeg === 0) {
    return {
      blob: rawBlob,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
    };
  }

  const normalizedRot = (((initialBakeRotationDeg % 360) + 360) % 360) as
    | 0
    | 90
    | 180
    | 270;
  const bakedCanvas = renderTransformedBaseCanvas(img, {
    rotation90: normalizedRot,
    fineAngle: 0,
    flipH: false,
    flipV: false,
  });

  const bakedBlob = await new Promise<Blob>((resolve, reject) => {
    bakedCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to bake demo image'))),
      'image/jpeg',
      0.92
    );
  });

  return {
    blob: bakedBlob,
    width: bakedCanvas.width,
    height: bakedCanvas.height,
  };
}
