import * as SecureStore from 'expo-secure-store';

// SecureStore rechaza valores grandes (~2 KB) y la sesión de Supabase los supera:
// se guarda partida en trozos "<clave>.0", "<clave>.1"… y "<clave>.n" con el conteo.
// Las claves solo pueden llevar letras, números, ".", "-" y "_".
const CHUNK = 1500;

const countOf = async (key: string) => Number((await SecureStore.getItemAsync(`${key}.n`)) ?? 0);

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const n = await countOf(key);
    if (!n) return null;
    const parts = await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`)));
    return parts.some((p) => p === null) ? null : parts.join('');
  },
  async setItem(key: string, value: string): Promise<void> {
    await this.removeItem(key);
    const parts = value.match(new RegExp(`.{1,${CHUNK}}`, 'gs')) ?? [];
    await Promise.all(parts.map((p, i) => SecureStore.setItemAsync(`${key}.${i}`, p)));
    await SecureStore.setItemAsync(`${key}.n`, String(parts.length));
  },
  async removeItem(key: string): Promise<void> {
    const n = await countOf(key);
    await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.deleteItemAsync(`${key}.${i}`)));
    await SecureStore.deleteItemAsync(`${key}.n`);
  },
};
