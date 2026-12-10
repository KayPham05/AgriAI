// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ApiStub, parseQuery, type RecordedRequest } from '../e2e/support/api-stub';
import {
  CREATED_AT,
  makeDisease,
  makeHistoryItem,
  makePair,
  makePlant,
  pngBytes,
} from '../e2e/support/factories';

function request(
  method: string,
  path: string,
  options: { search?: string; headers?: Record<string, string>; body?: unknown } = {},
): RecordedRequest {
  return {
    method,
    path,
    query: parseQuery(options.search ?? ''),
    headers: options.headers ?? {},
    jsonBody: options.body ?? null,
  };
}

describe('pngBytes', () => {
  it('returns a PNG whose IHDR carries the requested size', () => {
    const png = pngBytes(224, 224);

    expect(png.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
    expect(png.subarray(12, 16).toString('ascii')).toBe('IHDR');
    expect(png.readUInt32BE(16)).toBe(224);
    expect(png.readUInt32BE(20)).toBe(224);
  });
});

describe('ApiStub.dispatch', () => {
  it('derives the default pair from the first plant and disease', () => {
    const plant = makePlant();
    const disease = makeDisease();

    expect(new ApiStub({ plants: [plant], diseases: [disease] }).pairs).toEqual([
      makePair(plant, disease),
    ]);
  });

  it('returns the raw plant list and 404 for an unknown plant id', () => {
    const stub = new ApiStub();

    expect(stub.dispatch(request('GET', '/api/plants'))).toEqual({
      status: 200,
      json: stub.plants,
    });
    expect(stub.dispatch(request('GET', '/api/plants/missing')).status).toBe(404);
  });

  it('filters medicines by the search query and paginates', () => {
    const stub = new ApiStub({
      medicines: [
        { id: 'm1', productName: 'Copper Oxy', plantIds: [] },
        { id: 'm2', productName: 'Mancozeb', plantIds: [] },
      ],
    });

    const response = stub.dispatch(request('GET', '/api/medicines', { search: 'search=copper' }));

    expect(response.status).toBe(200);
    expect(response.json).toMatchObject({ totalCount: 1, pageNumber: 1, pageSize: 20 });
  });

  it('keeps guest predictions out of history but saves authenticated ones', () => {
    const stub = new ApiStub();

    const guest = stub.dispatch(request('POST', '/api/predictions'));
    expect(guest.status).toBe(200);
    expect(guest.json).toMatchObject({ id: 'pred-01', guestToken: 'guest-tok-pred-01' });
    expect(stub.history).toEqual([]);

    const authed = stub.dispatch(
      request('POST', '/api/predictions', { headers: { authorization: 'Bearer token' } }),
    );
    expect(authed.status).toBe(201);
    expect(stub.history.map((item) => item.id)).toEqual(['pred-02']);
    expect(stub.dispatch(request('GET', '/api/predictions/pred-02')).status).toBe(200);
  });

  it('deletes a prediction from history and details', () => {
    const stub = new ApiStub({
      history: [makeHistoryItem({ predictionId: 'hist-01' })],
      predictionDetails: { 'hist-01': { id: 'hist-01' } },
    });

    expect(stub.dispatch(request('DELETE', '/api/predictions/hist-01')).status).toBe(204);
    expect(stub.history).toEqual([]);
    expect(stub.dispatch(request('GET', '/api/predictions/hist-01')).status).toBe(404);
  });

  it('updates admin user status and lock reason', () => {
    const stub = new ApiStub({ adminUsers: [{ id: 'u1', isActive: true }] });

    stub.dispatch(
      request('PUT', '/api/admin/users/u1/status', { body: { isActive: false, reason: 'spam' } }),
    );

    expect(stub.adminUsers[0]).toMatchObject({ isActive: false, lockReason: 'spam' });
  });

  it('ends only the active sessions of the user on logout-all', () => {
    const stub = new ApiStub({
      adminSessions: [
        { id: 's1', userId: 'u1', status: 'Active' },
        { id: 's2', userId: 'u2', status: 'Active' },
        { id: 's3', userId: 'u1', status: 'Expired' },
      ],
    });

    stub.dispatch(request('POST', '/api/admin/users/u1/logout-all'));

    expect(stub.adminSessions.map((item) => item.status)).toEqual(['Ended', 'Active', 'Expired']);
    expect(stub.adminSessions[0].endedAt).toBe(CREATED_AT);
  });

  it('links a prediction to an agricultural profile and counts it', () => {
    const stub = new ApiStub({
      user: { id: 'user-01' },
      agriculturalProfiles: [{ id: 'agri-01', predictionCount: 0 }],
      history: [makeHistoryItem({ predictionId: 'hist-01' })],
    });

    stub.dispatch(
      request('PUT', '/api/predictions/hist-01/agricultural-profile', {
        body: { agriculturalProfileId: 'agri-01' },
      }),
    );

    expect(stub.agriculturalProfiles[0].predictionCount).toBe(1);
    const listed = stub.dispatch(
      request('GET', '/api/predictions', { search: 'agriculturalProfileId=agri-01' }),
    );
    expect(listed.json).toMatchObject({ totalCount: 1 });
  });

  it('answers unknown API paths with an empty array', () => {
    expect(new ApiStub().dispatch(request('GET', '/api/unknown'))).toEqual({
      status: 200,
      json: [],
    });
  });
});
