import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CameraCaptureModal } from '@/components/modals/CameraCaptureModal';

function createFakeStream() {
  const stop = vi.fn();
  const stream = {
    getTracks: () => [{ stop }],
  } as unknown as MediaStream;
  return { stream, stop };
}

function mockCamera(getUserMedia: ReturnType<typeof vi.fn>) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  });
}

describe('CameraCaptureModal', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('retries after permission failure and makes capture available when the new stream is ready', async () => {
    const user = userEvent.setup();
    const { stream } = createFakeStream();
    mockCamera(
      vi.fn().mockRejectedValueOnce(new Error('Permission denied')).mockResolvedValueOnce(stream),
    );
    render(<CameraCaptureModal isOpen onClose={vi.fn()} onCapture={vi.fn()} />);

    await user.click(await screen.findByRole('button', { name: 'Thử lại máy ảnh' }));

    await waitFor(() =>
      expect(screen.getByLabelText('Hình ảnh trực tiếp từ máy ảnh')).toHaveProperty(
        'srcObject',
        stream,
      ),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.loadedData(screen.getByLabelText('Hình ảnh trực tiếp từ máy ảnh'));
    expect(screen.getByRole('button', { name: 'Chụp ảnh lá' })).toBeEnabled();
  });

  it('stops the active camera when the dialog closes', async () => {
    const { stream, stop } = createFakeStream();
    mockCamera(vi.fn().mockResolvedValue(stream));
    const props = { onClose: vi.fn(), onCapture: vi.fn() };
    const { rerender } = render(<CameraCaptureModal isOpen {...props} />);
    expect(screen.getByRole('button', { name: 'Chụp ảnh lá' })).toBeDisabled();
    await waitFor(() => expect(document.querySelector('video')?.srcObject).toBeTruthy());
    fireEvent.loadedData(screen.getByLabelText('Hình ảnh trực tiếp từ máy ảnh'));
    expect(screen.getByRole('button', { name: 'Chụp ảnh lá' })).toBeEnabled();
    rerender(<CameraCaptureModal isOpen={false} {...props} />);
    expect(stop).toHaveBeenCalledOnce();
  });

  it('stops a stream whose permission resolves after unmounting', async () => {
    const { stream, stop } = createFakeStream();
    let resolveCamera!: (value: MediaStream) => void;
    mockCamera(
      vi.fn(
        () =>
          new Promise<MediaStream>((resolve) => {
            resolveCamera = resolve;
          }),
      ),
    );
    const { unmount } = render(<CameraCaptureModal isOpen onClose={vi.fn()} onCapture={vi.fn()} />);
    unmount();
    await act(async () => resolveCamera(stream));
    expect(stop).toHaveBeenCalledOnce();
  });

  it('explains permission failure and keeps capture disabled', async () => {
    mockCamera(vi.fn().mockRejectedValue(new Error('Permission denied')));
    render(<CameraCaptureModal isOpen onClose={vi.fn()} onCapture={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể mở máy ảnh');
    expect(screen.getByRole('button', { name: 'Chụp ảnh lá' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Thử lại máy ảnh' })).toBeEnabled();
  });

  it('captures, previews, retakes, switches facing mode, and submits captured image', async () => {
    const user = userEvent.setup();
    const first = createFakeStream();
    const second = createFakeStream();
    const getUserMedia = vi
      .fn()
      .mockResolvedValueOnce(first.stream)
      .mockResolvedValueOnce(second.stream)
      .mockResolvedValueOnce(createFakeStream().stream);

    mockCamera(getUserMedia);

    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = originalCreateElement(tagName);
      if (tagName === 'canvas') {
        const canvas = el as HTMLCanvasElement;
        canvas.getContext = vi.fn(() => ({
          drawImage: vi.fn(),
        })) as unknown as HTMLCanvasElement['getContext'];
        canvas.toDataURL = vi.fn(() => 'data:image/jpeg;base64,captured-leaf');
      }
      return el;
    });

    const onCapture = vi.fn();
    const onClose = vi.fn();

    render(<CameraCaptureModal isOpen={true} onClose={onClose} onCapture={onCapture} />);

    expect(screen.getByText('Đang mở máy ảnh...')).toBeInTheDocument();
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(1));

    // Toggle camera facing mode environment -> user
    await user.click(screen.getByRole('button', { name: 'Đổi camera trước/sau' }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    expect(first.stop).toHaveBeenCalled();

    const video = screen.getByLabelText('Hình ảnh trực tiếp từ máy ảnh') as HTMLVideoElement;
    Object.defineProperty(video, 'videoWidth', { configurable: true, value: 640 });
    Object.defineProperty(video, 'videoHeight', { configurable: true, value: 480 });
    fireEvent.loadedData(video);

    const captureBtn = screen.getByRole('button', { name: /Chụp ảnh lá/ });
    expect(captureBtn).not.toBeDisabled();
    await user.click(captureBtn);

    expect(screen.getByAltText('Ảnh lá đã chụp')).toHaveAttribute(
      'src',
      'data:image/jpeg;base64,captured-leaf',
    );

    // Retake resets to live video
    await user.click(screen.getByRole('button', { name: 'Chụp lại' }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(3));

    const video2 = screen.getByLabelText('Hình ảnh trực tiếp từ máy ảnh') as HTMLVideoElement;
    Object.defineProperty(video2, 'videoWidth', { configurable: true, value: 640 });
    Object.defineProperty(video2, 'videoHeight', { configurable: true, value: 480 });
    fireEvent.loadedData(video2);
    await user.click(screen.getByRole('button', { name: /Chụp ảnh lá/ }));

    // Confirm captured photo
    await user.click(screen.getByRole('button', { name: 'Sử dụng ảnh này' }));
    expect(onCapture).toHaveBeenCalledWith('data:image/jpeg;base64,captured-leaf');
    expect(onClose).toHaveBeenCalled();
  });

  it('stops a late-resolving stream after the dialog closes via isOpen=false', async () => {
    let resolveLate!: (stream: MediaStream) => void;
    const lateStream = createFakeStream();
    mockCamera(
      vi.fn().mockImplementationOnce(
        () =>
          new Promise<MediaStream>((resolve) => {
            resolveLate = resolve;
          }),
      ),
    );

    const onClose = vi.fn();
    const { rerender } = render(
      <CameraCaptureModal isOpen={true} onClose={onClose} onCapture={vi.fn()} />,
    );

    rerender(<CameraCaptureModal isOpen={false} onClose={onClose} onCapture={vi.fn()} />);
    await act(async () => resolveLate(lateStream.stream));
    expect(lateStream.stop).toHaveBeenCalledOnce();
  });
});
