import 'react-native-url-polyfill/auto';
import { AppState } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import { secureStorage } from './secureStorage';

// Solo clave publishable (nunca la secret). Se leen de mobile/.env o de EAS (eas env:create).
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error('Faltan EXPO_PUBLIC_SUPABASE_URL y/o EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (ver mobile/.env.example).');
if (/^sb_secret_/.test(key)) throw new Error('Esa es una clave secret. Usa la publishable.');

export const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? '';

export const supabase = createClient(url, key, {
  auth: { storage: secureStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});

// Renovar el token solo con la app en primer plano.
AppState.addEventListener('change', (s) => {
  if (s === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
