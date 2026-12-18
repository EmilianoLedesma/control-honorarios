import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { Calc, Aviso } from './logic';

// Recordatorio del día 17: notificaciones locales (sin servidor). Solo se guarda una bandera ("1").
const FLAG = 'recordatorio17';
const CANAL = 'recordatorios';
const HORA = 9; // hora local del aviso

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export const recordatorioActivo = async () => (await SecureStore.getItemAsync(FLAG)) === '1';

/** Activa o apaga el recordatorio. Al activar pide el permiso; si se deniega devuelve false y no activa. */
export async function setRecordatorio(on: boolean): Promise<boolean> {
  if (!on) { await SecureStore.deleteItemAsync(FLAG); await Notifications.cancelAllScheduledNotificationsAsync(); return true; }
  try {
    let p = await Notifications.getPermissionsAsync();
    if (!p.granted) p = await Notifications.requestPermissionsAsync();
    if (!p.granted) return false;
    await SecureStore.setItemAsync(FLAG, '1');
    return true;
  } catch { return false; }
}

/** Cancela lo programado y vuelve a programar cada aviso a las 9:00 locales (los de fechas ya pasadas se omiten). */
export async function reprogramar(avisos: Aviso[], money: (n: number) => string): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!(await recordatorioActivo())) return;
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(CANAL, { name: 'Recordatorios', importance: Notifications.AndroidImportance.DEFAULT });
    for (const a of avisos) {
      const [y, m, d] = a.cuando.split('-').map(Number);
      const date = new Date(y, m - 1, d, HORA, 0, 0);
      if (date.getTime() <= Date.now()) continue;
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `Declaración de ${Calc.mesLabel(a.mes)}`,
          body: a.tipo === 'dia' ? `Vence hoy. Para apartar: ${money(a.total)}` : `Vence el ${Calc.fechaLarga(a.cuando)}. Para apartar: ${money(a.total)}`,
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CANAL },
      });
    }
  } catch { /* sin permiso o sin soporte: no debe tumbar la app */ }
}
