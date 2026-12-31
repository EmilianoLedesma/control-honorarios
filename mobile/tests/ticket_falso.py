"""Dibuja un ticket inventado, un poco chueco, para probar que la app lo lee."""
from PIL import Image, ImageDraw, ImageFont

def crear(ruta, fecha):
    F, G = ImageFont.load_default(34), ImageFont.load_default(52)
    filas = [('LECHE ENTERA 1L', '285.50'), ('ACEITE 900ML', '800.00'), None, ('SUBTOTAL', '1,085.50'), ('TOTAL', '$1,085.50'), ('EFECTIVO', '1,100.00'), ('CAMBIO', '14.50')]
    im = Image.new('RGB', (900, 1000), '#f6f4f0'); d = ImageDraw.Draw(im)
    for y, t, f in [(60, 'SORIANA', G), (140, 'AV INVENTADA 120 COL CENTRO', F), (190, 'RFC XAX010101000', F), (240, fecha.strftime('%d/%m/%Y') + '  18:42', F)]: d.text((450, y), t, font=f, fill='#222', anchor='mt')
    for i, r in enumerate(filas):
        if r: d.text((70, 360 + i * 62), r[0], font=F, fill='#222'); d.text((830, 360 + i * 62), r[1], font=F, fill='#222', anchor='rt')
    d.text((450, 880), 'GRACIAS POR SU COMPRA', font=F, fill='#222', anchor='mt')
    fondo = Image.new('RGB', (1200, 1400), '#6b5d50'); fondo.paste(im, (150, 200)); fondo.rotate(3, resample=Image.BICUBIC, fillcolor='#6b5d50').save(ruta)
