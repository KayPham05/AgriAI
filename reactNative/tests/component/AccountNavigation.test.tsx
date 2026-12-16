import { act,fireEvent,screen,userEvent,waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { fetch } from 'expo/fetch';
import { getItemAsync,deleteItemAsync,setItemAsync } from 'expo-secure-store';
import RootLayout from '@/app/_layout';
import AccountRoute from '@/app/account';
import HomeRoute from '@/app/home';
import StartupRoute from '@/app/index';
import LoginRoute from '@/app/login';
import AccountSettingsRoute from '@/app/account-settings';
import AccountDeletionRoute from '@/app/account-deletion';
import CatalogLayout from '@/app/catalog/_layout';
import PlantDetailRoute from '@/app/catalog/plants/[id]';
import TabsLayout from '@/app/(tabs)/_layout';
import TabAccountRoute from '@/app/(tabs)/account';
import { Animated,Text } from 'react-native';
import { ActionButton } from '@/components/ui/ActionButton';
import { useStartupSession } from '@/features/auth/StartupSession';
import { useDiagnosisDraft } from '@/features/diagnosis/diagnosisDraft';
import { fillCaptcha } from './captchaInput';

jest.mock('expo/fetch',()=>({fetch:jest.fn()}));
jest.mock('@/features/account/loadAccountOverview', () => ({
 loadAccountOverview: async () => ({ scans: null, saved: null, profiles: null, unread: null }),
}));
jest.mock('expo-secure-store',()=>({getItemAsync:jest.fn(),deleteItemAsync:jest.fn(),setItemAsync:jest.fn()}));
jest.mock('expo-image-picker',()=>({launchImageLibraryAsync:jest.fn()}));
jest.mock('expo-file-system',()=>({File:jest.fn()}));

beforeEach(() => {
 jest.mocked(fetch).mockReset();
 jest.mocked(getItemAsync).mockReset();
 jest.mocked(setItemAsync).mockReset();
 jest.mocked(deleteItemAsync).mockReset();
 // The native animation driver is unavailable in Jest. Settle transitions
 // using RN's own mock while retaining the real routes and visibility checks.
 jest.spyOn(Animated,'timing').mockImplementation(jest.requireActual('react-native/Libraries/Animated/AnimatedMock').default.timing);
});

afterEach(() => jest.restoreAllMocks());

// Account tests use the actual account/tab layouts. Unrelated destinations are
// registered without mounting their network features in this component fixture.
const UnrelatedRoute=()=>null;
function HomeTabStub(){
 const {session}=useStartupSession();
 return session.status==='user'?<Text>Chào {session.fullName}</Text>:null;
}
const routes={_layout:RootLayout,index:StartupRoute,home:HomeRoute,account:AccountRoute,login:LoginRoute,
 'account-settings':AccountSettingsRoute,'account-deletion':AccountDeletionRoute,
 '(tabs)/_layout':TabsLayout,'(tabs)/account':TabAccountRoute,'(tabs)/home':HomeTabStub,
 '(tabs)/catalog':UnrelatedRoute,'(tabs)/diagnosis':UnrelatedRoute,'(tabs)/history':UnrelatedRoute,
 'diagnosis/preview':UnrelatedRoute,'diagnosis/analyzing':UnrelatedRoute,'diagnosis/result':UnrelatedRoute,
 'prediction/[id]':UnrelatedRoute,'profiles/index':UnrelatedRoute,'profiles/editor':UnrelatedRoute,
 'profiles/[id]':UnrelatedRoute,gallery:UnrelatedRoute};

function DraftProbe(){
 const {draft,setDraft}=useDiagnosisDraft();
 const {session,startAuthenticatedSession,clearSession}=useStartupSession();
 return <><Text>{draft?.uri??'No draft'}</Text><Text>{session.status}</Text>
  <ActionButton label="Select QA draft" onPress={()=>setDraft({uri:'file:///qa-leaf.jpg',fileName:'qa.jpg',mimeType:'image/jpeg'})}/>
  <ActionButton label="Adopt QA session" onPress={()=>startAuthenticatedSession({userId:'user-a',fullName:'QA'})}/>
  <ActionButton label="Expire QA session" onPress={()=>{if(session.status==='user')void clearSession(session.userId,'expired');}}/>
 </>;
}

it('keeps the startup welcome visible when the local guest check completes immediately', async () => {
  jest.mocked(getItemAsync).mockResolvedValue(null);
  await renderRouter(routes, { initialUrl: '/' });

  expect(screen.getByRole('header', { name: 'Welcome to AgriAI' })).toBeVisible();
  expect(await screen.findByRole('button', { name: 'Dùng thử quét AI' })).toBeVisible();
});

it('holds a direct catalog detail link behind login and returns to the requested record', async () => {
  jest.useFakeTimers();
  process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
  jest.mocked(getItemAsync).mockResolvedValue(null);
  const profile = { id: 'catalog-member', fullName: 'Mai Anh', role: 'User' };
  const plantId = '11111111-1111-4111-8111-111111111111';
  const tomatoPlant = {
    id: plantId,
    name: 'Ca_chua',
    vietnameseName: 'Cà chua',
    scientificName: 'Solanum lycopersicum',
    description: 'Cây cà chua',
    isActive: true,
    diseases: [],
  };
  jest.mocked(fetch)
    .mockResolvedValueOnce({
      status: 200, json: async () => ({ token: 'catalog-session', user: profile }),
    } as Awaited<ReturnType<typeof fetch>>)
    .mockResolvedValue({
      status: 200, json: async () => tomatoPlant,
    } as Awaited<ReturnType<typeof fetch>>);

  try {
    await renderRouter({
      ...routes, 'catalog/_layout': CatalogLayout, 'catalog/plants/[id]': PlantDetailRoute,
    }, { initialUrl: `/catalog/plants/${plantId}` });

    expect(await screen.findByText('Đăng nhập để tra cứu')).toBeVisible();
    expect(screen.queryByRole('header', { name: 'Cà chua' })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập' }));
    await fireEvent.changeText(await screen.findByLabelText('Email'), 'mai@example.test');
    await fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'fixture-password');
    await fillCaptcha();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Lưu đăng nhập' }));
    await fireEvent.press(screen.getAllByRole('button', { name: 'Đăng nhập' }).at(-1)!);
    await act(() => { jest.advanceTimersByTime(4000); });

    expect((await screen.findAllByRole('header', { name: 'Cà chua' })).at(-1)).toBeVisible();
  } finally {
    jest.useRealTimers();
    delete process.env.EXPO_PUBLIC_API_URL;
  }
});

it('the base tab Account exposes the verified member with exactly one tab bar',async()=>{
 process.env.EXPO_PUBLIC_API_URL='https://api.example.test';
 jest.mocked(getItemAsync).mockResolvedValue('session');
 jest.mocked(deleteItemAsync).mockResolvedValue(undefined);
 const profile={id:'user-a',fullName:'Mai Anh',email:'mai@example.test',role:'User',isActive:true,avatarUrl:null};
 jest.mocked(fetch).mockResolvedValue({status:200,json:async()=>profile} as Awaited<ReturnType<typeof fetch>>);
 try{
  await renderRouter(routes,{initialUrl:'/'});
  await screen.findByText('Chào Mai Anh');await act(()=>router.replace('/(tabs)/account'));
  await waitFor(() => expect(screen.getByText('mai@example.test')).toBeVisible());
  expect(screen.getAllByRole('tab')).toHaveLength(5);
 }finally{delete process.env.EXPO_PUBLIC_API_URL;}
});

it('session revocation clears the new diagnosis memory while Guest login preserves its return-to-save draft',async()=>{
 jest.mocked(getItemAsync).mockResolvedValue(null);
 jest.mocked(deleteItemAsync).mockResolvedValue(undefined);
 await renderRouter({...routes,gallery:DraftProbe},{initialUrl:'/gallery'});
 await screen.findByText('guest');const user=userEvent.setup();
 await user.press(screen.getByRole('button',{name:'Select QA draft'}));
 await user.press(screen.getByRole('button',{name:'Adopt QA session'}));
 await screen.findByText('user');expect(screen.getByText('file:///qa-leaf.jpg')).toBeVisible();
 await user.press(screen.getByRole('button',{name:'Expire QA session'}));
 await act(()=>router.replace('/gallery'));
 await screen.findByText('guest');expect(screen.queryByText('file:///qa-leaf.jpg')).toBeNull();
 expect(screen.getByText('No draft')).toBeVisible();
});

it.each([204, 503])('shows a personal farewell after local logout (server %s) and prevents returning to private screens',async(status)=>{
 process.env.EXPO_PUBLIC_API_URL='https://api.example.test';
 let stored:string|null='fixture-session';
 jest.mocked(getItemAsync).mockImplementation(async()=>stored);
 jest.mocked(deleteItemAsync).mockImplementation(async()=>{stored=null;});
 const profile={id:'user-a',fullName:'Mai Anh',email:'mai@example.test',role:'User',isActive:true,createdAt:'2026-01-01T00:00:00Z',updatedAt:null,emailVerifiedAt:null,avatarUrl:null};
 jest.mocked(fetch).mockResolvedValueOnce({status:200,json:async()=>profile} as Awaited<ReturnType<typeof fetch>>)
  .mockResolvedValueOnce({status:200,json:async()=>profile} as Awaited<ReturnType<typeof fetch>>)
  .mockResolvedValueOnce({status} as Awaited<ReturnType<typeof fetch>>);
 const consoleError=jest.spyOn(console,'error');
 try {
  await renderRouter(routes,{initialUrl:'/'});
  await screen.findByText('Chào Mai Anh');
  const user=userEvent.setup();
  await user.press(screen.getByRole('tab',{name:'Tài khoản'}));
  await waitFor(() => expect(screen.getByText('mai@example.test')).toBeVisible());
  jest.useFakeTimers();
  await fireEvent.press(screen.getByRole('button',{name:'Đăng xuất'}));
  expect(screen.getByRole('header',{name:'Tạm biệt Mai Anh'})).toBeVisible();
  expect(stored).toBeNull();
  if (status === 503) {
    expect(screen.getByRole('header', { name: 'Đã đăng xuất trên thiết bị. Chưa xác nhận thu hồi phiên trên máy chủ.' })).toBeVisible();
  }
  await act(() => { jest.advanceTimersByTime(3999); });
  expect(screen.getByRole('header',{name:'Tạm biệt Mai Anh'})).toBeVisible();
  await act(() => { jest.advanceTimersByTime(1); });
  expect(screen.queryByRole('header',{name:'Tạm biệt Mai Anh'})).toBeNull();
  expect(await screen.findByRole('button',{name:'Dùng thử quét AI'})).toBeVisible();
  expect(screen.getByRole('button',{name:'Đăng nhập'})).toBeVisible();
  expect(screen.queryByText('Bạn đang dùng với tư cách khách')).toBeNull();
  if(router.canGoBack())await act(()=>router.back());
  expect(screen.queryByText('Chào Mai Anh')).toBeNull();
  expect(screen.queryByText('mai@example.test')).toBeNull();
  expect(consoleError).not.toHaveBeenCalled();
 } finally {jest.useRealTimers();consoleError.mockRestore();delete process.env.EXPO_PUBLIC_API_URL;}
});

it('S23-T1 uses the protected router: changed password opens Login and Back cannot recover the old private form',async()=>{
 process.env.EXPO_PUBLIC_API_URL='https://api.example.test';
 let stored:string|null='fixture-session';
 jest.mocked(getItemAsync).mockImplementation(async()=>stored);
 jest.mocked(deleteItemAsync).mockImplementation(async()=>{stored=null;});
 const profile={id:'user-a',fullName:'Mai Anh',email:'mai@example.test',role:'User',isActive:true,createdAt:'2026-01-01T00:00:00Z',updatedAt:null,emailVerifiedAt:null,avatarUrl:null};
 const reply=(status:number,body?:unknown)=>({status,json:async()=>body}) as Awaited<ReturnType<typeof fetch>>;
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,profile)).mockResolvedValueOnce(reply(200,profile)).mockResolvedValueOnce(reply(200,{enabled:false}))
  .mockResolvedValueOnce(reply(200,{challengeId:'password-only'})).mockResolvedValueOnce(reply(204));
 const consoleError=jest.spyOn(console,'error');
 try {
  await renderRouter(routes,{initialUrl:'/'});
  await screen.findByText('Chào Mai Anh');const user=userEvent.setup();
  await user.press(screen.getByRole('tab',{name:'Tài khoản'}));await screen.findByText('mai@example.test');
  await user.press(screen.getByRole('button',{name:'Bảo mật'}));await screen.findByText('Đang tắt');
  await user.press(screen.getByRole('button',{name:'Đổi mật khẩu'}));
  await user.type(screen.getByLabelText('Mật khẩu hiện tại'),'Old!123');await user.type(screen.getByLabelText('Mật khẩu mới'),'New!456');
  await user.type(screen.getByLabelText('Nhập lại mật khẩu mới'),'New!456');await user.press(screen.getByRole('button',{name:'Gửi mã xác minh'}));
  await user.type(screen.getByLabelText('Mã xác minh 8 số'),'12345678');await user.press(screen.getAllByRole('button',{name:'Đổi mật khẩu'}).at(-1)!);
  expect((await screen.findAllByText('Mật khẩu đã đổi. Vui lòng đăng nhập lại.')).at(-1)).toBeVisible();
  expect(stored).toBeNull();expect(screen.queryByLabelText('Mật khẩu hiện tại')).toBeNull();
  if(router.canGoBack())await act(()=>router.back());
  expect(screen.queryByText('mai@example.test')).toBeNull();expect(screen.queryByText('Chào Mai Anh')).toBeNull();
  expect(consoleError).not.toHaveBeenCalled();
 } finally {consoleError.mockRestore();delete process.env.EXPO_PUBLIC_API_URL;}
});

it('S22 re-reads the actual 2FA status when returning to the cached Security screen',async()=>{
 process.env.EXPO_PUBLIC_API_URL='https://api.example.test';
 jest.mocked(getItemAsync).mockResolvedValue('fixture-session');
 const profile={id:'user-a',fullName:'Mai Anh',email:'mai@example.test',role:'User',isActive:true,avatarUrl:null};
 const reply=(status:number,body?:unknown)=>({status,json:async()=>body}) as Awaited<ReturnType<typeof fetch>>;
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,profile)).mockResolvedValueOnce(reply(200,profile))
  .mockResolvedValueOnce(reply(200,{enabled:false})).mockResolvedValueOnce(reply(200,{enabled:false}))
  .mockResolvedValueOnce(reply(200,{challengeId:'setup'})).mockResolvedValueOnce(reply(204))
  .mockResolvedValueOnce(reply(200,{enabled:true})).mockResolvedValueOnce(reply(200,{enabled:true}));
 try {
  await renderRouter(routes,{initialUrl:'/'});
  await screen.findByText('Chào Mai Anh');const user=userEvent.setup();await user.press(screen.getByRole('tab',{name:'Tài khoản'}));await screen.findByText('mai@example.test');
  await user.press(screen.getByRole('button',{name:'Bảo mật'}));await screen.findByText('Đang tắt');await user.press(screen.getByRole('button',{name:'Bật 2FA'}));
  await screen.findAllByText('Đang tắt');await user.press(screen.getByRole('button',{name:'Gửi mã xác minh'}));
  await user.type(screen.getByLabelText('Mã xác minh 8 số'),'12345678');await user.press(screen.getByRole('button',{name:'Xác nhận bật 2FA'}));
  await screen.findByText('Đã xác nhận bật 2FA.');await user.press(screen.getAllByRole('button',{name:'Quay lại'}).at(-1)!);
  expect(await screen.findByText('Đang bật')).toBeVisible();expect(screen.getByRole('button',{name:'Tắt 2FA'})).toBeEnabled();
 } finally {delete process.env.EXPO_PUBLIC_API_URL;}
});

it('S25 confirmed deletion clears SecureStore and protected history through the real router',async()=>{
 process.env.EXPO_PUBLIC_API_URL='https://api.example.test';
 const values=new Map([['agrivision.session.access-token','fixture-session']]);
 jest.mocked(getItemAsync).mockImplementation(async key=>values.get(key)??null);
 jest.mocked(setItemAsync).mockImplementation(async(key,value)=>{values.set(key,value);});
 jest.mocked(deleteItemAsync).mockImplementation(async key=>{values.delete(key);});
 const id='00000000-0000-0000-0000-000000000001';
 const profile={id,fullName:'Mai Anh',email:'mai@example.test',role:'User',isActive:true,avatarUrl:null};
 const reply=(status:number,body?:unknown)=>({status,json:async()=>body}) as Awaited<ReturnType<typeof fetch>>;
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,profile))
  .mockResolvedValueOnce(reply(200,{available:true,retentionPolicy:'anonymized-history',reauthentication:'email-otp'}))
  .mockResolvedValueOnce(reply(200,{requestId:id,challengeId:id,statusToken:'a'.repeat(64),retentionPolicy:'anonymized-history'}))
  .mockResolvedValueOnce(reply(204));
 try{
  await renderRouter(routes,{initialUrl:'/'});
  await screen.findByText('Chào Mai Anh');await act(()=>router.push('/account-deletion'));
  const user=userEvent.setup();await screen.findByText('Gửi mã xóa tài khoản');
  await user.press(screen.getByRole('checkbox'));await user.press(screen.getByRole('button',{name:'Gửi mã xóa tài khoản'}));
  await user.type(await screen.findByLabelText('Mã xóa tài khoản 8 số'),'12345678');
  await user.press(screen.getByRole('button',{name:'Xác nhận xóa vĩnh viễn'}));
  expect(await screen.findByText('Tài khoản đã được xóa. Lịch sử chẩn đoán được giữ dưới dạng ẩn danh.')).toBeVisible();
  expect(values.has('agrivision.session.access-token')).toBe(false);
  if(router.canGoBack())await act(()=>router.back());
  expect(screen.queryByText('Chào Mai Anh')).toBeNull();expect(screen.queryByLabelText('Mã xóa tài khoản 8 số')).toBeNull();
 }finally{delete process.env.EXPO_PUBLIC_API_URL;}
});

it('S25 Guest can recover completion after app restart without a session or another destructive request',async()=>{
 process.env.EXPO_PUBLIC_API_URL='https://api.example.test';
 const id='00000000-0000-0000-0000-000000000001';
 const proof={requestId:id,challengeId:id,statusToken:'a'.repeat(64),userId:'previous-owner',origin:'https://api.example.test'};
 const values=new Map([['agrivision.account.deletion-receipt',JSON.stringify(proof)]]);
 jest.mocked(getItemAsync).mockImplementation(async key=>values.get(key)??null);
 jest.mocked(deleteItemAsync).mockImplementation(async key=>{values.delete(key);});
 jest.mocked(fetch).mockResolvedValue({status:200,json:async()=>({state:'completed',retentionPolicy:'anonymized-history'})} as Awaited<ReturnType<typeof fetch>>);
 try{
  await renderRouter(routes,{initialUrl:'/'});
  await screen.findByRole('button',{name:'Đăng nhập'});
  await act(()=>router.replace('/account'));
  const user=userEvent.setup();await user.press(await screen.findByRole('button',{name:'Kiểm tra yêu cầu xóa tài khoản'}));
  expect(await screen.findByText('Tài khoản đã được xóa.')).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(1);expect(jest.mocked(fetch).mock.calls[0][1]?.method).toBe('GET');
  expect(jest.mocked(fetch).mock.calls[0][1]?.headers).not.toHaveProperty('Authorization');
  await user.press(screen.getByRole('button',{name:'Quay lại'}));
  expect((await screen.findAllByText('Bạn đang dùng với tư cách khách')).at(-1)).toBeVisible();
  expect(values.size).toBe(0);
 }finally{delete process.env.EXPO_PUBLIC_API_URL;}
});

it('S25 a revoked session clears private history but retains proof for Guest recovery',async()=>{
 process.env.EXPO_PUBLIC_API_URL='https://api.example.test';
 const id='00000000-0000-0000-0000-000000000001';
 const proof={requestId:id,challengeId:id,statusToken:'a'.repeat(64),userId:id,origin:'https://api.example.test'};
 const values=new Map([['agrivision.session.access-token','fixture-session'],['agrivision.account.deletion-receipt',JSON.stringify(proof)]]);
 jest.mocked(getItemAsync).mockImplementation(async key=>values.get(key)??null);
 jest.mocked(deleteItemAsync).mockImplementation(async key=>{values.delete(key);});
 const reply=(status:number,body?:unknown)=>({status,json:async()=>body}) as Awaited<ReturnType<typeof fetch>>;
 const profile={id,fullName:'Mai Anh',role:'User',isActive:true};
 jest.mocked(fetch).mockResolvedValueOnce(reply(200,profile))
  .mockResolvedValueOnce(reply(503)).mockResolvedValueOnce(reply(401));
 try{
  await renderRouter(routes,{initialUrl:'/'});
  await screen.findByText('Chào Mai Anh');await act(()=>router.push('/account-deletion'));
  expect(await screen.findByText('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')).toBeVisible();
  expect(values.has('agrivision.session.access-token')).toBe(false);
  expect(values.has('agrivision.account.deletion-receipt')).toBe(true);
  if(router.canGoBack())await act(()=>router.back());
  expect(screen.queryByText('Chào Mai Anh')).toBeNull();
 }finally{delete process.env.EXPO_PUBLIC_API_URL;}
});
