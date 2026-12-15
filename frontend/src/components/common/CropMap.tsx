'use client';

import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { useGSAP } from '@gsap/react';
import { gsap } from 'gsap';
import Image from 'next/image';
import { ArrowRight, ExternalLink, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardAction,
  CardDescription,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SelectionFeedback } from '@/components/common/SelectionFeedback';
import { CropMapCanvas } from '@/components/common/CropMapCanvas';
import { CROP_REGIONS, type CropRegion } from '@/data/cropRegions';
import type { Plant } from '@/types';

gsap.registerPlugin(useGSAP);

export interface CropMapSelection {
  id: string;
  name: string;
  photoId?: string;
}

interface CropMapProps {
  plants: Plant[];
  regionData?: CropRegion[];
  onSelectPlant?: (plant: Plant) => void;
  children?:
    | ReactNode
    | ((
        selectRegion: (name: string, trigger: HTMLElement, photoId: string) => void,
        selection: CropMapSelection | null,
      ) => ReactNode);
}

function CropMapHeroLayout({
  children,
  info,
  map,
  open,
  name,
  description,
  onClose,
  triggerRef,
}: {
  children: ReactNode;
  info: ReactNode;
  map: ReactNode;
  open: boolean;
  name: string;
  description: string;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLElement | null>;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useGSAP(
    () => {
      const root = rootRef.current;
      const panel = root?.querySelector('[data-map-hero-panel]');
      if (!open || !root || !panel || typeof window.matchMedia !== 'function') return;
      const tokens = getComputedStyle(root);
      const duration = parseFloat(tokens.getPropertyValue('--view-enter-duration'));
      const distance = parseFloat(tokens.getPropertyValue('--view-enter-distance'));
      const panelScale = parseFloat(tokens.getPropertyValue('--crop-map-dialog-enter-scale'));
      if (![duration, distance, panelScale].every(Number.isFinite)) return;
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          panel,
          { opacity: 0, scaleX: panelScale, x: distance, transformOrigin: 'right center' },
          {
            opacity: 1,
            scaleX: 1,
            x: 0,
            duration,
            ease: 'power3.out',
            clearProps: 'opacity,transform,transformOrigin',
          },
        );
      });
      return () => media.revert();
    },
    { scope: rootRef, dependencies: [open], revertOnUpdate: true },
  );

  useEffect(() => {
    if (!open) {
      triggerRef.current?.focus({ preventScroll: true });
      return;
    }
    // GSAP reveals the panel on its next frame; hidden controls cannot receive focus.
    const focusFrame = requestAnimationFrame(() => {
      closeRef.current?.focus({ preventScroll: true });
    });
    const handleEscape = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !document.querySelector('[role="dialog"]')
      )
        onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open, onClose, triggerRef]);

  return (
    <div
      ref={rootRef}
      className="crop-map-hero-layout mx-auto grid max-w-7xl grid-cols-2 items-start gap-3 px-4 pt-6 pb-10 sm:gap-6 sm:px-8 sm:pt-8 lg:gap-12 lg:px-12 lg:pb-16"
    >
      <div className="min-w-0 max-w-xl md:pt-4 lg:pt-12">
        <div data-map-hero-copy className="min-w-0">
          {children}
        </div>
        <section data-map-hero-panel aria-label={name} hidden={!open} className="mt-5 min-w-0">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2 className="text-xl font-semibold text-primary">{name}</h2>
              </CardTitle>
              <CardDescription>{description}</CardDescription>
              <CardAction>
                <Button
                  ref={closeRef}
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Đóng thông tin địa điểm"
                  onClick={onClose}
                >
                  <X aria-hidden="true" />
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent>{info}</CardContent>
          </Card>
        </section>
      </div>
      <div className="min-w-0">{map}</div>
    </div>
  );
}

function CropMapDialogMotion({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const root = rootRef.current;
      const dialog = root?.closest('[data-slot="dialog-content"]');
      if (!root || !dialog || typeof window.matchMedia !== 'function') return;
      const tokens = getComputedStyle(root);
      const duration = parseFloat(tokens.getPropertyValue('--view-enter-duration'));
      const distance = parseFloat(tokens.getPropertyValue('--view-enter-distance'));
      const opacity = parseFloat(tokens.getPropertyValue('--selection-enter-opacity'));
      const scale = parseFloat(tokens.getPropertyValue('--crop-map-dialog-enter-scale'));
      if (![duration, distance, opacity, scale].every(Number.isFinite)) return;
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        const timeline = gsap.timeline({ defaults: { duration, ease: 'power3.out' } });
        timeline
          .fromTo(
            dialog,
            { scaleX: scale, transformOrigin: 'right center' },
            { scaleX: 1, clearProps: 'transform,transformOrigin' },
            0,
          )
          .fromTo(
            root.querySelector('[data-crop-map-info]'),
            { x: distance, opacity },
            { x: 0, opacity: 1, clearProps: 'transform,opacity' },
            0,
          )
          .fromTo(
            root.querySelector('[data-crop-map-detail]'),
            { x: distance, opacity },
            { x: 0, opacity: 1, clearProps: 'transform,opacity' },
            0,
          );
      });
      return () => media.revert();
    },
    { scope: rootRef },
  );
  return (
    <div ref={rootRef} className="flex min-h-0 flex-col gap-4">
      {children}
    </div>
  );
}

export function CropMap({
  plants,
  regionData = CROP_REGIONS,
  onSelectPlant,
  children,
}: CropMapProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [selection, setSelection] = useState<CropMapSelection | null>(null);
  const selectedRegionId = selection?.id ?? null;
  const closeDetails = useCallback(() => {
    setDetailsOpen(false);
    setSelection(null);
  }, []);
  const [selectedPlantId, setSelectedPlantId] = useState<string | null>(null);
  const plantsById = new Map(plants.map((plant) => [plant.id, plant]));
  const regions = regionData
    .map((region) => ({
      ...region,
      crops: region.crops.filter((crop) => plantsById.has(crop.plantId)),
    }))
    .filter((region) => region.crops.length > 0 || region.tomatoGallery?.varieties.length);

  useGSAP(
    (_context, contextSafe) => {
      const root = mapRef.current;
      if (!root || !contextSafe || typeof window.matchMedia !== 'function') return;
      const tokens = getComputedStyle(root);
      const distance = parseFloat(tokens.getPropertyValue('--view-enter-distance'));
      const duration = parseFloat(tokens.getPropertyValue('--view-enter-duration'));
      const stagger = parseFloat(tokens.getPropertyValue('--selection-enter-stagger'));
      const opacity = parseFloat(tokens.getPropertyValue('--selection-enter-opacity'));
      if (![distance, duration, stagger, opacity].every(Number.isFinite)) return;

      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        let entrance: gsap.core.Timeline | undefined;
        const reveal = contextSafe(() => {
          const pins = Array.from(root.querySelectorAll<HTMLElement>('[data-crop-map-pin]'));
          pins.sort((a, b) => Number(b.dataset.latitude) - Number(a.dataset.latitude));
          entrance = gsap.timeline({ defaults: { duration, ease: 'power3.out' } });
          entrance
            .fromTo(
              root.querySelector('svg'),
              { opacity, y: distance },
              { opacity: 1, y: 0, clearProps: 'opacity,transform' },
            )
            .fromTo(
              pins,
              { opacity, y: distance },
              { opacity: 1, y: 0, stagger, clearProps: 'opacity,transform' },
              '<',
            );
        });

        // Start only when the map is visible, including the stacked mobile hero.
        if (typeof IntersectionObserver !== 'function') {
          reveal();
          return () => entrance?.revert();
        }
        const observer = new IntersectionObserver((entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          observer.disconnect();
          reveal();
        });
        observer.observe(root);
        return () => {
          observer.disconnect();
          entrance?.revert();
        };
      });
      return () => media.revert();
    },
    { scope: mapRef },
  );

  useGSAP(
    () => {
      const root = mapRef.current;
      if (!root || !selectedRegionId || typeof window.matchMedia !== 'function') return;
      const pin = root.querySelector('[aria-pressed="true"] [data-crop-map-feedback]');
      if (!pin) return;
      const tokens = getComputedStyle(root);
      const distance = parseFloat(tokens.getPropertyValue('--selection-enter-distance'));
      const duration = parseFloat(tokens.getPropertyValue('--selection-enter-duration'));
      if (![distance, duration].every(Number.isFinite)) return;
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          pin,
          { y: -distance / 2 },
          { y: 0, duration, ease: 'power3.out', overwrite: 'auto', clearProps: 'transform' },
        );
      });
      return () => media.revert();
    },
    { scope: mapRef, dependencies: [selectedRegionId], revertOnUpdate: true },
  );

  if (regions.length === 0) return null;

  const selectedRegion = regions.find((region) => region.id === selectedRegionId) ?? regions[0];
  const selectedCrop =
    selectedRegion.crops.find((crop) => crop.plantId === selectedPlantId) ??
    selectedRegion.crops[0];
  const selectedPlant = selectedCrop && plantsById.get(selectedCrop.plantId);
  const gallery = selectedRegion.tomatoGallery;
  const description = gallery?.locality ?? 'Cây trồng tiêu biểu tại địa phương';
  const selectRegion = (region: CropRegion, trigger: HTMLElement, photoId?: string) => {
    if (!detailsOpen || children) triggerRef.current = trigger;
    setSelection({ id: region.id, name: region.name, photoId });
    setSelectedPlantId(region.crops[0]?.plantId ?? null);
    setDetailsOpen(true);
  };
  const selectRegionByName = (name: string, trigger: HTMLElement, photoId: string) => {
    const region = regions.find((candidate) => candidate.name === name);
    if (region) selectRegion(region, trigger, photoId);
  };

  const map = (
    <section aria-label="Bản đồ cây trồng Việt Nam" className="min-w-0">
      <figure className="min-w-0">
        <CropMapCanvas
          containerRef={mapRef}
          regions={regions}
          plantsById={plantsById}
          selectedRegionId={selectedRegionId}
          detailsOpen={detailsOpen}
          onRegionSelect={selectRegion}
          inlineDetails={Boolean(children)}
        />
      </figure>
    </section>
  );
  const info = gallery ? (
    <div data-crop-map-info className="min-w-0">
      <SelectionFeedback selectionKey={selectedRegion.id} mode="results" className="min-w-0">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {gallery.varieties.map((variety) => (
            <article
              key={variety.id}
              className="min-w-0 overflow-hidden rounded-lg border border-border"
            >
              <Image
                src={variety.imageSrc}
                alt={variety.imageAlt}
                width={320}
                height={240}
                sizes="(min-width: 1024px) 240px, (min-width: 640px) 25vw, 45vw"
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="space-y-1 p-2 sm:p-3">
                <h3 className="text-sm font-semibold leading-snug">{variety.name}</h3>
                <a
                  href={variety.growingSource}
                  className="text-xs text-primary underline underline-offset-2"
                >
                  Nguồn vùng trồng
                </a>
              </div>
            </article>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Ảnh minh họa</p>
      </SelectionFeedback>
    </div>
  ) : selectedPlant && selectedCrop ? (
    <div data-crop-map-info className="min-w-0">
      <SelectionFeedback
        selectionKey={`${selectedRegion.id}:${selectedPlant.id}`}
        mode="preview"
        className="min-w-0"
      >
        {selectedRegion.crops.length > 1 ? (
          <fieldset className="flex flex-wrap gap-2" aria-label="Cây tại địa điểm">
            {selectedRegion.crops.map((crop) => {
              const plant = plantsById.get(crop.plantId);
              if (!plant) return null;
              return (
                <Button
                  key={crop.plantId}
                  type="button"
                  variant={crop.plantId === selectedCrop.plantId ? 'default' : 'outline'}
                  aria-pressed={crop.plantId === selectedCrop.plantId}
                  onClick={() => setSelectedPlantId(crop.plantId)}
                >
                  {plant.name}
                </Button>
              );
            })}
          </fieldset>
        ) : null}

        <div className="mt-6 grid gap-5">
          <Image
            data-selection-photo
            src={selectedPlant.imageUrl}
            alt={`Ảnh minh họa cây ${selectedPlant.name}`}
            width={480}
            height={480}
            className="aspect-[4/3] w-full rounded-media object-cover"
          />
          <div data-selection-copy className="min-w-0">
            <h4 className="text-xl font-semibold text-foreground">{selectedPlant.name}</h4>
            <p className="mt-1 text-sm italic text-muted-foreground">
              {selectedPlant.scientificName}
            </p>
            <p className="mt-4 text-sm font-semibold text-primary">{selectedCrop.locality}</p>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{selectedCrop.context}</p>
            <a
              href={selectedCrop.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Mở nguồn vùng trồng trong tab mới"
              className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Nguồn vùng trồng <ExternalLink aria-hidden="true" className="size-4" />
            </a>
          </div>
        </div>
        {onSelectPlant ? (
          <Button
            className="mt-6"
            onClick={() => {
              setDetailsOpen(false);
              onSelectPlant(selectedPlant);
            }}
          >
            Xem cây trong cẩm nang <ArrowRight data-icon="inline-end" aria-hidden="true" />
          </Button>
        ) : null}
      </SelectionFeedback>
    </div>
  ) : null;

  if (children)
    return (
      <CropMapHeroLayout
        info={info}
        map={map}
        open={detailsOpen}
        name={selectedRegion.name}
        description={description}
        onClose={closeDetails}
        triggerRef={triggerRef}
      >
        {typeof children === 'function' ? children(selectRegionByName, selection) : children}
      </CropMapHeroLayout>
    );

  return (
    <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
      {map}
      <DialogContent
        className="flex max-h-(--crop-map-dialog-max-height) flex-col overflow-hidden sm:max-w-(--crop-map-dialog-width) data-open:animate-none data-closed:animate-none"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
      >
        <CropMapDialogMotion>
          <DialogHeader>
            <DialogTitle className="text-primary">{selectedRegion.name}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="grid min-h-0 gap-6 overflow-y-auto md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
            {info}
            <section
              data-crop-map-detail
              aria-label="Chọn địa điểm trên bản đồ"
              className="min-w-0 py-3 md:sticky md:top-0 md:self-start"
            >
              <CropMapCanvas
                variant="details"
                regions={regions}
                plantsById={plantsById}
                selectedRegionId={selectedRegionId}
                onRegionSelect={selectRegion}
              />
            </section>
          </div>
        </CropMapDialogMotion>
      </DialogContent>
    </Dialog>
  );
}
