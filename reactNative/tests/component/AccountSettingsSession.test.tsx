import {render,screen,userEvent} from '@testing-library/react-native';
import {Text} from 'react-native';
import {fetch} from 'expo/fetch';
import {getItemAsync,deleteItemAsync} from 'expo-secure-store';
import {launchImageLibraryAsync} from 'expo-image-picker';
import {File} from 'expo-file-system';
import {AccountSettingsFeature} from '@/features/account/AccountSettingsFeature';
import {StartupSessionProvider,useStartupSession} from '@/features/auth/StartupSession';
let mockHasHistory=false;
const mockRouter={replace:jest.fn(),push:jest.fn(),back:jest.fn(),canGoBack:()=>mockHasHistory};
let mockSection='password';
jest.mock('expo-router',()=>({useRouter:()=>mockRouter,useLocalSearchParams:()=>({section:mockSection}),
 useFocusEffect:(callback:()=>void)=>jest.requireActual('react').useEffect(callback,[callback]),
}));
jest.mock('expo/fetch',()=>({fetch:jest.fn()}));
jest.mock('expo-secure-store',()=>({getItemAsync:jest.fn(),deleteItemAsync:jest.fn(),setItemAsync:jest.fn()}));
jest.mock('expo-image-picker',()=>({launchImageLibraryAsync:jest.fn()}));
jest.mock('expo-file-system',()=>({File:jest.fn().mockImplementation(()=>new Blob(['png'],{type:'image/png'}))}));
beforeEach(()=>{mockSection='password';mockHasHistory=false;jest.mocked(fetch).mockReset();});
it('S23-T1 clears SecureStore and removes the protected form before handing off Login',async()=>{
 process.env.EXPO_PUBLIC_API_URL='https://api.example.test';
 jest.mocked(getItemAsync).mockResolvedValue('server-session');jest.mocked(deleteItemAsync).mockResolvedValue(undefined);
 const reply=(status:number,body?:unknown)=>({status,json:async()=>body}) as Awaited<ReturnType<typeof fetch>>;
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,{id:'user-a',fullName:'Mai Anh',role:'User',isActive:true}))
  .mockResolvedValueOnce(reply(200,{challengeId:'password-change'})).mockResolvedValueOnce(reply(204));
 try {
  await render(<StartupSessionProvider><AccountSettingsFeature/></StartupSessionProvider>);
  await screen.findByLabelText('Mật khẩu hiện tại');const user=userEvent.setup();
  await user.type(screen.getByLabelText('Mật khẩu hiện tại'),'Old!123');await user.type(screen.getByLabelText('Mật khẩu mới'),'New!456');
  await user.type(screen.getByLabelText('Nhập lại mật khẩu mới'),'New!456');await user.press(screen.getByRole('button',{name:'Gửi mã xác minh'}));
  await user.type(screen.getByLabelText('Mã xác minh 8 số'),'12345678');await user.press(screen.getByRole('button',{name:'Đổi mật khẩu'}));
  expect(deleteItemAsync).toHaveBeenCalledTimes(1);expect(mockRouter.replace).toHaveBeenLastCalledWith('/login');
  expect(screen.queryByLabelText('Mật khẩu hiện tại')).toBeNull();
  expect(jest.mocked(fetch).mock.calls.map(([url])=>url)).toEqual(['https://api.example.test/api/auth/me','https://api.example.test/api/users/change-password/code','https://api.example.test/api/users/change-password']);
 } finally {delete process.env.EXPO_PUBLIC_API_URL;}
});

it('native avatar picker supports cancellation and a single authenticated upload',async()=>{
 process.env.EXPO_PUBLIC_API_URL='https://api.example.test';mockSection='edit';
 jest.mocked(getItemAsync).mockResolvedValue('server-session');
 const profile={id:'user-a',fullName:'Mai Anh',email:'mai@example.test',role:'User',isActive:true,avatarUrl:null};
 const reply=(status:number,body?:unknown)=>({status,json:async()=>body}) as Awaited<ReturnType<typeof fetch>>;
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,profile)).mockResolvedValueOnce(reply(200,profile))
  .mockResolvedValueOnce(reply(200,{...profile,avatarUrl:'/api/users/avatar/a.png'})).mockResolvedValueOnce(reply(200,profile));
 jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce({canceled:true,assets:null})
  .mockResolvedValueOnce({canceled:false,assets:[{uri:'file://qa.png',mimeType:'image/png',fileName:'qa.png',width:1,height:1}]});
 try {
  await render(<StartupSessionProvider><AccountSettingsFeature/></StartupSessionProvider>);await screen.findByDisplayValue('Mai Anh');
  const user=userEvent.setup();await user.press(screen.getByRole('button',{name:'Đổi ảnh'}));expect(fetch).toHaveBeenCalledTimes(2);
  await user.press(screen.getByRole('button',{name:'Đổi ảnh'}));
  expect(launchImageLibraryAsync).toHaveBeenCalledTimes(2);expect(File).toHaveBeenCalledTimes(1);
  expect(await screen.findByText('Đã tải ảnh lên.')).toBeVisible();
  expect(launchImageLibraryAsync).toHaveBeenLastCalledWith({mediaTypes:['images'],allowsMultipleSelection:false,allowsEditing:false,quality:1,exif:false});
  expect(jest.mocked(fetch).mock.calls[2][0]).toBe('https://api.example.test/api/users/avatar');
  expect(jest.mocked(fetch).mock.calls[2][1]?.headers).toEqual(expect.objectContaining({Authorization:'Bearer server-session'}));
 } finally {delete process.env.EXPO_PUBLIC_API_URL;}
});
it('security routes to the real password/2FA handoff and Back falls back to Account',async()=>{
 process.env.EXPO_PUBLIC_API_URL='https://api.example.test';mockSection='security';
 jest.mocked(getItemAsync).mockResolvedValue('session');
 const reply=(status:number,body?:unknown)=>({status,json:async()=>body}) as Awaited<ReturnType<typeof fetch>>;
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,{id:'user-a',fullName:'Mai Anh',role:'User',isActive:true})).mockResolvedValueOnce(reply(200,{enabled:false}));
 try {
  await render(<StartupSessionProvider><AccountSettingsFeature/></StartupSessionProvider>);await screen.findByText('Đang tắt');const user=userEvent.setup();
  await user.press(screen.getByRole('button',{name:'Bật 2FA'}));expect(mockRouter.push).toHaveBeenLastCalledWith({pathname:'/account-settings',params:{section:'two-factor'}});
  await user.press(screen.getByRole('button',{name:'Đổi mật khẩu'}));expect(mockRouter.push).toHaveBeenLastCalledWith({pathname:'/account-settings',params:{section:'password'}});
  await user.press(screen.getByRole('button',{name:'Quay lại'}));expect(mockRouter.replace).toHaveBeenLastCalledWith('/account');
 } finally {delete process.env.EXPO_PUBLIC_API_URL;}
});
it('an expired edit session clears local credentials and removes private fields',async()=>{
 process.env.EXPO_PUBLIC_API_URL='https://api.example.test';mockSection='edit';
 jest.mocked(getItemAsync).mockResolvedValue('session');jest.mocked(deleteItemAsync).mockResolvedValue(undefined);
 const reply=(status:number,body?:unknown)=>({status,json:async()=>body}) as Awaited<ReturnType<typeof fetch>>;
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,{id:'user-a',fullName:'Mai Anh',role:'User',isActive:true})).mockResolvedValueOnce(reply(401));
 try {
  await render(<StartupSessionProvider><AccountSettingsFeature/></StartupSessionProvider>);
  expect(deleteItemAsync).toHaveBeenCalledTimes(1);expect(mockRouter.replace).toHaveBeenLastCalledWith('/account');expect(screen.queryByLabelText('Họ và tên')).toBeNull();
 } finally {delete process.env.EXPO_PUBLIC_API_URL;}
});

function CurrentName(){const {session}=useStartupSession();return <Text>{session.status==='user'?session.fullName:'Guest'}</Text>;}
it('legacy delete section opens the capability check and stays unavailable on an older backend',async()=>{
 process.env.EXPO_PUBLIC_API_URL='https://api.example.test';mockSection='delete';
 jest.mocked(getItemAsync).mockImplementation(async key=>key==='agrivision.session.access-token'?'session':null);
 const reply=(status:number,body?:unknown)=>({status,json:async()=>body}) as Awaited<ReturnType<typeof fetch>>;
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,{id:'user-a',fullName:'Mai Anh',role:'User',isActive:true})).mockResolvedValueOnce(reply(404));
 try{
  await render(<StartupSessionProvider><AccountSettingsFeature/></StartupSessionProvider>);
  expect(await screen.findByText('Máy chủ chưa bật chức năng xóa tài khoản.')).toBeVisible();
  expect(screen.queryByRole('checkbox')).toBeNull();
  await userEvent.setup().press(screen.getByRole('button',{name:'Quay lại'}));
  expect(mockRouter.replace).toHaveBeenLastCalledWith('/account');
 }finally{delete process.env.EXPO_PUBLIC_API_URL;}
});
it('name save synchronizes the shared session display name and preserves native Back history',async()=>{
 process.env.EXPO_PUBLIC_API_URL='https://api.example.test';mockSection='edit';mockHasHistory=true;
 jest.mocked(getItemAsync).mockResolvedValue('session');
 const profile={id:'user-a',fullName:'Mai Anh',email:'mai@example.test',role:'User',isActive:true,avatarUrl:null};
 const reply=(status:number,body?:unknown)=>({status,json:async()=>body}) as Awaited<ReturnType<typeof fetch>>;
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,profile)).mockResolvedValueOnce(reply(200,profile)).mockResolvedValueOnce(reply(200,{...profile,fullName:'Đồng bộ'}));
 try {
  await render(<StartupSessionProvider><AccountSettingsFeature/><CurrentName/></StartupSessionProvider>);await screen.findByDisplayValue('Mai Anh');const user=userEvent.setup();
  await user.clear(screen.getByLabelText('Họ và tên'));await user.type(screen.getByLabelText('Họ và tên'),'Đồng bộ');await user.press(screen.getByRole('button',{name:'Lưu tên'}));
  expect(await screen.findByText('Đồng bộ')).toBeVisible();await user.press(screen.getByRole('button',{name:'Quay lại'}));expect(mockRouter.back).toHaveBeenCalledTimes(1);
 } finally {delete process.env.EXPO_PUBLIC_API_URL;}
});
it('missing native image metadata falls back to the File MIME and a safe filename',async()=>{
 process.env.EXPO_PUBLIC_API_URL='https://api.example.test';mockSection='edit';
 jest.mocked(getItemAsync).mockResolvedValue('session');
 const profile={id:'user-a',fullName:'Mai Anh',email:'mai@example.test',role:'User',isActive:true,avatarUrl:null};
 const reply=(status:number,body?:unknown)=>({status,json:async()=>body}) as Awaited<ReturnType<typeof fetch>>;
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,profile)).mockResolvedValueOnce(reply(200,profile))
  .mockResolvedValueOnce(reply(200,{...profile,avatarUrl:'/api/users/avatar/a.png'})).mockResolvedValueOnce(reply(200,profile));
 jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce({canceled:false,assets:[{uri:'file://qa.png',width:1,height:1}]});
 try {
  await render(<StartupSessionProvider><AccountSettingsFeature/></StartupSessionProvider>);await screen.findByDisplayValue('Mai Anh');await userEvent.setup().press(screen.getByRole('button',{name:'Đổi ảnh'}));
  expect(await screen.findByText('Đã tải ảnh lên.')).toBeVisible();const body=jest.mocked(fetch).mock.calls[2][1]?.body as FormData;
  expect(body.get('file')).toEqual(expect.objectContaining({type:'image/png',name:'avatar.png'}));
 } finally {delete process.env.EXPO_PUBLIC_API_URL;}
});
it('an unknown settings section safely falls back to Security',async()=>{
 process.env.EXPO_PUBLIC_API_URL='https://api.example.test';mockSection='https://untrusted.example/admin';
 jest.mocked(getItemAsync).mockResolvedValue('session');
 const reply=(status:number,body?:unknown)=>({status,json:async()=>body}) as Awaited<ReturnType<typeof fetch>>;
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,{id:'user-a',fullName:'Mai Anh',role:'User',isActive:true})).mockResolvedValueOnce(reply(200,{enabled:false}));
 try {
  await render(<StartupSessionProvider><AccountSettingsFeature/></StartupSessionProvider>);expect(await screen.findByText('Đang tắt')).toBeVisible();expect(screen.getByRole('header')).toHaveTextContent('Bảo mật tài khoản');
 } finally {delete process.env.EXPO_PUBLIC_API_URL;}
});
