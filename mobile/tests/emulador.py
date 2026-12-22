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
        adb('shell', 'input', 'text', valor); adb('shell', 'input', 'keyevent', '111'); time.sleep(1)
    assert boton_crear().get('enabled') == 'false', 'sin consentimiento el botón debe estar deshabilitado'
    yield 'sin consentimiento no deja crear la cuenta'
    tocar(esperar('Leí el aviso de privacidad', checkable='true'))
    assert esperar('Leí el aviso de privacidad', checkable='true').get('checked') == 'true', 'la casilla no se marcó'
    assert boton_crear().get('enabled') == 'true', 'con consentimiento el botón debe habilitarse'
    foto('3-consentimiento'); yield 'con consentimiento se habilita el botón'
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
