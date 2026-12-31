"""Supabase mínimo en memoria, con datos ficticios, para recorrer la app con sesión iniciada en el emulador."""
import base64, json, threading, time
from datetime import date, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PUERTO = 54399
PETICIONES = []  # para diagnosticar
FOTOS = {}  # ruta -> bytes subidos al espacio de tickets
MESES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split()

def datos(hoy: date):
    ant = hoy.replace(day=1) - timedelta(days=20)  # un día del mes anterior
    return {
        'settings': [{'user_id': 'u1', 'data': {'nombre': 'Persona de Prueba', 'rfc': 'XAXX010101000', 'cp': '76000'}}],
        'clientes': [{'id': 'c1', 'user_id': 'u1', 'nombre': 'Plantel de Prueba', 'rfc': 'AAA010101AAA', 'cp': '76030', 'regimen': '603', 'uso_cfdi': 'G03', 'ret_isr': True, 'ret_iva': False, 'notas': ''}],
        'facturas': [{'id': 'f1', 'user_id': 'u1', 'cliente_id': 'c1', 'cliente_nombre': 'Plantel de Prueba', 'cliente_rfc': 'AAA010101AAA', 'folio': '1', 'fecha': ant.isoformat(),
                      'concepto': f'Servicios de {MESES[ant.month - 1]} de {ant.year}', 'monto': 17429.19, 'iva_incluido': False, 'ret_isr_on': True, 'ret_iva_on': False, 'subtotal': 17429.19,
                      'iva': 2788.67, 'ret_isr': 217.86, 'ret_iva': 0, 'total': 20000, 'fecha_cobro': None, 'cancelada': False, 'uuid_cfdi': None, 'origen': 'manual', 'notas': '',
                      'sat': {'claveProd': '80101500', 'claveUnidad': 'E48'}}],
        'meses': [], 'cuentas': [], 'fijos': [], 'metas': [], 'movimientos': [], 'presupuestos': [],
    }

def _jwt():
    b = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).rstrip(b'=').decode()
    return '.'.join([b({'alg': 'HS256', 'typ': 'JWT'}), b({'sub': 'u1', 'role': 'authenticated', 'exp': int(time.time()) + 86400}), 'ZmlybWE'])

def arrancar(hoy: date):
    db, usuario = datos(hoy), {'id': 'u1', 'aud': 'authenticated', 'role': 'authenticated', 'email': 'prueba@example.com', 'app_metadata': {}, 'user_metadata': {}, 'created_at': '2026-01-01T00:00:00Z'}

    class H(BaseHTTPRequestHandler):
        def log_message(self, *_): pass
        def _r(self, cuerpo, codigo=200):
            b = json.dumps(cuerpo).encode()
            self.send_response(codigo); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
        def _tabla(self): return self.path.split('?')[0].rsplit('/', 1)[-1]
        def _json(self): return json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'{}')
        def do_GET(self):
            PETICIONES.append(self.path)
            if '/object/sign/tickets/' in self.path:
                b = FOTOS[self.path.split('/sign/tickets/')[1].split('?')[0]]; self.send_response(200); self.send_header('Content-Type', 'image/jpeg'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b); return
            self._r(usuario if '/auth/v1/user' in self.path else db.get(self._tabla(), []))
        def do_POST(self):
            if '/storage/v1/object/tickets/' in self.path:
                n = self.path.split('/object/tickets/')[1]; FOTOS[n] = self.rfile.read(int(self.headers.get('Content-Length') or 0)); return self._r({'Key': 'tickets/' + n, 'Id': 'x'})
            if '/storage/v1/object/sign/tickets/' in self.path:
                self._json(); n = self.path.split('/sign/tickets/')[1]; return self._r({'signedURL': f'/object/sign/tickets/{n}?token=x'})
            j = self._json()
            if '/auth/v1/token' in self.path:
                return self._r({'access_token': _jwt(), 'token_type': 'bearer', 'expires_in': 86400, 'expires_at': int(time.time()) + 86400, 'refresh_token': 'r', 'user': usuario})
            if '/auth/' in self.path: return self._r({})
            if self._tabla() == 'settings': db['settings'] = [j]; return self._r([j], 201)  # upsert
            fila = {'id': f'n{len(db[self._tabla()])}', 'user_id': 'u1', **j}; db[self._tabla()].append(fila); self._r(fila, 201)
        def do_PATCH(self):
            j = self._json(); i = self.path.split('id=eq.')[1].split('&')[0]
            fila = next(x for x in db[self._tabla()] if x['id'] == i); fila.update(j); self._r(fila)

    threading.Thread(target=ThreadingHTTPServer(('127.0.0.1', PUERTO), H).serve_forever, daemon=True).start()
    return db
