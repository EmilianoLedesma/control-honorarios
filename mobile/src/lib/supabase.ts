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

// RN no pone timeout a fetch: en una red que bloquea el dominio la petición queda colgada para siempre.
const fetchConTiempo: typeof fetch = async (input, init) => {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 15_000);
  try { return await fetch(input, { ...init, signal: init?.signal ?? ctl.signal }); }
  catch (e) { if (ctl.signal.aborted) throw new Error('network timeout: el servidor no respondió en 15 s'); throw e; }
  finally { clearTimeout(t); }
};

export const supabase = createClient(url, key, {
  global: { fetch: fetchConTiempo },
  auth: { storage: secureStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});

// Renovar el token solo con la app en primer plano.
AppState.addEventListener('change', (s) => {
  if (s === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
