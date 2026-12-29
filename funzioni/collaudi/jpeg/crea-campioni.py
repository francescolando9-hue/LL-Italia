# Campioni JPEG per collaudi/miniature.test.js (dalla 0.47.0).
#
# Si esegue a mano, una volta, quando serve un campione nuovo:
#   python funzioni/collaudi/jpeg/crea-campioni.py
# e i file che produce si versionano accanto a questo script. NON serve alle
# funzioni in esercizio: Pillow e' solo il "testimone" che costruisce JPEG nei
# formati che i telefoni producono (baseline 4:2:0 e 4:4:4, progressivo, con
# marcatori di restart, in grigi, con orientamento EXIF, CMYK) e calcola, con
# libjpeg, l'immagine ridotta a 1/8 (draft), che e' fatta dei soli coefficienti
# DC: la stessa cosa che fa src/miniature.js. Il collaudo confronta le due.
#
# Le immagini sono disegnate qui (sfumature e figure), non sono foto vere.
import os
import sys
from PIL import Image, ImageDraw, ImageOps

CARTELLA = os.path.dirname(os.path.abspath(__file__))
LARGHEZZA, ALTEZZA = 330, 250  # non multipli di 16: si provano i blocchi di bordo


def disegno():
    im = Image.new('RGB', (LARGHEZZA, ALTEZZA))
    px = im.load()
    for y in range(ALTEZZA):
        for x in range(LARGHEZZA):
            px[x, y] = (x * 255 // LARGHEZZA, y * 255 // ALTEZZA, 128 + ((x + y) % 64))
    d = ImageDraw.Draw(im)
    d.rectangle([20, 20, 120, 90], fill=(220, 30, 30))
    d.ellipse([180, 60, 300, 200], fill=(30, 200, 60))
    d.rectangle([40, 150, 150, 230], fill=(250, 250, 250))
    d.line([0, 0, LARGHEZZA, ALTEZZA], fill=(0, 0, 0), width=5)
    return im


def attesa(nome, ruota=False):
    # libjpeg a scala 1/8: per ogni blocco 8x8 il solo DC.
    im = Image.open(os.path.join(CARTELLA, nome))
    # draft sceglie la scala piu' piccola che non scende sotto la misura
    # chiesta: chiedendo w//8 sceglie 1/8, e libjpeg rende ceil(w/8).
    im.draft('RGB', (im.width // 8, im.height // 8))
    im = im.convert('RGB')
    assert im.size == ((LARGHEZZA + 7) // 8, (ALTEZZA + 7) // 8) or ruota, im.size
    if ruota:
        im = ImageOps.exif_transpose(im)
    with open(os.path.join(CARTELLA, nome.replace('.jpg', '.attesa')), 'wb') as f:
        f.write(im.width.to_bytes(2, 'big') + im.height.to_bytes(2, 'big') + im.tobytes())


def quarto(nome, ruota=False):
    # libjpeg a scala 1/4, per le miniature della riunione (dal 29/12/2026).
    im = Image.open(os.path.join(CARTELLA, nome))
    im.draft('RGB', (im.width // 4, im.height // 4))
    im = im.convert('RGB')
    assert im.size == ((LARGHEZZA + 3) // 4, (ALTEZZA + 3) // 4), im.size
    if ruota:
        im = ImageOps.exif_transpose(im)
    with open(os.path.join(CARTELLA, nome.replace('.jpg', '.quarto')), 'wb') as f:
        f.write(im.width.to_bytes(2, 'big') + im.height.to_bytes(2, 'big') + im.tobytes())


CAMPIONI = ['base420.jpg', 'base444.jpg', 'base422.jpg', 'progressivo.jpg', 'restart.jpg', 'grigio.jpg']
if '--quarto' in sys.argv:  # solo i testimoni a 1/4, sui campioni che ci sono
    for nome in CAMPIONI:
        quarto(nome)
    quarto('orientamento6.jpg', ruota=True)
    sys.exit()

base = disegno()
base.save(os.path.join(CARTELLA, 'base420.jpg'), quality=85, subsampling=2)
base.save(os.path.join(CARTELLA, 'base444.jpg'), quality=85, subsampling=0)
base.save(os.path.join(CARTELLA, 'base422.jpg'), quality=85, subsampling=1)
base.save(os.path.join(CARTELLA, 'progressivo.jpg'), quality=85, subsampling=2, progressive=True)
base.save(os.path.join(CARTELLA, 'restart.jpg'), quality=85, subsampling=2, restart_marker_blocks=3)
base.convert('L').save(os.path.join(CARTELLA, 'grigio.jpg'), quality=85)
exif = Image.Exif()
exif[0x0112] = 6  # ruotata: va girata di 90 gradi in senso orario
base.save(os.path.join(CARTELLA, 'orientamento6.jpg'), quality=85, subsampling=2, exif=exif.tobytes())
base.convert('CMYK').save(os.path.join(CARTELLA, 'cmyk.jpg'), quality=85)

for nome in CAMPIONI:
    attesa(nome)
    quarto(nome)
attesa('orientamento6.jpg', ruota=True)
quarto('orientamento6.jpg', ruota=True)
print('campioni scritti in', CARTELLA)
