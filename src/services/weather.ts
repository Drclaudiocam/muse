import type { WeatherInfo } from '../types';

function describeWmoCode(code: number): string {
  if (code === 0) return 'Céu limpo';
  if (code <= 3) return 'Parcialmente nublado';
  if (code === 45 || code === 48) return 'Neblina';
  if (code >= 51 && code <= 57) return 'Garoa';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'Chuva';
  if (code >= 71 && code <= 77) return 'Neve';
  if (code >= 95) return 'Tempestade';
  return 'Nublado';
}

async function resolveCoordinates(
  cityQuery: string,
): Promise<{ lat: number; lon: number; city: string }> {
  const cleanCity = cityQuery.trim();
  if (cleanCity) {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanCity)}&count=1&language=pt&format=json`,
    );
    if (geoRes.ok) {
      const geoData = (await geoRes.json()) as {
        results?: Array<{ latitude: number; longitude: number; name: string }>;
      };
      const first = geoData.results?.[0];
      if (first) {
        return { lat: first.latitude, lon: first.longitude, city: first.name };
      }
    }
  }

  try {
    const ipRes = await fetch('https://ipwho.is/');
    if (ipRes.ok) {
      const ipData = (await ipRes.json()) as {
        success?: boolean;
        latitude?: number;
        longitude?: number;
        city?: string;
      };
      if (ipData.success && ipData.latitude != null && ipData.longitude != null) {
        return {
          lat: ipData.latitude,
          lon: ipData.longitude,
          city: ipData.city || 'Sua região',
        };
      }
    }
  } catch {
    // Fallback below
  }

  return { lat: -23.5505, lon: -46.6333, city: 'São Paulo' };
}

export async function fetchCurrentWeather(cityQuery: string): Promise<WeatherInfo | null> {
  try {
    const { lat, lon, city } = await resolveCoordinates(cityQuery);
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&timezone=auto`,
    );
    if (!res.ok) return null;

    const data = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number };
    };
    const temp = data.current?.temperature_2m;
    const code = data.current?.weather_code ?? 0;
    if (typeof temp !== 'number') return null;

    return {
      temperatureC: Math.round(temp),
      label: describeWmoCode(code),
      code,
      city,
    };
  } catch {
    return null;
  }
}

