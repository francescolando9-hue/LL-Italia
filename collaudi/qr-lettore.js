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
// Limiti dichiarati: versioni da 1 a 6 (il QR della richiesta è la 4), solo
// modo byte, nessuna correzione degli errori sui dati (il QR è disegnato
// pulito: un modulo sbagliato vuol dire un difetto, e deve fallire).

// [blocchi, totale, dati] per versione e livello (norma, tabella 9).
const BLOCCHI = {
  1: { L: [[1, 26, 19]], M: [[1, 26, 16]], Q: [[1, 26, 13]], H: [[1, 26, 9]] },
  2: { L: [[1, 44, 34]], M: [[1, 44, 28]], Q: [[1, 44, 22]], H: [[1, 44, 16]] },
  3: { L: [[1, 70, 55]], M: [[1, 70, 44]], Q: [[2, 35, 17]], H: [[2, 35, 13]] },
  4: { L: [[1, 100, 80]], M: [[2, 50, 32]], Q: [[2, 50, 24]], H: [[4, 25, 9]] },
  5: { L: [[1, 134, 108]], M: [[2, 67, 43]], Q: [[2, 33, 15], [2, 34, 16]], H: [[2, 33, 11], [2, 34, 12]] },
  6: { L: [[2, 86, 68]], M: [[4, 43, 27]], Q: [[4, 43, 19]], H: [[4, 43, 15]] },
};
const ALLINEAMENTO = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34] };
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
  const blocchi = BLOCCHI[versione][livello].flatMap(([quanti, , dati]) => Array.from({ length: quanti }, () => ({ dati, byte: [] })));
  const massimo = Math.max(...blocchi.map(b => b.dati));
  let k = 0;
  for (let i = 0; i < massimo; i += 1) for (const b of blocchi) if (i < b.dati) b.byte.push(byte[k++]);
  const dati = blocchi.flatMap(b => b.byte);
  const flusso = dati.flatMap(v => Array.from({ length: 8 }, (_, i) => (v >> (7 - i)) & 1));
  const prendi = (da, quanti) => flusso.slice(da, da + quanti).reduce((a, b) => (a << 1) | b, 0);
  const modo = prendi(0, 4);
  if (modo !== 0b0100) throw new Error(`modo ${modo.toString(2)} non gestito (solo byte)`);
  const lunghezza = prendi(4, 8);
  if (12 + lunghezza * 8 > flusso.length) throw new Error(`lunghezza ${lunghezza} oltre i dati`);
  const testo = Buffer.from(Array.from({ length: lunghezza }, (_, i) => prendi(12 + i * 8, 8))).toString('utf8');
  return { testo, versione, livello, maschera, erroriFormato: errori };
}

module.exports = { leggiQr };
