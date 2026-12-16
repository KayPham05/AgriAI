import { deriveWateringAdvice, fetchGardenWeather } from '@/features/home/fetchGardenWeather';

describe('fetchGardenWeather', () => {
  it('parses Open-Meteo current weather and returns watering reminder for hot weather', async () => {
    const request = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({
        current: {
          temperature_2m: 34.4,
          relative_humidity_2m: 50.2,
          precipitation: 0,
          weather_code: 0,
        },
      }),
    });

    const result = await fetchGardenWeather({ request });
    expect(result).toEqual({
      status: 'loaded',
      data: {
        temperatureC: 34,
        humidityPercent: 50,
        precipitationMm: 0,
        weatherLabel: 'Nắng ráo',
        wateringBadge: 'Nhắc tưới nước',
        wateringTone: 'warning',
        wateringReminder:
          'Trời nắng ấm và khô nhanh, nhớ tưới bổ sung vào sáng sớm hoặc chiều mát.',
      },
    });
  });

  it('advises pausing watering when raining and checking moisture in mild weather', () => {
    expect(deriveWateringAdvice(27, 82, 2.4, 61)).toMatchObject({
      weatherLabel: 'Có mưa',
      wateringBadge: 'Tạm hoãn tưới',
      wateringTone: 'info',
    });

    expect(deriveWateringAdvice(28, 70, 0, 2)).toMatchObject({
      weatherLabel: 'Có mây',
      wateringBadge: 'Kiểm tra ẩm',
      wateringTone: 'success',
    });
  });

  it('returns error state when network fails or payload is invalid', async () => {
    const failed = await fetchGardenWeather({
      request: jest.fn().mockRejectedValue(new Error('offline')),
    });
    expect(failed).toEqual({ status: 'error' });

    const invalid = await fetchGardenWeather({
      request: jest.fn().mockResolvedValue({ status: 500, json: async () => ({}) }),
    });
    expect(invalid).toEqual({ status: 'error' });
  });
});
