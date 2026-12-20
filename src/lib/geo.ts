// Geocodificação gratuita com OpenStreetMap (Nominatim).
// Limite de uso: ~1 requisição por segundo. Chamamos só quando a empresa salva o
// endereço e quando o cliente toca em "usar minha localização".
import * as Location from 'expo-location';

const NOMINATIM = 'https://nominatim.openstreetmap.org';

export async function geocodeAddress(address: string, city: string, state: string): Promise<{ lat: number; lng: number } | null> {
  const q = [address, city, state, 'Brasil'].filter((s) => s && s.trim()).join(', ');
  try {
    const res = await fetch(`${NOMINATIM}/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(q)}`, {
      headers: { 'Accept-Language': 'pt-BR' },
    });
    const data = (await res.json()) as Array<{ lat: string; lon: string }>;
    if (!data.length) return null;
    return { lat: Number(data[0].lat), lng: Number(data[0].lon) };
  } catch {
    return null;
  }
}

async function reverseCity(lat: number, lng: number): Promise<string | null> {
  try {
    const res = await fetch(`${NOMINATIM}/reverse?format=json&zoom=10&lat=${lat}&lon=${lng}`, {
      headers: { 'Accept-Language': 'pt-BR' },
    });
    const data = await res.json();
    const a = data?.address ?? {};
    return a.city || a.town || a.municipality || a.village || null;
  } catch {
    return null;
  }
}

/** Pede permissão de localização e devolve a cidade atual (ou null). */
export async function detectCity(): Promise<{ city: string | null; error?: string }> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return { city: null, error: 'Permissão de localização negada.' };
  try {
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const city = await reverseCity(pos.coords.latitude, pos.coords.longitude);
    return city ? { city } : { city: null, error: 'Não foi possível identificar sua cidade.' };
  } catch {
    return { city: null, error: 'Não foi possível obter sua localização.' };
  }
}

export function directionsUrl(lat: number | null, lng: number | null, address: string): string {
  if (lat != null && lng != null) return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}
