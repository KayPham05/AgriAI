import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Button, Text } from 'react-native';
import { PredictionDeletionProvider, usePredictionDeletion } from '@/features/history/PredictionDeletion';
import type { MutationResult } from '@/features/history/predictionDetailApi';

function Harness({ request }: { request: (signal: AbortSignal) => Promise<MutationResult> }) {
  const deletion = usePredictionDeletion()!;
  const entry = deletion.entries.find(item => item.id === 'leaf');
  return <>
    <Text>{entry?.phase ?? 'visible'}</Text>
    <Button title="Confirm" onPress={() => deletion.schedule('leaf', request)} />
    <Button title="Undo" onPress={() => deletion.undo('leaf')} />
    <Text>{deletion.failure}</Text>
  </>;
}

async function start(request: (signal: AbortSignal) => Promise<MutationResult>) {
  const view = await render(<PredictionDeletionProvider><Harness request={request} /></PredictionDeletionProvider>);
  await fireEvent.press(screen.getByText('Confirm'));
  expect(screen.getByText('pending')).toBeVisible();
  return view;
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('restores without sending a delete even at the end of the grace period', async () => {
  const request = jest.fn();
  await start(request);
  await act(() => { jest.advanceTimersByTime(5999); });
  await fireEvent.press(screen.getByText('Undo'));
  await act(() => { jest.advanceTimersByTime(6000); });
  expect(request).not.toHaveBeenCalled();
  expect(screen.getByText('visible')).toBeVisible();
});

it('sends exactly once after the deadline for repeated confirms', async () => {
  const request = jest.fn().mockResolvedValue({ kind: 'ok' });
  await start(request);
  await fireEvent.press(screen.getByText('Confirm'));
  expect(request).not.toHaveBeenCalled();
  await act(() => { jest.advanceTimersByTime(6000); });
  expect(request).toHaveBeenCalledTimes(1);
  expect(screen.getByText('deleted')).toBeVisible();
});

it('restores visibility and explains a failed delete', async () => {
  await start(jest.fn().mockRejectedValue(new Error('offline')));
  await act(() => { jest.advanceTimersByTime(6000); });
  expect(screen.getByText('visible')).toBeVisible();
  expect(screen.getByText(/Chưa thể xóa kết quả/)).toBeVisible();
});

it('flushes a pending delete immediately when its signed-in owner unmounts', async () => {
  const request = jest.fn().mockResolvedValue({ kind: 'ok' });
  const view = await start(request);
  await view.unmount();
  expect(request).toHaveBeenCalledTimes(1);
  await act(() => { jest.advanceTimersByTime(6000); });
  expect(request).toHaveBeenCalledTimes(1);
});
