import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { decode } from 'jpeg-js';
import { Image } from 'react-native';

import type { SelectedLeafImage } from '@/features/diagnosis/diagnosisDraft';
import { assessPhotoPixels, type PhotoQuality } from '@/features/diagnosis/photoQuality';

const MIN_IMAGE_EDGE = 480;
const SAMPLE_EDGE = 256;
const DECODE_EDGE = 1024;

export async function inspectLeafPhoto(image: SelectedLeafImage): Promise<PhotoQuality> {
  try {
    const { width, height } = image.width && image.height
      ? { width: image.width, height: image.height }
      : await Image.getSize(image.uri);
    if (Math.min(width, height) < MIN_IMAGE_EDGE) return 'small';

    const context = ImageManipulator.manipulate(image.uri, { maxWidth: DECODE_EDGE, maxHeight: DECODE_EDGE });
    try {
      context.resize(width >= height ? { width: SAMPLE_EDGE } : { height: SAMPLE_EDGE });
      const rendered = await context.renderAsync();
      try {
        const sample = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 1 });
        const file = new File(sample.uri);
        try {
          const pixels = decode(await file.bytes(), {
            useTArray: true, tolerantDecoding: false, maxResolutionInMP: 1, maxMemoryUsageInMB: 16,
          });
          return assessPhotoPixels(pixels);
        } finally {
          try { file.delete(); } catch { /* The operating system can evict a cache file. */ }
        }
      } finally {
        rendered.release();
      }
    } finally {
      context.release();
    }
  } catch {
    return 'unreadable';
  }
}
