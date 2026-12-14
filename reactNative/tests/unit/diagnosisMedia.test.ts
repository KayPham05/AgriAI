import { Image, Linking } from 'react-native';

import { defaultImageSourceAdapter } from '@/features/diagnosis/imageSource';
import { inspectLeafPhoto } from '@/features/diagnosis/inspectLeafPhoto';

const mockPicker = {
  requestCameraPermissionsAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
};

const mockFileBytes = jest.fn();
const mockFileDelete = jest.fn();
const mockSaveAsync = jest.fn();
const mockReleaseRendered = jest.fn();
const mockRenderAsync = jest.fn();
const mockResize = jest.fn();
const mockReleaseContext = jest.fn();
const mockManipulate = jest.fn();
const mockDecode = jest.fn();
const mockAssess = jest.fn();

jest.mock('expo-image-picker', () => mockPicker);
jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation(() => ({
    bytes: mockFileBytes,
    delete: mockFileDelete,
  })),
}));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: (...args: unknown[]) => mockManipulate(...args),
  },
}));
jest.mock('jpeg-js', () => ({
  decode: (...args: unknown[]) => mockDecode(...args),
}));
jest.mock('@/features/diagnosis/photoQuality', () => ({
  assessPhotoPixels: (...args: unknown[]) => mockAssess(...args),
}));

describe('diagnosis media adapters (imageSource & inspectLeafPhoto)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockManipulate.mockReturnValue({
      resize: mockResize,
      renderAsync: mockRenderAsync,
      release: mockReleaseContext,
    });
    mockRenderAsync.mockResolvedValue({
      saveAsync: mockSaveAsync,
      release: mockReleaseRendered,
    });
    mockSaveAsync.mockResolvedValue({ uri: 'file:///cache/sample.jpg' });
    mockFileBytes.mockResolvedValue(new Uint8Array([0xff, 0xd8, 0xff]));
    mockDecode.mockReturnValue({ width: 256, height: 256, data: new Uint8Array(256 * 256 * 4) });
    mockAssess.mockReturnValue('good');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('defaultImageSourceAdapter', () => {
    it('handles camera permission denied, cancelled, and selected with fallback metadata', async () => {
      mockPicker.requestCameraPermissionsAsync.mockResolvedValueOnce({ granted: false });
      expect(await defaultImageSourceAdapter.pickFromCamera()).toEqual({
        kind: 'permission-denied',
        source: 'camera',
        canAskAgain: false,
      });

      mockPicker.requestCameraPermissionsAsync.mockResolvedValueOnce({ granted: true });
      mockPicker.launchCameraAsync.mockResolvedValueOnce({ canceled: true, assets: [] });
      expect(await defaultImageSourceAdapter.pickFromCamera()).toEqual({ kind: 'cancelled' });

      mockPicker.requestCameraPermissionsAsync.mockResolvedValueOnce({ granted: true });
      mockPicker.launchCameraAsync.mockResolvedValueOnce({
        canceled: false,
        assets: [{ uri: 'file:///cam.jpg', fileName: ' ', mimeType: '', fileSize: 1234, width: 1000, height: 800 }],
      });
      expect(await defaultImageSourceAdapter.pickFromCamera()).toEqual({
        kind: 'selected',
        image: {
          uri: 'file:///cam.jpg',
          fileName: 'leaf.jpg',
          mimeType: 'image/jpeg',
          fileSizeBytes: 1234,
          width: 1000,
          height: 800,
        },
      });
    });

    it('handles library permission denied (limited), cancelled, selected, and openSettings', async () => {
      mockPicker.requestMediaLibraryPermissionsAsync.mockResolvedValueOnce({
        granted: false,
        canAskAgain: true,
        accessPrivileges: 'limited',
      });
      expect(await defaultImageSourceAdapter.pickFromLibrary()).toEqual({
        kind: 'permission-denied',
        source: 'library',
        canAskAgain: true,
        limited: true,
      });

      mockPicker.requestMediaLibraryPermissionsAsync.mockResolvedValueOnce({ granted: true });
      mockPicker.launchImageLibraryAsync.mockResolvedValueOnce({ canceled: false, assets: [] });
      expect(await defaultImageSourceAdapter.pickFromLibrary()).toEqual({ kind: 'cancelled' });

      mockPicker.requestMediaLibraryPermissionsAsync.mockResolvedValueOnce({ granted: true });
      mockPicker.launchImageLibraryAsync.mockResolvedValueOnce({
        canceled: false,
        assets: [{ uri: 'file:///lib.png', fileName: 'leaf.png', mimeType: 'image/png', fileSize: 555, width: 900, height: 900 }],
      });
      expect(await defaultImageSourceAdapter.pickFromLibrary()).toEqual({
        kind: 'selected',
        image: {
          uri: 'file:///lib.png',
          fileName: 'leaf.png',
          mimeType: 'image/png',
          fileSizeBytes: 555,
          width: 900,
          height: 900,
        },
      });

      const settingsSpy = jest.spyOn(Linking, 'openSettings').mockResolvedValueOnce();
      await defaultImageSourceAdapter.openSettings();
      expect(settingsSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('inspectLeafPhoto', () => {
    it('returns small immediately when min(width, height) < 480 without manipulating image', async () => {
      expect(
        await inspectLeafPhoto({ uri: 'file:///tiny.jpg', fileName: 'tiny.jpg', mimeType: 'image/jpeg', width: 640, height: 320 }),
      ).toBe('small');
      expect(mockManipulate).not.toHaveBeenCalled();
    });

    it('queries Image.getSize when dimensions are absent, resizes portrait by height, and releases resources', async () => {
      const getSizeSpy = jest
        .spyOn(Image, 'getSize')
        .mockImplementation((async () => ({ width: 600, height: 1200 })) as unknown as typeof Image.getSize);
      mockAssess.mockReturnValueOnce('blurry');
      mockFileDelete.mockImplementationOnce(() => {
        throw new Error('already evicted');
      });

      const quality = await inspectLeafPhoto({ uri: 'file:///portrait.jpg', fileName: 'p.jpg', mimeType: 'image/jpeg' });
      expect(quality).toBe('blurry');
      expect(getSizeSpy).toHaveBeenCalledWith('file:///portrait.jpg');
      expect(mockResize).toHaveBeenCalledWith({ height: 256 });
      expect(mockReleaseRendered).toHaveBeenCalledTimes(1);
      expect(mockReleaseContext).toHaveBeenCalledTimes(1);
    });

    it('resizes landscape by width and returns unreadable when decoding fails', async () => {
      const ok = await inspectLeafPhoto({
        uri: 'file:///landscape.jpg',
        fileName: 'l.jpg',
        mimeType: 'image/jpeg',
        width: 1200,
        height: 800,
      });
      expect(ok).toBe('good');
      expect(mockResize).toHaveBeenCalledWith({ width: 256 });

      mockDecode.mockImplementationOnce(() => {
        throw new Error('corrupt jpeg');
      });
      const failed = await inspectLeafPhoto({
        uri: 'file:///broken.jpg',
        fileName: 'b.jpg',
        mimeType: 'image/jpeg',
        width: 1000,
        height: 1000,
      });
      expect(failed).toBe('unreadable');
      expect(mockReleaseRendered).toHaveBeenCalledTimes(2);
      expect(mockReleaseContext).toHaveBeenCalledTimes(2);
    });
  });
});
