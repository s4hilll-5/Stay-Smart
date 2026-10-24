export interface LatLng {
  lat: number;
  lng: number;
}

export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLng = (b.lng - a.lng) * toRad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function formatKm(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

export const INDIA_CENTER: LatLng = { lat: 22.6, lng: 79.0 };

const LOC_KEY = 'ss_last_location';

export function rememberLocation(p: LatLng) {
  try {
    sessionStorage.setItem(LOC_KEY, JSON.stringify(p));
  } catch {
    /* storage may be unavailable */
  }
}

export function recalledLocation(): LatLng | null {
  try {
    const raw = sessionStorage.getItem(LOC_KEY);
    return raw ? (JSON.parse(raw) as LatLng) : null;
  } catch {
    return null;
  }
}

export function getCurrentPosition(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('This browser does not support location access.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        rememberLocation(p);
        resolve(p);
      },
      (err) => {
        const msg =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was blocked. Allow location for this site in your browser settings, or pick a city instead.'
            : err.code === err.TIMEOUT
              ? 'Finding your location took too long. Try again, or pick a city instead.'
              : 'Your location could not be determined. Pick a city instead.';
        reject(new Error(msg));
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 5 * 60 * 1000 },
    );
  });
}
