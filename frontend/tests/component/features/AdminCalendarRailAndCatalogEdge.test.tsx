import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ViewEntrance } from '@/components/common/ViewEntrance';
import { AdminCalendar } from '@/features/admin/AdminCalendar';
import { useAdminRail } from '@/features/admin/useAdminRail';
import { CatalogImageEditor } from '@/features/knowledge/CatalogImageEditor';
import { SearchableCatalogSelect } from '@/features/knowledge/SearchableCatalogSelect';
import * as catalogApi from '@/services/catalogApi';
import * as knowledgeApi from '@/services/knowledgeApi';
import * as sessionFetchMod from '@/services/sessionFetch';
import { stubMotionTokens } from '../../helpers/motionTokens';

function AdminRailHarness({ includeSurface = true }: { includeSurface?: boolean }) {
  const { rootRef, railOpen, toggleRail } = useAdminRail();
  return (
    <div ref={rootRef}>
      {includeSurface && (
        <aside className="admin-rail">
          <div data-admin-rail-surface="" />
          <span className="admin-rail-label" hidden={!railOpen}>
            Tổng quan
          </span>
        </aside>
      )}
      <main data-admin-content="">
        <button type="button" onClick={toggleRail}>
          {railOpen ? 'Thu gọn' : 'Mở rộng'}
        </button>
      </main>
    </div>
  );
}

describe('useAdminRail and ViewEntrance motion branches', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query.includes('no-preference'),
        media: query,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('animates surface, labels, and content when rail opens and closes with layout shift', async () => {
    const user = userEvent.setup();
    stubMotionTokens({
      '--admin-rail-duration': '0.25',
      '--admin-rail-label-offset': '8',
    });

    let openPhase = false;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.hasAttribute('data-admin-content')) {
        return {
          left: openPhase ? 240 : 80,
          width: 800,
          top: 0,
          right: 1040,
          bottom: 600,
          height: 600,
          x: openPhase ? 240 : 80,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
      }
      if (this.hasAttribute('data-admin-rail-surface') || this.classList.contains('admin-rail')) {
        return {
          left: 0,
          width: openPhase ? 240 : 80,
          top: 0,
          right: openPhase ? 240 : 80,
          bottom: 600,
          height: 600,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return {
        left: 0,
        width: 0,
        top: 0,
        right: 0,
        bottom: 0,
        height: 0,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    });

    const { rerender } = render(<AdminRailHarness includeSurface />);

    // Open rail (triggers surface + label + content tweens)
    openPhase = false;
    const toggleBtn = screen.getByRole('button', { name: 'Mở rộng' });
    openPhase = true;
    await user.click(toggleBtn);
    expect(screen.getByRole('button', { name: 'Thu gọn' })).toBeInTheDocument();

    // Flip layout between click and render: record left=240 before click, 80 after
    let calls = 0;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.hasAttribute('data-admin-content')) {
        calls += 1;
        const left = calls === 1 ? 80 : 240;
        return {
          left,
          width: 800,
          top: 0,
          right: left + 800,
          bottom: 600,
          height: 600,
          x: left,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
      }
      if (this.hasAttribute('data-admin-rail-surface') || this.classList.contains('admin-rail')) {
        return {
          left: 0,
          width: 120,
          top: 0,
          right: 120,
          bottom: 600,
          height: 600,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return new DOMRect();
    });

    // Close rail (railOpen becomes false, skips label animation)
    await user.click(screen.getByRole('button', { name: 'Thu gọn' }));
    expect(screen.getByRole('button', { name: 'Mở rộng' })).toBeInTheDocument();

    // Open again with distinct before/after rect so railOpen=true path runs with distance != 0
    calls = 0;
    await user.click(screen.getByRole('button', { name: 'Mở rộng' }));
    expect(screen.getByRole('button', { name: 'Thu gọn' })).toBeInTheDocument();

    // Without rail/surface element
    calls = 0;
    rerender(<AdminRailHarness includeSurface={false} />);
    await user.click(screen.getByRole('button', { name: 'Thu gọn' }));
    expect(screen.getByRole('button', { name: 'Mở rộng' })).toBeInTheDocument();
  });

  it('animates ViewEntrance when motion tokens exist and skips when missing', () => {
    const first = render(
      <ViewEntrance>
        <p>No tokens</p>
      </ViewEntrance>,
    );
    expect(screen.getByText('No tokens')).toBeInTheDocument();
    first.unmount();

    stubMotionTokens({
      '--view-enter-distance': '14',
      '--view-enter-duration': '0.25',
    });
    render(
      <ViewEntrance>
        <p>With tokens</p>
      </ViewEntrance>,
    );
    expect(screen.getByText('With tokens')).toBeInTheDocument();
  });
});

describe('AdminCalendar full mode coverage', () => {
  it('supports read-only mode, month mode, year mode, navigation, and reset buttons', async () => {
    const user = userEvent.setup();

    // Read-only mode without onFilterChange
    const ro = render(<AdminCalendar today="2026-06-15" />);
    expect(screen.getByRole('heading', { name: 'Tháng 6, 2026' })).toBeInTheDocument();
    expect(screen.getByText('15').closest('time')).toHaveAttribute('aria-current', 'date');
    await user.click(screen.getByRole('button', { name: 'Tháng trước' }));
    expect(screen.getByRole('heading', { name: 'Tháng 5, 2026' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Về tháng hiện tại' }));
    expect(screen.getByRole('heading', { name: 'Tháng 6, 2026' })).toBeInTheDocument();
    ro.unmount();

    // Interactive mode
    const onFilterChange = vi.fn();
    render(
      <AdminCalendar
        today="2026-06-15"
        filter={{ mode: 'month', value: '2026-05' }}
        onFilterChange={onFilterChange}
      />,
    );

    // Month mode: toggle open -> navigate prev/next year -> reset -> pick month
    await user.click(screen.getByRole('button', { name: 'Chọn tháng' }));
    expect(screen.getByRole('button', { name: 'Năm trước' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Năm trước' }));
    expect(screen.getByRole('heading', { name: 'Năm 2025' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Năm sau' }));
    expect(screen.getByRole('heading', { name: 'Năm 2026' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Về năm hiện tại' }));
    expect(onFilterChange).toHaveBeenLastCalledWith({ mode: 'month', value: '2026-06' });
    await user.click(screen.getByRole('button', { name: 'Tháng 5/2026' }));
    expect(onFilterChange).toHaveBeenLastCalledWith({ mode: 'month', value: '2026-05' });

    // Toggle month mode open and closed directly
    await user.click(screen.getByRole('button', { name: 'Chọn tháng' }));
    await user.click(screen.getByRole('button', { name: 'Chọn tháng' }));

    // Year mode: navigate 12 years back/forward -> reset -> pick year -> toggle close
    await user.click(screen.getByRole('button', { name: 'Chọn năm' }));
    await user.click(screen.getByRole('button', { name: '12 năm trước' }));
    await user.click(screen.getByRole('button', { name: '12 năm sau' }));
    await user.click(screen.getByRole('button', { name: 'Về nhóm năm hiện tại' }));
    expect(onFilterChange).toHaveBeenLastCalledWith({ mode: 'year', value: '2026' });
    await user.click(screen.getByRole('button', { name: 'Năm 2025' }));
    expect(onFilterChange).toHaveBeenLastCalledWith({ mode: 'year', value: '2025' });

    // Toggle year mode open and closed directly
    await user.click(screen.getByRole('button', { name: 'Chọn năm' }));
    await user.click(screen.getByRole('button', { name: 'Chọn năm' }));
  });
});

describe('CatalogImageEditor edge branches', () => {
  beforeEach(() => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:catalog-img');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('handles unsaved records, failed saved preview fetch, invalid file, upload error, and remove for plants/medicines', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onBusyChange = vi.fn();
    const onDirtyChange = vi.fn();

    // Unsaved record without id
    const unsaved = render(
      <CatalogImageEditor
        kind="plants"
        record={{ id: '', imageUrl: null } as unknown as knowledgeApi.CatalogRecord}
        token="jwt"
        disabled={false}
        onChange={onChange}
        onBusyChange={onBusyChange}
        onDirtyChange={onDirtyChange}
      />,
    );
    expect(
      screen.getByText('Lưu nội dung để tạo mục mới, sau đó tải ảnh lên tại đây.'),
    ).toBeInTheDocument();
    unsaved.unmount();

    // Saved record with imageUrl where fetch returns 404 -> error state
    vi.spyOn(sessionFetchMod, 'sessionFetch').mockResolvedValueOnce(
      new Response('missing', { status: 404 }),
    );
    const reqSpy = vi
      .spyOn(knowledgeApi, 'catalogRequest')
      .mockRejectedValueOnce(new Error('Tải lên thất bại'))
      .mockResolvedValueOnce({ imageUrl: '' });

    const { rerender } = render(
      <CatalogImageEditor
        kind="plants"
        record={
          {
            id: 'plant-1',
            imageUrl: '/api/catalog/plants/plant-1/image',
          } as unknown as knowledgeApi.CatalogRecord
        }
        token="jwt"
        disabled={false}
        onChange={onChange}
        onBusyChange={onBusyChange}
        onDirtyChange={onDirtyChange}
      />,
    );
    expect(await screen.findByText('Không tải được ảnh đã lưu')).toBeInTheDocument();

    // Invalid file type triggers validation error
    const fileInput = screen.getByLabelText('Chọn ảnh cây trồng') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File(['bad'], 'doc.txt', { type: 'text/plain' })] },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chọn ảnh JPG hoặc PNG không quá 5 MB.',
    );

    // Empty selection (candidate === undefined) is ignored
    fireEvent.change(fileInput, { target: { files: [] } });

    // Valid file -> save error -> clear selection
    fireEvent.change(fileInput, {
      target: { files: [new File(['img'], 'tomato.png', { type: 'image/png' })] },
    });
    await user.click(screen.getByRole('button', { name: 'Lưu ảnh' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tải lên thất bại');
    await user.click(screen.getByRole('button', { name: 'Bỏ chọn' }));
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);

    // Remove uploaded image for plants
    await user.click(screen.getByRole('button', { name: 'Gỡ ảnh đã tải' }));
    await user.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByText('Đã gỡ ảnh tải lên.')).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledWith(null);

    // Medicines packaging remove + successful blob fetch revoked on unmount
    vi.spyOn(sessionFetchMod, 'sessionFetch').mockResolvedValueOnce(
      new Response(new Blob(['png'], { type: 'image/png' }), { status: 200 }),
    );
    reqSpy.mockResolvedValueOnce({ imageUrl: '' });
    rerender(
      <CatalogImageEditor
        kind="medicines"
        record={
          {
            id: 'med-1',
            imageUrl: '/api/catalog/medicines/med-1/image',
          } as unknown as knowledgeApi.CatalogRecord
        }
        token="jwt"
        disabled={false}
        onChange={onChange}
        onBusyChange={onBusyChange}
        onDirtyChange={onDirtyChange}
      />,
    );
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: 'Gỡ ảnh bao bì' }));
    await user.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByText('Đã gỡ ảnh bao bì.')).toBeInTheDocument();
  });
});

describe('SearchableCatalogSelect keyboard & empty branches', () => {
  it('navigates options with ArrowDown/ArrowUp/Enter, ignores composing and same selection, and shows empty state', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <SearchableCatalogSelect
        options={[
          { id: '1', label: 'Cà chua' },
          { id: '2', label: 'Cháy lá sớm' },
          { id: '3', label: 'Đốm lá' },
        ]}
        value="1"
        onChange={onChange}
        label="Chọn mục"
        searchLabel="Tìm mục"
        placeholder="Chọn..."
        emptyMessage="Không có mục phù hợp"
      />,
    );

    // Open popover
    await user.click(screen.getByRole('button', { name: 'Chọn mục' }));
    const search = screen.getByRole('combobox', { name: 'Tìm mục' });

    // ArrowUp from -1 wraps to last item (index 2), ArrowUp moves to index 1, Enter selects '2'
    fireEvent.keyDown(search, { key: 'ArrowUp' });
    fireEvent.keyDown(search, { key: 'ArrowUp' });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('2');

    // Reopen -> ArrowDown selects index 0 ('1', already selected -> onChange not called again)
    await user.click(screen.getByRole('button', { name: 'Chọn mục' }));
    const search2 = screen.getByRole('combobox', { name: 'Tìm mục' });
    fireEvent.keyDown(search2, { key: 'ArrowDown' });
    fireEvent.keyDown(search2, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledTimes(1);

    // Reopen -> filter to empty -> ArrowDown on empty options & emptyMessage shown
    await user.click(screen.getByRole('button', { name: 'Chọn mục' }));
    const search3 = screen.getByRole('combobox', { name: 'Tìm mục' });
    await user.type(search3, 'zzzzz');
    expect(screen.getByText('Không có mục phù hợp')).toBeInTheDocument();
    fireEvent.keyDown(search3, { key: 'ArrowDown' });
    fireEvent.keyDown(search3, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('catalogApi edge branches', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('maps unknown plants without template, filters inactive records, throws on HTTP error, and splits disease fields', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              id: 'p-inactive',
              name: 'InactivePlant',
              vietnameseName: null,
              scientificName: null,
              description: null,
              imageUrl: null,
              isActive: false,
              createdAt: '2026-01-01T00:00:00Z',
            },
            {
              id: 'p-unknown',
              name: 'Dragon_Fruit',
              vietnameseName: null,
              scientificName: null,
              description: null,
              imageUrl: null,
              isActive: true,
              createdAt: '2026-01-01T00:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(new Response('err', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              id: 'd-early',
              name: 'Chay_la_som',
              vietnameseName: 'Cháy lá sớm',
              description: 'Bệnh nấm phổ biến.',
              symptoms: 'Đốm nâu; Vòng đồng tâm',
              treatment: 'Phun thuốc đặc trị.\nCắt bỏ lá bệnh',
              prevention: '  ',
              imageUrl: '/api/catalog/diseases/d-early/image',
              isActive: true,
              createdAt: '2026-01-01T00:00:00Z',
            },
            {
              id: 'd-mite',
              name: 'Nhen_do',
              vietnameseName: null,
              description: null,
              symptoms: null,
              treatment: null,
              prevention: null,
              imageUrl: null,
              isActive: true,
              createdAt: '2026-01-01T00:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const plants = await catalogApi.getPlants();
    expect(plants).toHaveLength(1);
    expect(plants[0]?.name).toBe('Dragon_Fruit');
    expect(plants[0]?.description).toBe('Thông tin cây trồng từ hệ thống AgriAI.');

    await expect(catalogApi.getPlants()).rejects.toThrow('Backend trả về lỗi 503.');

    const diseases = await catalogApi.getDiseases();
    const earlyBlight = diseases.find((d) => d.id.includes('early-blight'));
    expect(earlyBlight?.backendId).toBe('d-early');
    expect(earlyBlight?.symptoms).toEqual(['Đốm nâu', 'Vòng đồng tâm']);
    expect(earlyBlight?.management).toEqual(['Phun thuốc đặc trị', 'Cắt bỏ lá bệnh']);
  });
});
