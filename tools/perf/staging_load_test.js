import http from 'k6/http';
import { sleep } from 'k6';
import exec from 'k6/execution';

const BASE_URL = (__ENV.BASE_URL || 'https://staging.tomari.id.vn').replace(/\/+$/, '');
const CF_ACCESS_CLIENT_ID = (__ENV.CF_ACCESS_CLIENT_ID || '').trim();
const CF_ACCESS_CLIENT_SECRET = (__ENV.CF_ACCESS_CLIENT_SECRET || '').trim();
const TEST_IMAGE_PATH =
  __ENV.TEST_IMAGE_PATH || 'ai/tests/checkpoint/fixtures/gsmocnn_v8_demo/ca_chua_chay_la_som.jpg';
const STAGE_SECONDS = parsePositiveInt(__ENV.STAGE_SECONDS, 180, 'STAGE_SECONDS');

const STAGES = ['s1', 's2', 's3', 's4', 'rec_0_2m', 'rec_2_3m'];
const PREDICT_TIMEOUT = '35s';
const TEARDOWN_PAGE_SIZE = 100;
const TEARDOWN_MAX_PAGES = 50;
const WAF_GET_DELAY_SECONDS = 2;
const CLOCK_SKEW_BUFFER_MS = 60_000;

http.setResponseCallback(http.expectedStatuses(200, 201, 204, 429));

const IMAGE_BYTES = loadImageBytes(TEST_IMAGE_PATH);
const IMAGE_FILENAME = TEST_IMAGE_PATH.split(/[\\/]/).pop() || 'sample.jpg';

function parsePositiveInt(rawValue, fallback, name) {
  if (rawValue === undefined || rawValue === '') {
    return fallback;
  }
  const parsed = Number(rawValue);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer, got: ${rawValue}`);
  }
  return parsed;
}

function loadImageBytes(rawPath) {
  const candidates = [rawPath];
  const isAbsolute = rawPath.startsWith('/') || /^[A-Za-z]:[\\/]/.test(rawPath);
  if (!isAbsolute && !rawPath.startsWith('.')) {
    candidates.push(`../../${rawPath}`);
  }

  let lastError;
  for (const candidate of candidates) {
    try {
      return open(candidate, 'b');
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`Failed to open TEST_IMAGE_PATH="${rawPath}": ${lastError}`);
}

function buildThresholds() {
  const thresholds = {
    'http_reqs{status:429}': ['count>=0'],
  };

  for (const stage of STAGES) {
    thresholds[`http_req_duration{kind:predict,stage:${stage}}`] =
      stage === 's1' ? ['p(95)<15000'] : ['p(95)>=0'];
    thresholds[`http_req_failed{kind:predict,stage:${stage}}`] =
      stage === 's1' ? ['rate<0.01'] : ['rate<=1'];
    thresholds[`http_req_duration{kind:api,stage:${stage}}`] = ['p(95)<=500'];
  }

  return thresholds;
}

export const options = {
  scenarios: {
    staging_load: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: `${STAGE_SECONDS}s`, target: 1 },
        { duration: '0s', target: 2 },
        { duration: `${STAGE_SECONDS}s`, target: 2 },
        { duration: '0s', target: 3 },
        { duration: `${STAGE_SECONDS}s`, target: 3 },
        { duration: '0s', target: 4 },
        { duration: `${STAGE_SECONDS}s`, target: 4 },
        { duration: '0s', target: 1 },
        { duration: `${STAGE_SECONDS}s`, target: 1 },
      ],
    },
  },
  setupTimeout: '120s',
  teardownTimeout: '180s',
  summaryTrendStats: ['med', 'p(95)'],
  thresholds: buildThresholds(),
};

function getCfAccessHeaders() {
  if (!CF_ACCESS_CLIENT_ID || !CF_ACCESS_CLIENT_SECRET) {
    return {};
  }
  return {
    'CF-Access-Client-Id': CF_ACCESS_CLIENT_ID,
    'CF-Access-Client-Secret': CF_ACCESS_CLIENT_SECRET,
  };
}

function getHeaderCaseInsensitive(headers, targetName) {
  if (!headers) {
    return '';
  }
  const lower = targetName.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === lower) {
      return String(headers[key]);
    }
  }
  return '';
}

function isHtmlResponse(res) {
  const contentType = getHeaderCaseInsensitive(res.headers, 'content-type').toLowerCase();
  if (contentType.includes('text/html')) {
    return true;
  }
  const body = typeof res.body === 'string' ? res.body.trimStart() : '';
  return body.startsWith('<!DOCTYPE') || body.startsWith('<html') || body.startsWith('<HTML');
}

function parseTestAccounts(raw) {
  const entries = (raw || '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  if (entries.length < 4) {
    throw new Error(`TEST_ACCOUNTS must provide at least 4 "email:password" entries, got ${entries.length}`);
  }

  return entries.map((entry, index) => {
    const separatorIndex = entry.indexOf(':');
    if (separatorIndex <= 0 || separatorIndex === entry.length - 1) {
      throw new Error(`TEST_ACCOUNTS entry #${index + 1} must use "email:password" format`);
    }
    return {
      email: entry.slice(0, separatorIndex).trim(),
      password: entry.slice(separatorIndex + 1),
    };
  });
}

function getStage() {
  const elapsedStages = (Date.now() - exec.scenario.startTime) / 1000 / STAGE_SECONDS;
  if (elapsedStages < 1) return 's1';
  if (elapsedStages < 2) return 's2';
  if (elapsedStages < 3) return 's3';
  if (elapsedStages < 4) return 's4';
  if (elapsedStages < 4 + 2 / 3) return 'rec_0_2m';
  return 'rec_2_3m';
}

export function setup() {
  const credentials = parseTestAccounts(__ENV.TEST_ACCOUNTS);
  const cfHeaders = getCfAccessHeaders();
  const accounts = [];
  let startedAt = '';

  for (const cred of credentials) {
    const res = http.post(
      `${BASE_URL}/api/auth/login`,
      JSON.stringify({ email: cred.email, password: cred.password }),
      {
        headers: {
          'Content-Type': 'application/json',
          ...cfHeaders,
        },
        redirects: 0,
      }
    );

    if (isHtmlResponse(res)) {
      throw new Error(
        `Login for ${cred.email} received HTML (status=${res.status}); check Cloudflare Access Service Auth / Bot Fight Mode`
      );
    }

    if (res.status !== 200) {
      throw new Error(
        `Login for ${cred.email} failed with status=${res.status} (expected 200; verify credentials and 2FA disabled)`
      );
    }

    let payload;
    try {
      payload = res.json();
    } catch (error) {
      throw new Error(`Login for ${cred.email} returned non-JSON body: ${error}`);
    }

    const token = payload && typeof payload.token === 'string' ? payload.token : '';
    if (!token) {
      throw new Error(`Login for ${cred.email} response missing "token"`);
    }

    if (!startedAt) {
      const serverDateHeader = getHeaderCaseInsensitive(res.headers, 'date');
      const serverMs = Date.parse(serverDateHeader);
      if (Number.isNaN(serverMs)) {
        throw new Error(`Login response missing valid Date header: "${serverDateHeader}"`);
      }
      startedAt = new Date(serverMs - CLOCK_SKEW_BUFFER_MS).toISOString();
    }

    accounts.push({ email: cred.email, token });
  }

  console.log(`[setup] Logged in ${accounts.length} accounts; teardown FromDate=${startedAt}`);
  return { accounts, startedAt };
}

export default function (data) {
  const account = data.accounts[(exec.vu.idInTest - 1) % data.accounts.length];
  const authHeaders = {
    Authorization: `Bearer ${account.token}`,
    ...getCfAccessHeaders(),
  };

  http.post(
    `${BASE_URL}/api/predictions`,
    { file: http.file(IMAGE_BYTES, IMAGE_FILENAME, 'image/jpeg') },
    {
      headers: authHeaders,
      timeout: PREDICT_TIMEOUT,
      tags: { kind: 'predict', stage: getStage() },
    }
  );

  http.get(`${BASE_URL}/api/plants`, {
    headers: authHeaders,
    tags: { kind: 'api', stage: getStage() },
  });

  http.get(`${BASE_URL}/api/auth/me`, {
    headers: authHeaders,
    tags: { kind: 'api', stage: getStage() },
  });

  sleep(1 + Math.random());
}

export function teardown(data) {
  if (!data || !Array.isArray(data.accounts) || data.accounts.length === 0) {
    return;
  }

  const cfHeaders = getCfAccessHeaders();
  const fromDateParam = encodeURIComponent(data.startedAt);

  for (const account of data.accounts) {
    const authHeaders = {
      Authorization: `Bearer ${account.token}`,
      ...cfHeaders,
    };
    const collectedIds = [];
    let listFailed = false;

    for (let page = 1; page <= TEARDOWN_MAX_PAGES; page += 1) {
      sleep(WAF_GET_DELAY_SECONDS);
      const listRes = http.get(
        `${BASE_URL}/api/predictions?FromDate=${fromDateParam}&PageNumber=${page}&PageSize=${TEARDOWN_PAGE_SIZE}`,
        { headers: authHeaders }
      );

      if (listRes.status !== 200) {
        console.error(
          `[teardown] ${account.email}: list page ${page} failed (status=${listRes.status})`
        );
        listFailed = true;
        break;
      }

      const body = listRes.json();
      const items = Array.isArray(body && body.items) ? body.items : [];
      for (const item of items) {
        if (item && item.id) {
          collectedIds.push(item.id);
        }
      }

      const totalPages = Number((body && body.totalPages) || 0);
      if (items.length === 0 || (totalPages > 0 ? page >= totalPages : !(body && body.hasNextPage))) {
        break;
      }
    }

    let deletedCount = 0;
    let deleteFailedCount = 0;
    for (const id of collectedIds) {
      const delRes = http.del(`${BASE_URL}/api/predictions/${id}`, null, {
        headers: authHeaders,
      });
      if (delRes.status === 204) {
        deletedCount += 1;
      } else {
        deleteFailedCount += 1;
      }
    }

    sleep(WAF_GET_DELAY_SECONDS);
    const verifyRes = http.get(
      `${BASE_URL}/api/predictions?FromDate=${fromDateParam}&PageNumber=1&PageSize=${TEARDOWN_PAGE_SIZE}`,
      { headers: authHeaders }
    );

    if (verifyRes.status === 200) {
      const verifyBody = verifyRes.json();
      const remaining =
        verifyBody && typeof verifyBody.totalCount === 'number'
          ? verifyBody.totalCount
          : Array.isArray(verifyBody && verifyBody.items)
            ? verifyBody.items.length
            : 'UNKNOWN';
      console.log(
        `[teardown] ${account.email}: collected=${collectedIds.length}, deleted=${deletedCount}, deleteFailed=${deleteFailedCount}, listFailed=${listFailed}, remaining=${remaining}`
      );
    } else {
      console.error(
        `[teardown] ${account.email}: verify GET failed (status=${verifyRes.status}), remaining=UNKNOWN`
      );
    }
  }
}
