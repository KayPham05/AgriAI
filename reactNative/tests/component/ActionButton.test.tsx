import {fireEvent,render,screen,userEvent} from '@testing-library/react-native';
import {ActionButton} from '@/components/ui/ActionButton';

describe('ActionButton navigation availability', () => {
  it.each(['primary', 'secondary'] as const)(
    'enables %s only while a navigation handler is available',
    async (variant) => {
      const onPress = jest.fn();
      const user = userEvent.setup();
      const view = await render(<ActionButton label="Tiếp tục" variant={variant} />);

      expect(screen.getByRole('button', { name: 'Tiếp tục' })).toBeDisabled();
      await user.press(screen.getByRole('button', { name: 'Tiếp tục' }));

      await view.rerender(<ActionButton label="Tiếp tục" variant={variant} onPress={onPress} />);
      expect(screen.getByRole('button', { name: 'Tiếp tục' })).toBeEnabled();
      expect(onPress).not.toHaveBeenCalled();
      await user.press(screen.getByRole('button', { name: 'Tiếp tục' }));
      expect(onPress).toHaveBeenCalledTimes(1);

      await view.rerender(<ActionButton label="Tiếp tục" variant={variant} />);
      expect(screen.getByRole('button', { name: 'Tiếp tục' })).toBeDisabled();
      await user.press(screen.getByRole('button', { name: 'Tiếp tục' }));
      expect(onPress).toHaveBeenCalledTimes(1);
    },
  );
});

it('keeps an explicit native accessible name when a busy action becomes available again',async()=>{
 const onPress=jest.fn();
 const view=await render(<ActionButton label="Lưu tên" onPress={onPress}/>);
 // Android can retain only its busy-state description when the native label
 // is inferred. Reproduced after invalid-name submission on the real device.
 expect(screen.getByRole('button',{name:'Lưu tên'})).toHaveProp('accessibilityLabel','Lưu tên');
 await view.rerender(<ActionButton label="Lưu tên" onPress={onPress} busy/>);
 expect(screen.getByRole('button',{name:'Lưu tên'})).toBeDisabled();
 await fireEvent.press(screen.getByRole('button',{name:'Lưu tên'}));
 expect(onPress).not.toHaveBeenCalled();
 await view.rerender(<ActionButton label="Lưu tên" onPress={onPress}/>);
 const button=screen.getByRole('button',{name:'Lưu tên'});
 expect(button).toHaveProp('accessibilityLabel','Lưu tên');
 expect(button).toBeEnabled();
 await fireEvent.press(button);
 expect(onPress).toHaveBeenCalledTimes(1);
});
