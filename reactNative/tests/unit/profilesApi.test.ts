import {
  fetchAgriculturalProfiles,
  parseAgriculturalProfile,
  profilesBaseUrl,
} from '@/features/profiles/fetchAgriculturalProfiles';
import {
  createAgriculturalProfile,
  deleteAgriculturalProfile,
  fetchAgriculturalProfileById,
  MAX_PROFILE_NAME_LENGTH,
  updateAgriculturalProfile,
  validateProfileForm,
} from '@/features/profiles/profileMutations';

function mockJsonResponse(status: number, body?: unknown) {
  return {
    status,
    json: jest.fn(async () => body),
  };
}

const rawProfile = {
  id: 'prof-1',
  name: '  Vườn cà chua A  ',
  description: '  Khu nhà lưới 1  ',
  predictionCount: 3,
  createdAt: '2026-12-10T00:00:00Z',
  updatedAt: '2026-12-12T00:00:00Z',
};

describe('agricultural profile helpers & validation', () => {
  it('validates origin URLs and parses profile records cleanly', () => {
    expect(profilesBaseUrl('https://api.agrivision.example', false)).toBe(
      'https://api.agrivision.example/api/agricultural-profiles',
    );
    expect(profilesBaseUrl('http://127.0.0.1:5080', true)).toBe('http://127.0.0.1:5080/api/agricultural-profiles');
    expect(profilesBaseUrl('http://127.0.0.1:5080', false)).toBeNull();
    expect(profilesBaseUrl('https://api.agrivision.example/bad', false)).toBeNull();

    expect(parseAgriculturalProfile(rawProfile)).toEqual({
      id: 'prof-1',
      name: 'Vườn cà chua A',
      description: 'Khu nhà lưới 1',
      predictionCount: 3,
      createdAt: '2026-12-10T00:00:00Z',
      updatedAt: '2026-12-12T00:00:00Z',
    });
    expect(parseAgriculturalProfile({ id: 'prof-2', name: 'Vườn B', description: '   ', predictionCount: NaN })).toEqual({
      id: 'prof-2',
      name: 'Vườn B',
      description: null,
      predictionCount: 0,
      createdAt: '',
      updatedAt: '',
    });
    expect(parseAgriculturalProfile({ id: '', name: 'No ID' })).toBeNull();
  });

  it('enforces profile form validation boundaries', () => {
    expect(validateProfileForm('   ', 'desc')).toEqual({ valid: false, nameError: 'Vui lòng nhập tên hồ sơ.' });
    expect(validateProfileForm('a'.repeat(MAX_PROFILE_NAME_LENGTH + 1), '')).toEqual({
      valid: false,
      nameError: `Tên hồ sơ tối đa ${MAX_PROFILE_NAME_LENGTH} ký tự.`,
    });
    expect(validateProfileForm('  Vườn cà chua  ', '   ')).toEqual({
      valid: true,
      payload: { name: 'Vườn cà chua', description: null },
    });
    expect(validateProfileForm('Vườn 1', '  Mùa đông  ')).toEqual({
      valid: true,
      payload: { name: 'Vườn 1', description: 'Mùa đông' },
    });
  });
});

describe('fetchAgriculturalProfiles & profileMutations', () => {
  const baseDeps = {
    readToken: async () => 'jwt-token',
    apiOrigin: 'https://api.agrivision.example',
  };

  it('fetches profile list and filters invalid entries', async () => {
    const result = await fetchAgriculturalProfiles({
      ...baseDeps,
      request: jest.fn(async () => mockJsonResponse(200, [rawProfile, { invalid: true }])),
    });
    expect(result.kind).toBe('loaded');
    if (result.kind !== 'loaded') throw new Error('Expected profiles list to load');
    expect(result.profiles).toHaveLength(1);
    expect(result.profiles[0].name).toBe('Vườn cà chua A');

    expect(
      await fetchAgriculturalProfiles({ ...baseDeps, request: jest.fn(async () => mockJsonResponse(200, { notArray: true })) }),
    ).toEqual({ kind: 'error', reason: 'service' });
    expect(
      await fetchAgriculturalProfiles({ ...baseDeps, request: jest.fn(async () => mockJsonResponse(401)) }),
    ).toEqual({ kind: 'unauthorized' });
  });

  it('supports detail fetch, create, update, and delete mutations', async () => {
    const detailRes = await fetchAgriculturalProfileById('prof-1', {
      ...baseDeps,
      request: jest.fn(async () => mockJsonResponse(200, rawProfile)),
    });
    expect(detailRes.kind).toBe('loaded');
    expect(
      await fetchAgriculturalProfileById('missing', { ...baseDeps, request: jest.fn(async () => mockJsonResponse(404)) }),
    ).toEqual({ kind: 'not-found' });
    expect(await fetchAgriculturalProfileById('  ', { ...baseDeps, request: jest.fn() })).toEqual({ kind: 'not-found' });

    const createReq = jest.fn(async (_url: string, _init: RequestInit) => mockJsonResponse(201, rawProfile));
    const created = await createAgriculturalProfile({ name: 'Vườn cà chua A', description: null }, { ...baseDeps, request: createReq });
    expect(created.kind).toBe('saved');
    expect(createReq.mock.calls[0]?.[1].method).toBe('POST');

    const updateReq = jest.fn(async (_url: string, _init: RequestInit) => mockJsonResponse(200, { ...rawProfile, name: 'Vườn cập nhật' }));
    const updated = await updateAgriculturalProfile('prof-1', { name: 'Vườn cập nhật', description: null }, { ...baseDeps, request: updateReq });
    expect(updated.kind).toBe('saved');
    if (updated.kind === 'saved') expect(updated.profile.name).toBe('Vườn cập nhật');
    expect(updateReq.mock.calls[0]?.[1].method).toBe('PUT');

    expect(
      await updateAgriculturalProfile('missing', { name: 'A', description: null }, {
        ...baseDeps,
        request: jest.fn(async () => mockJsonResponse(404)),
      }),
    ).toEqual({ kind: 'not-found' });

    const delReq = jest.fn(async (_url: string, _init: RequestInit) => mockJsonResponse(204));
    expect(await deleteAgriculturalProfile('prof-1', { ...baseDeps, request: delReq })).toEqual({ kind: 'deleted' });
    expect(delReq.mock.calls[0]?.[1].method).toBe('DELETE');
  });

  it('classifies network, timeout, unauthorized, and cancelled errors across mutations', async () => {
    expect(
      await createAgriculturalProfile({ name: 'A', description: null }, {
        ...baseDeps,
        readToken: async () => null,
        request: jest.fn(),
      }),
    ).toEqual({ kind: 'unauthorized' });

    expect(
      await deleteAgriculturalProfile('prof-1', {
        ...baseDeps,
        request: jest.fn(async () => {
          throw new Error('offline');
        }),
      }),
    ).toEqual({ kind: 'error', reason: 'network' });

    const preAborted = new AbortController();
    preAborted.abort();
    expect(
      await fetchAgriculturalProfiles({ ...baseDeps, signal: preAborted.signal, request: jest.fn() }),
    ).toEqual({ kind: 'cancelled' });

    const timedOut = await createAgriculturalProfile(
      { name: 'A', description: null },
      {
        ...baseDeps,
        timeoutMs: 15,
        request: (_url, init) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => reject(new Error('timeout')));
          }),
      },
    );
    expect(timedOut).toEqual({ kind: 'error', reason: 'timeout' });
  });
});
