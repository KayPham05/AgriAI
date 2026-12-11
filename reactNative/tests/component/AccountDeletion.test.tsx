import { render,screen,userEvent } from '@testing-library/react-native';
import { AccountDeletionScreen } from '@/features/account/screens/AccountDeletionScreen';
import type { DeletionReceipt } from '@/features/account/accountDeletionApi';

const id='00000000-0000-0000-0000-000000000001';
const receipt:DeletionReceipt={requestId:id,challengeId:id,statusToken:'a'.repeat(64),userId:'owner',origin:'https://api.example.test'};
const response=(status:number,body?:unknown)=>({status,json:async()=>body}) as Response;
async function setup(request:jest.Mock,stored:DeletionReceipt|null=null,userId:string|null='owner'){
 const storage={read:jest.fn().mockResolvedValue(stored),save:jest.fn().mockResolvedValue(undefined),clear:jest.fn().mockResolvedValue(undefined)};
 const onCompleted=jest.fn().mockResolvedValue(true);
 await render(<AccountDeletionScreen userId={userId} dependencies={{apiOrigin:receipt.origin,request,readToken:async()=>'jwt',clearToken:async()=>{}}}
  storage={storage} onCompleted={onCompleted} onBack={jest.fn()}/>);
 return {storage,onCompleted};
}
it('requires acknowledgement and eight digits; saves recovery proof before deleting',async()=>{
 const request=jest.fn().mockResolvedValueOnce(response(200,{available:true,retentionPolicy:'anonymized-history',reauthentication:'email-otp'}))
  .mockResolvedValueOnce(response(200,{...receipt,retentionPolicy:'anonymized-history'})).mockResolvedValueOnce(response(204));
 const {storage,onCompleted}=await setup(request);const user=userEvent.setup();
 await screen.findByText('Gửi mã xóa tài khoản');
 expect(screen.getByRole('button',{name:'Gửi mã xóa tài khoản'})).toBeDisabled();
 await user.press(screen.getByRole('checkbox'));await user.press(screen.getByRole('button',{name:'Gửi mã xóa tài khoản'}));
 await screen.findByLabelText('Mã xóa tài khoản 8 số');
 expect(screen.getByRole('button',{name:'Xác nhận xóa vĩnh viễn'})).toBeDisabled();
 await user.type(screen.getByLabelText('Mã xóa tài khoản 8 số'),'12345678');
 await user.press(screen.getByRole('button',{name:'Xác nhận xóa vĩnh viễn'}));
 expect(await screen.findByText('Tài khoản đã được xóa.')).toBeVisible();
 expect(storage.save).toHaveBeenCalledWith(receipt);
 expect(storage.save.mock.invocationCallOrder[0]).toBeLessThan(request.mock.invocationCallOrder[2]);
 expect(onCompleted).toHaveBeenCalledWith('owner');expect(storage.clear).toHaveBeenCalledTimes(1);
});
it('recovers a completed request without JWT or re-sending destructive POST',async()=>{
 const request=jest.fn().mockResolvedValue(response(200,{state:'completed',retentionPolicy:'anonymized-history'}));
 const {onCompleted}=await setup(request,receipt,null);
 expect(await screen.findByText('Tài khoản đã được xóa.')).toBeVisible();
 expect(request).toHaveBeenCalledTimes(1);expect(request.mock.calls[0][1].method).toBe('GET');
 expect(request.mock.calls[0][1].headers.Authorization).toBeUndefined();expect(onCompleted).toHaveBeenCalledWith('owner');
});
it('keeps receipt on unknown result and never clears another signed-in user',async()=>{
 const request=jest.fn().mockRejectedValue(Error('offline'));
 const {storage,onCompleted}=await setup(request,receipt);
 expect(await screen.findByRole('alert')).toHaveTextContent(/Chưa xác nhận/);
 expect(storage.clear).not.toHaveBeenCalled();expect(onCompleted).not.toHaveBeenCalled();
});
it('does not send an old receipt while a different user is signed in',async()=>{
 const request=jest.fn();const {onCompleted}=await setup(request,receipt,'other');
 expect(await screen.findByRole('alert')).toHaveTextContent(/tài khoản khác/);
 expect(request).not.toHaveBeenCalled();expect(onCompleted).not.toHaveBeenCalled();
});
it('cannot confirm when the server has not enabled deletion',async()=>{
 const request=jest.fn().mockResolvedValue(response(404));await setup(request);
 expect(await screen.findByText('Máy chủ chưa bật chức năng xóa tài khoản.')).toBeVisible();
 expect(screen.queryByRole('checkbox')).toBeNull();expect(request).toHaveBeenCalledTimes(1);
});
it('does not send deletion if SecureStore cannot retain recovery proof',async()=>{
 const request=jest.fn().mockResolvedValueOnce(response(200,{available:true,retentionPolicy:'anonymized-history',reauthentication:'email-otp'}))
  .mockResolvedValueOnce(response(200,{...receipt,retentionPolicy:'anonymized-history'}));
 const {storage,onCompleted}=await setup(request);storage.save.mockRejectedValue(Error('locked'));
 const user=userEvent.setup();await screen.findByText('Gửi mã xóa tài khoản');
 await user.press(screen.getByRole('checkbox'));await user.press(screen.getByRole('button',{name:'Gửi mã xóa tài khoản'}));
 await user.type(await screen.findByLabelText('Mã xóa tài khoản 8 số'),'12345678');
 await user.press(screen.getByRole('button',{name:'Xác nhận xóa vĩnh viễn'}));
 expect(await screen.findByRole('alert')).toHaveTextContent(/Chưa gửi yêu cầu xóa/);
 expect(request).toHaveBeenCalledTimes(2);expect(onCompleted).not.toHaveBeenCalled();
});
it('offers an actual retry when capability loading fails',async()=>{
 const request=jest.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(response(200,{available:true,retentionPolicy:'anonymized-history',reauthentication:'email-otp'}));
 await setup(request);const user=userEvent.setup();
 await user.press(await screen.findByRole('button',{name:'Thử lại'}));
 expect(await screen.findByRole('checkbox')).toBeVisible();expect(request).toHaveBeenCalledTimes(2);
});
it('does not enable a recovered pending request when the server has disabled deletion',async()=>{
 const request=jest.fn().mockResolvedValueOnce(response(200,{state:'pending',retentionPolicy:'anonymized-history'}))
  .mockResolvedValueOnce(response(200,{available:false,retentionPolicy:'anonymized-history',reauthentication:'email-otp'}));
 await setup(request,receipt);expect(await screen.findByRole('alert')).toHaveTextContent(/Chưa xác nhận/);
 expect(screen.queryByRole('checkbox')).toBeNull();expect(screen.getByRole('button',{name:'Kiểm tra biên nhận'})).toBeEnabled();
});
it('resends a recovered request, clears the old code and keeps failed deletion distinct from completion',async()=>{
 const fresh='00000000-0000-0000-0000-000000000002';
 const request=jest.fn().mockResolvedValueOnce(response(200,{state:'pending',retentionPolicy:'anonymized-history'}))
  .mockResolvedValueOnce(response(200,{available:true,retentionPolicy:'anonymized-history',reauthentication:'email-otp'}))
  .mockResolvedValueOnce(response(200,{challengeId:fresh})).mockResolvedValueOnce(response(503))
  .mockResolvedValueOnce(response(200,{state:'failed',retentionPolicy:'anonymized-history'}));
 const {storage,onCompleted}=await setup(request,receipt);const user=userEvent.setup();
 await user.press(await screen.findByRole('checkbox'));
 await user.type(screen.getByLabelText('Mã xóa tài khoản 8 số'),'12345678');
 await user.press(screen.getByRole('button',{name:'Gửi lại mã xóa tài khoản'}));
 expect(screen.getByLabelText('Mã xóa tài khoản 8 số')).toHaveDisplayValue('');
 await user.type(screen.getByLabelText('Mã xóa tài khoản 8 số'),'87654321');
 await user.press(screen.getByRole('button',{name:'Xác nhận xóa vĩnh viễn'}));
 expect(await screen.findByRole('alert')).toHaveTextContent(/Chưa xóa tài khoản/);
 expect(JSON.parse(request.mock.calls[3][1].body).challengeId).toBe(fresh);
 expect(storage.clear).not.toHaveBeenCalled();expect(onCompleted).not.toHaveBeenCalled();
});
it('retries only local cleanup after confirmed deletion, never posts deletion twice',async()=>{
 const request=jest.fn().mockResolvedValueOnce(response(200,{available:true,retentionPolicy:'anonymized-history',reauthentication:'email-otp'}))
  .mockResolvedValueOnce(response(200,{...receipt,retentionPolicy:'anonymized-history'})).mockResolvedValueOnce(response(204));
 const {storage,onCompleted}=await setup(request);onCompleted.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
 const user=userEvent.setup();await user.press(await screen.findByRole('checkbox'));
 await user.press(screen.getByRole('button',{name:'Gửi mã xóa tài khoản'}));
 await user.type(await screen.findByLabelText('Mã xóa tài khoản 8 số'),'12345678');
 await user.press(screen.getByRole('button',{name:'Xác nhận xóa vĩnh viễn'}));
 expect(await screen.findByRole('alert')).toHaveTextContent(/chưa dọn xong phiên/);
 expect(storage.clear).not.toHaveBeenCalled();
 await user.press(screen.getByRole('button',{name:'Dọn phiên trên thiết bị'}));
 expect(storage.clear).toHaveBeenCalledTimes(1);expect(request).toHaveBeenCalledTimes(3);
});
it('failed issue/resend never creates or replaces a challenge on the screen',async()=>{
 const request=jest.fn().mockResolvedValueOnce(response(200,{available:true,retentionPolicy:'anonymized-history',reauthentication:'email-otp'}))
  .mockResolvedValueOnce(response(503)).mockResolvedValueOnce(response(200,{...receipt,retentionPolicy:'anonymized-history'}))
  .mockResolvedValueOnce(response(429));
 await setup(request);const user=userEvent.setup();await user.press(await screen.findByRole('checkbox'));
 await user.press(screen.getByRole('button',{name:'Gửi mã xóa tài khoản'}));
 expect(await screen.findByRole('alert')).toHaveTextContent(/Chưa gửi được mã/);
 expect(screen.queryByLabelText('Mã xóa tài khoản 8 số')).toBeNull();
 await user.press(screen.getByRole('button',{name:'Gửi mã xóa tài khoản'}));
 await user.type(await screen.findByLabelText('Mã xóa tài khoản 8 số'),'12345678');
 await user.press(screen.getByRole('button',{name:'Gửi lại mã xóa tài khoản'}));
 expect(await screen.findByRole('alert')).toHaveTextContent(/Chưa gửi lại được mã/);
 expect(screen.getByLabelText('Mã xóa tài khoản 8 số')).toHaveDisplayValue('12345678');
});
