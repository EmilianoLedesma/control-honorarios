import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

// Bloqueo biométrico de la app: la sesión sigue guardada, pero se pide huella o rostro para ver los datos.
// Solo se guarda una bandera ("1"); nunca contraseñas.
const FLAG = 'bio_lock';

export async function disponible(): Promise<boolean> {
  try { return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync()); } catch { return false; }
}
export const activado = async () => (await SecureStore.getItemAsync(FLAG)) === '1';
export const guardarActivado = (on: boolean) => (on ? SecureStore.setItemAsync(FLAG, '1') : SecureStore.deleteItemAsync(FLAG));

/** Pide huella/rostro (o el bloqueo del teléfono como respaldo). true si el usuario se identificó. */
export async function autenticar(motivo = 'Desbloquea Diecisiete'): Promise<boolean> {
  try {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: motivo, cancelLabel: 'Cancelar' });
    return r.success;
  } catch { return false; }
}
