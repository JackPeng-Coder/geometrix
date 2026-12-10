import type { GeometryBackgroundImage, ViewportState } from '../../core/document/types';

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_DATA_URL = 900_000;
const MAX_DIMENSION = 1024;

export interface ImportedBackgroundImage {
  dataUrl: string;
  width: number;
  height: number;
}

function encode(bitmap: ImageBitmap, width: number, height: number, quality: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is unavailable.');
  context.imageSmoothingEnabled = true;
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const webp = canvas.toDataURL('image/webp', quality);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', Math.max(0.6, quality));
}

/** Reads and downscales a user image so documents stay small enough to share. */
export async function importBackgroundImage(file: File): Promise<ImportedBackgroundImage> {
  if (!/^image\/(?:png|jpe?g|webp)$/i.test(file.type)) {
    throw new Error('Unsupported image type.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('Image is too large.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const sourceWidth = bitmap.width;
    const sourceHeight = bitmap.height;
    const initialScale = Math.min(1, MAX_DIMENSION / Math.max(sourceWidth, sourceHeight));
    const attempts = [
      { scale: initialScale, quality: 0.84 },
      { scale: Math.min(initialScale, 768 / Math.max(sourceWidth, sourceHeight)), quality: 0.76 },
      { scale: Math.min(initialScale, 512 / Math.max(sourceWidth, sourceHeight)), quality: 0.68 },
    ];
    let dataUrl = '';
    let width = sourceWidth;
    let height = sourceHeight;
    for (const attempt of attempts) {
      width = Math.max(1, Math.round(sourceWidth * attempt.scale));
      height = Math.max(1, Math.round(sourceHeight * attempt.scale));
      dataUrl = encode(bitmap, width, height, attempt.quality);
      if (dataUrl.length <= MAX_DATA_URL) break;
    }
    if (dataUrl.length > 1_200_000) throw new Error('Image is too detailed to embed.');
    return { dataUrl, width, height };
  } finally {
    bitmap.close();
  }
}

export function fitBackgroundImage(
  image: Pick<ImportedBackgroundImage, 'width' | 'height'>,
  viewport: ViewportState,
): Pick<GeometryBackgroundImage, 'x' | 'y' | 'width' | 'height' | 'opacity'> {
  const viewWidth = viewport.xMax - viewport.xMin;
  const width = viewWidth * 0.8;
  const height = width * (image.height / image.width);
  return {
    x: (viewport.xMin + viewport.xMax) / 2,
    y: (viewport.yMin + viewport.yMax) / 2,
    width,
    height,
    opacity: 0.55,
  };
}
