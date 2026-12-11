import { act,render,screen,userEvent } from '@testing-library/react-native';
import { AccountSettingsScreen } from '@/features/account/screens/AccountSettingsScreen';
import type { AccountDependencies } from '@/features/account/accountApi';

const profile={id:'user-a',role:'User',isActive:true,fullName:'Mai Anh',email:'mai@example.test',avatarUrl:null};
const reply=(status:number,body?:unknown)=>({status,json:async()=>body}) as Response;
async function setup(section:'edit'|'security'|'password'|'two-factor'|'delete',request:jest.Mock){
 const deps:AccountDependencies={apiOrigin:'https://api.example.test',readToken:async()=>'token',clearToken:async()=>{},request};
 const handlers={onBack:jest.fn(),onNavigate:jest.fn(),onNameSaved:jest.fn(),onSessionInvalid:jest.fn(),onPasswordChanged:jest.fn().mockResolvedValue(true),selectAvatar:jest.fn().mockResolvedValue(null)};
 return {handlers,rendered:await render(<AccountSettingsScreen section={section} userId="user-a" dependencies={deps} {...handlers}/>)};
}
it('S21-T1/T3 saves a trimmed name separately and keeps it when avatar upload fails',async()=>{
 const request=jest.fn().mockResolvedValueOnce(reply(200,profile)).mockResolvedValueOnce(reply(200,{...profile,fullName:'Tên mới'})).mockResolvedValueOnce(reply(503));
 const {handlers}=await setup('edit',request);const user=userEvent.setup();
 await screen.findByDisplayValue('Mai Anh');
 await user.clear(screen.getByLabelText('Họ và tên'));await user.type(screen.getByLabelText('Họ và tên'),'a'.repeat(61));
 await user.press(screen.getByRole('button',{name:'Lưu tên'}));expect(request).toHaveBeenCalledTimes(1);
 expect(await screen.findByRole('alert')).toHaveTextContent('Họ và tên cần từ 1 đến 60 ký tự.');
 await user.clear(screen.getByLabelText('Họ và tên'));await user.type(screen.getByLabelText('Họ và tên'),'  Tên mới  ');
 await user.press(screen.getByRole('button',{name:'Lưu tên'}));expect(await screen.findByText('Đã lưu tên.')).toBeVisible();
 expect(handlers.onNameSaved).toHaveBeenCalledWith('Tên mới');expect(screen.getByText('mai@example.test')).toBeVisible();
 const body=new FormData();handlers.selectAvatar.mockResolvedValue({size:3,type:'image/png',body});
 await user.press(screen.getByRole('button',{name:'Đổi ảnh'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('Ảnh đại diện: Chưa thể hoàn tất yêu cầu. Vui lòng thử lại.');expect(screen.getByDisplayValue('Tên mới')).toBeVisible();
});
it('S22-T3 never defaults failed security status to disabled; retry reads true',async()=>{
 const request=jest.fn().mockResolvedValueOnce(reply(503)).mockResolvedValueOnce(reply(200,{enabled:true}));
 await setup('security',request);expect(await screen.findByRole('alert')).toBeVisible();
 expect(screen.queryByText('Đang tắt')).toBeNull();
 await userEvent.setup().press(screen.getByRole('button',{name:'Thử lại'}));
 expect(await screen.findByText('Đang bật')).toBeVisible();
 expect(screen.getByRole('button',{name:'Xóa tài khoản'})).toBeEnabled();
});
it('S22-T2/S24 cancel never flips server state and resend verifies the newest challenge',async()=>{
 const request=jest.fn().mockResolvedValueOnce(reply(200,{enabled:true})).mockResolvedValueOnce(reply(200,{challengeId:'first'}))
  .mockResolvedValueOnce(reply(200,{challengeId:'second'})).mockResolvedValueOnce(reply(204)).mockResolvedValueOnce(reply(200,{enabled:false}));
 const {handlers}=await setup('two-factor',request);const user=userEvent.setup();
 await screen.findByText('Đang bật');await user.press(screen.getByRole('button',{name:'Gửi mã xác minh'}));
 await user.press(screen.getByRole('button',{name:'Gửi lại mã'}));
 await user.type(screen.getByLabelText('Mã xác minh 8 số'),'12345678');
 await user.press(screen.getByRole('button',{name:'Xác nhận tắt 2FA'}));
 expect(await screen.findByText('Đã xác nhận tắt 2FA.')).toBeVisible();
 expect(JSON.parse(request.mock.calls[3][1].body)).toEqual({challengeId:'second',code:'12345678'});
 expect(request.mock.calls[3][0]).toContain('enabled=false');expect(handlers.onPasswordChanged).not.toHaveBeenCalled();
});
it('S24 verification stays pending until 204 and re-reads server state before success',async()=>{
 let complete!:(response:Response)=>void;
 const request=jest.fn().mockResolvedValueOnce(reply(200,{enabled:false})).mockResolvedValueOnce(reply(200,{challengeId:'c'}))
  .mockImplementationOnce(()=>new Promise(resolve=>{complete=resolve;})).mockResolvedValueOnce(reply(200,{enabled:true}));
 await setup('two-factor',request);const user=userEvent.setup();await screen.findByText('Đang tắt');
 await user.press(screen.getByRole('button',{name:'Gửi mã xác minh'}));await user.type(screen.getByLabelText('Mã xác minh 8 số'),'12345678');
 await user.press(screen.getByRole('button',{name:'Xác nhận bật 2FA'}));
 expect(screen.getByText('Đang tắt')).toBeVisible();expect(screen.getByRole('button',{name:'Gửi lại mã'})).toBeDisabled();
 await act(()=>complete(reply(204)));expect(await screen.findByText('Đã xác nhận bật 2FA.')).toBeVisible();
});
it('S23-T1 successful password change clears local session before handing off Login',async()=>{
 const request=jest.fn().mockResolvedValueOnce(reply(200,{challengeId:'password-only'})).mockResolvedValueOnce(reply(204));
 const {handlers}=await setup('password',request);const user=userEvent.setup();
 await user.type(screen.getByLabelText('Mật khẩu hiện tại'),'Old!123');await user.type(screen.getByLabelText('Mật khẩu mới'),'New!456');
 await user.type(screen.getByLabelText('Nhập lại mật khẩu mới'),'New!456');await user.press(screen.getByRole('button',{name:'Gửi mã xác minh'}));
 await user.type(screen.getByLabelText('Mã xác minh 8 số'),'12345678');await user.press(screen.getByRole('button',{name:'Đổi mật khẩu'}));
 expect(handlers.onPasswordChanged).toHaveBeenCalledTimes(1);
 expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({currentPassword:'Old!123',newPassword:'New!456',confirmPassword:'New!456',verificationChallengeId:'password-only',verificationCode:'12345678'});
});
it('S25-T1 deletion remains unavailable and never substitutes logout or a fabricated endpoint',async()=>{
 const request=jest.fn();await setup('delete',request);
 expect(screen.getByText(/chưa hỗ trợ xóa tài khoản/)).toBeVisible();
 expect(screen.getByRole('button',{name:'Xóa tài khoản'})).toBeDisabled();expect(request).not.toHaveBeenCalled();
});

it('S21 successful upload re-reads the private image while retaining unsaved name input',async()=>{
 const image={status:200,headers:{get:(key:string)=>key==='Content-Type'?'image/png':'3'},arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer};
 const request=jest.fn().mockResolvedValueOnce(reply(200,profile)).mockResolvedValueOnce(reply(200,{...profile,avatarUrl:'/api/users/avatar/a.png'}))
  .mockResolvedValueOnce(reply(200,{...profile,avatarUrl:'/api/users/avatar/a.png'})).mockResolvedValueOnce(image);
 const {handlers}=await setup('edit',request);const user=userEvent.setup();
 await screen.findByDisplayValue('Mai Anh');await user.clear(screen.getByLabelText('Họ và tên'));await user.type(screen.getByLabelText('Họ và tên'),'Unsaved name');
 handlers.selectAvatar.mockResolvedValue({size:3,type:'image/png',body:new FormData()});await user.press(screen.getByRole('button',{name:'Đổi ảnh'}));
 expect(await screen.findByText('Đã tải ảnh lên.')).toBeVisible();expect(await screen.findByLabelText('Ảnh đại diện của bạn')).toBeVisible();
 expect(screen.getByDisplayValue('Unsaved name')).toBeVisible();expect(handlers.onNameSaved).not.toHaveBeenCalled();
 expect(request.mock.calls[3][1].headers.Authorization).toBe('Bearer token');
});
it('S21 cancelling the native picker does not upload or report success',async()=>{
 const request=jest.fn().mockResolvedValueOnce(reply(200,profile));const {handlers}=await setup('edit',request);
 await screen.findByDisplayValue('Mai Anh');await userEvent.setup().press(screen.getByRole('button',{name:'Đổi ảnh'}));
 expect(handlers.selectAvatar).toHaveBeenCalledTimes(1);expect(request).toHaveBeenCalledTimes(1);expect(screen.queryByText('Đã tải ảnh lên.')).toBeNull();
});
it('S22/S24 cancel and native Back never submit an OTP or change the server status',async()=>{
 const request=jest.fn().mockResolvedValueOnce(reply(200,{enabled:true})).mockResolvedValueOnce(reply(200,{challengeId:'disable'}));
 const {handlers}=await setup('two-factor',request);const user=userEvent.setup();await screen.findByText('Đang bật');
 await user.press(screen.getByRole('button',{name:'Gửi mã xác minh'}));await user.type(screen.getByLabelText('Mã xác minh 8 số'),'12345678');
 await user.press(screen.getByRole('button',{name:'Hủy'}));expect(handlers.onBack).toHaveBeenCalledTimes(1);
 expect(request).toHaveBeenCalledTimes(2);expect(screen.getByText('Đang bật')).toBeVisible();
});
it('S23 wrong current password/code leaves the fields intact and never ends the session',async()=>{
 const request=jest.fn().mockResolvedValueOnce(reply(200,{challengeId:'c'})).mockResolvedValueOnce(reply(400));
 const {handlers}=await setup('password',request);const user=userEvent.setup();
 await user.type(screen.getByLabelText('Mật khẩu hiện tại'),'Wrong!123');await user.type(screen.getByLabelText('Mật khẩu mới'),'New!456');
 await user.type(screen.getByLabelText('Nhập lại mật khẩu mới'),'New!456');await user.press(screen.getByRole('button',{name:'Gửi mã xác minh'}));
 await user.type(screen.getByLabelText('Mã xác minh 8 số'),'12345678');await user.press(screen.getByRole('button',{name:'Đổi mật khẩu'}));
 expect(await screen.findByRole('alert')).toHaveTextContent(/không hợp lệ/);expect(screen.getByDisplayValue('Wrong!123')).toBeVisible();expect(handlers.onPasswordChanged).not.toHaveBeenCalled();
});
it('S23 a local storage failure after server success retries only session cleanup',async()=>{
 const request=jest.fn().mockResolvedValueOnce(reply(200,{challengeId:'c'})).mockResolvedValueOnce(reply(204));
 const {handlers}=await setup('password',request);handlers.onPasswordChanged.mockResolvedValueOnce(false).mockResolvedValueOnce(true);const user=userEvent.setup();
 await user.type(screen.getByLabelText('Mật khẩu hiện tại'),'Old!123');await user.type(screen.getByLabelText('Mật khẩu mới'),'New!456');
 await user.type(screen.getByLabelText('Nhập lại mật khẩu mới'),'New!456');await user.press(screen.getByRole('button',{name:'Gửi mã xác minh'}));
 await user.type(screen.getByLabelText('Mã xác minh 8 số'),'12345678');await user.press(screen.getByRole('button',{name:'Đổi mật khẩu'}));
 expect(await screen.findByRole('alert')).toHaveTextContent(/chưa xóa được phiên/);expect(screen.queryByLabelText('Mật khẩu mới')).toBeNull();
 await user.press(screen.getByRole('button',{name:'Kết thúc phiên và đăng nhập lại'}));expect(handlers.onPasswordChanged).toHaveBeenCalledTimes(2);expect(request).toHaveBeenCalledTimes(2);
});
it('S24 a failed state refresh after verification never announces the desired state as confirmed',async()=>{
 const request=jest.fn().mockResolvedValueOnce(reply(200,{enabled:false})).mockResolvedValueOnce(reply(200,{challengeId:'c'}))
  .mockResolvedValueOnce(reply(204)).mockResolvedValueOnce(reply(503));
 await setup('two-factor',request);const user=userEvent.setup();await screen.findByText('Đang tắt');
 await user.press(screen.getByRole('button',{name:'Gửi mã xác minh'}));await user.type(screen.getByLabelText('Mã xác minh 8 số'),'12345678');
 await user.press(screen.getByRole('button',{name:'Xác nhận bật 2FA'}));expect(await screen.findByRole('alert')).toHaveTextContent(/chưa tải lại được trạng thái/);
 expect(screen.queryByText('Đã xác nhận bật 2FA.')).toBeNull();
 expect(screen.queryByText('Đang tắt')).toBeNull();
 expect(screen.getByRole('button',{name:'Thử lại'})).toBeEnabled();
});
