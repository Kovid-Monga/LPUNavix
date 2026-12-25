import { useCallback, useEffect, useState } from 'react';
import {
  fetchCampusWeather,
  readCachedWeather,
  type LiveWeather,
  type WeatherIconKind,
} from '@/services/weatherApi';

const REFRESH_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes

function WeatherIcon({ kind }: { kind: WeatherIconKind }) {
  switch (kind) {
    case 'moon':
      return (
        <svg className="weather-icon-sun" style={{ color: '#60a5fa' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
        </svg>
      );
    case 'partly-cloudy':
      return (
        <svg className="weather-icon-sun" style={{ color: '#f59e0b' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2v2"></path>
          <path d="m4.93 4.93 1.41 1.41"></path>
          <path d="M20 12h2"></path>
          <path d="m19.07 4.93-1.41 1.41"></path>
          <path d="M15.947 12.65a4 4 0 0 0-5.925-4.128"></path>
          <path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"></path>
        </svg>
      );
    case 'cloud':
      return (
        <svg className="weather-icon-sun" style={{ color: '#64748b' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"></path>
        </svg>
      );
    case 'fog':
      return (
        <svg className="weather-icon-sun" style={{ color: '#94a3b8' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"></path>
          <path d="M16 17H7"></path>
          <path d="M17 21H9"></path>
        </svg>
      );
    case 'rain':
      return (
        <svg className="weather-icon-sun" style={{ color: '#3b82f6' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"></path>
          <path d="M16 14v6"></path>
          <path d="M8 14v6"></path>
          <path d="M12 16v6"></path>
        </svg>
      );
    case 'snow':
      return (
        <svg className="weather-icon-sun" style={{ color: '#38bdf8' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"></path>
          <path d="M8 15h.01"></path>
          <path d="M8 19h.01"></path>
          <path d="M12 17h.01"></path>
          <path d="M12 21h.01"></path>
          <path d="M16 15h.01"></path>
          <path d="M16 19h.01"></path>
        </svg>
      );
    case 'storm':
      return (
        <svg className="weather-icon-sun" style={{ color: '#6366f1' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973"></path>
          <path d="m13 12-3 5h4l-3 5"></path>
        </svg>
      );
    case 'sun':
    default:
      return (
        <svg
          className="weather-icon-sun"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="5"></circle>
          <line x1="12" y1="1" x2="12" y2="3"></line>
          <line x1="12" y1="21" x2="12" y2="23"></line>
          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
          <line x1="1" y1="12" x2="3" y2="12"></line>
          <line x1="21" y1="12" x2="23" y2="12"></line>
          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
          <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
        </svg>
      );
  }
}

export function WeatherWidget() {
  const [weather, setWeather] = useState<LiveWeather | null>(() => readCachedWeather()?.data || null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const loadWeather = useCallback(async (force = false) => {
    if (!force) {
      const cached = readCachedWeather();
      if (cached?.fresh) {
        setWeather(cached.data);
        setError(false);
        return;
      }
    }
    setLoading(true);
    try {
      const live = await fetchCampusWeather();
      setWeather(live);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWeather(false);

    const interval = window.setInterval(() => {
      if (!document.hidden) loadWeather(true);
    }, REFRESH_INTERVAL_MS);

    const onVisibility = () => {
      if (!document.hidden) loadWeather(false);
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [loadWeather]);

  const updatedLabel = weather
    ? new Date(weather.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';
  const tooltip = weather
    ? [
        `LPU Campus • ${weather.description}`,
        weather.feelsLikeC !== null ? `Feels like ${weather.feelsLikeC}°C` : '',
        weather.humidity !== null ? `Humidity ${weather.humidity}%` : '',
        `Updated ${updatedLabel} (click to refresh)`,
      ]
        .filter(Boolean)
        .join(' • ')
    : 'LPU Campus Weather (click to refresh)';

  return (
    <div
      className="floating-weather-card"
      role="button"
      tabIndex={0}
      title={tooltip}
      style={{ opacity: loading ? 0.75 : 1 }}
      onClick={() => loadWeather(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          loadWeather(true);
        }
      }}
    >
      <WeatherIcon kind={weather?.icon || 'sun'} />
      <div>
        <div className="weather-temp">{weather ? `${weather.temperatureC}°C` : '--°C'}</div>
        <div className="weather-desc">
          {weather ? weather.description : error ? 'Weather unavailable' : 'Loading...'}
        </div>
      </div>
    </div>
  );
}
