'use client';

import { useEffect, useRef, useState } from 'react';
import { useGSAP } from '@gsap/react';
import { gsap } from 'gsap';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import leafTexture from '@/assets/banner-leaves/tomato-foliage-cutout.png';
import { CropMap } from '@/components/common/CropMap';
import { CropFilmStrip } from '@/components/common/CropFilmStrip';
import { IntroLeafBackdrop } from '@/components/home/IntroLeafBackdrop';
import { AndroidDownload } from '@/components/home/AndroidDownload';
import { TomatoHeroPhotos } from '@/components/home/TomatoHeroPhotos';
import type { Plant } from '@/types';
import { DiagnosisGuideVideo } from '@/components/home/DiagnosisGuideVideo';
import { SUPPORTED_PLANTS } from '@/data/plantData';
import { TOMATO_MAP_REGIONS } from '@/data/tomatoVarieties';
import { LandingPredictionSection } from '@/features/introduction/LandingPredictionSection';

gsap.registerPlugin(useGSAP);

interface IntroPageProps {
  plants: Plant[];
  onLogin: () => void;
  onRegister: () => void;
  onSaveGuestResult?: () => void;
}

const introSections = [
  { id: 'explore', label: 'Khám phá cây trồng' },
  { id: 'how-it-works', label: 'Cách hoạt động' },
  { id: 'try-prediction', label: 'Thử dự đoán' },
] as const;

const workflowSteps = [
  {
    title: 'Chọn một ảnh lá rõ nét',
    description: 'Tải ảnh JPG hoặc PNG, ưu tiên một chiếc lá dưới ánh sáng tự nhiên.',
  },
  {
    model: 'DINOv2-Base KD',
    title: 'Phân loại bệnh lá cây',
    description: 'Ảnh được kiểm tra trước khi gửi tới mô hình phân loại của Tomari.',
  },
  {
    title: 'Đọc kết quả có ngữ cảnh',
    description: 'Xem lớp dự đoán và độ tin cậy để đối chiếu với chiếc lá của bạn.',
  },
];

const principles = [
  'Mỗi kết quả đi kèm lớp dự đoán và độ tin cậy.',
  'Lưu lịch sử phân loại để xem lại và đối chiếu.',
  'Kết quả chỉ hỗ trợ tham khảo, không thay thế chuyên gia.',
];

export function IntroPage({ plants, onLogin, onRegister, onSaveGuestResult }: IntroPageProps) {
  const pageRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const [currentSection, setCurrentSection] = useState<string | null>(null);

  useEffect(() => {
    const selectors = introSections.map(({ id }) => `#${id}`).join(', ');
    const sections = Array.from(pageRef.current?.querySelectorAll(selectors) ?? []);
    // Session restoration can mount the landing after the browser's initial anchor scroll.
    if (window.scrollY === 0) {
      const initialSection = sections.find((section) => `#${section.id}` === window.location.hash);
      initialSection?.scrollIntoView?.({ behavior: 'instant', block: 'start' });
    }
    const updateCurrentSection = () => {
      const reachedBottom =
        window.scrollY > 0 &&
        window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      const readingLine = (headerRef.current?.getBoundingClientRect().bottom ?? 0) + 16;
      const current = reachedBottom
        ? sections.at(-1)
        : sections.findLast((section) => section.getBoundingClientRect().top <= readingLine);
      setCurrentSection(current?.id ?? null);
    };

    updateCurrentSection();
    window.addEventListener('scroll', updateCurrentSection, { passive: true });
    window.addEventListener('resize', updateCurrentSection);
    return () => {
      window.removeEventListener('scroll', updateCurrentSection);
      window.removeEventListener('resize', updateCurrentSection);
    };
  }, []);

  useGSAP(
    () => {
      const root = pageRef.current;
      if (!root || typeof window.matchMedia !== 'function') return;
      const tokens = getComputedStyle(root);
      const distance = parseFloat(tokens.getPropertyValue('--view-enter-distance'));
      const duration = parseFloat(tokens.getPropertyValue('--view-enter-duration'));
      const stagger = parseFloat(tokens.getPropertyValue('--selection-enter-stagger'));
      const opacity = parseFloat(tokens.getPropertyValue('--selection-enter-opacity'));
      if (![distance, duration, stagger, opacity].every(Number.isFinite)) return;
      const media = gsap.matchMedia();

      media.add(
        '(prefers-reduced-motion: no-preference)',
        (mediaContext) => {
          const timelines = new Set<gsap.core.Timeline>();
          const reveal = mediaContext.add('revealGroup', (group: Element) => {
            const targets = group.querySelectorAll('[data-intro-reveal]');
            if (!targets.length) return;
            const timeline = gsap.timeline({
              defaults: { duration, ease: 'power3.out' },
            });
            timelines.add(timeline);
            timeline.fromTo(
              targets,
              { opacity, y: distance },
              { opacity: 1, y: 0, stagger, clearProps: 'transform,opacity' },
            );
          });
          const hero = root.querySelector('[data-intro-copy]');
          if (hero) reveal(hero);

          // Leave offscreen content readable; enhance each group only on first entry.
          const groups = root.querySelectorAll('[data-intro-reveal-group]');
          if (typeof IntersectionObserver !== 'function') return;
          const observer = new IntersectionObserver((entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              observer.unobserve(entry.target);
              reveal(entry.target);
            }
          });
          for (const group of groups) observer.observe(group);
          return () => {
            observer.disconnect();
            for (const timeline of timelines) timeline.revert();
          };
        },
        pageRef,
      );

      return () => media.revert();
    },
    { scope: pageRef },
  );

  return (
    <div data-tomari="" ref={pageRef} className="min-h-dvh bg-background text-foreground">
      <a href="#intro" className="skip-link">
        Đến nội dung chính
      </a>
      <header ref={headerRef} className="sticky top-0 z-40 px-2 py-2 sm:px-8 sm:py-3 lg:px-12">
        <div className="navigation-bar mx-auto flex min-h-18 max-w-7xl flex-wrap items-center justify-between gap-1 rounded-card border border-border bg-surface px-1 py-1 sm:gap-3 sm:px-5 sm:py-0">
          <a
            href="#intro"
            className="flex shrink-0 items-center gap-3 rounded-lg"
            aria-label="Tomari - Trang giới thiệu"
          >
            <Image
              src="/images/tomari-mark.png"
              alt="Logo Tomari"
              loading="eager"
              width={44}
              height={44}
              className="size-11 object-contain"
            />
            <span className="hidden text-lg font-bold tracking-tight text-primary sm:inline">
              Tomari
            </span>
          </a>
          <nav
            aria-label="Khám phá Tomari"
            className="hidden items-center gap-1 text-primary lg:flex [&>a]:inline-flex [&>a]:min-h-11 [&>a]:items-center"
          >
            {introSections.map(({ id, label }) => (
              <a
                key={id}
                href={`#${id}`}
                aria-current={currentSection === id ? 'location' : undefined}
                className="tomari-intro-link rounded-full px-3 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="flex flex-wrap items-center gap-1 sm:gap-2">
            <Button asChild variant="ghost" className="px-2 sm:px-5">
              <Link href="/plants">Tra cứu</Link>
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="rounded-full px-2 sm:px-5"
              onClick={onLogin}
            >
              Đăng nhập
            </Button>
            <Button type="button" className="rounded-full px-2 sm:px-5" onClick={onRegister}>
              Tạo tài khoản
            </Button>
          </div>
        </div>
      </header>

      <main id="intro" tabIndex={-1}>
        <section
          aria-label="Giới thiệu Tomari"
          className="relative isolate overflow-hidden border-b border-border"
        >
          <div className="relative mx-auto max-w-7xl px-5 py-8 sm:px-8 lg:px-12">
            <div className="tomari-hero grid items-stretch overflow-hidden rounded-[24px] border border-border bg-surface lg:grid-cols-2">
              <div
                data-intro-copy
                className="flex min-w-0 flex-col items-start justify-center p-6 sm:p-10 lg:p-12"
              >
                <p
                  data-intro-reveal
                  className="intro-hero-eyebrow text-sm font-semibold text-primary"
                >
                  Chẩn đoán lá cà chua
                </p>
                <h1
                  data-intro-reveal
                  className="intro-hero-title mt-4 text-4xl font-semibold leading-tight tracking-tight text-balance lg:text-5xl"
                >
                  Nhìn kỹ chiếc lá. <span className="block text-primary">Hiểu thêm về cây.</span>
                </h1>
                <p
                  data-intro-reveal
                  className="intro-hero-description mt-5 max-w-lg text-base leading-7 text-muted-foreground md:text-lg"
                >
                  Phân loại bệnh lá từ ảnh và đối chiếu kết quả với dấu hiệu bạn quan sát trên cây.
                </p>
                <div
                  data-intro-reveal
                  className="intro-hero-actions mt-7 flex flex-col flex-wrap gap-3 sm:flex-row"
                >
                  <Button
                    type="button"
                    size="lg"
                    className="h-auto min-h-12 whitespace-normal rounded-full px-6"
                    asChild
                  >
                    <a href="#try-prediction">Thử dự đoán</a>
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    variant="secondary"
                    className="h-auto min-h-12 whitespace-normal rounded-full px-6"
                    onClick={onRegister}
                  >
                    Tạo tài khoản <ArrowRight aria-hidden="true" />
                  </Button>
                </div>
              </div>
              <TomatoHeroPhotos
                className="aspect-[16/9] max-h-80 w-full lg:aspect-[3/2] lg:h-full lg:max-h-[32rem]"
                sizes="(min-width: 1024px) 50vw, 100vw"
              />
            </div>
          </div>
        </section>

        <section
          id="explore"
          aria-label="Khám phá cây trồng"
          className="mx-auto max-w-7xl px-5 py-8 sm:px-8 lg:px-12"
        >
          <CropMap
            plants={plants.length ? plants : SUPPORTED_PLANTS}
            regionData={TOMATO_MAP_REGIONS}
          >
            {(selectRegion, selection) => (
              <div className="min-w-0">
                <h2 className="text-3xl font-semibold">Cà chua theo vùng</h2>
                <p className="my-4 text-muted-foreground">
                  Chọn ảnh hoặc ghim trên bản đồ để xem cà chua của từng vùng.
                </p>
                <CropFilmStrip onSelectRegion={selectRegion} selection={selection} />
              </div>
            )}
          </CropMap>
        </section>
        <section id="how-it-works" aria-label="Cách Tomari hoạt động" className="bg-surface">
          <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 sm:px-8 md:py-16 lg:grid-cols-2 lg:gap-12 lg:px-12">
            <div data-intro-reveal-group className="flex min-w-0 flex-col gap-6">
              <h2 data-intro-reveal className="text-3xl font-semibold tracking-tight text-balance">
                Từ ảnh lá đến thông tin có thể đối chiếu.
              </h2>
              <DiagnosisGuideVideo />
            </div>
            <div data-intro-reveal-group className="flex min-w-0 flex-col gap-6">
              <p data-intro-reveal className="max-w-lg leading-7 text-muted-foreground">
                Chọn ảnh, xem dự đoán rồi đối chiếu với triệu chứng trên cây. Đăng nhập nếu bạn muốn
                lưu lịch sử trong khu vực tài khoản.
              </p>
              <ol className="grid flex-1 auto-rows-fr gap-4" aria-label="Ba bước sử dụng Tomari">
                {workflowSteps.map(({ model, title, description }, index) => (
                  <li key={title} data-intro-reveal>
                    <article className="h-full">
                      <Card className="h-full justify-center rounded-card border border-border bg-background shadow-sm ring-0">
                        <CardHeader>
                          <div className="flex items-start gap-4">
                            <span
                              className="text-3xl font-bold leading-none tabular-nums text-primary"
                              aria-hidden="true"
                            >
                              {String(index + 1).padStart(2, '0')}
                            </span>
                            <div className="flex min-w-0 flex-col gap-2">
                              <CardTitle>
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="text-base font-semibold">{title}</h3>
                                  {model && <Badge variant="secondary">{model}</Badge>}
                                </div>
                              </CardTitle>
                              <CardDescription className="leading-6">{description}</CardDescription>
                            </div>
                          </div>
                        </CardHeader>
                      </Card>
                    </article>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section
          data-intro-reveal-group
          aria-label="Sử dụng kết quả có trách nhiệm"
          className="relative overflow-hidden bg-background px-5 py-8 sm:px-8 lg:px-12"
        >
          <IntroLeafBackdrop />
          <div className="relative mx-auto grid max-w-7xl items-center gap-8 rounded-[20px] bg-[#eee5dc] p-6 sm:p-10 lg:grid-cols-2 lg:gap-12">
            <div data-intro-reveal>
              <h2 className="max-w-xl text-3xl font-semibold tracking-tight text-balance">
                AI hỗ trợ quan sát. Con người đưa ra quyết định.
              </h2>
              <p className="mt-4 max-w-xl leading-7 text-muted-foreground">
                Tomari trình bày kết quả và độ tin cậy để bạn có thêm căn cứ, không biến một dự đoán
                thành kết luận tuyệt đối.
              </p>
            </div>
            <ul className="flex flex-col gap-3">
              {principles.map((principle) => (
                <li
                  data-intro-reveal
                  key={principle}
                  className="flex items-start gap-3 rounded-lg border border-border bg-surface px-4 py-3"
                >
                  <CheckCircle2 className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
                  <p className="leading-7">{principle}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          aria-label="Bắt đầu với Tomari"
          className="relative overflow-hidden bg-primary-hover text-primary-foreground"
        >
          <Image
            src={leafTexture}
            alt=""
            aria-hidden="true"
            fill
            sizes="100vw"
            className="pointer-events-none object-cover object-right opacity-10"
          />
          <div
            data-intro-reveal-group
            className="relative mx-auto flex max-w-7xl flex-col items-start gap-7 px-5 py-12 sm:px-8 md:py-14 lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:px-12"
          >
            <div data-intro-reveal className="max-w-xl">
              <h2 className="text-3xl font-semibold tracking-tight text-balance">
                Bắt đầu với một chiếc lá rõ nét.
              </h2>
              <p className="mt-3 leading-7 text-primary-foreground">
                Tạo tài khoản để lưu lịch sử phân loại và theo dõi những mẫu bạn đã kiểm tra.
              </p>
            </div>
            <div data-intro-reveal className="flex max-w-full flex-col gap-3">
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  size="lg"
                  variant="inverse"
                  className="h-auto min-h-12 max-w-full whitespace-normal"
                  onClick={onRegister}
                >
                  Tạo tài khoản <ArrowRight aria-hidden="true" />
                </Button>
                <Button asChild size="lg" variant="outlineOnDark">
                  <a href="#try-prediction">Thử dự đoán</a>
                </Button>
              </div>
              <p className="text-sm leading-6 text-primary-foreground">
                Dự đoán ngay trên trang này, không cần tài khoản.
              </p>
            </div>
          </div>
        </section>
        <LandingPredictionSection onRequestLogin={onSaveGuestResult ?? onLogin} />
        <AndroidDownload />
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-7 text-sm text-muted-foreground sm:px-8 md:flex-row md:items-start md:justify-between lg:px-12">
          <span className="shrink-0 font-semibold text-foreground">
            Tomari · Nhật ký vườn cà chua
          </span>
          <nav aria-label="Thông tin Tomari" className="flex flex-wrap gap-4">
            <a className="underline" href="/about.html">
              Giới thiệu
            </a>
            <a className="underline" href="/privacy.html">
              Chính sách quyền riêng tư
            </a>
            <a className="underline" href="/terms.html">
              Điều khoản sử dụng
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
