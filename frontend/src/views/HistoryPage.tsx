import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { Checkbox } from '@/components/ui/checkbox';
import type { AgriculturalProfile } from '@/services/agriculturalProfileApi';
import { useState } from 'react';
import Image from 'next/image';
import { PrivateImage } from '@/components/common/PrivateImage';
import { CROP_PHOTOS } from '@/data/cropPhotos';
import { LayoutGrid, List, Trash2, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SearchField, FilterSelect, EmptyResults } from '@/components/common/CatalogControls';
import type { DiagnosisResult } from '../types';
import { DeleteConfirmModal } from '../components/modals/DeleteConfirmModal';

interface HistoryViewProps {
  history: DiagnosisResult[];
  profiles?: AgriculturalProfile[];
  onSelectResult: (result: DiagnosisResult) => void;
  onDeleteResult: (id: string) => void;
  onNavigateDiagnose: () => void;
}

export function HistoryPage({
  history,
  profiles = [],
  onSelectResult,
  onDeleteResult,
  onNavigateDiagnose,
}: HistoryViewProps) {
  const [profileIds, setProfileIds] = useState<string[]>([]);
  const [draftIds, setDraftIds] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const activeProfiles = profiles.filter((profile) => profileIds.includes(profile.id));
  const [search, setSearch] = useState('');
  const [plant, setPlant] = useState('Tất cả');
  const [result, setResult] = useState('All');
  const [view, setView] = useState<'cards' | 'list'>('list');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const options = ['Tất cả', ...new Set(history.map((item) => item.plant))].map((value) => ({
    value,
    label: value,
  }));
  const filtered = history.filter(
    (item) =>
      (activeProfiles.length === 0 ||
        activeProfiles.some((profile) => profile.id === item.agriculturalProfileId)) &&
      (plant === 'Tất cả' || item.plant === plant) &&
      (result === 'All' || (result === 'Healthy' ? item.isHealthy : !item.isHealthy)) &&
      [item.plant, item.prediction].some((value) =>
        value.toLowerCase().includes(search.toLowerCase()),
      ),
  );

  const profileNameById = new Map(profiles.map((profile) => [profile.id, profile.name]));
  const hasGroupedRecords = filtered.some((item) => Boolean(item.agriculturalProfileId));
  const recordGroups = hasGroupedRecords
    ? [
        {
          id: 'attached',
          title: 'Đã gắn hồ sơ',
          items: filtered.filter((item) => Boolean(item.agriculturalProfileId)),
        },
        {
          id: 'standalone',
          title: 'Chẩn đoán đơn',
          items: filtered.filter((item) => !item.agriculturalProfileId),
        },
      ].filter((group) => group.items.length > 0)
    : [{ id: 'all', title: null as string | null, items: filtered }];

  return (
    <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:px-12">
      <header className="flex flex-col items-start justify-between gap-5 border-b border-border pb-7 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Lịch sử chẩn đoán
          </h1>
          <p className="mt-2 text-muted-foreground">
            {history.length} lần đã lưu · Xem lại ảnh lá và kết quả phân loại.
          </p>
        </div>
        <Button className="rounded-full px-6" onClick={onNavigateDiagnose}>
          Kiểm tra lá <ArrowRight />
        </Button>
      </header>
      {profiles.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Sheet
            open={filterOpen}
            onOpenChange={(open) => {
              if (open) setDraftIds(activeProfiles.map((profile) => profile.id));
              setFilterOpen(open);
            }}
          >
            <SheetTrigger asChild>
              <Button variant="secondary" className="rounded-full px-5">
                {activeProfiles.length > 0
                  ? `Bộ lọc hồ sơ (${activeProfiles.length})`
                  : 'Bộ lọc hồ sơ'}
              </Button>
            </SheetTrigger>
            <SheetContent
              side="bottom"
              className="mx-auto max-h-[80dvh] max-w-xl overflow-y-auto rounded-t-media p-6"
            >
              <SheetHeader>
                <SheetTitle>Chọn hồ sơ</SheetTitle>
                <SheetDescription>Lọc các lần chẩn đoán theo luống đã lưu.</SheetDescription>
              </SheetHeader>
              {profiles.map((profile) => (
                <label
                  key={profile.id}
                  htmlFor={`history-profile-${profile.id}`}
                  className="flex min-h-11 items-center gap-3"
                >
                  <Checkbox
                    id={`history-profile-${profile.id}`}
                    checked={draftIds.includes(profile.id)}
                    onCheckedChange={(checked) =>
                      setDraftIds((ids) =>
                        checked === true
                          ? [...ids, profile.id]
                          : ids.filter((id) => id !== profile.id),
                      )
                    }
                  />
                  {profile.name}
                </label>
              ))}
              <div className="flex justify-between gap-3">
                <Button variant="ghost" onClick={() => setDraftIds([])}>
                  Xóa lọc
                </Button>
                <Button
                  onClick={() => {
                    setProfileIds(draftIds);
                    setFilterOpen(false);
                  }}
                >
                  Áp dụng
                </Button>
              </div>
            </SheetContent>
          </Sheet>
          {activeProfiles.map((profile) => (
            <Button
              key={profile.id}
              variant="secondary"
              className="rounded-full px-4"
              aria-label={`Bỏ lọc ${profile.name}`}
              onClick={() => setProfileIds((ids) => ids.filter((id) => id !== profile.id))}
            >
              {profile.name} ×
            </Button>
          ))}
          {activeProfiles.length > 0 && (
            <Button
              variant="ghost"
              className="rounded-full font-semibold text-(--tomari-result-score)"
              onClick={() => setProfileIds([])}
            >
              Xóa tất cả
            </Button>
          )}
        </div>
      )}
      {history.length > 0 && (
        <div className="my-8 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
          <SearchField
            id="history-search"
            label="Tìm cây hoặc tên bệnh"
            value={search}
            onChange={setSearch}
          />
          <FilterSelect
            id="history-plant"
            label="Cây trồng"
            value={plant}
            options={options}
            onChange={setPlant}
          />
          <FilterSelect
            id="history-result"
            label="Kết quả"
            value={result}
            onChange={setResult}
            options={[
              { value: 'All', label: 'Tất cả kết quả' },
              { value: 'Healthy', label: 'Dự đoán khỏe mạnh' },
              { value: 'Diseased', label: 'Dự đoán có bệnh' },
            ]}
          />
          <fieldset className="flex min-w-0 gap-1" aria-label="Cách hiển thị">
            <Button
              variant={view === 'list' ? 'secondary' : 'ghost'}
              size="icon"
              aria-label="Dạng danh sách"
              aria-pressed={view === 'list'}
              onClick={() => setView('list')}
            >
              <List />
            </Button>
            <Button
              variant={view === 'cards' ? 'secondary' : 'ghost'}
              size="icon"
              aria-label="Dạng lưới"
              aria-pressed={view === 'cards'}
              onClick={() => setView('cards')}
            >
              <LayoutGrid />
            </Button>
          </fieldset>
        </div>
      )}
      {history.length === 0 ? (
        <div className="mt-8 grid overflow-hidden rounded-media bg-surface-muted md:grid-cols-2">
          <Image
            src={CROP_PHOTOS.tomato.imageSrc}
            alt={CROP_PHOTOS.tomato.imageAlt}
            width={1536}
            height={1024}
            sizes="(min-width: 1280px) 592px, (min-width: 768px) 50vw, 100vw"
            className="aspect-[4/3] size-full max-h-80 object-cover"
          />
          <div className="flex flex-col justify-center p-6 sm:p-10">
            <h2 className="text-2xl font-semibold text-primary">Chưa có mẫu nào được lưu</h2>
            <p className="mt-3 max-w-sm leading-7 text-muted-foreground">
              Bắt đầu với một ảnh lá. Bạn có thể xem lại kết quả tại đây.
            </p>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyResults
          title="Không tìm thấy kết quả phù hợp"
          onReset={() => {
            setSearch('');
            setProfileIds([]);
            setPlant('Tất cả');
            setResult('All');
          }}
        />
      ) : (
        <div className="space-y-8">
          {recordGroups.map((group) => (
            <section key={group.id} className="space-y-3">
              {group.title && (
                <h2 className="text-xl font-semibold text-foreground">{group.title}</h2>
              )}
              <div
                className={
                  view === 'cards' ? 'grid gap-6 md:grid-cols-2 lg:grid-cols-3' : 'grid gap-3'
                }
              >
                {group.items.map((item) => {
                  const profileName = item.agriculturalProfileId
                    ? profileNameById.get(item.agriculturalProfileId)
                    : undefined;
                  const confidenceLabel = `${(item.confidence * 100).toFixed(1).replace('.', ',')}%`;
                  return (
                    <article
                      key={item.id}
                      data-prediction-id={item.id}
                      data-catalog-lift=""
                      className={
                        view === 'cards'
                          ? 'overflow-hidden rounded-[16px] border border-border bg-surface'
                          : 'flex flex-wrap items-center gap-4 rounded-[16px] border border-border bg-surface p-3.5'
                      }
                    >
                      <Button
                        variant="ghost"
                        className={
                          view === 'cards'
                            ? 'h-auto w-full rounded-none p-0'
                            : 'h-20 w-24 shrink-0 overflow-hidden rounded-[10px] p-0'
                        }
                        onClick={() => onSelectResult(item)}
                        aria-label={`Xem kết quả ${item.prediction}`}
                      >
                        <PrivateImage
                          unoptimized
                          width={640}
                          height={480}
                          src={item.originalImageUrl}
                          alt={item.prediction}
                          loading="lazy"
                          className={
                            view === 'cards'
                              ? 'aspect-[4/3] w-full object-cover'
                              : 'size-full object-cover'
                          }
                        />
                      </Button>
                      <div className={view === 'cards' ? 'space-y-2 p-5' : 'min-w-0 flex-1'}>
                        <h3 className="break-words text-lg font-semibold text-foreground">
                          {item.prediction}
                        </h3>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {item.plant} · {item.timestamp}
                          {profileName ? ` · ${profileName}` : ''}
                        </p>
                        {item.isDemo && (
                          <p className="mt-1 text-xs font-medium text-foreground">
                            Dữ liệu minh họa
                          </p>
                        )}
                      </div>
                      <div
                        className={
                          view === 'cards'
                            ? 'flex items-center justify-between gap-2 px-5 pb-5'
                            : 'flex w-full items-center justify-end gap-3 sm:w-auto'
                        }
                      >
                        <span className="text-xl font-semibold tabular-nums text-(--tomari-result-score)">
                          {confidenceLabel}
                        </span>
                        <Button
                          data-card-target=""
                          variant="secondary"
                          className="rounded-full px-5"
                          onClick={() => onSelectResult(item)}
                        >
                          Xem chi tiết
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive"
                          aria-label={`Xóa kết quả ${item.prediction}`}
                          onClick={() => setPendingDeleteId(item.id)}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
      <DeleteConfirmModal
        isOpen={pendingDeleteId !== null}
        onClose={() => setPendingDeleteId(null)}
        onConfirm={() => {
          if (pendingDeleteId) {
            onDeleteResult(pendingDeleteId);
            setPendingDeleteId(null);
          }
        }}
      />
    </div>
  );
}
