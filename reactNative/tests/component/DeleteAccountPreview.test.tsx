import {render,screen} from '@testing-library/react-native';
import {DeleteAccountPreview} from '@/features/account/screens/DeleteAccountPreview';

it('keeps the production deletion action unavailable without inventing an endpoint',async()=>{
 await render(<DeleteAccountPreview/>);
 expect(screen.getByText(/chưa hỗ trợ xóa tài khoản/)).toBeVisible();
 expect(screen.getByRole('button',{name:'Xóa tài khoản'})).toBeDisabled();
});
it('explains the chosen anonymous-history policy while keeping deletion unavailable',async()=>{
 await render(<DeleteAccountPreview/>);
 expect(screen.getByText(/Lịch sử chẩn đoán sẽ được giữ dưới dạng ẩn danh/)).toBeVisible();
 expect(screen.getByText(/Ảnh riêng và thông tin nhận diện sẽ được xóa/)).toBeVisible();
 expect(screen.getByRole('button',{name:'Xóa tài khoản'})).toBeDisabled();
});
it.each([
 ['confirm','Xem trước xác nhận'],['submitting','Xem trước đang gửi'],
 ['failure','Xem trước lỗi'],['completed','Xem trước hoàn tất'],
] as const)('renders the explicit %s UI preview without claiming real account deletion',async(state,title)=>{
 await render(<DeleteAccountPreview previewState={state}/>);
 expect(screen.getByRole('header')).toHaveTextContent(title);
 expect(screen.getByText('Bản xem trước giao diện. Không có tài khoản nào được xóa.')).toBeVisible();
 expect(screen.getByRole('button',{name:'Xóa tài khoản'})).toBeDisabled();
});
