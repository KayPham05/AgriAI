import { fireEvent,render,screen,userEvent } from '@testing-library/react-native';
import { fetch } from 'expo/fetch';
import { getItemAsync,setItemAsync } from 'expo-secure-store';
import LoginRoute from '@/app/login';
import { StartupSessionProvider } from '@/features/auth/StartupSession';
import { fillCaptcha } from './captchaInput';

const mockRouter={canGoBack:()=>false,replace:jest.fn()};
let mockParams:Record<string,unknown>={};
jest.mock('expo-router',()=>({useRouter:()=>mockRouter,useLocalSearchParams:()=>mockParams}));
jest.mock('expo/fetch',()=>({fetch:jest.fn()}));
jest.mock('expo-secure-store',()=>({getItemAsync:jest.fn(),setItemAsync:jest.fn(),deleteItemAsync:jest.fn()}));
beforeEach(()=>{process.env.EXPO_PUBLIC_API_URL='https://api.example.test';jest.mocked(getItemAsync).mockResolvedValue(null);jest.mocked(setItemAsync).mockResolvedValue(undefined);});
afterEach(()=>{delete process.env.EXPO_PUBLIC_API_URL;});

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
 await userEvent.setup().press(screen.getByRole('button',{name:'Đăng nhập'}));
 expect(mockRouter.replace).toHaveBeenLastCalledWith(destination);
});
