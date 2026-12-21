import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

// Só a URL e a chave "anon" (pública por natureza, protegida pela RLS do banco)
// podem ficar aqui. NUNCA use a chave service_role no app: tudo que começa com
// EXPO_PUBLIC_ vai junto no app/site e qualquer pessoa consegue ler.
function looksLikeSecretKey(key: string | undefined): boolean {
  if (!key) return false;
  if (key.startsWith('sb_secret_')) return true; // chave secreta no formato novo
  const part = key.split('.')[1]; // formato antigo (JWT): confere o "role"
  if (!part) return false;
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
    return payload?.role === 'service_role';
  } catch {
    return false;
  }
}

/** Alguém colou a chave secreta (service_role) no lugar da anon: o app se recusa a usar. */
export const isSecretKeyInApp = looksLikeSecretKey(anonKey);

export const isSupabaseConfigured = Boolean(url && anonKey) && !isSecretKeyInApp;

/**
 * Modo demonstração (dados de exemplo salvos só no aparelho, inclusive as senhas
 * de teste, em texto). Fica ligado:
 *  - no desenvolvimento (npx expo start), para testar sem servidor;
 *  - em build/site publicado SÓ se EXPO_PUBLIC_DEMO=1 for definido de propósito.
 * Assim um site publicado sem o .env não vira "modo demonstração" por acidente.
 */
export const isDemoEnabled = !isSupabaseConfigured && !isSecretKeyInApp && (process.env.EXPO_PUBLIC_DEMO === '1' || (typeof __DEV__ !== 'undefined' && __DEV__));

/** 'supabase' = banco real; 'demo' = demonstração; 'unconfigured' = faltam as chaves. */
export const appMode: 'supabase' | 'demo' | 'unconfigured' = isSupabaseConfigured
  ? 'supabase'
  : isDemoEnabled
    ? 'demo'
    : 'unconfigured';

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!isSupabaseConfigured) throw new Error('Supabase não configurado');
  if (!client) {
    const isServer = Platform.OS === 'web' && typeof window === 'undefined';
    client = createClient(url!, anonKey!, {
      auth: {
        storage: isServer ? undefined : AsyncStorage,
        autoRefreshToken: true,
        persistSession: !isServer,
        detectSessionInUrl: Platform.OS === 'web',
      },
    });
  }
  return client;
}
