"""Recorre el acceso de la app en un Android virtual. No envía el registro: no crea cuentas ni toca datos."""
import os, re, subprocess, sys, time
import xml.etree.ElementTree as ET

PKG = os.environ['PAQUETE']
os.makedirs('capturas', exist_ok=True)

def adb(*a, check=True):
    return subprocess.run(['adb', *a], check=check, capture_output=True, text=True).stdout

def pantalla():
    for _ in range(12):
        adb('shell', 'uiautomator', 'dump', '/sdcard/v.xml', check=False)
        try:
            return list(ET.fromstring(adb('shell', 'cat', '/sdcard/v.xml')).iter('node'))
        except (ET.ParseError, subprocess.CalledProcessError):
            time.sleep(2)
    raise AssertionError('No se pudo leer la pantalla')

def texto(n):
    return ' '.join(x for m in n.iter('node') for x in (m.get('text'), m.get('content-desc')) if x)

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

def boton_crear():
    n = [n for n in pantalla() if n.get('clickable') == 'true' and texto(n).strip() in ('Crear cuenta', 'Crear cuenta Crear cuenta')]
    n += [n for n in pantalla() if n.get('enabled') == 'false' and re.fullmatch(r'(Crear cuenta ?)+', texto(n).strip())]
    assert n, 'No está el botón Crear cuenta'
    return n[-1]

def recorrido():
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
    if api == '200':
        adb('install', '-r', sys.argv[2]); adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1')
        esperar(r'Hay una versión nueva \(\d+\.\d+\.\d+\)', 60); assert buscar('^Descargar') is not None
        foto('4-version-nueva'); tocar(esperar('^Después', clickable='true'))
        assert buscar('Hay una versión nueva') is None, 'Después no cerró el aviso'
        yield 'una versión vieja avisa que hay una nueva'
    else:
        yield f'aviso de versión sin probar (GitHub respondió {api})'
    fatal = [l for l in adb('logcat', '-d').splitlines() if 'FATAL EXCEPTION' in l or 'ReactNativeJS: Error' in l]
    assert not fatal, 'errores: ' + ' / '.join(fatal[:3]); yield 'sin cierres inesperados'

hechos = []
try:
    for paso in recorrido():
        hechos.append(paso); print('ok -', paso)
    print('::notice title=Emulador::' + str(len(hechos)) + ' comprobaciones bien: ' + '; '.join(hechos))
except Exception as e:
    foto('falla')
    log = '\n'.join(l for l in adb('logcat', '-d', check=False).splitlines() if re.search('ReactNativeJS|AndroidRuntime|FATAL', l))[-1500:]
    m = f'{type(e).__name__}: {e}\nPasaron: {hechos}\n{log}'
    print('::error title=Emulador::' + m.replace('%', '%25').replace('\n', '%0A')); sys.exit(1)
