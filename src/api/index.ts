import { isSupabaseConfigured } from '../lib/supabase';
import { demoApi } from './demoApi';
import { supabaseApi } from './supabaseApi';
import type { Api } from './types';

/** Usa o Supabase quando o .env tem as chaves; senão, o modo demonstração. */
export const api: Api = isSupabaseConfigured ? supabaseApi : demoApi;
export * from './types';
