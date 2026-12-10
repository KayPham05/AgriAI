import type { BrowserContext, Page, Route } from '@playwright/test';
import {
  CREATED_AT,
  type Json,
  makeAgriculturalProfile,
  makeDisease,
  makeHistoryItem,
  makePair,
  makePlant,
  makePredictionDto,
  pngBytes,
} from './factories';

// Port of `ApiStub` in `git show HEAD:frontend/tests/browser/e2e/support.py`.
// Branch order matches `_handle` so the two can be diffed side by side.

export type RecordedRequest = {
  method: string;
  path: string;
  query: Record<string, string[]>;
  headers: Record<string, string>;
  jsonBody: unknown;
};

export type StubResponse = {
  status: number;
  json?: unknown;
  body?: string | Buffer;
  contentType?: string;
};

export type CustomHandler = (route: Route, request: RecordedRequest) => Promise<void> | void;

export type ApiStubState = {
  user: Json | null;
  plants: Json[];
  diseases: Json[];
  medicines: Json[];
  knowledgeDocuments: Json[];
  pairs: Json[];
  history: Json[];
  predictionDetails: Record<string, Json>;
  agriculturalProfiles: Json[];
  profilePredictions: Record<string, Json[]>;
  adminUsers: Json[];
  adminImages: Json[];
  adminSessions: Json[];
  twoFactorEnabled: boolean;
  nextPredictionSeq: number;
  nextProfileSeq: number;
};

const UNAUTHORIZED = { message: 'Unauthorized' };
const NOT_FOUND = { message: 'Not found' };

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function first(query: Record<string, string[]>, key: string, fallback = ''): string {
  return query[key]?.[0] || fallback;
}

function lastSegment(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0');
}

function respond(status: number, json?: unknown): StubResponse {
  return { status, json };
}

function noContent(): StubResponse {
  return { status: 204, body: '' };
}

function findById(items: Json[], id: string): Json | undefined {
  return items.find((item) => item.id === id);
}

function foundOrNotFound(found: Json | undefined): StubResponse {
  return found ? respond(200, found) : respond(404, NOT_FOUND);
}

/** Mirrors Python `urllib.parse.parse_qs`: blank values are dropped. */
export function parseQuery(search: string): Record<string, string[]> {
  const query: Record<string, string[]> = {};
  for (const [key, value] of new URLSearchParams(search)) {
    if (value === '') continue;
    query[key] = [...(query[key] ?? []), value];
  }
  return query;
}

export class ApiStub implements ApiStubState {
  user: Json | null;
  plants: Json[];
  diseases: Json[];
  medicines: Json[];
  knowledgeDocuments: Json[];
  pairs: Json[];
  history: Json[];
  predictionDetails: Record<string, Json>;
  agriculturalProfiles: Json[];
  profilePredictions: Record<string, Json[]>;
  adminUsers: Json[];
  adminImages: Json[];
  adminSessions: Json[];
  twoFactorEnabled: boolean;
  nextPredictionSeq: number;
  nextProfileSeq: number;
  readonly requests: RecordedRequest[] = [];
  private readonly customHandlers = new Map<string, CustomHandler>();

  constructor(state: Partial<ApiStubState> = {}) {
    this.user = state.user ?? null;
    this.plants = state.plants ?? [makePlant()];
    this.diseases = state.diseases ?? [makeDisease()];
    this.medicines = state.medicines ?? [];
    this.knowledgeDocuments = state.knowledgeDocuments ?? [];
    this.history = state.history ?? [];
    this.predictionDetails = state.predictionDetails ?? {};
    this.agriculturalProfiles = state.agriculturalProfiles ?? [];
    this.profilePredictions = state.profilePredictions ?? {};
    this.adminUsers = state.adminUsers ?? [];
    this.adminImages = state.adminImages ?? [];
    this.adminSessions = state.adminSessions ?? [];
    this.twoFactorEnabled = state.twoFactorEnabled ?? false;
    this.nextPredictionSeq = state.nextPredictionSeq ?? 1;
    this.nextProfileSeq = state.nextProfileSeq ?? 1;
    this.pairs = state.pairs ?? [];
    if (this.pairs.length === 0 && this.plants.length > 0 && this.diseases.length > 0) {
      this.pairs = [makePair(this.plants[0], this.diseases[0])];
    }
  }

  on(method: string, path: string, handler: CustomHandler): void {
    this.customHandlers.set(`${method.toUpperCase()} ${path}`, handler);
  }

  async mount(target: Page | BrowserContext): Promise<void> {
    await target.route('**/api/**', async (route) => {
      const request = this.record(route);
      const handler = this.customHandlers.get(`${request.method} ${request.path}`);
      if (handler) {
        await handler(route, request);
        return;
      }
      const response = this.dispatch(request);
      await route.fulfill({
        status: response.status,
        json: response.json,
        body: response.body,
        contentType: response.contentType,
      });
    });
  }

  private record(route: Route): RecordedRequest {
    const request = route.request();
    const url = new URL(request.url());
    let jsonBody: unknown = null;
    const postData = request.postData();
    if (postData) {
      try {
        jsonBody = JSON.parse(postData);
      } catch {
        jsonBody = postData;
      }
    }
    const recorded: RecordedRequest = {
      method: request.method().toUpperCase(),
      path: url.pathname,
      query: parseQuery(url.search),
      headers: Object.fromEntries(
        Object.entries(request.headers()).map(([key, value]) => [key.toLowerCase(), value]),
      ),
      jsonBody,
    };
    this.requests.push(recorded);
    return recorded;
  }

  /** Pure request dispatch (custom handlers excluded); mutates stub state like the Python original. */
  dispatch(request: RecordedRequest): StubResponse {
    const { path, method, query } = request;
    const body = isRecord(request.jsonBody) ? request.jsonBody : {};

    // Auth & profile
    if (path === '/api/auth/me' && method === 'GET') {
      return this.user === null ? respond(401, UNAUTHORIZED) : respond(200, this.user);
    }
    if (path === '/api/auth/logout' && method === 'POST') return noContent();
    if (path === '/api/auth/forgot-password' && method === 'POST')
      return respond(200, { ok: true });
    if (path === '/api/auth/reset-password/verify' && method === 'POST') {
      return respond(200, { ok: true });
    }
    if (path === '/api/auth/reset-password' && method === 'POST') return respond(200, { ok: true });
    if (path === '/api/auth/two-factor' && method === 'GET') {
      return respond(200, { enabled: this.twoFactorEnabled });
    }
    if (path === '/api/auth/two-factor/setup' && method === 'POST') {
      return respond(200, { challengeId: '2fa-challenge-1' });
    }
    if (path === '/api/auth/two-factor/setup/verify' && method === 'POST') {
      this.twoFactorEnabled = first(query, 'enabled', 'true').toLowerCase() === 'true';
      return respond(200, { enabled: this.twoFactorEnabled });
    }
    if (path === '/api/users/profile' && method === 'GET') {
      return this.user ? respond(200, this.user) : respond(401, UNAUTHORIZED);
    }
    if (path === '/api/users/profile' && method === 'PUT') {
      if (this.user === null) return respond(401, UNAUTHORIZED);
      const fullName = String(body.fullName ?? '').trim();
      this.user = { ...this.user, fullName, updatedAt: CREATED_AT };
      return respond(200, this.user);
    }
    if (path === '/api/users/avatar' && method === 'POST') {
      if (this.user === null) return respond(401, UNAUTHORIZED);
      this.user = {
        ...this.user,
        avatarUrl: '/images/agriai-leaf-mark.png',
        updatedAt: CREATED_AT,
      };
      return respond(200, this.user);
    }
    if (path === '/api/users/change-password/code' && method === 'POST') {
      return respond(200, { challengeId: 'pw-change-1' });
    }
    if (path === '/api/users/change-password' && method === 'POST') return noContent();
    if (path === '/api/users/notifications' && method === 'GET') {
      return respond(200, {
        items: [],
        pageNumber: 1,
        pageSize: 20,
        totalCount: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPreviousPage: false,
      });
    }

    // Catalog
    if (path === '/api/plants' && method === 'GET') return respond(200, this.plants);
    if (path === '/api/plants' && method === 'POST') {
      const createdPlant = makePlant({
        id: `11111111-1111-4111-8111-${pad(this.plants.length + 10, 12)}`,
        name: String(body.name || 'Plant E2E'),
        vietnameseName: String(body.vietnameseName || 'Cây E2E'),
        scientificName: String(body.scientificName || 'E2E plantus'),
        description: String(body.description || 'Mô tả cây E2E'),
      });
      this.plants.unshift(createdPlant);
      return respond(201, createdPlant);
    }
    if (path.startsWith('/api/plants/') && method === 'GET') {
      return foundOrNotFound(findById(this.plants, lastSegment(path)));
    }
    if (path === '/api/diseases' && method === 'GET') return respond(200, this.diseases);
    if (path.startsWith('/api/diseases/') && method === 'GET') {
      return foundOrNotFound(findById(this.diseases, lastSegment(path)));
    }
    if (
      (path === '/api/plant-diseases' || path === '/api/admin/plant-diseases') &&
      method === 'GET'
    ) {
      return respond(200, this.paged(this.pairs, query, 100));
    }
    if (path.startsWith('/api/admin/catalog/plants/') && method === 'DELETE') {
      const id = lastSegment(path);
      this.plants = this.plants.filter((item) => item.id !== id);
      return noContent();
    }
    if (path === '/api/medicines' && method === 'GET') {
      return respond(200, this.paged(this.filterCatalog(this.medicines, query), query));
    }
    if (path.startsWith('/api/medicines/') && method === 'GET') {
      return foundOrNotFound(findById(this.medicines, lastSegment(path)));
    }
    if (path === '/api/knowledge-documents' && method === 'GET') {
      return respond(200, this.paged(this.filterCatalog(this.knowledgeDocuments, query), query));
    }
    if (path.startsWith('/api/knowledge-documents/') && method === 'GET') {
      return foundOrNotFound(findById(this.knowledgeDocuments, lastSegment(path)));
    }

    // Predictions & history
    if (path === '/api/predictions' && method === 'GET') {
      const profileId = first(query, 'agriculturalProfileId');
      const items = profileId ? (this.profilePredictions[profileId] ?? []) : this.history;
      return respond(200, this.paged(items, query, 100));
    }
    if (path === '/api/predictions' && method === 'POST') {
      const isAuthenticated = 'authorization' in request.headers;
      const predictionId = `pred-${pad(this.nextPredictionSeq, 2)}`;
      this.nextPredictionSeq += 1;
      const dto = makePredictionDto({
        predictionId,
        confidence: 0.94,
        plant: this.plants[0] ?? makePlant(),
        disease: this.diseases[0] ?? makeDisease(),
        guestToken: isAuthenticated ? null : `guest-tok-${predictionId}`,
      });
      this.predictionDetails[predictionId] = dto;
      if (isAuthenticated) {
        this.history.unshift(makeHistoryItem({ predictionId, confidence: 0.94 }));
      }
      return respond(isAuthenticated ? 201 : 200, dto);
    }
    if (
      path.startsWith('/api/predictions/') &&
      path.includes('/agricultural-profile/') &&
      method === 'DELETE'
    ) {
      const parts = path.split('/');
      const predictionId = parts[3];
      const profileId = parts[5];
      this.profilePredictions[profileId] = (this.profilePredictions[profileId] ?? []).filter(
        (item) => item.id !== predictionId,
      );
      for (const profile of this.agriculturalProfiles) {
        if (profile.id === profileId) {
          profile.predictionCount = Math.max(0, Number(profile.predictionCount) - 1);
        }
      }
      return noContent();
    }
    if (
      path.startsWith('/api/predictions/') &&
      path.endsWith('/agricultural-profile') &&
      method === 'PUT'
    ) {
      const predictionId = path.split('/')[3];
      const profileId = String(body.agriculturalProfileId ?? '');
      const item = findById(this.history, predictionId) ?? makeHistoryItem({ predictionId });
      this.profilePredictions[profileId] = [item, ...(this.profilePredictions[profileId] ?? [])];
      for (const profile of this.agriculturalProfiles) {
        if (profile.id === profileId) profile.predictionCount = Number(profile.predictionCount) + 1;
      }
      return noContent();
    }
    if (path.startsWith('/api/predictions/') && method === 'GET') {
      const detail = this.predictionDetails[lastSegment(path)];
      return detail ? respond(200, detail) : respond(404, { message: 'Không tìm thấy bản ghi.' });
    }
    if (path.startsWith('/api/predictions/') && method === 'DELETE') {
      const predictionId = lastSegment(path);
      this.history = this.history.filter((item) => item.id !== predictionId);
      delete this.predictionDetails[predictionId];
      return noContent();
    }

    // Agricultural profiles
    if (path === '/api/agricultural-profiles' && method === 'GET') {
      return respond(200, this.agriculturalProfiles);
    }
    if (path === '/api/agricultural-profiles' && method === 'POST') {
      const profileId = `agri-${pad(this.nextProfileSeq, 2)}`;
      this.nextProfileSeq += 1;
      const created = makeAgriculturalProfile({
        profileId,
        userId: String(this.user?.id ?? 'user-01'),
        name: 'name' in body ? String(body.name) : 'Hồ sơ mới',
        description: (body.description as string | null | undefined) ?? null,
        predictionCount: 0,
      });
      this.agriculturalProfiles.unshift(created);
      return respond(201, created);
    }
    if (path.startsWith('/api/agricultural-profiles/') && method === 'PUT') {
      const profileId = lastSegment(path);
      const index = this.agriculturalProfiles.findIndex((item) => item.id === profileId);
      if (index === -1) return respond(404, NOT_FOUND);
      const profile = this.agriculturalProfiles[index];
      const updated = {
        ...profile,
        name: 'name' in body ? body.name : profile.name,
        description: body.description ?? null,
        updatedAt: CREATED_AT,
      };
      this.agriculturalProfiles[index] = updated;
      return respond(200, updated);
    }
    if (path.startsWith('/api/agricultural-profiles/') && method === 'DELETE') {
      const profileId = lastSegment(path);
      this.agriculturalProfiles = this.agriculturalProfiles.filter((item) => item.id !== profileId);
      delete this.profilePredictions[profileId];
      return noContent();
    }

    // Admin endpoints
    if (path === '/api/admin/users' && method === 'GET') {
      return respond(200, this.paged(this.filterAdmin(this.adminUsers, query), query, 10));
    }
    if (path.startsWith('/api/admin/users/') && path.endsWith('/status') && method === 'PUT') {
      const userId = path.split('/')[4];
      for (const user of this.adminUsers) {
        if (user.id === userId) {
          user.isActive = 'isActive' in body ? Boolean(body.isActive) : true;
          user.lockReason = body.reason ?? null;
        }
      }
      return respond(200, { ok: true });
    }
    if (
      path.startsWith('/api/admin/users/') &&
      (path.endsWith('/logout-all') || path.endsWith('/warnings')) &&
      method === 'POST'
    ) {
      const userId = path.split('/')[4];
      if (path.endsWith('/logout-all')) {
        for (const session of this.adminSessions) {
          if (session.userId === userId && session.status === 'Active') {
            session.status = 'Ended';
            session.endedAt = CREATED_AT;
          }
        }
      }
      return respond(200, { ok: true });
    }
    if (path === '/api/admin/images' && method === 'GET') {
      return respond(200, this.paged(this.filterAdmin(this.adminImages, query), query, 10));
    }
    if (path.startsWith('/api/admin/images/') && path.endsWith('/content') && method === 'GET') {
      return { status: 200, contentType: 'image/png', body: pngBytes(64, 64) };
    }
    if (path.startsWith('/api/admin/images/') && path.endsWith('/warnings') && method === 'POST') {
      return respond(200, { ok: true });
    }
    if (path.startsWith('/api/admin/images/') && method === 'DELETE') {
      const imageId = path.split('/')[4];
      for (const image of this.adminImages) {
        if (image.id === imageId) {
          image.status = 'Deleted';
          image.imageUrl = null;
        }
      }
      return noContent();
    }
    if (path === '/api/admin/sessions' && method === 'GET') {
      return respond(200, this.paged(this.filterAdmin(this.adminSessions, query), query, 10));
    }

    return respond(200, []);
  }

  private filterCatalog(items: Json[], query: Record<string, string[]>): Json[] {
    const search = first(query, 'search').trim().toLowerCase();
    const plantId = first(query, 'plantId');
    const diseaseId = first(query, 'diseaseId');
    const fields = [
      'productName',
      'activeIngredient',
      'title',
      'content',
      'name',
      'vietnameseName',
    ];
    return items.filter((item) => {
      const haystack = fields
        .map((key) => String(item[key] || ''))
        .join(' ')
        .toLowerCase();
      if (search && !haystack.includes(search)) return false;
      const plantIds = (item.plantIds as string[] | undefined) ?? [];
      if (plantId && item.plantId !== plantId && !plantIds.includes(plantId)) return false;
      const diseaseIds = (item.diseaseIds as string[] | undefined) ?? [];
      if (diseaseId && item.diseaseId !== diseaseId && !diseaseIds.includes(diseaseId)) {
        return false;
      }
      return true;
    });
  }

  private filterAdmin(items: Json[], query: Record<string, string[]>): Json[] {
    const search = first(query, 'search').trim().toLowerCase();
    if (!search) return items;
    return items.filter((item) =>
      `${item.fullName ?? ''} ${item.userName ?? ''} ${item.email ?? ''} ${item.userEmail ?? ''}`
        .toLowerCase()
        .includes(search),
    );
  }

  private paged(items: Json[], query: Record<string, string[]>, defaultSize = 20): Json {
    const pageNumber = Math.max(1, Number.parseInt(first(query, 'pageNumber', '1'), 10));
    const pageSize = Math.max(
      1,
      Number.parseInt(first(query, 'pageSize', String(defaultSize)), 10),
    );
    const totalCount = items.length;
    const start = (pageNumber - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize),
      pageNumber,
      pageSize,
      totalCount,
      totalPages: Math.max(0, Math.floor((totalCount + pageSize - 1) / pageSize)),
      hasNextPage: pageNumber * pageSize < totalCount,
      hasPreviousPage: pageNumber > 1,
    };
  }
}
