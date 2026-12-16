export interface GardenWeatherData {
  temperatureC: number;
  humidityPercent: number;
  precipitationMm: number;
  weatherLabel: string;
  wateringBadge: string;
  wateringTone: 'success' | 'warning' | 'info';
  wateringReminder: string;
}

export type HomeWeatherState =
  | { status: 'loading' }
  | { status: 'loaded'; data: GardenWeatherData }
  | { status: 'error' };

export interface FetchGardenWeatherDeps {
  request: (url: string, init: RequestInit) => Promise<Pick<Response, 'status' | 'json'>>;
  signal?: AbortSignal;
  timeoutMs?: number;
}

// Default coordinates: Ho Chi Minh City agricultural belt; no location permission prompt required.
const OPEN_METEO_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=10.8231&longitude=106.6297&current=temperature_2m,relative_humidity_2m,precipitation,weather_code&timezone=auto';
const REQUEST_TIMEOUT_MS = 8_000;

function describeWeatherCode(code: number): string {
  if (code >= 51 && code <= 99) return 'Có mưa';
  if (code >= 1 && code <= 3) return 'Có mây';
  return 'Nắng ráo';
}

export function deriveWateringAdvice(
  temperatureC: number,
  humidityPercent: number,
  precipitationMm: number,
  weatherCode: number,
): Omit<GardenWeatherData, 'temperatureC' | 'humidityPercent' | 'precipitationMm'> {
  const weatherLabel = describeWeatherCode(weatherCode);

  if (precipitationMm >= 0.5 || (weatherCode >= 51 && weatherCode <= 99)) {
    return {
      weatherLabel,
      wateringBadge: 'Tạm hoãn tưới',
      wateringTone: 'info',
      wateringReminder: 'Trời đang có mưa, không cần tưới thêm để tránh úng rễ.',
    };
  }

  if (temperatureC >= 32 || humidityPercent < 55) {
    return {
      weatherLabel,
      wateringBadge: 'Nhắc tưới nước',
      wateringTone: 'warning',
      wateringReminder: 'Trời nắng ấm và khô nhanh, nhớ tưới bổ sung vào sáng sớm hoặc chiều mát.',
    };
  }

  return {
    weatherLabel,
    wateringBadge: 'Kiểm tra ẩm',
    wateringTone: 'success',
    wateringReminder: 'Thời tiết dịu mát, kiểm tra độ ẩm mặt đất trước khi tưới.',
  };
}

/** Fetches current weather from Open-Meteo and derives a watering reminder for the gardener. */
export async function fetchGardenWeather(
  deps: FetchGardenWeatherDeps,
): Promise<HomeWeatherState> {
  if (deps.signal?.aborted) return { status: 'error' };

  const controller = new AbortController();
  const cancel = () => controller.abort();
  deps.signal?.addEventListener('abort', cancel, { once: true });
  const deadline = setTimeout(cancel, deps.timeoutMs ?? REQUEST_TIMEOUT_MS);

  try {
    const response = await deps.request(OPEN_METEO_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (controller.signal.aborted || response.status < 200 || response.status >= 300) {
      return { status: 'error' };
    }
    const payload = (await response.json()) as {
      current?: {
        temperature_2m?: unknown;
        relative_humidity_2m?: unknown;
        precipitation?: unknown;
        weather_code?: unknown;
      };
    } | null;

    const current = payload?.current;
    if (
      !current ||
      typeof current.temperature_2m !== 'number' ||
      !Number.isFinite(current.temperature_2m) ||
      typeof current.relative_humidity_2m !== 'number' ||
      !Number.isFinite(current.relative_humidity_2m)
    ) {
      return { status: 'error' };
    }

    const temperatureC = Math.round(current.temperature_2m);
    const humidityPercent = Math.round(current.relative_humidity_2m);
    const precipitationMm =
      typeof current.precipitation === 'number' && Number.isFinite(current.precipitation)
        ? current.precipitation
        : 0;
    const weatherCode =
      typeof current.weather_code === 'number' && Number.isFinite(current.weather_code)
        ? current.weather_code
        : 0;

    return {
      status: 'loaded',
      data: {
        temperatureC,
        humidityPercent,
        precipitationMm,
        ...deriveWateringAdvice(temperatureC, humidityPercent, precipitationMm, weatherCode),
      },
    };
  } catch {
    return { status: 'error' };
  } finally {
    clearTimeout(deadline);
    deps.signal?.removeEventListener('abort', cancel);
  }
}
