import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { leerTicket, type Lectura } from './leerTicket';
import { supabase } from './supabase';

// Foto del ticket: se reduce en el teléfono y se vuelve a escribir como JPEG, así no conserva la ubicación de la cámara.
const MAX = 1_000_000; // el espacio "tickets" acepta 1 MB

/** Mientras la cámara o la galería están abiertas la app queda en segundo plano; App.tsx espera más antes de bloquear. */
export const camara = { abierta: false };

export type FotoNueva = { uri: string; leer: () => Promise<Lectura | null> };
/** Foto ya reducida y cómo leerla; null si la persona canceló. */
export async function tomarFoto(de: 'camara' | 'galeria'): Promise<FotoNueva | null> {
  if (de === 'camara' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Permite el uso de la cámara en los ajustes del teléfono, o elige la foto de tu galería.');
  camara.abierta = true;
  try {
    const op = { mediaTypes: ['images'] as ImagePicker.MediaType[], quality: 1, exif: false };
    const r = de === 'camara' ? await ImagePicker.launchCameraAsync(op) : await ImagePicker.launchImageLibraryAsync(op);
    if (r.canceled) return null;
    const a = r.assets[0]; return { uri: await reducir(a), leer: () => leer(a) };
  } finally { setTimeout(() => { camara.abierta = false; }, 1500); } // después de que la app vuelve al frente
}
/** Se lee de una copia más grande que la que se guarda, porque la letra de un ticket largo queda muy chica. La copia se borra al terminar. */
async function leer({ uri, width, height }: { uri: string; width: number; height: number }) {
  const c = ImageManipulator.manipulate(uri), lado = 3000;
  if (Math.max(width, height) > lado) c.resize(width >= height ? { width: lado } : { height: lado });
  const f = await (await c.renderAsync()).saveAsync({ compress: 0.9, format: SaveFormat.JPEG });
  try { return await leerTicket(f.uri); } finally { try { new File(f.uri).delete(); } catch { /* el sistema limpia el caché */ } }
}
async function reducir({ uri, width, height }: { uri: string; width: number; height: number }) {
  for (const [lado, compress] of [[1600, 0.75], [1280, 0.65], [1000, 0.5]]) {
    const c = ImageManipulator.manipulate(uri);
    if (Math.max(width, height) > lado) c.resize(width >= height ? { width: lado } : { height: lado });
    const f = await (await c.renderAsync()).saveAsync({ compress, format: SaveFormat.JPEG });
    if ((new File(f.uri).size ?? 0) <= MAX) return f.uri;
  }
  throw new Error('La foto pesa demasiado.');
}

const bucket = () => supabase.storage.from('tickets');
export async function subirTicket(userId: string, movId: string, uri: string) {
  const ruta = `${userId}/${movId}-${Date.now()}.jpg`;
  const { error } = await bucket().upload(ruta, await new File(uri).arrayBuffer(), { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
  return ruta;
}
/** Enlace temporal (5 minutos) para ver una foto guardada. */
export async function verTicket(ruta: string) {
  const { data, error } = await bucket().createSignedUrl(ruta, 300);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}
export async function borrarTicket(ruta: string) { const { error } = await bucket().remove([ruta]); if (error) throw new Error(error.message); }
/** Todas las fotos de la persona. Va antes de borrar la cuenta: después ya no habría permiso. */
export async function borrarTickets(userId: string) {
  for (let i = 0; i < 100; i++) {
    const { data, error } = await bucket().list(userId, { limit: 1000 });
    if (error) { if (/not.?found/i.test(error.message)) return; throw new Error(error.message); }
    if (!data.length) return;
    const r = await bucket().remove(data.map((x) => `${userId}/${x.name}`));
    if (r.error || !r.data.length) throw new Error('No se pudieron borrar las fotos de tus tickets.');
  }
}
