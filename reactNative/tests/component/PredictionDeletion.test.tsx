import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, Button, Text } from 'react-native';
import { signOutAccount } from '@/features/account/accountApi';
import { restoreSession } from '@/features/auth/restoreSession';
import { StartupSessionProvider, useStartupSession } from '@/features/auth/StartupSession';
import { sessionToken } from '@/lib/storage/sessionToken';
import { PredictionDeletionProvider, usePredictionDeletion } from '@/features/history/PredictionDeletion';
import type { MutationResult } from '@/features/history/predictionDetailApi';

jest.mock('@/features/account/accountApi', () => ({ signOutAccount: jest.fn() }));
jest.mock('@/features/auth/restoreSession', () => ({ restoreSession: jest.fn() }));
jest.mock('@/lib/storage/sessionToken', () => ({ sessionToken: { clearToken: jest.fn() } }));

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

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
});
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

it('cancels a queued delete if its owner scope unmounts without ending the session', async () => {
  const request = jest.fn();
  const view = await start(request);
  await view.unmount();
  await act(() => { jest.advanceTimersByTime(6000); });
  expect(request).not.toHaveBeenCalled();
});

function SignedInHarness({ request }: { request: (signal: AbortSignal) => Promise<MutationResult> }) {
  const { session, signOut, clearSession, isEndingSession, registerBeforeSessionEnd } = useStartupSession();
  if (session.status !== 'user') return <Text>{session.status}</Text>;
  return (
    <PredictionDeletionProvider isEndingSession={isEndingSession} registerBeforeSessionEnd={registerBeforeSessionEnd}>
      <Harness request={request} />
      <Button title="Sign out" onPress={() => signOut()} />
      <Button title="Clear session" onPress={() => clearSession(session.userId, 'expired')} />
    </PredictionDeletionProvider>
  );
}

it.each(['Sign out', 'Clear session'])('sends a queued delete before %s removes its credentials', async (action) => {
  const order: string[] = [];
  const request = jest.fn(async (): Promise<MutationResult> => {
    order.push('delete');
    return { kind: 'ok' };
  });
  jest.mocked(restoreSession).mockResolvedValue({ status: 'user', userId: 'owner', fullName: 'Test User' });
  jest.mocked(sessionToken.clearToken).mockImplementation(async () => { order.push('clear'); });
  jest.mocked(signOutAccount).mockImplementation(async () => {
    order.push('logout');
    await sessionToken.clearToken();
    return { kind: 'signed-out', serverConfirmed: true };
  });

  await render(<StartupSessionProvider><SignedInHarness request={request} /></StartupSessionProvider>);
  await fireEvent.press(screen.getByText('Confirm'));
  expect(request).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText(action));

  expect(screen.getByText('guest')).toBeVisible();
  expect(order).toEqual(action === 'Sign out' ? ['delete', 'logout', 'clear'] : ['delete', 'clear']);
  await act(() => { jest.advanceTimersByTime(6000); });
  expect(request).toHaveBeenCalledTimes(1);
});

it('warns about an unsuccessful delete after a revoked session is cleared', async () => {
  const request = jest.fn().mockResolvedValue({ kind: 'unauthorized' });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.mocked(restoreSession).mockResolvedValue({ status: 'user', userId: 'owner', fullName: 'Test User' });
  jest.mocked(sessionToken.clearToken).mockResolvedValue(undefined);

  try {
    await render(<StartupSessionProvider><SignedInHarness request={request} /></StartupSessionProvider>);
    await fireEvent.press(screen.getByText('Confirm'));
    await fireEvent.press(screen.getByText('Clear session'));

    expect(screen.getByText('guest')).toBeVisible();
    expect(sessionToken.clearToken).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith(
      'Chưa thể xóa kết quả',
      'Hãy kiểm tra lại lịch sử chẩn đoán nếu bạn đăng nhập lại.',
    );
  } finally {
    alert.mockRestore();
  }
});
