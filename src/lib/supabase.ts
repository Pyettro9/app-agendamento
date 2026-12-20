import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** Sem as chaves no .env o app roda em "modo demonstração" com dados locais. */
export const isSupabaseConfigured = Boolean(url && anonKey);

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
