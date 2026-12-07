// Un lettore di codici QR per i collaudi (dalla 0.50.0), scritto da capo e
// indipendente dal generatore dell'app (core/vendor/qrcode.mjs): legge una
// matrice di moduli (vero = scuro) e restituisce il testo, oppure lancia
// l'errore che dice cosa non torna.
//
// Perché c'è: «QR leggibile» (specifica 0.50.0 §6.9) non si prova guardando
// che un SVG esista. Chromium su Windows non ha BarcodeDetector (misurato il
// 03/12/2026) e nel repository non ci sono librerie di lettura; un lettore
// scritto dal generatore stesso proverebbe solo che il generatore è d'accordo
// con sé. Qui la matrice la campiona la pagina dai PIXEL del QR disegnato a
// video, e la lettura segue la norma (ISO/IEC 18004): informazione di formato
// con la sua correzione, maschera, percorso a zig-zag, blocchi interlacciati,
// modo byte.
//
// Limiti dichiarati: versioni da 1 a 6 (il QR della richiesta è la 4) e, dalla
// 0.58.0, da 7 a 14 nei soli livelli L e M (il QR dell'invito porta un link
// intero: in collaudo è sopra la 6), solo modo byte, nessuna correzione degli
// errori sui dati (il QR è disegnato pulito: un modulo sbagliato vuol dire un
// difetto, e deve fallire). Le tabelle nuove si provano da sole: con un numero
// sbagliato il testo letto non è il link, e il collaudo fallisce.

// [blocchi, totale, dati] per versione e livello (norma, tabella 9).
const BLOCCHI = {
  1: { L: [[1, 26, 19]], M: [[1, 26, 16]], Q: [[1, 26, 13]], H: [[1, 26, 9]] },
  2: { L: [[1, 44, 34]], M: [[1, 44, 28]], Q: [[1, 44, 22]], H: [[1, 44, 16]] },
  3: { L: [[1, 70, 55]], M: [[1, 70, 44]], Q: [[2, 35, 17]], H: [[2, 35, 13]] },
  4: { L: [[1, 100, 80]], M: [[2, 50, 32]], Q: [[2, 50, 24]], H: [[4, 25, 9]] },
  5: { L: [[1, 134, 108]], M: [[2, 67, 43]], Q: [[2, 33, 15], [2, 34, 16]], H: [[2, 33, 11], [2, 34, 12]] },
  6: { L: [[2, 86, 68]], M: [[4, 43, 27]], Q: [[4, 43, 19]], H: [[4, 43, 15]] },
  7: { L: [[2, 98, 78]], M: [[4, 49, 31]] },
  8: { L: [[2, 121, 97]], M: [[2, 60, 38], [2, 61, 39]] },
  9: { L: [[2, 146, 116]], M: [[3, 58, 36], [2, 59, 37]] },
  10: { L: [[2, 86, 68], [2, 87, 69]], M: [[4, 69, 43], [1, 70, 44]] },
  11: { L: [[4, 101, 81]], M: [[1, 80, 50], [4, 81, 51]] },
  12: { L: [[2, 116, 92], [2, 117, 93]], M: [[6, 58, 36], [2, 59, 37]] },
  13: { L: [[4, 133, 107]], M: [[8, 59, 37], [1, 60, 38]] },
  14: { L: [[3, 145, 115], [1, 146, 116]], M: [[4, 64, 40], [5, 65, 41]] },
};
const ALLINEAMENTO = {
  1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34],
  7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50], 11: [6, 30, 54], 12: [6, 32, 58], 13: [6, 34, 62], 14: [6, 26, 46, 66],
};
const LIVELLO = { 1: 'L', 0: 'M', 3: 'Q', 2: 'H' };

const MASCHERE = [
  (r, c) => (r + c) % 2 === 0,
  r => r % 2 === 0,
  (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r * c) % 3) + ((r + c) % 2)) % 2 === 0,
];

// BCH(15,5) del formato: i 32 codici validi, per scegliere il più vicino.
function bchFormato(dati) {
  let d = dati << 10;
  const g = 0b10100110111;
  for (let i = 14; i >= 10; i -= 1) if ((d >> i) & 1) d ^= g << (i - 10);
  return ((dati << 10) | d) ^ 0b101010000010010;
}
const FORMATI = Array.from({ length: 32 }, (_, dati) => ({ dati, codice: bchFormato(dati) }));
const distanza = (a, b) => { let x = a ^ b; let n = 0; while (x) { n += x & 1; x >>= 1; } return n; };

function leggiFormato(m) {
  const n = m.length;
  let verticale = 0;
  let orizzontale = 0;
  for (let i = 0; i < 15; i += 1) {
    const rv = i < 6 ? i : (i < 8 ? i + 1 : n - 15 + i);
    if (m[rv][8]) verticale |= 1 << i;
    const ch = i < 8 ? n - i - 1 : (i < 9 ? 15 - i : 14 - i);
    if (m[8][ch]) orizzontale |= 1 << i;
  }
  let migliore = null;
  for (const f of FORMATI) {
    const d = Math.min(distanza(f.codice, verticale), distanza(f.codice, orizzontale));
    if (!migliore || d < migliore.d) migliore = { ...f, d };
  }
  if (migliore.d > 3) throw new Error(`formato illeggibile (distanza ${migliore.d})`);
  return { livello: LIVELLO[migliore.dati >> 3], maschera: migliore.dati & 7, errori: migliore.d };
}

function riservati(n, versione) {
  const r = Array.from({ length: n }, () => Array(n).fill(false));
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      if ((i <= 8 && j <= 8) || (i <= 8 && j >= n - 8) || (i >= n - 8 && j <= 8) || i === 6 || j === 6) r[i][j] = true;
    }
  }
  const pos = ALLINEAMENTO[versione];
  for (const a of pos) {
    for (const b of pos) {
      if ((a === 6 && b === 6) || (a === 6 && b === n - 7) || (a === n - 7 && b === 6)) continue;
      for (let i = -2; i <= 2; i += 1) for (let j = -2; j <= 2; j += 1) r[a + i][b + j] = true;
    }
  }
  // Dalla versione 7: le due aree dell'informazione di versione (6×3).
  if (versione >= 7) {
    for (let i = 0; i < 6; i += 1) {
      for (let j = n - 11; j <= n - 9; j += 1) {
        r[i][j] = true;
        r[j][i] = true;
      }
    }
  }
  return r;
}

function leggiQr(m) {
  const n = m.length;
  const versione = (n - 17) / 4;
  if (!Number.isInteger(versione) || !BLOCCHI[versione]) throw new Error(`dimensione ${n}: versione non gestita`);
  if (m.some(riga => riga.length !== n)) throw new Error('matrice non quadrata');
  const { livello, maschera, errori } = leggiFormato(m);
  const funzione = riservati(n, versione);
  const bit = [];
  let su = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let k = 0; k < n; k += 1) {
      const riga = su ? n - 1 - k : k;
      for (let c = 0; c < 2; c += 1) {
        const cc = col - c;
        if (!funzione[riga][cc]) bit.push(m[riga][cc] !== MASCHERE[maschera](riga, cc));
      }
    }
    su = !su;
  }
  const byte = [];
  for (let i = 0; i + 8 <= bit.length; i += 8) byte.push(bit.slice(i, i + 8).reduce((a, b) => (a << 1) | (b ? 1 : 0), 0));
  // Blocchi interlacciati: si prende la parte dati di ciascuno.
  if (!BLOCCHI[versione][livello]) throw new Error(`versione ${versione} livello ${livello}: non gestito`);
  const blocchi = BLOCCHI[versione][livello].flatMap(([quanti, , dati]) => Array.from({ length: quanti }, () => ({ dati, byte: [] })));
  const massimo = Math.max(...blocchi.map(b => b.dati));
  let k = 0;
  for (let i = 0; i < massimo; i += 1) for (const b of blocchi) if (i < b.dati) b.byte.push(byte[k++]);
  const dati = blocchi.flatMap(b => b.byte);
  const flusso = dati.flatMap(v => Array.from({ length: 8 }, (_, i) => (v >> (7 - i)) & 1));
  const prendi = (da, quanti) => flusso.slice(da, da + quanti).reduce((a, b) => (a << 1) | b, 0);
  const modo = prendi(0, 4);
  if (modo !== 0b0100) throw new Error(`modo ${modo.toString(2)} non gestito (solo byte)`);
  // Il contatore dei caratteri: 8 bit fino alla versione 9, 16 dalla 10.
  const bitConta = versione >= 10 ? 16 : 8;
  const lunghezza = prendi(4, bitConta);
  const inizio = 4 + bitConta;
  if (inizio + lunghezza * 8 > flusso.length) throw new Error(`lunghezza ${lunghezza} oltre i dati`);
  const testo = Buffer.from(Array.from({ length: lunghezza }, (_, i) => prendi(inizio + i * 8, 8))).toString('utf8');
  return { testo, versione, livello, maschera, erroriFormato: errori };
}

// Il QR a video, campionato dai pixel dello schermo, e letto (dal collaudo 42;
// qui dalla 0.58.0, perché lo usa anche il 51). `dove` è il contenitore
// dell'SVG, disegnato con cellSize 4.
async function leggiQrDalloSchermo(p, dove) {
  const elemento = await p.$(`${dove} svg`);
  // Al centro dello schermo: la testata fissa non deve finire nell'immagine.
  await elemento.evaluate(e => e.scrollIntoView({ block: 'center' }));
  const png = await elemento.screenshot();
  const vb = await elemento.evaluate(s => s.viewBox.baseVal.width);
  const misura = await elemento.evaluate(s => s.getBoundingClientRect().width);
  const matrice = await p.evaluate(async ({ dati, vb: lato }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${dati}`;
    await img.decode();
    const tela = document.createElement('canvas');
    tela.width = img.width;
    tela.height = img.height;
    const c = tela.getContext('2d');
    c.drawImage(img, 0, 0);
    const pixel = c.getImageData(0, 0, img.width, img.height).data;
    // La griglia si ricava dai PIXEL: il riquadro scuro più esterno dà dove
    // comincia il QR e quanto è largo; il modulo è di 4 unità del viewBox
    // (cellSize 4). Così il margine non si presume dal codice: si misura.
    const scala = img.width / lato;
    const cella = 4 * scala;
    const scuro = (x, y) => { const i = (y * img.width + x) * 4; return (pixel[i] + pixel[i + 1] + pixel[i + 2]) / 3 < 128; };
    let sx = img.width, sy = img.height, ex = -1, ey = -1;
    for (let y = 0; y < img.height; y += 1) for (let x = 0; x < img.width; x += 1) if (scuro(x, y)) { sx = Math.min(sx, x); sy = Math.min(sy, y); ex = Math.max(ex, x); ey = Math.max(ey, y); }
    const n = Math.round((ex - sx + 1) / cella);
    const margini = [sx, sy, img.width - 1 - ex, img.height - 1 - ey].map(v => v / cella);
    const righe = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, k) => scuro(Math.floor(sx + (k + 0.5) * cella), Math.floor(sy + (r + 0.5) * cella))));
    return { righe, margini };
  }, { dati: png.toString('base64'), vb });
  const pxModulo = (misura / vb) * 4;
  return { ...leggiQr(matrice.righe), pxModulo, margineModuli: Math.min(...matrice.margini) };
}

module.exports = { leggiQr, leggiQrDalloSchermo };
