import { getCampusCenter } from '@/services/campusData';

export type WeatherIconKind =
  | 'sun'
  | 'moon'
  | 'partly-cloudy'
  | 'cloud'
  | 'fog'
  | 'rain'
  | 'snow'
  | 'storm';

export interface LiveWeather {
  temperatureC: number;
  feelsLikeC: number | null;
  humidity: number | null;
  description: string;
  icon: WeatherIconKind;
  isDay: boolean;
  weatherCode: number;
  updatedAt: number;
}

const CACHE_KEY = 'lpunavix_weather_cache';
const CACHE_MAX_AGE_MS = 10 * 60 * 1000; // 10 minutes

function interpretWeatherCode(
  code: number,
  isDay: boolean,
): { description: string; icon: WeatherIconKind } {
  if (code === 0) {
    return { description: isDay ? 'Clear sky' : 'Clear night', icon: isDay ? 'sun' : 'moon' };
  }
  if (code === 1) {
    return { description: isDay ? 'Mostly sunny' : 'Mostly clear', icon: isDay ? 'sun' : 'moon' };
  }
  if (code === 2) {
    return { description: 'Partly cloudy', icon: 'partly-cloudy' };
  }
  if (code === 3) {
    return { description: 'Overcast', icon: 'cloud' };
  }
  if (code === 45 || code === 48) {
    return { description: 'Foggy', icon: 'fog' };
  }
  if (code >= 51 && code <= 57) {
    return { description: 'Drizzle', icon: 'rain' };
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { description: code >= 65 || code === 82 ? 'Heavy rain' : 'Rain', icon: 'rain' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { description: 'Snow', icon: 'snow' };
  }
  if (code >= 95 && code <= 99) {
    return { description: 'Thunderstorm', icon: 'storm' };
  }
  return { description: isDay ? 'Clear sky' : 'Clear night', icon: isDay ? 'sun' : 'moon' };
}

export function readCachedWeather(): { data: LiveWeather; fresh: boolean } | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveWeather;
    if (
      typeof parsed?.temperatureC !== 'number' ||
      typeof parsed?.updatedAt !== 'number' ||
      typeof parsed?.description !== 'string'
    ) {
      return null;
    }
    return {
      data: parsed,
      fresh: Date.now() - parsed.updatedAt < CACHE_MAX_AGE_MS,
    };
  } catch {
    return null;
  }
}

export async function fetchCampusWeather(): Promise<LiveWeather> {
  const [lat, lng] = getCampusCenter();
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${encodeURIComponent(lat)}` +
    `&longitude=${encodeURIComponent(lng)}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day` +
    `&timezone=auto`;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Weather HTTP ${res.status}`);
    const json = await res.json();
    const current = json?.current;
    if (!current || typeof current.temperature_2m !== 'number') {
      throw new Error('Invalid weather response');
    }

    const isDay = current.is_day !== 0;
    const weatherCode = typeof current.weather_code === 'number' ? current.weather_code : 0;
    const { description, icon } = interpretWeatherCode(weatherCode, isDay);

    const weather: LiveWeather = {
      temperatureC: Math.round(current.temperature_2m),
      feelsLikeC:
        typeof current.apparent_temperature === 'number'
          ? Math.round(current.apparent_temperature)
          : null,
      humidity:
        typeof current.relative_humidity_2m === 'number'
          ? Math.round(current.relative_humidity_2m)
          : null,
      description,
      icon,
      isDay,
      weatherCode,
      updatedAt: Date.now(),
    };

    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(weather));
    } catch {
      // ignore storage quota errors
    }

    return weather;
  } finally {
    window.clearTimeout(timeout);
  }
}
