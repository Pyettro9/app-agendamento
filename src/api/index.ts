import { isSupabaseConfigured } from '../lib/supabase';
import { demoApi } from './demoApi';
import { supabaseApi } from './supabaseApi';
import type { Api } from './types';

/**
 * Usa o Supabase quando o .env tem as chaves; senão, o modo demonstração.
 * Em build publicado sem chaves e sem EXPO_PUBLIC_DEMO=1 (appMode
 * 'unconfigured') o _layout mostra um aviso e o app não abre.
 */
export const api: Api = isSupabaseConfigured ? supabaseApi : demoApi;
export * from './types';
