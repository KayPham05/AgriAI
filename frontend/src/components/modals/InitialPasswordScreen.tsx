import { type FormEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { setInitialPassword } from '@/services/authApi';

interface InitialPasswordScreenProps {
  token: string;
  onSaved: () => void;
  onSignOut: () => Promise<boolean | undefined>;
}

export function InitialPasswordScreen({ token, onSaved, onSignOut }: InitialPasswordScreenProps) {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password') ?? '');
    const confirmation = String(form.get('confirmation') ?? '');
    if (password !== confirmation) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }
    if (
      password.trim().length === 0 ||
      password.length < 6 ||
      new TextEncoder().encode(password).length > 72
    ) {
      setError('Mật khẩu phải có ít nhất 6 ký tự và tối đa 72 byte.');
      return;
    }

    busy.current = true;
    setPending(true);
    setError('');
    try {
      await setInitialPassword(token, password, confirmation);
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chưa thể lưu mật khẩu. Vui lòng thử lại.');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function signOut() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      if (!(await onSignOut())) setError('Chưa thể đăng xuất. Vui lòng thử lại.');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-8">
      <section
        aria-labelledby="initial-password-title"
        className="w-full max-w-md rounded-2xl border border-border bg-surface p-6"
      >
        <h1 id="initial-password-title" className="text-2xl font-semibold text-foreground">
          Đặt mật khẩu
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Tạo mật khẩu để hoàn tất đăng nhập Google.
        </p>
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="initial-password">Mật khẩu mới</Label>
            <Input
              id="initial-password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              disabled={pending}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="initial-confirmation">Xác nhận mật khẩu</Label>
            <Input
              id="initial-confirmation"
              name="confirmation"
              type="password"
              autoComplete="new-password"
              required
              disabled={pending}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button disabled={pending} type="submit">
              Lưu mật khẩu
            </Button>
            <Button
              disabled={pending}
              type="button"
              variant="secondary"
              onClick={() => void signOut()}
            >
              Đăng xuất
            </Button>
          </div>
        </form>
      </section>
    </main>
  );
}
