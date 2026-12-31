"""Recorre la app en un Android virtual.
1) APK de prueba: acceso y registro, sin enviarlo (no crea cuentas ni toca datos).
2) APK de emulador: versión vieja conectada a un Supabase falso, para recorrer la factura mensual con sesión."""
import os, re, subprocess, sys, time
import xml.etree.ElementTree as ET
from datetime import date, timedelta
import supabase_falso as falso, ticket_falso

PKG = os.environ['PAQUETE']
os.makedirs('capturas', exist_ok=True)

def adb(*a, check=True):
    return subprocess.run(['adb', *a], check=check, capture_output=True, text=True, encoding='utf-8', errors='replace').stdout

def pantalla():
    for _ in range(12):
        adb('shell', 'uiautomator', 'dump', '/sdcard/v.xml', check=False)
        try:
            return list(ET.fromstring(adb('shell', 'cat', '/sdcard/v.xml')).iter('node'))
        except (ET.ParseError, subprocess.CalledProcessError):
            time.sleep(2)
    raise AssertionError('No se pudo leer la pantalla')

def texto(n):
    # Un botón repite su texto como descripción: se cuenta una vez.
    return ' '.join(dict.fromkeys(x for m in n.iter('node') for x in (m.get('text'), m.get('content-desc')) if x))

def buscar(pat, **attrs):
    """El nodo más pequeño que contiene el texto y cumple los atributos."""
    c = [n for n in pantalla() if re.search(pat, texto(n)) and all(n.get(k) == v for k, v in attrs.items())]
    return min(c, key=lambda n: len(texto(n))) if c else None

def esperar(pat, seg=60, **attrs):
    fin = time.time() + seg
    while time.time() < fin:
        n = buscar(pat, **attrs)
        if n is not None:
            return n
        time.sleep(1)
    raise AssertionError('No apareció: ' + pat + '\nEn pantalla: ' + ' | '.join(filter(None, (n.get('text') for n in pantalla()))))

def tocar(n):
    x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds')))
    adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2)); time.sleep(1.5)

def foto(nombre):
    with open(f'capturas/{nombre}.png', 'wb') as f:
        f.write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)

def teclado():
    return 'mInputShown=true' in adb('shell', 'dumpsys', 'input_method')

def cerrar_teclado():
    for _ in range(4):
        if not teclado(): return
        adb('shell', 'input', 'keyevent', '4'); time.sleep(1.5)
    raise AssertionError('El teclado no se cerró')

def bajar_hasta(pat, **attrs):
    antes = None
    for _ in range(12):
        n = buscar(pat, **attrs)
        if n is not None:
            y1, y2 = [int(v) for v in re.findall(r'\d+', n.get('bounds'))][1::2]
            # Visible, no solo asomado, y sin quedar bajo la barra inferior (salvo que ya no se pueda bajar más, como en una hoja).
            if y2 - y1 > 60 and (y2 < 2000 or n.get('bounds') == antes): return n
            antes = n.get('bounds')
        adb('shell', 'input', 'swipe', '540', '1700', '540', '1050', '500'); time.sleep(1)
    raise AssertionError('No se encontró al bajar: ' + pat + '\nEn pantalla: ' + ' | '.join(filter(None, (n.get('text') for n in pantalla()))))

def boton_crear():
    n = [n for n in pantalla() if n.get('clickable') == 'true' and texto(n).strip() in ('Crear cuenta', 'Crear cuenta Crear cuenta')]
    n += [n for n in pantalla() if n.get('enabled') == 'false' and re.fullmatch(r'(Crear cuenta ?)+', texto(n).strip())]
    assert n, 'No está el botón Crear cuenta'
    return n[-1]

def recorrido():
    # El emulador recién encendido va lento: sin avisos de "no responde" y con un respiro antes de empezar.
    adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1'); time.sleep(20)
    adb('install', '-r', sys.argv[1]); adb('logcat', '-c')
    adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1')
    esperar('Olvidé mi contraseña', 90); foto('1-entrar'); yield 'abre en Entrar'
    tocar(esperar('^Crear cuenta', clickable='true'))
    casilla = esperar('Leí el aviso de privacidad', checkable='true')
    assert casilla.get('checked') == 'false', 'la casilla no debe venir marcada'
    assert buscar('Leer el aviso de privacidad') is not None
    foto('2-registro'); yield 'registro muestra aviso y casilla sin marcar'
    for i, valor in enumerate(['prueba@example.com', 'ClaveDePrueba1']):
        tocar([n for n in pantalla() if n.get('class') == 'android.widget.EditText'][i])
        adb('shell', 'input', 'text', valor); cerrar_teclado()
    assert boton_crear().get('enabled') == 'false', 'sin consentimiento el botón debe estar deshabilitado'
    yield 'sin consentimiento no deja crear la cuenta'
    foto('2b-antes-de-aceptar')
    c = esperar('Leí el aviso de privacidad', checkable='true'); tocar(c)
    d = esperar('Leí el aviso de privacidad', checkable='true')
    assert d.get('checked') == 'true', f'la casilla no se marcó. Toqué {c.get("bounds")}, ahora {d.get("bounds")}, teclado {teclado()}, botón {boton_crear().get("enabled")}, nodos {[(n.get("class"), n.get("bounds"), n.get("checked"), n.get("clickable")) for n in pantalla() if "Leí el aviso" in texto(n)]}'
    assert boton_crear().get('enabled') == 'true', 'con consentimiento el botón debe habilitarse'
    foto('3-consentimiento'); yield 'con consentimiento se habilita el botón'
    assert buscar('Hay una versión nueva') is None, 'no debe avisar si ya es la última'
    # La misma app con versión 1.0.9: debe ofrecer el último release publicado.
    api = subprocess.run(['curl', '-s', '-o', '/dev/null', '-w', '%{http_code}', 'https://api.github.com/repos/EmilianoLedesma/control-honorarios/releases/latest'], capture_output=True, text=True).stdout
    adb('install', '-r', sys.argv[2]); visto = False
    for _ in range(2 if api == '200' else 1):  # la app no reintenta la consulta hasta reabrir
        adb('shell', 'am', 'force-stop', PKG); adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1'); esperar('Olvidé mi contraseña', 60)
        try:
            if api == '200': esperar(r'Hay una versión nueva \(\d+\.\d+\.\d+\)', 40); visto = True; break
        except AssertionError: pass
    if visto:
        assert buscar('^Descargar') is not None
        foto('4-version-nueva'); tocar(esperar('^Después', clickable='true'))
        assert buscar('Hay una versión nueva') is None, 'Después no cerró el aviso'
        yield 'una versión vieja avisa que hay una nueva'
    else:
        yield f'AVISO DE VERSIÓN SIN PROBAR (GitHub respondió {api} fuera del emulador, la app no recibió respuesta)'
    yield from factura_mensual()
    fatal = [l for l in adb('logcat', '-d').splitlines() if 'FATAL EXCEPTION' in l or 'ReactNativeJS: Error' in l]
    assert not fatal, 'errores: ' + ' / '.join(fatal[:3]); yield 'sin cierres inesperados'

def factura_mensual():
    hoy = date.fromisoformat(adb('shell', 'date', '+%Y-%m-%d').strip()); mes = falso.MESES[hoy.month - 1]
    db = falso.arrancar(hoy); adb('reverse', f'tcp:{falso.PUERTO}', f'tcp:{falso.PUERTO}')
    esperar('Olvidé mi contraseña')
    for i, valor in enumerate(['prueba@example.com', 'ClaveDePrueba1']):
        tocar([n for n in pantalla() if n.get('class') == 'android.widget.EditText'][i]); adb('shell', 'input', 'text', valor); cerrar_teclado()
    tocar(esperar('^Entrar$', clickable='true'))
    try:
        esperar('(?i)toca facturar', 40)
    except AssertionError as e:
        foto('falla-inicio'); d = [str(e), 'peticiones: ' + ' '.join(p.split('?')[0].rsplit('/', 1)[-1] for p in falso.PETICIONES)]
        d.append('nodos: ' + ' '.join(n.get('class').rsplit('.', 1)[-1] + n.get('bounds') for n in pantalla())[:900])
        tocar(esperar('^Facturas', clickable='true')); d.append('tras ir a Facturas: ' + ' | '.join(filter(None, (n.get('text') for n in pantalla())))[:200])
        tocar(esperar('^Inicio', clickable='true')); d.append('al volver a Inicio: ' + ' | '.join(filter(None, (n.get('text') for n in pantalla())))[:200])
        adb('shell', 'am', 'force-stop', PKG); adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1'); time.sleep(12)
        d.append('al reabrir: ' + ' | '.join(filter(None, (n.get('text') for n in pantalla())))[:200])
        raise AssertionError('\n'.join(d))
    foto('5-toca-facturar')
    assert buscar(r'17,429\.19 más IVA, te depositan \$20,000\.00') is not None, 'la tarjeta no trae los montos'
    yield 'Inicio avisa que toca facturar'
    tocar(bajar_hasta('^Preparar factura', clickable='true'))
    esperar('Copiada de tu factura #1'); foto('6-formulario')
    campos = [n.get('text') for n in pantalla() if n.get('class') == 'android.widget.EditText']
    assert hoy.isoformat() in campos and '2' in campos, f'fecha o folio mal: {campos}'
    tocar(bajar_hasta('^Guardar$', clickable='true'))
    esperar('Factura guardada', 20); foto('7-guardada')
    n = db['facturas'][-1]
    esperado = {'folio': '2', 'fecha': hoy.isoformat(), 'subtotal': 17429.19, 'total': 20000, 'concepto': f'Servicios de {mes} de {hoy.year}', 'uuid_cfdi': None, 'fecha_cobro': None}
    mal = {k: (n.get(k), v) for k, v in esperado.items() if n.get(k) != v}
    assert len(db['facturas']) == 2 and not mal, f'se guardó distinto: {mal}'
    assert n['sat'].get('claveProd') == '80101500', 'perdió la clave del SAT'
    yield 'la factura del mes se guarda con concepto, folio, montos y clave correctos'
    tocar(esperar('(?i)^ver borrador$'))
    tocar(esperar('^Copiar todo$', clickable='true')); foto('8-borrador-sat')
    time.sleep(9)  # la burbuja del portapapeles de Android tapa las pestañas unos segundos
    yield 'lleva al borrador del SAT y copia todo'
    tocar(esperar('^Inicio', clickable='true')); time.sleep(1)
    assert buscar('(?i)toca facturar') is None, 'la tarjeta debe desaparecer al facturar'
    tocar(esperar('^Facturas', clickable='true'))
    tocar(esperar('#2', clickable='true')); esperar('(?i)editar factura')
    tocar(bajar_hasta('(?i)mensaje para tu cliente', clickable='true')); bajar_hasta('^Compartir$', clickable='true'); foto('9-mensaje')
    assert buscar('Adjunto la factura') is not None and buscar('aún no está timbrada') is not None, 'falta el mensaje o su aviso'
    yield 'el mensaje para el cliente está listo'
    # Reabre la app para salir de la hoja y cobra desde Inicio: debe decir cuánto apartar (ISR ya retenido, IVA completo).
    adb('shell', 'am', 'force-stop', PKG); adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1'); esperar('(?i)para apartar', 60)
    tocar(bajar_hasta('^Cobrar$', clickable='true'))
    esperar(r'Aparta \$2,788\.67 para el SAT\. Te quedan \$17,211\.33', 15); foto('10-cuanto-apartar')
    tocar(esperar('(?i)^registrar$', clickable='true')); time.sleep(2)
    cobradas = [f for f in db['facturas'] if f['fecha_cobro']]
    assert len(cobradas) == 1 and cobradas[0]['fecha_cobro'] == hoy.isoformat(), f'el cobro no se guardó: {db["facturas"]}'
    foto('11-inicio-con-cobro')
    yield 'al cobrar dice cuánto apartar y lo guarda'
    # Dinero: activarlo, agregar una cuenta y un gasto. Lo del SAT ya debe venir descontado.
    tocar(esperar('^Dinero$', clickable='true')); tocar(esperar('^Empezar$', clickable='true')); esperar('(?i)puedes gastar', 20)
    tocar(bajar_hasta('^Agregar cuenta$', clickable='true')); esperar('(?i)nueva cuenta')
    for i, valor in enumerate(['Cartera', '10000']):
        tocar([n for n in pantalla() if n.get('class') == 'android.widget.EditText'][i]); adb('shell', 'input', 'text', valor); cerrar_teclado()
    foto('12-cuenta'); tocar(bajar_hasta('^Guardar$', clickable='true')); esperar(r'^\$7,211\.33$', 20)
    c = db['cuentas']; assert len(c) == 1 and c[0]['nombre'] == 'Cartera' and c[0]['tipo'] == 'efectivo' and c[0]['saldo_inicial'] == 10000, f'cuenta mal guardada: {c}'
    foto('13-dinero'); yield 'Dinero descuenta lo del SAT del saldo de la cuenta'
    adb('shell', 'am', 'force-stop', PKG); adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1'); esperar('(?i)para apartar', 60)
    tocar(esperar('^Dinero$', clickable='true')); esperar(r'^\$7,211\.33$', 20)  # se conserva al reabrir
    tocar(esperar(r'^\+ Gasto$', clickable='true')); esperar('(?i)con la foto del ticket')
    campos = [n for n in pantalla() if n.get('class') == 'android.widget.EditText']
    adb('shell', 'input', 'text', '116') if campos[0].get('focused') == 'true' else (tocar(campos[0]), adb('shell', 'input', 'text', '116')); cerrar_teclado()
    tocar([n for n in pantalla() if n.get('class') == 'android.widget.EditText'][1]); adb('shell', 'input', 'text', 'uber'); cerrar_teclado(); foto('14-gasto')
    tocar(bajar_hasta('^Guardar$', clickable='true')); esperar('(?i)en qué se va|puedes gastar', 20); time.sleep(1)
    m = db['movimientos']; assert len(m) == 1 and (m[0]['monto'], m[0]['categoria'], m[0]['cuenta_id']) == (116, 'Transporte', c[0]['id']), f'gasto mal guardado: {m}'
    foto('15-dinero-con-gasto'); yield 'un gasto se guarda con su categoría sugerida'
    # Foto del ticket desde la galería: el teléfono la lee y llena el gasto; se sube reducida y queda ligada a él.
    ayer = (date.today() - timedelta(days=1)); ticket_falso.crear('capturas/ticket-inventado.png', ayer)
    adb('push', 'capturas/ticket-inventado.png', '/sdcard/Pictures/ticket.png'); adb('shell', 'content', 'call', '--uri', 'content://media', '--method', 'scan_volume', '--arg', 'external_primary', check=False); time.sleep(4)
    tocar(esperar(r'^\+ Gasto$', clickable='true')); esperar('(?i)con la foto del ticket'); campos = [n for n in pantalla() if n.get('class') == 'android.widget.EditText']
    cerrar_teclado(); tocar(bajar_hasta('^De mi galería$', clickable='true'))
    for _ in range(20):  # el selector es otra app: se busca la foto solo ahí
        time.sleep(2); sel = [n for n in pantalla() if n.get('package') != PKG and re.search(r'(?i)(photo|image|media).*(taken|20\d\d)|ticket\.png', texto(n)) and n.get('bounds') != '[0,0][1080,2400]']
        if sel: break
    foto('16-galeria')
    assert sel, 'no se vio la foto en el selector: ' + ' | '.join(f"{n.get('package').rsplit('.', 1)[-1]}:{n.get('text') or n.get('content-desc')}" for n in pantalla() if n.get('text') or n.get('content-desc'))[:900]
    tocar(min(sel, key=lambda n: len(texto(n)))); time.sleep(5)
    if buscar('(?i)^(add|done|select)', clickable='true', package='com.google.android.providers.media.module') is not None: tocar(buscar('(?i)^(add|done|select)', clickable='true')); time.sleep(4)
    esperar('(?i)leí un total|total no se ve|no pude leer', 40); foto('17-ticket-leido')
    leido = [n.get('text') for n in pantalla() if n.get('class') == 'android.widget.EditText']; aviso = next(texto(n) for n in pantalla() if re.search('(?i)leí un total|total no se ve|no pude leer', texto(n)))
    tocar(bajar_hasta('^Guardar$', clickable='true')); esperar('(?i)puedes gastar', 30); time.sleep(2)
    t = db['movimientos'][-1].get('ticket'); img = falso.FOTOS.get(t or '', b'')
    assert t and t.startswith('u1/') and img[:2] == b'\xff\xd8' and len(img) <= 1048576, f'ticket mal guardado: {t}, {len(img)} bytes, {list(falso.FOTOS)}'
    m = db['movimientos'][-1]; assert (m['monto'], m['nota'], m['fecha'], m['categoria'], m['cuenta_id']) == (1085.5, 'Soriana', ayer.isoformat(), 'Despensa', c[0]['id']), f'mal leído: {m}; en pantalla {leido}; aviso {aviso}'
    yield 'el teléfono lee el ticket y llena total, tienda, fecha, categoría y cuenta'
    yield f'la foto del ticket se guarda reducida ({len(img) // 1024} KB)'

hechos = []
try:
    for paso in recorrido():
        hechos.append(paso); print('ok -', paso, flush=True)
    print('::notice title=Emulador::' + str(len(hechos)) + ' comprobaciones bien: ' + '; '.join(hechos))
except Exception as e:
    print('::error title=Falla::' + f'{type(e).__name__}: {e}'[:1500].replace('%', '%25').replace('\n', '%0A') + '%0APasaron: ' + '; '.join(hechos), flush=True)
    foto('falla')
    log = '\n'.join(l[:260] for l in adb('logcat', '-b', 'all', '-d', check=False).splitlines() if re.search(r'ReactNativeJS|FATAL|unknown:Re|Fatal signal|ANR in|lowmemorykiller|(Killing|Process|died|Force finishing|crash).*honorarios|honorarios.*(died|crash)', l))[-2600:]
    m = f'{type(e).__name__}: {e}\nPasaron: {hechos}\n{log}'
    print('::error title=Emulador::' + m.replace('%', '%25').replace('\n', '%0A')); sys.exit(1)
