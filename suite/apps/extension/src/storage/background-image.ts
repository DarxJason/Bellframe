import { getStoredValue, removeStoredValue, setStoredValue } from './chrome-storage';
import { STORAGE_KEYS } from './keys';

export const POPUP_BACKGROUND_IMAGE_VERSION = 1 as const;
export const MAX_BACKGROUND_INPUT_BYTES = 8 * 1024 * 1024;
export const MAX_BACKGROUND_STORED_BYTES = 1_500_000;
export const MAX_BACKGROUND_PREVIEW_BYTES = 24_000;
export const MAX_BACKGROUND_DIMENSION = 1_600;

export const ALLOWED_BACKGROUND_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export type AllowedBackgroundMimeType = (typeof ALLOWED_BACKGROUND_MIME_TYPES)[number];

export type PopupBackgroundImage = {
  version: typeof POPUP_BACKGROUND_IMAGE_VERSION;
  mimeType: AllowedBackgroundMimeType;
  dataUrl: string;
  previewDataUrl: string;
  storedBytes: number;
  width: number;
  height: number;
  fallbackColor: string;
  updatedAtMs: number;
};

export type BackgroundImageValidation =
  | { valid: true; mimeType: AllowedBackgroundMimeType; bytes: number }
  | { valid: false; message: string };

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const DATA_URL = /^data:(image\/(?:jpeg|png|webp|gif));base64,([a-z0-9+/=]+)$/i;

export function dataUrlByteSize(dataUrl: string): number {
  const payload = dataUrl.split(',', 2)[1];
  if (!payload) return 0;
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
}

export function validateBackgroundDataUrl(
  dataUrl: string,
  maximumBytes = MAX_BACKGROUND_STORED_BYTES,
): BackgroundImageValidation {
  const matched = DATA_URL.exec(dataUrl);
  if (!matched?.[1]) {
    return { valid: false, message: 'Choose a JPEG, PNG, WebP, or GIF image.' };
  }
  const mimeType = matched[1].toLowerCase() as AllowedBackgroundMimeType;
  const bytes = dataUrlByteSize(dataUrl);
  if (bytes <= 0) return { valid: false, message: 'That image could not be read.' };
  if (bytes > maximumBytes) {
    return {
      valid: false,
      message:
        mimeType === 'image/gif'
          ? 'That GIF is too large. Choose one smaller than 1.5 MB.'
          : 'That image is too large after resizing.',
    };
  }
  return { valid: true, mimeType, bytes };
}

export function parsePopupBackgroundImage(value: unknown): PopupBackgroundImage | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const image =
    typeof record.dataUrl === 'string' ? validateBackgroundDataUrl(record.dataUrl) : null;
  const preview =
    typeof record.previewDataUrl === 'string'
      ? validateBackgroundDataUrl(record.previewDataUrl, MAX_BACKGROUND_PREVIEW_BYTES)
      : null;
  if (
    record.version !== POPUP_BACKGROUND_IMAGE_VERSION ||
    !image?.valid ||
    !preview?.valid ||
    record.mimeType !== image.mimeType ||
    record.storedBytes !== image.bytes ||
    typeof record.width !== 'number' ||
    !Number.isInteger(record.width) ||
    record.width < 1 ||
    record.width > MAX_BACKGROUND_DIMENSION ||
    typeof record.height !== 'number' ||
    !Number.isInteger(record.height) ||
    record.height < 1 ||
    record.height > MAX_BACKGROUND_DIMENSION ||
    typeof record.fallbackColor !== 'string' ||
    !HEX_COLOR.test(record.fallbackColor) ||
    typeof record.updatedAtMs !== 'number' ||
    !Number.isFinite(record.updatedAtMs) ||
    record.updatedAtMs <= 0
  ) {
    return null;
  }
  return record as PopupBackgroundImage;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('That image could not be opened.'));
    };
    image.src = objectUrl;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('That image could not be read.'));
    };
    reader.onerror = () => reject(new Error('That image could not be read.'));
    reader.readAsDataURL(file);
  });
}

function fittedSize(width: number, height: number, maximum: number) {
  const scale = Math.min(1, maximum / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function renderCanvas(image: HTMLImageElement, maximum: number): HTMLCanvasElement {
  const size = fittedSize(image.naturalWidth, image.naturalHeight, maximum);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d', { alpha: true });
  if (!context) throw new Error('Image processing is unavailable in this browser.');
  context.drawImage(image, 0, 0, size.width, size.height);
  return canvas;
}

function averageCanvasColor(source: HTMLCanvasElement): string {
  const sample = document.createElement('canvas');
  sample.width = 12;
  sample.height = 12;
  const context = sample.getContext('2d', { willReadFrequently: true });
  if (!context) return '#071A39';
  context.drawImage(source, 0, 0, sample.width, sample.height);
  const pixels = context.getImageData(0, 0, sample.width, sample.height).data;
  let red = 0;
  let green = 0;
  let blue = 0;
  let weight = 0;
  for (let index = 0; index < pixels.length; index += 4) {
    const alpha = (pixels[index + 3] ?? 0) / 255;
    if (alpha < 0.1) continue;
    red += (pixels[index] ?? 0) * alpha;
    green += (pixels[index + 1] ?? 0) * alpha;
    blue += (pixels[index + 2] ?? 0) * alpha;
    weight += alpha;
  }
  if (weight === 0) return '#071A39';
  const channel = (value: number) =>
    Math.round(value / weight)
      .toString(16)
      .padStart(2, '0');
  return `#${channel(red)}${channel(green)}${channel(blue)}`.toUpperCase();
}

function compressedDataUrl(canvas: HTMLCanvasElement): string {
  for (const quality of [0.84, 0.72, 0.6]) {
    const dataUrl = canvas.toDataURL('image/webp', quality);
    if (validateBackgroundDataUrl(dataUrl).valid) return dataUrl;
  }
  return canvas.toDataURL('image/webp', 0.52);
}

export async function preparePopupBackgroundImage(file: File): Promise<PopupBackgroundImage> {
  if (!ALLOWED_BACKGROUND_MIME_TYPES.includes(file.type as AllowedBackgroundMimeType)) {
    throw new Error('Choose a JPEG, PNG, WebP, or GIF image.');
  }
  if (file.size > MAX_BACKGROUND_INPUT_BYTES) {
    throw new Error('Choose an image smaller than 8 MB.');
  }
  if (file.type === 'image/gif' && file.size > MAX_BACKGROUND_STORED_BYTES) {
    throw new Error('That GIF is too large. Choose one smaller than 1.5 MB.');
  }
  const [image, animatedDataUrl] = await Promise.all([
    loadImage(file),
    file.type === 'image/gif' ? readFileAsDataUrl(file) : Promise.resolve(null),
  ]);
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('That image could not be read.');
  const canvas = renderCanvas(image, MAX_BACKGROUND_DIMENSION);
  const dataUrl = animatedDataUrl ?? compressedDataUrl(canvas);
  const validation = validateBackgroundDataUrl(dataUrl);
  if (!validation.valid) throw new Error(validation.message);
  const previewCanvas = renderCanvas(image, 48);
  const previewDataUrl = previewCanvas.toDataURL('image/webp', 0.7);
  const previewValidation = validateBackgroundDataUrl(previewDataUrl, MAX_BACKGROUND_PREVIEW_BYTES);
  if (!previewValidation.valid) throw new Error('That image preview could not be created.');

  return {
    version: POPUP_BACKGROUND_IMAGE_VERSION,
    mimeType: validation.mimeType,
    dataUrl,
    previewDataUrl,
    storedBytes: validation.bytes,
    width: canvas.width,
    height: canvas.height,
    fallbackColor: averageCanvasColor(canvas),
    updatedAtMs: Date.now(),
  };
}

export async function readPopupBackgroundImage(): Promise<PopupBackgroundImage | null> {
  return parsePopupBackgroundImage(
    await getStoredValue<unknown>('local', STORAGE_KEYS.popupBackgroundImage),
  );
}

export async function writePopupBackgroundImage(
  image: PopupBackgroundImage,
): Promise<PopupBackgroundImage> {
  const parsed = parsePopupBackgroundImage(image);
  if (!parsed) throw new Error('That background image is invalid.');
  await setStoredValue('local', STORAGE_KEYS.popupBackgroundImage, parsed);
  return parsed;
}

export async function removePopupBackgroundImage(): Promise<void> {
  await removeStoredValue('local', STORAGE_KEYS.popupBackgroundImage);
}
