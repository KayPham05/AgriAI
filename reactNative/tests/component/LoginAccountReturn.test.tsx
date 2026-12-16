import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { fetch } from 'expo/fetch';
import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';
import LoginRoute from '@/app/login';
import { chooseGoogleAccount } from '@/features/auth/googleSignIn';
import { StartupSessionProvider } from '@/features/auth/StartupSession';
import { sessionToken } from '@/lib/storage/sessionToken';
import { fillCaptcha } from './captchaInput';

const mockRouter={canGoBack:()=>false,replace:jest.fn()};
let mockParams:Record<string,unknown>={};
jest.mock('expo-router',()=>({useRouter:()=>mockRouter,useLocalSearchParams:()=>mockParams}));
jest.mock('expo/fetch',()=>({fetch:jest.fn()}));
jest.mock('@/features/auth/googleSignIn', () => ({
  googleSignInAvailable: true,
  chooseGoogleAccount: jest.fn(),
}));
jest.mock('expo-secure-store',()=>({getItemAsync:jest.fn(),setItemAsync:jest.fn(),deleteItemAsync:jest.fn()}));
beforeEach(()=>{jest.useFakeTimers();jest.clearAllMocks();process.env.EXPO_PUBLIC_API_URL='https://api.example.test';jest.mocked(getItemAsync).mockResolvedValue(null);jest.mocked(setItemAsync).mockResolvedValue(undefined);});
afterEach(async()=>{jest.useRealTimers();await sessionToken.clearToken();delete process.env.EXPO_PUBLIC_API_URL;});

it('opens registration when selected from the Guest account screen',async()=>{
 mockParams={mode:'register',returnTo:'account'};
 await render(<StartupSessionProvider><LoginRoute/></StartupSessionProvider>);
 expect(await screen.findByLabelText('Họ và tên')).toBeVisible();
});

it.each([
 ['account','/account'],['https://evil.example','/(tabs)/home'],['/admin','/(tabs)/home'],[['account'],'/(tabs)/home'],[undefined,'/(tabs)/home'],
 ['/(tabs)/account','/(tabs)/account'],['/(tabs)/history','/(tabs)/history'],['/diagnosis/result','/diagnosis/result'],
])('whitelists the post-login destination for %p',async(returnTo,destination)=>{
 mockParams={returnTo};
 jest.mocked(fetch).mockResolvedValueOnce({status:200,json:async()=>({token:'fixture-session',user:{id:'user-a',fullName:'Mai Anh',role:'User'}})} as Awaited<ReturnType<typeof fetch>>);
 await render(<StartupSessionProvider><LoginRoute/></StartupSessionProvider>);
 await fireEvent.changeText(await screen.findByLabelText('Email'),'mai@example.test');
 await fireEvent.changeText(screen.getByLabelText('Mật khẩu'),'fixture-password');
 await fillCaptcha();
 await fireEvent.press(screen.getByRole('checkbox', { name: 'Lưu đăng nhập' }));
 await fireEvent.press(screen.getByRole('button',{name:'Đăng nhập'}));
 expect(screen.getByRole('header', { name: 'Chào Mai Anh' })).toBeVisible();
 expect(screen.getByRole('header', { name: 'Đăng nhập thành công' })).toBeVisible();
 await act(() => { jest.advanceTimersByTime(3999); });
 expect(mockRouter.replace).not.toHaveBeenCalled();
 await act(() => { jest.advanceTimersByTime(1); });
 expect(mockRouter.replace).toHaveBeenLastCalledWith(destination);
});

it('uses the Google credential only for exchange and remembers the app session', async () => {
  mockParams = { returnTo: 'account' };
  jest.mocked(chooseGoogleAccount).mockResolvedValueOnce('google-id');
  jest.mocked(fetch).mockResolvedValueOnce({
    status: 200,
    json: async () => ({ token: 'app-session', user: { id: 'user-a', fullName: 'Mai Anh', role: 'User' } }),
  } as Awaited<ReturnType<typeof fetch>>);
  await render(<StartupSessionProvider><LoginRoute /></StartupSessionProvider>);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Lưu đăng nhập' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập bằng Google' }));
  expect(fetch).toHaveBeenCalledWith('https://api.example.test/api/auth/google',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ credential: 'google-id' }) }));
  expect(setItemAsync).toHaveBeenCalledTimes(1);
  expect(jest.mocked(setItemAsync).mock.calls[0][1]).toBe('app-session');
  await act(() => { jest.advanceTimersByTime(4000); });
  expect(mockRouter.replace).toHaveBeenCalledWith('/account');
});

it('shows the confirmation only after the OTP is verified', async () => {
  mockParams = { returnTo: '/notifications' };
  const request = jest.mocked(fetch);
  request.mockResolvedValueOnce({ status: 202, json: async () => ({ challengeId: 'login-challenge' }) } as Awaited<ReturnType<typeof fetch>>);
  request.mockResolvedValueOnce({
    status: 200,
    json: async () => ({ token: 'fixture-session', user: { id: 'user-a', fullName: 'Mai Anh', role: 'User' } }),
  } as Awaited<ReturnType<typeof fetch>>);
  await render(<StartupSessionProvider><LoginRoute /></StartupSessionProvider>);
  await fireEvent.changeText(screen.getByLabelText('Email'), 'mai@example.test');
  await fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'fixture-password');
  await fillCaptcha();
  await fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập' }));

  expect(screen.queryByRole('header', { name: 'Đăng nhập thành công' })).toBeNull();
  expect(mockRouter.replace).not.toHaveBeenCalled();
  expect(setItemAsync).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Mã xác minh 8 số'), '12345678');
  await fireEvent.press(screen.getByRole('button', { name: 'Xác minh mã' }));
  expect(screen.getByRole('header', { name: 'Đăng nhập thành công' })).toBeVisible();
  await act(() => { jest.advanceTimersByTime(4000); });
  expect(mockRouter.replace).toHaveBeenCalledWith('/notifications');
  expect(setItemAsync).not.toHaveBeenCalled();
  expect(deleteItemAsync).toHaveBeenCalledTimes(1);
  expect(await sessionToken.readToken()).toBe('fixture-session');
  await sessionToken.clearToken();
  expect(await sessionToken.readToken()).toBeNull();
});
