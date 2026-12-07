import { act, render, screen, userEvent } from '@testing-library/react-native';
import { fetch } from 'expo/fetch';
import { deleteItemAsync, getItemAsync } from 'expo-secure-store';
import AccountRoute from '@/app/account';
import TabAccountRoute from '@/app/(tabs)/account';
import { ActionButton } from '@/components/ui/ActionButton';
import { StartupSessionProvider, useStartupSession } from '@/features/auth/StartupSession';

const mockRouter={push:jest.fn(),replace:jest.fn()};
jest.mock('expo-router',()=>({
 useRouter:()=>mockRouter,
 useFocusEffect:(callback:()=>void)=>jest.requireActual('react').useEffect(callback,[callback]),
}));
jest.mock('expo/fetch',()=>({fetch:jest.fn()}));
jest.mock('@/features/account/loadAccountOverview', () => ({
 loadAccountOverview: async () => ({ scans: null, saved: null, profiles: null, unread: null }),
}));
jest.mock('expo-secure-store',()=>({getItemAsync:jest.fn(),deleteItemAsync:jest.fn(),setItemAsync:jest.fn()}));
const account={id:'user-a',fullName:'Mai Anh',email:'mai@example.test',role:'User',isActive:true,createdAt:'2026-01-01T00:00:00Z',updatedAt:null,emailVerifiedAt:null,avatarUrl:null};
const reply=(status:number,body?:unknown)=>({status,json:async()=>body}) as Awaited<ReturnType<typeof fetch>>;

beforeEach(()=>{
 jest.mocked(fetch).mockReset();
 process.env.EXPO_PUBLIC_API_URL='https://api.example.test';
 jest.mocked(deleteItemAsync).mockResolvedValue(undefined);
});
afterEach(()=>{delete process.env.EXPO_PUBLIC_API_URL;});

it('S20-T1: Guest has Login/Register and never requests profile or private avatar',async()=>{
 jest.mocked(getItemAsync).mockResolvedValue(null);
 await render(<StartupSessionProvider><AccountRoute/></StartupSessionProvider>);
 expect(await screen.findByText('Bạn đang dùng với tư cách khách')).toBeVisible();
 expect(fetch).not.toHaveBeenCalled();
 const user=userEvent.setup();
 await user.press(screen.getByRole('button',{name:'Đăng nhập'}));
 expect(mockRouter.push).toHaveBeenLastCalledWith({pathname:'/login',params:{returnTo:'account',mode:'login'}});
 await user.press(screen.getByRole('button',{name:'Đăng ký'}));
 expect(mockRouter.push).toHaveBeenLastCalledWith({pathname:'/login',params:{returnTo:'account',mode:'register'}});
 expect(screen.queryByRole('button',{name:'Đăng xuất'})).toBeNull();
});

it('shows the server profile and read-only email, with retry after a failed load',async()=>{
 jest.mocked(getItemAsync).mockResolvedValue('session-a');
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,account)).mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(reply(200,account));
 await render(<StartupSessionProvider><AccountRoute/></StartupSessionProvider>);
 expect(await screen.findByRole('alert')).toHaveTextContent(/kết nối/);
 expect(deleteItemAsync).not.toHaveBeenCalled();
 await userEvent.setup().press(screen.getByRole('button',{name:'Thử lại'}));
 expect(await screen.findByText('Mai Anh')).toBeVisible();
 expect(screen.getByText('mai@example.test')).toBeVisible();
 expect(screen.queryByLabelText('Sửa email')).toBeNull();
 expect(screen.getByText('MA')).toBeVisible();
 expect(screen.getByRole('button',{name:'Thông tin cá nhân'})).toBeEnabled();
 await userEvent.setup().press(screen.getByRole('button',{name:'Thông tin cá nhân'}));
 expect(mockRouter.push).toHaveBeenLastCalledWith({pathname:'/account-settings',params:{section:'edit'}});
 expect(screen.getByRole('button',{name:'Hồ sơ nông nghiệp'})).toBeEnabled();
 await userEvent.setup().press(screen.getByRole('button',{name:'Hồ sơ nông nghiệp'}));
 expect(mockRouter.push).toHaveBeenLastCalledWith('/profiles');
});

it('tab Account loads the authenticated profile without adding a second tab bar',async()=>{
 jest.mocked(getItemAsync).mockResolvedValue('session-a');
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,account)).mockResolvedValueOnce(reply(200,account));
 await render(<StartupSessionProvider><TabAccountRoute/></StartupSessionProvider>);
 expect(await screen.findByText('mai@example.test')).toBeVisible();
 expect(screen.queryAllByRole('tab')).toHaveLength(0);
 expect(screen.getByRole('button',{name:'Đăng xuất'})).toBeEnabled();
});

it('S20-T2: confirmed logout removes private content, secret and navigation history',async()=>{
 jest.mocked(getItemAsync).mockResolvedValue('session-a');
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,account)).mockResolvedValueOnce(reply(200,account)).mockResolvedValueOnce(reply(204));
 await render(<StartupSessionProvider><AccountRoute/></StartupSessionProvider>);
 expect(await screen.findByText('mai@example.test')).toBeVisible();
 await userEvent.setup().press(screen.getByRole('button',{name:'Đăng xuất'}));
 expect(await screen.findByText('Bạn đang dùng với tư cách khách')).toBeVisible();
 expect(deleteItemAsync).toHaveBeenCalledTimes(1);
 expect(screen.queryByText('mai@example.test')).toBeNull();
 expect(screen.queryByText('Mai Anh')).toBeNull();
 expect(mockRouter.replace).toHaveBeenLastCalledWith('/account');
});

it('offline logout clears locally but explicitly leaves server revocation unconfirmed',async()=>{
 jest.mocked(getItemAsync).mockResolvedValue('session-a');
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,account)).mockResolvedValueOnce(reply(200,account)).mockRejectedValueOnce(Error('offline'));
 await render(<StartupSessionProvider><AccountRoute/></StartupSessionProvider>);
 await screen.findByText('Mai Anh');
 await userEvent.setup().press(screen.getByRole('button',{name:'Đăng xuất'}));
 expect(await screen.findByRole('alert')).toHaveTextContent(/Chưa xác nhận thu hồi phiên/);
 expect(screen.queryByText('mai@example.test')).toBeNull();
});

it('S20-T3: an Admin response clears the mobile session without exposing admin content',async()=>{
 jest.mocked(getItemAsync).mockResolvedValue('session-a');
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,account)).mockResolvedValueOnce(reply(200,{...account,role:'Admin'}));
 await render(<StartupSessionProvider><AccountRoute/></StartupSessionProvider>);
 expect(await screen.findByText('Bạn đang dùng với tư cách khách')).toBeVisible();
 expect(screen.queryByText('mai@example.test')).toBeNull();
 expect(screen.queryByText(/Quản trị/)).toBeNull();
 expect(deleteItemAsync).toHaveBeenCalledTimes(1);
});

it('a storage failure does not falsely announce logout success',async()=>{
 jest.mocked(getItemAsync).mockResolvedValue('session-a');
 jest.mocked(deleteItemAsync).mockRejectedValueOnce(Error('locked'));
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,account)).mockResolvedValueOnce(reply(200,account)).mockResolvedValueOnce(reply(204));
 await render(<StartupSessionProvider><AccountRoute/></StartupSessionProvider>);
 await screen.findByText('Mai Anh');
 await userEvent.setup().press(screen.getByRole('button',{name:'Đăng xuất'}));
 expect(await screen.findByRole('alert')).toHaveTextContent(/xóa phiên/);
 expect(screen.queryByText('Bạn đang dùng với tư cách khách')).toBeNull();
 expect(mockRouter.replace).not.toHaveBeenCalled();
});

it('profile 401 clears the local session and offers login again without claiming a loaded account',async()=>{
 jest.mocked(getItemAsync).mockResolvedValue('session-a');
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,account)).mockResolvedValueOnce(reply(401));
 await render(<StartupSessionProvider><AccountRoute/></StartupSessionProvider>);
 expect(await screen.findByRole('alert')).toHaveTextContent(/hết hạn/);
 expect(deleteItemAsync).toHaveBeenCalledTimes(1);
 expect(screen.queryByText('mai@example.test')).toBeNull();
 expect(fetch).toHaveBeenCalledTimes(2);
});

it('locks repeat logout while revocation is pending and hides the private card',async()=>{
 jest.mocked(getItemAsync).mockResolvedValue('session-a');
 let finish!:(response:Awaited<ReturnType<typeof fetch>>)=>void;
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,account)).mockResolvedValueOnce(reply(200,account))
  .mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 await render(<StartupSessionProvider><AccountRoute/></StartupSessionProvider>);
 await screen.findByText('Mai Anh');
 const user=userEvent.setup();
 await user.press(screen.getByRole('button',{name:'Đăng xuất'}));
 expect(screen.getByRole('button',{name:'Đăng xuất'})).toBeDisabled();
 expect(screen.queryByText('mai@example.test')).toBeNull();
 await user.press(screen.getByRole('button',{name:'Đăng xuất'}));
 expect(fetch).toHaveBeenCalledTimes(3);
 await act(()=>finish(reply(204)));
 expect(await screen.findByText('Bạn đang dùng với tư cách khách')).toBeVisible();
});

function SwitchAccount(){
 const {startAuthenticatedSession}=useStartupSession();
 return <><AccountRoute/><ActionButton label="Chuyển tài khoản" onPress={()=>startAuthenticatedSession({userId:'user-b',fullName:'Bình An'})}/></>;
}

it('changing users discards late private responses and never dispatches the old avatar request',async()=>{
 jest.mocked(getItemAsync).mockResolvedValue('session-a');
 let finish!:(response:Awaited<ReturnType<typeof fetch>>)=>void;
 const next={...account,id:'user-b',fullName:'Bình An',email:'binh@example.test'};
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,account))
  .mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;})).mockResolvedValueOnce(reply(200,next));
 await render(<StartupSessionProvider><SwitchAccount/></StartupSessionProvider>);
 await screen.findByText('Đang tải tài khoản…');
 await userEvent.setup().press(screen.getByRole('button',{name:'Chuyển tài khoản'}));
 expect(await screen.findByText('binh@example.test')).toBeVisible();
 await act(()=>finish(reply(200,{...account,avatarUrl:'/api/users/avatar/old.png'})));
 expect(screen.queryByText('mai@example.test')).toBeNull();
 expect(fetch).toHaveBeenCalledTimes(3);
 expect(deleteItemAsync).not.toHaveBeenCalled();
});
