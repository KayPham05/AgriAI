'use client';

import { type KeyboardEvent, useEffect, useId, useRef } from 'react';
import { useGSAP } from '@gsap/react';
import { gsap } from 'gsap';
import Image from 'next/image';
import { TOMATO_VARIETIES } from '@/data/tomatoVarieties';
import type { CropMapSelection } from './CropMap';

gsap.registerPlugin(useGSAP);
const perforations = ['a', 'b', 'c', 'd', 'e'];
const filmCopies = [-1, 0, 1];
const wrapPosition = (left: number, cycle: number) =>
  cycle + ((((left - cycle) % cycle) + cycle) % cycle);
const frameWidth = (viewport: HTMLElement) =>
  viewport.firstElementChild?.getBoundingClientRect().width ||
  viewport.clientWidth / (window.innerWidth >= 768 ? 4 : 2);

function FilmRail() {
  return (
    <div aria-hidden="true" className="crop-film-rail">
      {perforations.map((hole) => (
        <span key={hole} className="crop-film-hole" />
      ))}
    </div>
  );
}

export function CropFilmStrip({
  onSelectRegion,
  selection,
}: {
  onSelectRegion: (name: string, trigger: HTMLElement, photoId: string) => void;
  selection: CropMapSelection | null;
}) {
  const viewportRef = useRef<HTMLElement>(null);
  const draggedRef = useRef(false);
  const hintId = useId();
  const selectedIndex = TOMATO_VARIETIES.findIndex((scene) =>
    selection?.photoId ? scene.id === selection.photoId : scene.region === selection?.name,
  );

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !selection || selection.photoId || selectedIndex < 0) return;
    const step = frameWidth(viewport);
    if (!step) return;
    const cycle = step * TOMATO_VARIETIES.length;
    const inset = (viewport.clientWidth - step) / 2;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    viewport.scrollTo({
      left: Math.max(Math.ceil(cycle), Math.round(cycle + selectedIndex * step - inset)),
      behavior: reduced ? 'instant' : 'smooth',
    });
  }, [selection, selectedIndex]);

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const viewport = event.currentTarget;
    const step = frameWidth(viewport);
    if (!step) return;
    const cycle = TOMATO_VARIETIES.length;
    // Browsers round scroll offsets to pixels, but frames can have fractional widths.
    const frame = Math.round(viewport.scrollLeft / step);
    const destinations: Record<string, number> = {
      ArrowLeft: frame - 1,
      ArrowRight: frame + 1,
      Home: cycle,
      End: cycle * 2 - 1,
    };
    if (!(event.key in destinations)) return;
    event.preventDefault();
    const reduced =
      typeof window.matchMedia !== 'function' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const destination = destinations[event.key];
    const wrapped = wrapPosition(destination, cycle);
    viewport.scrollTo({
      left: wrapped * step,
      behavior: reduced || wrapped !== destination ? 'instant' : 'smooth',
    });
  };

  useGSAP(
    () => {
      const viewport = viewportRef.current;
      if (!viewport || typeof window.matchMedia !== 'function') return;
      const frames = Array.from(viewport.querySelectorAll<HTMLElement>('[data-film-frame]'));
      const tokens = getComputedStyle(viewport);
      const rise = parseFloat(tokens.getPropertyValue('--crop-film-rise'));
      const angle = parseFloat(tokens.getPropertyValue('--crop-film-angle'));
      const speed = parseFloat(tokens.getPropertyValue('--crop-film-speed'));
      if (![rise, angle, speed].every(Number.isFinite) || speed <= 0) return;
      const media = gsap.matchMedia();
      media.add(
        {
          motion: '(prefers-reduced-motion: no-preference)',
          reduced: '(prefers-reduced-motion: reduce)',
        },
        (context) => {
          const reduced = Boolean(context.conditions?.reduced);
          gsap.set(frames, { y: 0, rotation: 0 });
          const setters = frames.map((frame) => ({
            y: gsap.quickSetter(frame, 'y', 'px'),
            rotation: gsap.quickSetter(frame, 'rotation', 'deg'),
          }));
          let scheduled = 0;
          let drag: { pointerId: number; x: number; scroll: number } | null = null;
          let previousCycle = 0;
          const root = viewport.parentElement ?? viewport;
          let visible = false;
          let interacting = false;
          let disposed = false;
          let autoplay: gsap.core.Tween | null = null;
          const syncPlayback = () => {
            const hovered = window.matchMedia('(hover: hover)').matches && root.matches(':hover');
            const focused = root.contains(document.activeElement);
            if (
              reduced ||
              !visible ||
              document.hidden ||
              hovered ||
              focused ||
              interacting ||
              viewport.hasAttribute('data-film-has-selection')
            )
              autoplay?.pause();
            else autoplay?.resume();
          };
          const cycleWidth = () => frameWidth(viewport) * TOMATO_VARIETIES.length;
          const rebase = () => {
            const cycle = cycleWidth();
            if (!cycle) return;
            const current = viewport.scrollLeft;
            const next = wrapPosition(current, cycle);
            if (Math.abs(next - current) > 1) {
              viewport.scrollTo({ left: next, behavior: 'instant' });
              if (drag) drag.scroll += next - current;
            }
          };
          const update = () => {
            if (scheduled) cancelAnimationFrame(scheduled);
            scheduled = 0;
            rebase();
            if (reduced || !viewport.clientWidth) return;
            const itemWidth = frameWidth(viewport);
            // Read geometry first; the setters below only write transforms.
            const positions = frames.map((_, index) =>
              Math.max(
                -1.25,
                Math.min(
                  1.25,
                  ((index + 0.5) * itemWidth - viewport.scrollLeft - viewport.clientWidth / 2) /
                    (viewport.clientWidth / 2),
                ),
              ),
            );
            setters.forEach((setter, index) => {
              setter.y(positions[index] ** 2 * rise);
              setter.rotation(positions[index] * angle);
            });
          };
          const schedule = () => {
            if (!scheduled) scheduled = requestAnimationFrame(update);
          };
          const moveTo = (left: number) =>
            viewport.scrollTo({
              left,
              behavior: reduced ? 'instant' : 'smooth',
            });
          const pointerDown = (event: PointerEvent) => {
            interacting = true;
            syncPlayback();
            draggedRef.current = false;
            if (event.pointerType !== 'mouse' || event.button !== 0) return;
            drag = { pointerId: event.pointerId, x: event.clientX, scroll: viewport.scrollLeft };
          };
          const pointerMove = (event: PointerEvent) => {
            if (!drag || event.pointerId !== drag.pointerId || !(event.buttons & 1)) return;
            if (!draggedRef.current) {
              if (Math.abs(drag.x - event.clientX) < 5) return;
              draggedRef.current = true;
              viewport.dataset.dragging = 'true';
              viewport.setPointerCapture(event.pointerId);
              viewport.focus({ preventScroll: true });
            }
            viewport.scrollLeft = drag.scroll + drag.x - event.clientX;
            rebase();
          };
          const finishDrag = () => {
            interacting = false;
            syncPlayback();
            if (!drag) return;
            const pointerId = drag.pointerId;
            drag = null;
            delete viewport.dataset.dragging;
            if (viewport.hasPointerCapture(pointerId)) viewport.releasePointerCapture(pointerId);
            const step = frameWidth(viewport);
            if (draggedRef.current && step) moveTo(Math.round(viewport.scrollLeft / step) * step);
          };
          viewport.addEventListener('scroll', schedule, { passive: true });
          viewport.addEventListener('pointerdown', pointerDown);
          viewport.addEventListener('pointermove', pointerMove);
          window.addEventListener('pointerup', finishDrag);
          window.addEventListener('pointercancel', finishDrag);
          viewport.addEventListener('lostpointercapture', finishDrag);
          const focusOut = () =>
            queueMicrotask(() => {
              if (!disposed) syncPlayback();
            });
          root.addEventListener('pointerenter', syncPlayback);
          root.addEventListener('pointerleave', syncPlayback);
          root.addEventListener('focusin', syncPlayback);
          root.addEventListener('focusout', focusOut);
          document.addEventListener('visibilitychange', syncPlayback);
          const selectionObserver = new MutationObserver(syncPlayback);
          selectionObserver.observe(viewport, {
            attributes: true,
            attributeFilter: ['data-film-has-selection'],
          });
          const resize = () => {
            const cycle = cycleWidth();
            if (!cycle) return;
            const priorCycle = previousCycle || cycle;
            const phase = (wrapPosition(viewport.scrollLeft, priorCycle) - priorCycle) / priorCycle;
            viewport.scrollTo({ left: cycle * (1 + phase), behavior: 'instant' });
            previousCycle = cycle;
            if (drag && viewport.hasPointerCapture(drag.pointerId))
              viewport.releasePointerCapture(drag.pointerId);
            drag = null;
            delete viewport.dataset.dragging;
            schedule();
          };
          const observer = new ResizeObserver(resize);
          observer.observe(viewport);
          resize();
          update();
          if (!reduced) {
            const phase = { value: 0 };
            let previousPhase = 0;
            let remainder = 0;
            autoplay = gsap.to(phase, {
              value: 1,
              duration: 1,
              repeat: -1,
              ease: 'none',
              paused: true,
              onUpdate: () => {
                const difference = phase.value - previousPhase;
                previousPhase = phase.value;
                // Retain subpixel travel: some browsers round each scrollLeft assignment.
                remainder += (difference < 0 ? difference + 1 : difference) * speed;
                const travel = Math.floor(remainder);
                if (!travel) return;
                remainder -= travel;
                viewport.scrollLeft += travel;
                schedule();
              },
            });
          }
          const visibilityObserver = new IntersectionObserver((entries) => {
            visible = entries.some((entry) => entry.isIntersecting);
            syncPlayback();
          });
          visibilityObserver.observe(viewport);
          return () => {
            disposed = true;
            autoplay?.kill();
            selectionObserver.disconnect();
            visibilityObserver.disconnect();
            root.removeEventListener('pointerenter', syncPlayback);
            root.removeEventListener('pointerleave', syncPlayback);
            root.removeEventListener('focusin', syncPlayback);
            root.removeEventListener('focusout', focusOut);
            document.removeEventListener('visibilitychange', syncPlayback);
            viewport.removeEventListener('scroll', schedule);
            viewport.removeEventListener('pointerdown', pointerDown);
            viewport.removeEventListener('pointermove', pointerMove);
            window.removeEventListener('pointerup', finishDrag);
            window.removeEventListener('pointercancel', finishDrag);
            viewport.removeEventListener('lostpointercapture', finishDrag);
            observer.disconnect();
            cancelAnimationFrame(scheduled);
            if (drag && viewport.hasPointerCapture(drag.pointerId))
              viewport.releasePointerCapture(drag.pointerId);
            delete viewport.dataset.dragging;
          };
        },
      );
      return () => media.revert();
    },
    { scope: viewportRef },
  );

  return (
    <div className="mt-10 min-w-0">
      <section
        ref={viewportRef}
        aria-label="Dải ảnh cây trồng"
        aria-describedby={hintId}
        data-film-has-selection={selection ? '' : undefined}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Scrollable gallery requires keyboard focus for arrow/Home/End navigation.
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className="crop-film-viewport flex cursor-grab items-start overflow-x-auto overflow-y-hidden py-5 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {filmCopies.flatMap((copy) =>
          TOMATO_VARIETIES.map((scene, index) => (
            <figure
              key={`${copy}-${scene.id}`}
              aria-hidden={copy !== 0 ? true : undefined}
              className="crop-film-cell relative min-w-0"
            >
              <div data-film-frame className="crop-film-frame rounded-lg">
                <FilmRail />
                <button
                  type="button"
                  tabIndex={copy === 0 ? undefined : -1}
                  aria-label={`Xem ${scene.name} tại ${scene.region}`}
                  aria-pressed={index === selectedIndex}
                  className="block w-full cursor-pointer rounded-sm hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white aria-pressed:ring-2 aria-pressed:ring-white/80 motion-safe:transition-[opacity,translate,box-shadow] motion-safe:aria-pressed:-translate-y-1"
                  onClick={(event) => {
                    if (event.detail && draggedRef.current) return;
                    const trigger = copy === 0 ? event.currentTarget : viewportRef.current;
                    if (trigger) onSelectRegion(scene.region, trigger, scene.id);
                  }}
                >
                  <Image
                    src={scene.imageSrc}
                    alt={copy === 0 ? scene.imageAlt : ''}
                    width={240}
                    height={180}
                    draggable={false}
                    sizes="(min-width: 1280px) 112px, (min-width: 768px) 25vw, 50vw"
                    className="aspect-[4/3] w-full rounded-sm object-cover"
                  />
                </button>
                <FilmRail />
              </div>
              <figcaption className="sr-only">
                {scene.name} · {scene.region}
              </figcaption>
            </figure>
          )),
        )}
      </section>
      <p id={hintId} className="sr-only">
        Chọn ảnh để mở vùng trồng trên bản đồ. Kéo hoặc vuốt ngang, hoặc dùng phím mũi tên trái,
        phải, Home hoặc End khi dải ảnh được chọn.
      </p>
      <details className="mt-3 text-sm text-muted-foreground">
        <summary className="w-fit cursor-pointer rounded-sm text-primary focus-visible:outline-2">
          Các loại cà chua và nguồn ảnh
        </summary>
        <p className="mt-2">
          Ảnh minh họa hình dáng và màu quả, đã thu nhỏ và cắt theo khung phim.
        </p>
        <ul className="mt-3 space-y-3">
          {TOMATO_VARIETIES.map((scene) => (
            <li key={scene.id}>
              <p className="font-medium text-foreground">
                {scene.name} · {scene.region}
              </p>
              <p>
                <a className="underline underline-offset-2" href={scene.growingSource}>
                  Vùng trồng
                </a>
                {' · '}
                <a className="underline underline-offset-2" href={scene.photoSource}>
                  Ảnh của {scene.photographer} ({scene.license})
                </a>
              </p>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
