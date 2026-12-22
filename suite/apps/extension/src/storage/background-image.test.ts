import { beforeEach, describe, expect, it } from 'vitest';

import { clearFallbackStorage, getStoredValue } from './chrome-storage';
import { STORAGE_KEYS } from './keys';
import {
  MAX_BACKGROUND_STORED_BYTES,
  POPUP_BACKGROUND_IMAGE_VERSION,
  dataUrlByteSize,
  parsePopupBackgroundImage,
  readPopupBackgroundImage,
  removePopupBackgroundImage,
  validateBackgroundDataUrl,
  writePopupBackgroundImage,
  type PopupBackgroundImage,
} from './background-image';

const dataUrl = 'data:image/webp;base64,AQIDBA==';
const previewDataUrl = 'data:image/webp;base64,AQID';

function imageRecord(): PopupBackgroundImage {
  return {
    version: POPUP_BACKGROUND_IMAGE_VERSION,
    mimeType: 'image/webp',
    dataUrl,
    previewDataUrl,
    storedBytes: dataUrlByteSize(dataUrl),
    width: 1200,
    height: 800,
    fallbackColor: '#071A39',
    updatedAtMs: 1_000,
  };
}

describe('popup background image storage', () => {
  beforeEach(() => clearFallbackStorage());

  it('accepts GIF data and rejects unsupported and oversized data URLs', () => {
    expect(validateBackgroundDataUrl('data:image/gif;base64,AQID')).toEqual({
      valid: true,
      mimeType: 'image/gif',
      bytes: 3,
    });
    expect(validateBackgroundDataUrl('data:image/bmp;base64,AQID')).toMatchObject({ valid: false });
    const oversized = `data:image/png;base64,${'A'.repeat(
      Math.ceil((MAX_BACKGROUND_STORED_BYTES * 4) / 3) + 8,
    )}`;
    expect(validateBackgroundDataUrl(oversized)).toMatchObject({
      valid: false,
      message: 'That image is too large after resizing.',
    });
  });

  it('stores, reads, replaces, and removes a validated local image', async () => {
    const first = imageRecord();
    await expect(writePopupBackgroundImage(first)).resolves.toEqual(first);
    await expect(readPopupBackgroundImage()).resolves.toEqual(first);

    const replacement = { ...first, fallbackColor: '#246BFE', updatedAtMs: 2_000 };
    await writePopupBackgroundImage(replacement);
    await expect(readPopupBackgroundImage()).resolves.toEqual(replacement);

    await removePopupBackgroundImage();
    await expect(readPopupBackgroundImage()).resolves.toBeNull();
    expect(await getStoredValue('local', STORAGE_KEYS.popupBackgroundImage)).toBeUndefined();
  });

  it('fails closed for a malformed stored record', () => {
    expect(parsePopupBackgroundImage({ ...imageRecord(), mimeType: 'image/png' })).toBeNull();
    expect(parsePopupBackgroundImage({ ...imageRecord(), fallbackColor: 'blue' })).toBeNull();
  });

  it('parses an animated GIF record without converting its full image data', () => {
    const animatedDataUrl = 'data:image/gif;base64,AQIDBA==';
    const animated: PopupBackgroundImage = {
      ...imageRecord(),
      mimeType: 'image/gif',
      dataUrl: animatedDataUrl,
      storedBytes: dataUrlByteSize(animatedDataUrl),
    };

    expect(parsePopupBackgroundImage(animated)).toEqual(animated);
  });
});
