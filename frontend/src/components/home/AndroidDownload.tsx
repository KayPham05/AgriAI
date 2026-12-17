import Image from 'next/image';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';

const apkUrl =
  'https://github.com/KayPham05/AgriAI/releases/download/mobile-v0.1.0/Tomari-0.1.0.apk';

export function AndroidDownload() {
  return (
    <aside aria-label="Tải ứng dụng Tomari" className="mx-auto my-8 max-w-2xl px-5 sm:px-8">
      <div className="flex flex-col items-center gap-4 rounded-[20px] border border-border bg-surface p-5 text-center sm:flex-row sm:gap-6 sm:text-left">
        <Image
          unoptimized
          src="/images/tomari-android-0.1.0.png"
          alt="Mã QR tải Tomari cho Android"
          width={135}
          height={135}
          className="shrink-0 rounded-xl"
        />
        <div>
          <h2 className="text-xl font-semibold text-primary">Tomari cho Android</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Quét mã hoặc tải trực tiếp bản thử nghiệm 0.1.0 từ GitHub.
          </p>
          <Button asChild className="mt-3">
            <a href={apkUrl}>
              <Download aria-hidden="true" />
              Tải APK
            </a>
          </Button>
        </div>
      </div>
    </aside>
  );
}
