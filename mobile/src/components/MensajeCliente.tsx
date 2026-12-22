import { Alert, Linking, Share, StyleSheet, Text, View } from 'react-native';
import { Recurrente } from '../lib/logic';
import { money } from '../lib/format';
import { useStore } from '../store';
import { Body, Button, Seccion } from './ui';
import { color, font, radius, space } from '../theme';
import type { Factura } from '../types';

// Texto listo para mandar la factura a quien paga: por correo o por la app que la persona elija (WhatsApp, copiar…).
export function MensajeCliente({ factura }: { factura: Factura }) {
  const { data } = useStore();
  const m = Recurrente.mensajeCliente(factura, data.settings.nombre, money);
  const correo = () => Linking.openURL(`mailto:?subject=${encodeURIComponent(m.asunto)}&body=${encodeURIComponent(m.cuerpo)}`)
    .catch(() => Alert.alert('No hay app de correo', 'Usa Compartir para copiar el mensaje o mandarlo por otra app.'));
  return (
    <Seccion titulo="Mensaje para tu cliente">
      <View style={s.caja}><Text style={s.asunto} selectable>{m.asunto}</Text><Text style={s.txt} selectable>{m.cuerpo}</Text></View>
      <Body muted>{factura.uuid_cfdi ? 'Adjunta el XML y el PDF que descargaste del SAT.' : 'Esta factura aún no está timbrada. Tímbrala en el SAT e importa el XML antes de mandar el mensaje.'}</Body>
      <View style={s.fila}>
        <Button small title="Abrir correo" onPress={correo} />
        <Button small title="Compartir" onPress={() => { Share.share({ title: m.asunto, message: `${m.asunto}\n\n${m.cuerpo}` }).catch(() => {}); }} />
      </View>
    </Seccion>
  );
}

const s = StyleSheet.create({
  caja: { backgroundColor: color.bg, borderRadius: radius.card, padding: space.lg, gap: space.sm },
  asunto: { fontFamily: font.semibold, fontSize: 15, color: color.ink },
  txt: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: color.ink },
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
