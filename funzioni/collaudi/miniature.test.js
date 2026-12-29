// Miniature senza librerie (dalla 0.47.0): la lettura dei soli coefficienti DC
// confrontata con libjpeg a scala 1/8 (i file `.attesa`, fatti da Pillow con
// jpeg/crea-campioni.py), la scrittura riletta, il peso sotto i 30 KB.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  leggiDc, miniatura, codificaJpeg, raddrizza, tipoDaiByte, ErroreMiniatura, MASSIMO_MINIATURA, LATO_MINIATURA,
  MASSIMO_BYTE_ORIGINALE, RIUNIONE,
} from '../src/miniature.js';

const CARTELLA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'jpeg');
const leggi = nome => fs.readFileSync(path.join(CARTELLA, nome));

function attesa(nome, scala = '.attesa') {
  const b = leggi(nome.replace('.jpg', scala));
  return { larghezza: b.readUInt16BE(0), altezza: b.readUInt16BE(2), rgb: b.subarray(4) };
}

// Differenza media e massima, sui tre canali o sulla sola luminanza.
const luma = (rgb, i) => 0.299 * rgb[i] + 0.587 * rgb[i + 1] + 0.114 * rgb[i + 2];
function scarto(a, b, soloLuma = false) {
  assert.equal(a.larghezza, b.larghezza, 'larghezza');
  assert.equal(a.altezza, b.altezza, 'altezza');
  let somma = 0;
  let massimo = 0;
  let conta = 0;
  for (let i = 0; i < a.rgb.length; i += soloLuma ? 3 : 1) {
    const d = soloLuma ? Math.abs(luma(a.rgb, i) - luma(b.rgb, i)) : Math.abs(a.rgb[i] - b.rgb[i]);
    somma += d;
    conta += 1;
    if (d > massimo) massimo = d;
  }
  return { media: somma / conta, massimo };
}

// Per 4:4:4, 4:2:2 e grigi libjpeg a 1/8 usa il solo DC di ogni blocco: il
// confronto è quasi esatto. Per 4:2:0 la crominanza, che ha blocchi di 16×16
// pixel, libjpeg la ricostruisce a 2×2 con i primi coefficienti AC, qui con il
// solo DC: i colori sono più «a quadretti» di 16 pixel, e la differenza sale ai
// bordi delle figure colorate. La luminanza invece deve tornare come per gli
// altri: lì si misura la correttezza della lettura (baseline, progressivo,
// restart), sui colori solo che non siano sbagliati.
const CASI = [
  ['base444.jpg', 1.5, 8, 1.5],
  ['grigio.jpg', 1.5, 8, 1.5],
  ['base422.jpg', 4, 120, 1.5],
  ['base420.jpg', 10, 160, 1.5],
  ['progressivo.jpg', 10, 160, 1.5],
  ['restart.jpg', 10, 160, 1.5],
];

for (const [nome, mediaMassima, puntoMassimo, lumaMassima] of CASI) {
  test(`DC di ${nome} come libjpeg a 1/8`, () => {
    const dc = leggiDc(leggi(nome));
    const s = scarto(dc, attesa(nome));
    const l = scarto(dc, attesa(nome), true);
    console.log(`# ${nome}: scarto medio ${s.media.toFixed(2)}, massimo ${s.massimo}; luminanza media ${l.media.toFixed(2)}`);
    assert.ok(l.media <= lumaMassima, `luminanza: scarto medio ${l.media.toFixed(2)} oltre ${lumaMassima}`);
    assert.ok(s.media <= mediaMassima, `scarto medio ${s.media.toFixed(2)} oltre ${mediaMassima}`);
    assert.ok(s.massimo <= puntoMassimo, `scarto massimo ${s.massimo} oltre ${puntoMassimo}`);
  });
}

// Media a celle di 2×2: per 4:2:0 la crominanza di libjpeg a 1/8, mediata sulla
// cella che copre un blocco di crominanza, è proprio il DC di quel blocco.
function a2x2({ larghezza, altezza, rgb }) {
  const l = Math.floor(larghezza / 2); const a = Math.floor(altezza / 2);
  const fuori = new Float64Array(l * a * 3);
  for (let y = 0; y < a; y++) {
    for (let x = 0; x < l; x++) {
      for (let c = 0; c < 3; c++) {
        let s = 0;
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) s += rgb[((2 * y + dy) * larghezza + 2 * x + dx) * 3 + c];
        fuori[(y * l + x) * 3 + c] = s / 4;
      }
    }
  }
  return { larghezza: l, altezza: a, rgb: fuori };
}

test('4:2:0: mediata a 2×2 la crominanza torna con libjpeg (la differenza è solo di dettaglio, non di colore)', () => {
  for (const nome of ['base420.jpg', 'progressivo.jpg', 'restart.jpg']) {
    const s = scarto(a2x2(leggiDc(leggi(nome))), a2x2(attesa(nome)));
    console.log(`# ${nome} a 2×2: scarto medio ${s.media.toFixed(2)}, massimo ${s.massimo.toFixed(1)}`);
    assert.ok(s.media <= 2, `${nome}: scarto medio a 2×2 ${s.media.toFixed(2)}`);
  }
});

test('progressivo e restart danno gli stessi DC del baseline (stessa immagine, stessa qualità)', () => {
  const base = leggiDc(leggi('base420.jpg'));
  for (const nome of ['progressivo.jpg', 'restart.jpg']) {
    const s = scarto(leggiDc(leggi(nome)), base);
    assert.ok(s.massimo <= 2, `${nome}: scarto massimo ${s.massimo}`);
  }
});

test('il campione con i restart ha davvero i restart (DRI e RSTn)', () => {
  const b = leggi('restart.jpg');
  const dri = b.indexOf(Buffer.from([0xFF, 0xDD]));
  assert.ok(dri > 0, 'DRI presente');
  let rst = 0;
  for (let i = 0; i < b.length - 1; i++) if (b[i] === 0xFF && b[i + 1] >= 0xD0 && b[i + 1] <= 0xD7) rst += 1;
  assert.ok(rst > 10, `${rst} marcatori di restart`);
});

// A 1/4 (miniature della riunione) si tengono anche i tre coefficienti più bassi. libjpeg ne usa
// qualcuno in più, quindi resta uno scarto piccolo; coi soli DC la luminanza media supera 3.
for (const nome of ['base444.jpg', 'grigio.jpg', 'base422.jpg', 'base420.jpg', 'progressivo.jpg', 'restart.jpg', 'orientamento6.jpg']) {
  test(`a 1/4 di ${nome} come libjpeg`, () => {
    const q = leggiDc(leggi(nome), { quarto: true });
    const l = scarto(raddrizza(q, q.orientamento), attesa(nome, '.quarto'), true);
    console.log(`# ${nome} a 1/4: luminanza media ${l.media.toFixed(2)}, massima ${l.massimo.toFixed(0)}`);
    assert.ok(l.media <= 1.6, `luminanza: scarto medio ${l.media.toFixed(2)}`);
    assert.ok(l.massimo <= 30, `luminanza: scarto massimo ${l.massimo.toFixed(0)}`);
  });
}

test('orientamento EXIF 6: letto, e i pixel girati come exif_transpose', () => {
  const dc = leggiDc(leggi('orientamento6.jpg'));
  assert.equal(dc.orientamento, 6);
  const dritta = raddrizza(dc, dc.orientamento);
  const l = scarto(dritta, attesa('orientamento6.jpg'), true);
  assert.ok(l.media <= 1.5, `luminanza: scarto medio ${l.media.toFixed(2)}`);
  // La stessa immagine non girata scarterebbe molto: la prova distingue.
  const storta = { ...dc, larghezza: dritta.larghezza, altezza: dritta.altezza };
  assert.ok(scarto(storta, attesa('orientamento6.jpg'), true).media > 10, 'senza girarla non deve tornare');
});

test('i formati che non si leggono danno il caso «formato», mai un crash', () => {
  for (const [byte, cosa] of [
    [leggi('cmyk.jpg'), 'CMYK'],
    [Buffer.from('89504E470D0A1A0A0000', 'hex'), 'PNG'],
    [Buffer.from('ciao'), 'testo'],
    [leggi('base420.jpg').subarray(0, 400), 'JPEG tagliato'],
  ]) {
    assert.throws(() => miniatura(byte), e => e instanceof ErroreMiniatura && e.caso === 'formato', cosa);
  }
});

test('troppo grande: oltre il limite di byte non si legge nemmeno', () => {
  const finto = Buffer.alloc(MASSIMO_BYTE_ORIGINALE + 1);
  finto[0] = 0xFF; finto[1] = 0xD8; finto[2] = 0xFF;
  assert.throws(() => miniatura(finto), e => e.caso === 'troppo_grande');
});

test('la scrittura si rilegge: la miniatura riletta somiglia a quella scritta', () => {
  const dc = leggiDc(leggi('base444.jpg'));
  const scritta = codificaJpeg(dc, 90);
  assert.equal(tipoDaiByte(scritta), 'image/jpeg');
  const riletta = leggiDc(scritta);
  // La rilettura DC è a 1/8 della scritta: si confronta col DC ricalcolato.
  assert.equal(riletta.larghezza, Math.ceil(dc.larghezza / 8));
  let somma = 0;
  for (let y = 0; y < riletta.altezza; y++) {
    for (let x = 0; x < riletta.larghezza; x++) {
      for (let c = 0; c < 3; c++) {
        let m = 0; let k = 0;
        for (let yy = y * 8; yy < Math.min(dc.altezza, y * 8 + 8); yy++) {
          for (let xx = x * 8; xx < x * 8 + 8; xx++) {
            m += dc.rgb[(yy * dc.larghezza + Math.min(dc.larghezza - 1, xx)) * 3 + c]; k += 1;
          }
        }
        // I blocchi di bordo ripetono l'ultima riga: la media è approssimata.
        somma += Math.abs(m / k - riletta.rgb[(y * riletta.larghezza + x) * 3 + c]);
      }
    }
  }
  assert.ok(somma / riletta.rgb.length < 6, `scarto ${(somma / riletta.rgb.length).toFixed(2)}`);
});

test('una foto da 4000×3000 (12 Mpx): miniatura di 256 px sotto i 30 KB, e quanto ci mette', () => {
  // Una foto «grande come un telefono» costruita qui: rumore e figure, che
  // comprimono male, il caso peggiore per il peso.
  const larghezza = 4000; const altezza = 3000;
  const rgb = new Uint8ClampedArray(larghezza * altezza * 3);
  let seme = 7;
  const caso = () => { seme = (seme * 1103515245 + 12345) & 0x7fffffff; return seme & 255; };
  for (let y = 0; y < altezza; y++) {
    for (let x = 0; x < larghezza; x++) {
      const i = (y * larghezza + x) * 3;
      const banda = ((x >> 6) + (y >> 6)) & 1;
      rgb[i] = banda ? 200 : (x * 255 / larghezza); rgb[i + 1] = (y * 255 / altezza); rgb[i + 2] = caso();
    }
  }
  const originale = codificaJpeg({ larghezza, altezza, rgb }, 85);
  const inizio = performance.now();
  const m = miniatura(originale);
  const ms = performance.now() - inizio;
  console.log(`# 12 Mpx: originale ${originale.length} byte, miniatura ${m.byte.length} byte, ${m.larghezza}×${m.altezza}, qualità ${m.qualita}, ${ms.toFixed(0)} ms`);
  assert.equal(Math.max(m.larghezza, m.altezza), LATO_MINIATURA);
  assert.ok(m.byte.length <= MASSIMO_MINIATURA, `${m.byte.length} byte`);
  assert.equal(tipoDaiByte(m.byte), 'image/jpeg');
  // Quella della riunione arriva davvero a 640: dai soli DC non passerebbe i 500.
  const r = miniatura(originale, RIUNIONE);
  console.log(`# 12 Mpx, riunione: ${r.byte.length} byte, ${r.larghezza}×${r.altezza}, qualità ${r.qualita}`);
  assert.deepEqual([r.larghezza, r.altezza], [640, 480]);
  assert.ok(r.byte.length <= RIUNIONE.massimo, `${r.byte.length} byte`);
});

test('miniature dei campioni: tutte sotto i 30 KB e col lato giusto', () => {
  for (const nome of ['base420.jpg', 'progressivo.jpg', 'restart.jpg', 'grigio.jpg', 'orientamento6.jpg']) {
    const m = miniatura(leggi(nome));
    assert.ok(m.byte.length <= MASSIMO_MINIATURA, `${nome}: ${m.byte.length} byte`);
    // 330×250 a 1/8 è 42×32: più piccola del lato, non si ingrandisce.
    assert.deepEqual([m.larghezza, m.altezza], nome === 'orientamento6.jpg' ? [32, 42] : [42, 32], nome);
  }
});

test('il tipo dai byte: JPEG, PNG, HEIC, WebP, nient\'altro', () => {
  assert.equal(tipoDaiByte(leggi('base420.jpg')), 'image/jpeg');
  assert.equal(tipoDaiByte(Buffer.from('89504E470D0A1A0A', 'hex')), 'image/png');
  assert.equal(tipoDaiByte(Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic')])), 'image/heic');
  assert.equal(tipoDaiByte(Buffer.from('RIFF0000WEBPVP8 ')), 'image/webp');
  assert.equal(tipoDaiByte(Buffer.from('%PDF-1.4')), '');
});
