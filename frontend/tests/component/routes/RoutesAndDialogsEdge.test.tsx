import { Suspense } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import KnowledgeIndexPage from '@/app/(website)/(application)/knowledge/page';
import KnowledgeDetailRedirectPage from '@/app/(website)/(application)/knowledge/[id]/page';
import { CreateAgriculturalProfileDialog } from '@/components/agricultural-profile/CreateAgriculturalProfileDialog';
import { SavePredictionProfileDialog } from '@/components/agricultural-profile/SavePredictionProfileDialog';
import { SearchableCatalogSelect } from '@/features/knowledge/SearchableCatalogSelect';
import { PlantDetailRoute } from '@/features/plants/PlantDetailRoute';
import * as navHook from '@/hooks/useAppNavigation';
import * as appContexts from '@/providers/AppContexts';
import type { AgriculturalProfile } from '@/services/agriculturalProfileApi';
import * as knowledgeApi from '@/services/knowledgeApi';
import * as predictionApi from '@/services/predictionApi';

const routerReplace = vi.fn();
const nextRedirect = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: routerReplace, push: vi.fn(), back: vi.fn() }),
  redirect: (url: string) => {
    nextRedirect(url);
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));

vi.mock('@/views/PlantDetailPage', () => ({
  PlantDetailPage: ({
    plant,
    onBack,
    onSelectDisease,
    onDiagnosePlant,
  }: {
    plant: { name: string };
    onBack: () => void;
    onSelectDisease: (id: string) => void;
    onDiagnosePlant: () => void;
  }) => (
    <div>
      <span>Plant: {plant.name}</span>
      <button type="button" onClick={onBack}>
        Back
      </button>
      <button type="button" onClick={() => onSelectDisease('d-1')}>
        Pick Disease 1
      </button>
      <button type="button" onClick={() => onSelectDisease('missing-d')}>
        Pick Missing Disease
      </button>
      <button type="button" onClick={onDiagnosePlant}>
        Diagnose
      </button>
    </div>
  ),
}));

describe('Knowledge redirect pages', () => {
  afterEach(() => {
    routerReplace.mockReset();
    nextRedirect.mockReset();
    vi.restoreAllMocks();
  });

  it('redirects /knowledge based on diseaseId or search query params', async () => {
    await expect(
      KnowledgeIndexPage({ searchParams: Promise.resolve({ diseaseId: 'early-blight' }) }),
    ).rejects.toThrow('NEXT_REDIRECT:/diseases/early-blight');
    expect(nextRedirect).toHaveBeenLastCalledWith('/diseases/early-blight');

    await expect(
      KnowledgeIndexPage({ searchParams: Promise.resolve({ diseaseId: '../bad', search: 'lá' }) }),
    ).rejects.toThrow('NEXT_REDIRECT:/diseases?search=l%C3%A1');
    expect(nextRedirect).toHaveBeenLastCalledWith('/diseases?search=l%C3%A1');

    await expect(
      KnowledgeIndexPage({ searchParams: Promise.resolve({ search: ['a', 'b'] }) }),
    ).rejects.toThrow('NEXT_REDIRECT:/diseases');
    expect(nextRedirect).toHaveBeenLastCalledWith('/diseases');
  });

  it('redirects /knowledge/[id] to single matching active disease, or /diseases on ambiguity/error', async () => {
    const reqSpy = vi.spyOn(knowledgeApi, 'catalogRequest');
    const pairsSpy = vi.spyOn(knowledgeApi, 'loadAllPairs');

    // Case 1: single unique active disease -> /diseases/d-1
    reqSpy.mockResolvedValueOnce({
      id: 'doc-1',
      plantDiseaseIds: ['pd-1', 'pd-inactive'],
    } as unknown as knowledgeApi.CatalogRecord);
    pairsSpy.mockResolvedValueOnce([
      { id: 'pd-1', diseaseId: 'd-1', isActive: true, diseaseIsActive: true, plantIsActive: true },
      {
        id: 'pd-inactive',
        diseaseId: 'd-2',
        isActive: false,
        diseaseIsActive: true,
        plantIsActive: true,
      },
    ] as unknown as knowledgeApi.PlantDiseasePair[]);

    const p1 = Promise.resolve({ id: 'doc-1' });
    let view!: ReturnType<typeof render>;
    await act(async () => {
      view = render(
        <Suspense fallback={null}>
          <KnowledgeDetailRedirectPage params={p1} />
        </Suspense>,
      );
    });
    await waitFor(() => expect(routerReplace).toHaveBeenCalledWith('/diseases/d-1'));

    // Case 2: multiple active diseases -> /diseases
    reqSpy.mockResolvedValueOnce({
      id: 'doc-2',
      plantDiseaseIds: ['pd-1', 'pd-2'],
    } as unknown as knowledgeApi.CatalogRecord);
    pairsSpy.mockResolvedValueOnce([
      { id: 'pd-1', diseaseId: 'd-1', isActive: true },
      { id: 'pd-2', diseaseId: 'd-2', isActive: true },
    ] as unknown as knowledgeApi.PlantDiseasePair[]);
    const p2 = Promise.resolve({ id: 'doc-2' });
    await act(async () => {
      view.rerender(
        <Suspense fallback={null}>
          <KnowledgeDetailRedirectPage params={p2} />
        </Suspense>,
      );
    });
    await waitFor(() => expect(routerReplace).toHaveBeenCalledWith('/diseases'));

    // Case 3: API error -> /diseases
    reqSpy.mockRejectedValueOnce(new Error('404'));
    pairsSpy.mockResolvedValueOnce([]);
    const p3 = Promise.resolve({ id: 'doc-3' });
    await act(async () => {
      view.rerender(
        <Suspense fallback={null}>
          <KnowledgeDetailRedirectPage params={p3} />
        </Suspense>,
      );
    });
    await waitFor(() => expect(routerReplace).toHaveBeenCalledTimes(3));
  });
});

describe('PlantDetailRoute', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders MissingCatalogItem when plant is not found and delegates navigation when found', async () => {
    const user = userEvent.setup();
    const navigate = vi.fn();
    const selectDisease = vi.fn();
    const diagnose = vi.fn();

    vi.spyOn(navHook, 'useAppNavigation').mockReturnValue({
      navigate,
      selectDisease,
      diagnose,
    } as unknown as ReturnType<typeof navHook.useAppNavigation>);

    vi.spyOn(appContexts, 'useCatalog').mockReturnValue({
      plants: [{ id: 'p-1', backendId: 'bp-1', name: 'Cà chua' }],
      diseases: [{ id: 'd-1', backendId: 'bd-1', name: 'Cháy lá sớm' }],
    } as unknown as ReturnType<typeof appContexts.useCatalog>);

    const { rerender } = render(<PlantDetailRoute id="unknown" />);
    expect(screen.queryByText('Plant: Cà chua')).not.toBeInTheDocument();

    rerender(<PlantDetailRoute id="bp-1" />);
    expect(screen.getByText('Plant: Cà chua')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(navigate).toHaveBeenCalledWith('plants');
    await user.click(screen.getByRole('button', { name: 'Pick Disease 1' }));
    expect(selectDisease).toHaveBeenCalledWith(expect.objectContaining({ id: 'd-1' }));
    await user.click(screen.getByRole('button', { name: 'Pick Missing Disease' }));
    expect(selectDisease).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Diagnose' }));
    expect(diagnose).toHaveBeenCalledTimes(1);
  });
});

describe('SavePredictionProfileDialog and CreateAgriculturalProfileDialog', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const sampleProfile: AgriculturalProfile = {
    id: 'prof-1',
    name: 'Vườn cà chua A',
    area: 100,
    areaUnit: 'm2',
    location: 'Đà Lạt',
    notes: '',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: null,
  } as unknown as AgriculturalProfile;

  it('handles empty profiles, inline create errors/cancel/success, and save errors/success in SavePredictionProfileDialog', async () => {
    const user = userEvent.setup();
    const onCreate = vi
      .fn()
      .mockRejectedValueOnce(new Error('Tên trùng'))
      .mockRejectedValueOnce('raw-create-err')
      .mockResolvedValueOnce(sampleProfile);
    const onSaved = vi.fn();
    const onClose = vi.fn();
    vi.spyOn(predictionApi, 'assignPredictionProfile')
      .mockRejectedValueOnce(new Error('Lỗi lưu'))
      .mockRejectedValueOnce('raw-save-err')
      .mockResolvedValueOnce(undefined);

    const { rerender } = render(
      <SavePredictionProfileDialog
        predictionId="pred-1"
        token="jwt"
        profiles={[]}
        ownerName="Farmer"
        onCreate={onCreate}
        onSaved={onSaved}
        onClose={onClose}
      />,
    );

    expect(screen.getByText(/Bạn chưa có hồ sơ nông nghiệp/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Thêm hồ sơ mới' }));
    expect(screen.getByRole('heading', { name: 'Thêm hồ sơ mới' })).toBeInTheDocument();

    const nameInput = screen.getByLabelText(/Tên hồ sơ/);
    fireEvent.change(nameInput, { target: { value: 'Vườn cà chua A' } });
    await user.click(screen.getByRole('button', { name: /Tạo hồ sơ|Lưu hồ sơ/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tên trùng');

    await user.click(screen.getByRole('button', { name: /Tạo hồ sơ|Lưu hồ sơ/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không thể tạo hồ sơ. Vui lòng thử lại.',
    );

    await user.click(screen.getByRole('button', { name: /Tạo hồ sơ|Lưu hồ sơ/ }));
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(3));

    // Rerender with newly created profile in list and test save errors + success
    rerender(
      <SavePredictionProfileDialog
        predictionId="pred-1"
        token="jwt"
        profiles={[sampleProfile]}
        initialProfileId={sampleProfile.id}
        ownerName="Farmer"
        onCreate={onCreate}
        onSaved={onSaved}
        onClose={onClose}
      />,
    );

    const saveBtn = screen.getByRole('button', { name: 'Lưu vào hồ sơ' });
    await user.click(saveBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent('Lỗi lưu');

    await user.click(saveBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không thể lưu kết quả. Vui lòng thử lại.',
    );

    await user.click(saveBtn);
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(sampleProfile));
    expect(onClose).toHaveBeenCalled();
  });

  it('handles create errors and success in CreateAgriculturalProfileDialog', async () => {
    const user = userEvent.setup();
    const onCreate = vi
      .fn()
      .mockRejectedValueOnce(new Error('Vượt giới hạn'))
      .mockRejectedValueOnce('raw-err')
      .mockResolvedValueOnce(sampleProfile);
    const onCreated = vi.fn();
    const onClose = vi.fn();

    render(
      <CreateAgriculturalProfileDialog
        ownerName="Farmer"
        onCreate={onCreate}
        onCreated={onCreated}
        onClose={onClose}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Tên hồ sơ/), { target: { value: 'Vườn B' } });
    await user.click(screen.getByRole('button', { name: /Tạo hồ sơ|Lưu hồ sơ/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Vượt giới hạn');

    await user.click(screen.getByRole('button', { name: /Tạo hồ sơ|Lưu hồ sơ/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không thể tạo hồ sơ. Vui lòng thử lại.',
    );

    await user.click(screen.getByRole('button', { name: /Tạo hồ sơ|Lưu hồ sơ/ }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(sampleProfile));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('SearchableCatalogSelect', () => {
  it('supports search filtering, keyboard navigation (ArrowDown/ArrowUp/Enter), empty message, and option selection', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const options = [
      { id: '1', label: 'Cháy lá sớm', searchText: 'chay la som' },
      { id: '2', label: 'Mốc sương', searchText: 'moc suong' },
    ];

    render(
      <SearchableCatalogSelect
        options={options}
        value="1"
        onChange={onChange}
        label="Chọn bệnh"
        searchLabel="Tìm bệnh"
        placeholder="Chưa chọn"
        emptyMessage="Không có bệnh phù hợp"
      />,
    );

    // Open popover
    await user.click(screen.getByRole('button', { name: 'Chọn bệnh' }));
    const search = screen.getByRole('combobox', { name: 'Tìm bệnh' });

    // ArrowUp wraps to last item, ArrowDown wraps to first, ArrowDown to second, Enter chooses second
    fireEvent.keyDown(search, { key: 'ArrowUp' });
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('2');

    // Re-open, filter to empty message, then click existing value (no duplicate onChange)
    await user.click(screen.getByRole('button', { name: 'Chọn bệnh' }));
    const search2 = screen.getByRole('combobox', { name: 'Tìm bệnh' });
    fireEvent.change(search2, { target: { value: 'zzzzz' } });
    expect(screen.getByText('Không có bệnh phù hợp')).toBeInTheDocument();

    fireEvent.change(search2, { target: { value: '' } });
    await user.click(screen.getByRole('option', { name: 'Cháy lá sớm' }));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
