// Le miniature delle foto, fatte al momento dalla foto originale (dalla 0.47.0).
//
// Specifica 0.47.0 §2: nessuna copia salvata (né su SharePoint né su L:), e
// niente libreria pesante (sharp) né servizio di anteprima. Qui c'è tutto quello
// che serve, senza dipendenze:
//
//   1. del JPEG si leggono SOLO i coefficienti DC: un valore per ogni blocco
//      8×8, che è la media del blocco. Sono già l'immagine ridotta a 1/8 (è
//      quello che fa libjpeg alla scala 1/8, e il collaudo confronta le due).
//      I coefficienti AC si attraversano senza calcolarli: niente IDCT, niente
//      memoria per l'immagine intera (una foto da 12 Mpx si legge in un
//      decimo dello spazio);
//      Per le foto della riunione, che si vedono grandi, si tengono anche i tre
//      coefficienti più bassi dopo il DC: danno l'immagine a 1/4 (`quarto`);
//   2. si riduce ancora, a media d'area, fino a LATO_MINIATURA sul lato lungo;
//   3. si gira secondo l'orientamento EXIF (le foto originali di FotoCantiere
//      lo portano; quelle delle segnalazioni sono già ricodificate dritte);
//   4. si codifica in JPEG baseline, abbassando la qualità finché sta sotto
//      MASSIMO_MINIATURA byte.
//
// Formati letti: JPEG baseline e progressivo a codifica di Huffman, 8 bit, in
// grigi o a colori (YCbCr), con o senza marcatori di restart. Tutto il resto
// (PNG, HEIC, JPEG aritmetico, a 12 bit, senza perdita, CMYK) è il caso
// `formato`: la miniatura non si fa e l'app lo dice sulla singola foto.

export const LATO_MINIATURA = 256;
export const MASSIMO_MINIATURA = 30 * 1024;
// Le foto della riunione si vedono in schede larghe fino a 386 px (Designer, 29/12/2026).
export const RIUNIONE = { lato: 640, massimo: 100 * 1024, quarto: true };
// Oltre questi limiti la miniatura non si fa (caso `troppo_grande`): una foto
// così non viene da un telefono, e leggerla terrebbe occupata la funzione.
export const MASSIMO_BYTE_ORIGINALE = 25 * 1024 * 1024;
export const MASSIMO_PIXEL = 64 * 1000 * 1000;

export class ErroreMiniatura extends Error {
  constructor(caso, messaggio) {
    super(messaggio);
    this.caso = caso;
  }
}
const formato = motivo => new ErroreMiniatura('formato', `formato non leggibile: ${motivo}`);

// Il tipo di un file si stabilisce dai suoi byte (regola di gruppo): la firma
// sta qui, in una funzione sola.
export function tipoDaiByte(byte) {
  if (!byte || byte.length < 4) return '';
  if (byte[0] === 0xFF && byte[1] === 0xD8 && byte[2] === 0xFF) return 'image/jpeg';
  if (byte[0] === 0x89 && byte[1] === 0x50 && byte[2] === 0x4E && byte[3] === 0x47) return 'image/png';
  if (byte.length >= 12 && String.fromCharCode(...byte.subarray(4, 8)) === 'ftyp') {
    const marca = String.fromCharCode(...byte.subarray(8, 12));
    if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(marca)) return 'image/heic';
  }
  if (byte.length >= 12 && String.fromCharCode(...byte.subarray(0, 4)) === 'RIFF'
    && String.fromCharCode(...byte.subarray(8, 12)) === 'WEBP') return 'image/webp';
  return '';
}

// --- Lettura: i soli coefficienti DC ------------------------------------------

// Dal posto nello zigzag ai tre coefficienti tenuti per 1/4: orizzontale, verticale, diagonale.
const BASSO = [-1, 0, 1, -1, 2];

function tabellaHuffman(conteggi, valori) {
  // F.2.2.3: per ogni lunghezza il codice più grande e dove partono i valori.
  const maxcode = new Int32Array(18).fill(-1);
  const mincode = new Int32Array(17);
  const valptr = new Int32Array(17);
  let codice = 0;
  let k = 0;
  for (let l = 1; l <= 16; l++) {
    valptr[l] = k;
    mincode[l] = codice;
    codice += conteggi[l - 1];
    k += conteggi[l - 1];
    maxcode[l] = conteggi[l - 1] ? codice - 1 : -1;
    codice <<= 1;
  }
  return { maxcode, mincode, valptr, valori };
}

function leggiOrientamento(byte, inizio, fine) {
  // APP1 «Exif\0\0», poi un'intestazione TIFF: II (Intel) o MM (Motorola).
  if (fine - inizio < 14 || String.fromCharCode(...byte.subarray(inizio, inizio + 4)) !== 'Exif') return 1;
  const t = inizio + 6;
  const intel = byte[t] === 0x49;
  const u16 = p => (intel ? byte[p] | (byte[p + 1] << 8) : (byte[p] << 8) | byte[p + 1]);
  const u32 = p => (intel
    ? (byte[p] | (byte[p + 1] << 8) | (byte[p + 2] << 16)) + byte[p + 3] * 0x1000000
    : byte[p] * 0x1000000 + ((byte[p + 1] << 16) | (byte[p + 2] << 8) | byte[p + 3]));
  const ifd = t + u32(t + 4);
  if (ifd + 2 > fine) return 1;
  const voci = u16(ifd);
  for (let i = 0; i < voci; i++) {
    const v = ifd + 2 + i * 12;
    if (v + 12 > fine) return 1;
    if (u16(v) === 0x0112) {
      const o = u16(v + 8);
      return o >= 1 && o <= 8 ? o : 1;
    }
  }
  return 1;
}

// L'immagine a 1/8 di un JPEG (con `quarto`, a 1/4): { larghezza, altezza, rgb,
// orientamento, larghezzaVera, altezzaVera }. Lancia ErroreMiniatura.
export function leggiDc(byte, { quarto = false } = {}) {
  if (tipoDaiByte(byte) !== 'image/jpeg') throw formato('non è un JPEG');
  const n = byte.length;
  const u16 = p => (byte[p] << 8) | byte[p + 1];
  const quant = [];
  const quantBassi = [];
  const tabDc = [];
  const tabAc = [];
  let intervallo = 0;
  let orientamento = 1;
  let trasformaAdobe = -1;
  let quadro = null;
  let progressivo = false;

  // --- un passaggio sui dati compressi ---------------------------------------
  function scansione(pos, componenti, ss, se, ah, al) {
    let corrente = 0;
    let bitRestanti = 0;
    let marcatore = false;
    const bit = () => {
      if (bitRestanti === 0) {
        if (marcatore || pos >= n) {
          corrente = 0;
        } else if (byte[pos] === 0xFF) {
          if (byte[pos + 1] === 0x00) { corrente = 0xFF; pos += 2; } else { marcatore = true; corrente = 0; }
        } else {
          corrente = byte[pos++];
        }
        bitRestanti = 8;
      }
      bitRestanti -= 1;
      return (corrente >> bitRestanti) & 1;
    };
    const ricevi = s => {
      let v = 0;
      for (let i = 0; i < s; i++) v = (v << 1) | bit();
      return v;
    };
    const estendi = (v, s) => (v < (1 << (s - 1)) ? v - (1 << s) + 1 : v);
    const decodifica = t => {
      let codice = 0;
      for (let l = 1; l <= 16; l++) {
        codice = (codice << 1) | bit();
        if (codice <= t.maxcode[l]) return t.valori[t.valptr[l] + codice - t.mincode[l]];
      }
      throw formato('codice di Huffman non valido');
    };

    const dcPrimo = c => {
      const t = tabDc[c.td];
      if (!t) throw formato('tabella DC mancante');
      const s = decodifica(t);
      const diff = s ? estendi(ricevi(s), s) : 0;
      c.predittore += diff;
      return c.predittore * (1 << al);
    };
    // Un coefficiente AC al posto `k` (zigzag): dei 63 se ne tengono tre, e solo per 1/4.
    const tieni = (c, indice, k, s) => {
      const v = ricevi(s);
      if (c.bassi && k <= 4 && BASSO[k] >= 0) c.bassi[indice * 3 + BASSO[k]] = estendi(v, s) * (1 << al);
    };
    const saltaAc = (c, indice) => {
      const t = tabAc[c.ta];
      if (!t) throw formato('tabella AC mancante');
      for (let k = 1; k < 64;) {
        const rs = decodifica(t);
        const s = rs & 15;
        const r = rs >> 4;
        if (s === 0) {
          if (r !== 15) break;
          k += 16;
          continue;
        }
        k += r;
        tieni(c, indice, k, s);
        k += 1;
      }
    };
    // Progressivo: la prima passata AC di un blocco. `finiti` = blocchi ancora vuoti (EOBRUN).
    // Le passate di rifinitura non si leggono: tolgono un errore di pochi livelli su 255.
    let finiti = 0;
    const primaAc = (c, indice) => {
      if (finiti > 0) { finiti -= 1; return; }
      const t = tabAc[c.ta];
      if (!t) throw formato('tabella AC mancante');
      for (let k = ss; k <= se;) {
        const rs = decodifica(t);
        const s = rs & 15;
        const r = rs >> 4;
        if (s === 0) {
          if (r !== 15) { finiti = (1 << r) - 1 + (r ? ricevi(r) : 0); break; }
          k += 16;
          continue;
        }
        k += r;
        tieni(c, indice, k, s);
        k += 1;
      }
    };
    const blocco = (c, indice) => {
      if (!progressivo) {
        c.dc[indice] = dcPrimo(c);
        saltaAc(c, indice);
      } else if (ss !== 0) {
        primaAc(c, indice);
      } else if (ah === 0) {
        c.dc[indice] = dcPrimo(c);
      } else if (bit()) {
        c.dc[indice] |= (1 << al);
      }
    };

    // Il prossimo marcatore che non sia un restart: lì finisce la scansione.
    const prossimoMarcatore = da => {
      let p = da;
      while (p + 1 < n) {
        if (byte[p] === 0xFF) {
          const m = byte[p + 1];
          if (m !== 0x00 && m !== 0xFF && !(m >= 0xD0 && m <= 0xD7)) return p;
        }
        p += 1;
      }
      return n;
    };

    // Nel progressivo le scansioni AC si saltano senza leggerle; per 1/4 serve la prima
    // passata di quelle coi coefficienti più bassi (sempre di un componente solo).
    if (progressivo && ss !== 0 && !(quarto && ss <= 4 && ah === 0 && componenti.length === 1)) return prossimoMarcatore(pos);
    if (!progressivo && (ss !== 0 || se !== 63 || ah !== 0 || al !== 0)) throw formato('scansione baseline non standard');

    const riparti = () => {
      // Dopo un restart si riparte da un byte intero, col predittore a zero.
      bitRestanti = 0;
      marcatore = false;
      let p = pos;
      while (p + 1 < n && !(byte[p] === 0xFF && byte[p + 1] >= 0xD0 && byte[p + 1] <= 0xD7)) {
        if (byte[p] === 0xFF && byte[p + 1] !== 0x00 && byte[p + 1] !== 0xFF) return false;
        p += 1;
      }
      if (p + 1 >= n) return false;
      pos = p + 2;
      finiti = 0;
      for (const c of componenti) c.predittore = 0;
      return true;
    };

    for (const c of componenti) c.predittore = 0;
    let mcu = 0;
    const conRestart = () => {
      if (intervallo && mcu > 0 && mcu % intervallo === 0) return riparti();
      return true;
    };
    if (componenti.length === 1) {
      const c = componenti[0];
      for (let by = 0; by < c.bloccoColonna; by++) {
        for (let bx = 0; bx < c.bloccoRiga; bx++) {
          if (!conRestart()) return prossimoMarcatore(pos);
          blocco(c, by * c.larghezzaDc + bx);
          mcu += 1;
        }
      }
    } else {
      for (let my = 0; my < quadro.mcuY; my++) {
        for (let mx = 0; mx < quadro.mcuX; mx++) {
          if (!conRestart()) return prossimoMarcatore(pos);
          for (const c of componenti) {
            for (let v = 0; v < c.v; v++) {
              for (let h = 0; h < c.h; h++) blocco(c, (my * c.v + v) * c.larghezzaDc + mx * c.h + h);
            }
          }
          mcu += 1;
        }
      }
    }
    return prossimoMarcatore(pos);
  }

  // --- i segmenti --------------------------------------------------------------
  let p = 2;
  while (p + 3 < n) {
    if (byte[p] !== 0xFF) { p += 1; continue; }
    const m = byte[p + 1];
    if (m === 0xFF) { p += 1; continue; }
    if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { p += 2; continue; }
    if (m === 0xD9) break;
    const lunghezza = u16(p + 2);
    const inizio = p + 4;
    const fine = p + 2 + lunghezza;
    if (lunghezza < 2 || fine > n) throw formato('segmento tagliato');
    if (m === 0xE1 && orientamento === 1) {
      orientamento = leggiOrientamento(byte, inizio, fine);
    } else if (m === 0xEE && fine - inizio >= 12 && String.fromCharCode(...byte.subarray(inizio, inizio + 5)) === 'Adobe') {
      trasformaAdobe = byte[inizio + 11];
    } else if (m === 0xDB) {
      for (let q = inizio; q < fine;) {
        const precisione = byte[q] >> 4;
        const id = byte[q] & 15;
        const passo = k => (precisione ? u16(q + 1 + 2 * k) : byte[q + 1 + k]);
        quant[id] = passo(0);
        quantBassi[id] = [passo(1), passo(2), passo(4)];
        q += 1 + (precisione ? 128 : 64);
      }
    } else if (m === 0xC4) {
      for (let q = inizio; q < fine;) {
        const classe = byte[q] >> 4;
        const id = byte[q] & 15;
        const conteggi = byte.subarray(q + 1, q + 17);
        const totale = conteggi.reduce((a, b) => a + b, 0);
        const valori = byte.slice(q + 17, q + 17 + totale);
        (classe === 0 ? tabDc : tabAc)[id] = tabellaHuffman(conteggi, valori);
        q += 17 + totale;
      }
    } else if (m === 0xDD) {
      intervallo = u16(inizio);
    } else if (m === 0xC0 || m === 0xC1 || m === 0xC2) {
      progressivo = m === 0xC2;
      if (byte[inizio] !== 8) throw formato(`precisione di ${byte[inizio]} bit`);
      const altezza = u16(inizio + 1);
      const larghezza = u16(inizio + 3);
      const nc = byte[inizio + 5];
      if (!altezza || !larghezza) throw formato('dimensioni assenti');
      if (nc !== 1 && nc !== 3) throw formato(`${nc} componenti (CMYK?)`);
      if (larghezza * altezza > MASSIMO_PIXEL) throw new ErroreMiniatura('troppo_grande', `${larghezza}×${altezza} pixel`);
      const componenti = [];
      for (let i = 0; i < nc; i++) {
        const q = inizio + 6 + i * 3;
        componenti.push({ id: byte[q], h: byte[q + 1] >> 4, v: byte[q + 1] & 15, tq: byte[q + 2] });
      }
      const hmax = Math.max(...componenti.map(c => c.h));
      const vmax = Math.max(...componenti.map(c => c.v));
      if (componenti.some(c => !c.h || !c.v || c.h > 4 || c.v > 4)) throw formato('campionamento non valido');
      const mcuX = Math.ceil(larghezza / (8 * hmax));
      const mcuY = Math.ceil(altezza / (8 * vmax));
      for (const c of componenti) {
        c.larghezzaDc = mcuX * c.h;
        c.altezzaDc = mcuY * c.v;
        c.bloccoRiga = Math.ceil(Math.ceil(larghezza * c.h / hmax) / 8);
        c.bloccoColonna = Math.ceil(Math.ceil(altezza * c.v / vmax) / 8);
        c.dc = new Int32Array(c.larghezzaDc * c.altezzaDc);
        c.bassi = quarto ? new Int32Array(c.larghezzaDc * c.altezzaDc * 3) : null;
        c.predittore = 0;
      }
      quadro = { larghezza, altezza, componenti, hmax, vmax, mcuX, mcuY };
    } else if ((m >= 0xC3 && m <= 0xCF) && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) {
      throw formato(m >= 0xC9 ? 'codifica aritmetica' : 'JPEG senza perdita o gerarchico');
    } else if (m === 0xDA) {
      if (!quadro) throw formato('scansione prima del quadro');
      const ns = byte[inizio];
      const nellaScansione = [];
      for (let i = 0; i < ns; i++) {
        const q = inizio + 1 + i * 2;
        const c = quadro.componenti.find(x => x.id === byte[q]);
        if (!c) throw formato('componente sconosciuto');
        c.td = byte[q + 1] >> 4;
        c.ta = byte[q + 1] & 15;
        nellaScansione.push(c);
      }
      const dopo = inizio + 1 + ns * 2;
      const ss = byte[dopo];
      const se = byte[dopo + 1];
      const ah = byte[dopo + 2] >> 4;
      const al = byte[dopo + 2] & 15;
      p = scansione(fine, nellaScansione, ss, se, ah, al);
      continue;
    }
    p = fine;
  }
  if (!quadro) throw formato('quadro assente');

  // --- dal DC ai pixel: media del blocco = DC / 8 + 128 ------------------------
  // A 1/4 ogni blocco dà 2×2 pixel: la DCT inversa a due punti sui quattro coefficienti bassi.
  const { larghezza, altezza, componenti, hmax, vmax } = quadro;
  const lati = quarto ? 2 : 1;
  const l8 = Math.ceil(larghezza * lati / 8);
  const a8 = Math.ceil(altezza * lati / 8);
  const piani = componenti.map(c => {
    const q = quant[c.tq];
    if (!q) throw formato('tabella di quantizzazione mancante');
    const piano = new Float32Array(l8 * a8);
    const [qx, qy, qxy] = quantBassi[c.tq];
    for (let y = 0; y < a8; y++) {
      const cy = Math.min(c.altezzaDc * lati - 1, Math.floor(y * c.v / vmax));
      const by = quarto ? cy >> 1 : cy;
      for (let x = 0; x < l8; x++) {
        const cx = Math.min(c.larghezzaDc * lati - 1, Math.floor(x * c.h / hmax));
        const i = by * c.larghezzaDc + (quarto ? cx >> 1 : cx);
        let v = c.dc[i] * q;
        if (quarto) {
          const sx = cx & 1 ? -1 : 1;
          const sy = cy & 1 ? -1 : 1;
          v += sx * c.bassi[i * 3] * qx + sy * c.bassi[i * 3 + 1] * qy + sx * sy * c.bassi[i * 3 + 2] * qxy;
        }
        piano[y * l8 + x] = v / 8 + 128;
      }
    }
    return piano;
  });
  const rgb = new Uint8ClampedArray(l8 * a8 * 3);
  const giaRgb = trasformaAdobe === 0;
  for (let i = 0; i < l8 * a8; i++) {
    if (piani.length === 1) {
      rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = piani[0][i];
    } else if (giaRgb) {
      rgb[i * 3] = piani[0][i]; rgb[i * 3 + 1] = piani[1][i]; rgb[i * 3 + 2] = piani[2][i];
    } else {
      const y = piani[0][i];
      const cb = piani[1][i] - 128;
      const cr = piani[2][i] - 128;
      rgb[i * 3] = y + 1.402 * cr;
      rgb[i * 3 + 1] = y - 0.344136 * cb - 0.714136 * cr;
      rgb[i * 3 + 2] = y + 1.772 * cb;
    }
  }
  return { larghezza: l8, altezza: a8, rgb, orientamento, larghezzaVera: larghezza, altezzaVera: altezza };
}

// --- Riduzione e orientamento ----------------------------------------------------

export function riduci({ larghezza, altezza, rgb }, lato) {
  const s = Math.min(1, lato / Math.max(larghezza, altezza));
  const nl = Math.max(1, Math.round(larghezza * s));
  const na = Math.max(1, Math.round(altezza * s));
  if (nl === larghezza && na === altezza) return { larghezza, altezza, rgb };
  const fuori = new Uint8ClampedArray(nl * na * 3);
  for (let y = 0; y < na; y++) {
    const y0 = Math.floor(y * altezza / na);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * altezza / na));
    for (let x = 0; x < nl; x++) {
      const x0 = Math.floor(x * larghezza / nl);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * larghezza / nl));
      let r = 0; let g = 0; let b = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * larghezza + xx) * 3;
          r += rgb[i]; g += rgb[i + 1]; b += rgb[i + 2];
        }
      }
      const conta = (y1 - y0) * (x1 - x0);
      const o = (y * nl + x) * 3;
      fuori[o] = r / conta; fuori[o + 1] = g / conta; fuori[o + 2] = b / conta;
    }
  }
  return { larghezza: nl, altezza: na, rgb: fuori };
}

// L'orientamento EXIF applicato ai pixel: 1 dritta, 2 specchiata, 3 girata di
// 180°, 4 capovolta, 5 trasposta, 6 da girare di 90° in senso orario, 7
// trasversa, 8 da girare di 90° in senso antiorario.
export function raddrizza({ larghezza: w, altezza: h, rgb }, orientamento) {
  if (!orientamento || orientamento === 1) return { larghezza: w, altezza: h, rgb };
  const scambia = orientamento >= 5;
  const nl = scambia ? h : w;
  const na = scambia ? w : h;
  const sorgente = {
    2: (x, y) => [w - 1 - x, y],
    3: (x, y) => [w - 1 - x, h - 1 - y],
    4: (x, y) => [x, h - 1 - y],
    5: (x, y) => [y, x],
    6: (x, y) => [y, h - 1 - x],
    7: (x, y) => [w - 1 - y, h - 1 - x],
    8: (x, y) => [w - 1 - y, x],
  }[orientamento];
  if (!sorgente) return { larghezza: w, altezza: h, rgb };
  const fuori = new Uint8ClampedArray(nl * na * 3);
  for (let y = 0; y < na; y++) {
    for (let x = 0; x < nl; x++) {
      const [sx, sy] = sorgente(x, y);
      const i = (sy * w + sx) * 3;
      const o = (y * nl + x) * 3;
      fuori[o] = rgb[i]; fuori[o + 1] = rgb[i + 1]; fuori[o + 2] = rgb[i + 2];
    }
  }
  return { larghezza: nl, altezza: na, rgb: fuori };
}

// --- Scrittura: JPEG baseline 4:4:4 con le tabelle standard (allegato K) ---------

const ZIGZAG = [
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21,
  28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61,
  54, 47, 55, 62, 63,
];
const Q_LUMA = [
  16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51,
  87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101,
  72, 92, 95, 98, 112, 100, 103, 99,
];
const Q_CROMA = [
  17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99,
  99, 99, 99, ...new Array(32).fill(99),
];
const HUFF = {
  dcL: [[0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]],
  dcC: [[0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]],
  acL: [[0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d], [
    0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07, 0x22, 0x71, 0x14,
    0x32, 0x81, 0x91, 0xa1, 0x08, 0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0, 0x24, 0x33, 0x62, 0x72, 0x82, 0x09,
    0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a,
    0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65,
    0x66, 0x67, 0x68, 0x69, 0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88,
    0x89, 0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9,
    0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca,
    0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea,
    0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa,
  ]],
  acC: [[0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 0x77], [
    0x00, 0x01, 0x02, 0x03, 0x11, 0x04, 0x05, 0x21, 0x31, 0x06, 0x12, 0x41, 0x51, 0x07, 0x61, 0x71, 0x13, 0x22, 0x32,
    0x81, 0x08, 0x14, 0x42, 0x91, 0xa1, 0xb1, 0xc1, 0x09, 0x23, 0x33, 0x52, 0xf0, 0x15, 0x62, 0x72, 0xd1, 0x0a, 0x16,
    0x24, 0x34, 0xe1, 0x25, 0xf1, 0x17, 0x18, 0x19, 0x1a, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x35, 0x36, 0x37, 0x38, 0x39,
    0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64,
    0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x82, 0x83, 0x84, 0x85, 0x86,
    0x87, 0x88, 0x89, 0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7,
    0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8,
    0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9,
    0xea, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa,
  ]],
};

function codiciHuffman([conteggi, valori]) {
  const codici = new Map();
  let codice = 0;
  let k = 0;
  for (let l = 1; l <= 16; l++) {
    for (let i = 0; i < conteggi[l - 1]; i++) codici.set(valori[k++], [codice++, l]);
    codice <<= 1;
  }
  return codici;
}
const CODICI = Object.fromEntries(Object.entries(HUFF).map(([k, v]) => [k, codiciHuffman(v)]));

// C(u)/2 · cos((2x+1)uπ/16): la DCT a 8 punti, per righe e poi per colonne.
const COSENI = (() => {
  const t = new Float64Array(64);
  for (let u = 0; u < 8; u++) {
    for (let x = 0; x < 8; x++) t[u * 8 + x] = (u === 0 ? Math.SQRT1_2 : 1) / 2 * Math.cos((2 * x + 1) * u * Math.PI / 16);
  }
  return t;
})();

function tabellaQualita(base, qualita) {
  const s = qualita < 50 ? 5000 / qualita : 200 - qualita * 2;
  return base.map(v => Math.min(255, Math.max(1, Math.floor((v * s + 50) / 100))));
}

export function codificaJpeg({ larghezza, altezza, rgb }, qualita = 75) {
  const qL = tabellaQualita(Q_LUMA, qualita);
  const qC = tabellaQualita(Q_CROMA, qualita);
  const uscita = [];
  const u16 = v => [v >> 8, v & 255];
  const segmento = (m, dati) => uscita.push(0xFF, m, ...u16(dati.length + 2), ...dati);
  uscita.push(0xFF, 0xD8);
  segmento(0xE0, [0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  segmento(0xDB, [0, ...ZIGZAG.map(i => qL[i]), 1, ...ZIGZAG.map(i => qC[i])]);
  segmento(0xC0, [8, ...u16(altezza), ...u16(larghezza), 3, 1, 0x11, 0, 2, 0x11, 1, 3, 0x11, 1]);
  segmento(0xC4, [
    0x00, ...HUFF.dcL[0], ...HUFF.dcL[1], 0x10, ...HUFF.acL[0], ...HUFF.acL[1],
    0x01, ...HUFF.dcC[0], ...HUFF.dcC[1], 0x11, ...HUFF.acC[0], ...HUFF.acC[1],
  ]);
  segmento(0xDA, [3, 1, 0x00, 2, 0x11, 3, 0x11, 0, 63, 0]);

  let accumulo = 0;
  let quanti = 0;
  const scrivi = (valore, lunghezza) => {
    for (let i = lunghezza - 1; i >= 0; i--) {
      accumulo = (accumulo << 1) | ((valore >> i) & 1);
      quanti += 1;
      if (quanti === 8) {
        uscita.push(accumulo);
        if (accumulo === 0xFF) uscita.push(0);
        accumulo = 0;
        quanti = 0;
      }
    }
  };
  const categoria = v => {
    let a = Math.abs(v);
    let c = 0;
    while (a) { c += 1; a >>= 1; }
    return c;
  };
  const bitsDi = (v, c) => (v < 0 ? v + (1 << c) - 1 : v);

  const piani = [new Float64Array(larghezza * altezza), new Float64Array(larghezza * altezza), new Float64Array(larghezza * altezza)];
  for (let i = 0; i < larghezza * altezza; i++) {
    const r = rgb[i * 3]; const g = rgb[i * 3 + 1]; const b = rgb[i * 3 + 2];
    piani[0][i] = 0.299 * r + 0.587 * g + 0.114 * b - 128;
    piani[1][i] = -0.168736 * r - 0.331264 * g + 0.5 * b;
    piani[2][i] = 0.5 * r - 0.418688 * g - 0.081312 * b;
  }
  const predittori = [0, 0, 0];
  const blocco = new Float64Array(64);
  const righe = new Float64Array(64);
  const coeff = new Int32Array(64);
  for (let by = 0; by < altezza; by += 8) {
    for (let bx = 0; bx < larghezza; bx += 8) {
      for (let c = 0; c < 3; c++) {
        const piano = piani[c];
        for (let y = 0; y < 8; y++) {
          const sy = Math.min(altezza - 1, by + y);
          for (let x = 0; x < 8; x++) blocco[y * 8 + x] = piano[sy * larghezza + Math.min(larghezza - 1, bx + x)];
        }
        for (let y = 0; y < 8; y++) {
          for (let u = 0; u < 8; u++) {
            let s = 0;
            for (let x = 0; x < 8; x++) s += COSENI[u * 8 + x] * blocco[y * 8 + x];
            righe[y * 8 + u] = s;
          }
        }
        const q = c === 0 ? qL : qC;
        for (let v = 0; v < 8; v++) {
          for (let u = 0; u < 8; u++) {
            let s = 0;
            for (let y = 0; y < 8; y++) s += COSENI[v * 8 + y] * righe[y * 8 + u];
            coeff[v * 8 + u] = Math.round(s / q[v * 8 + u]);
          }
        }
        const dc = CODICI[c === 0 ? 'dcL' : 'dcC'];
        const ac = CODICI[c === 0 ? 'acL' : 'acC'];
        const diff = coeff[0] - predittori[c];
        predittori[c] = coeff[0];
        const cd = categoria(diff);
        scrivi(...dc.get(cd));
        if (cd) scrivi(bitsDi(diff, cd), cd);
        let zeri = 0;
        for (let k = 1; k < 64; k++) {
          const v = coeff[ZIGZAG[k]];
          if (v === 0) { zeri += 1; continue; }
          while (zeri > 15) { scrivi(...ac.get(0xF0)); zeri -= 16; }
          const ca = categoria(v);
          scrivi(...ac.get((zeri << 4) | ca));
          scrivi(bitsDi(v, ca), ca);
          zeri = 0;
        }
        if (zeri > 0) scrivi(...ac.get(0x00));
      }
    }
  }
  if (quanti > 0) scrivi(0x7F, 8 - quanti);
  uscita.push(0xFF, 0xD9);
  return Buffer.from(uscita);
}

// --- Tutto insieme -------------------------------------------------------------------

const QUALITA = [72, 60, 48, 36];

// La miniatura di una foto: { byte, larghezza, altezza, qualita }. Lancia
// ErroreMiniatura con caso `formato` o `troppo_grande`.
export function miniatura(originale, { lato = LATO_MINIATURA, massimo = MASSIMO_MINIATURA, quarto = false } = {}) {
  if (!originale || !originale.length) throw formato('file vuoto');
  if (originale.length > MASSIMO_BYTE_ORIGINALE) {
    throw new ErroreMiniatura('troppo_grande', `${originale.length} byte`);
  }
  const dc = leggiDc(originale, { quarto });
  let latoCorrente = lato;
  for (let giro = 0; giro < 4; giro++) {
    const immagine = raddrizza(riduci(dc, latoCorrente), dc.orientamento);
    for (const qualita of QUALITA) {
      const byte = codificaJpeg(immagine, qualita);
      if (byte.length <= massimo) return { byte, larghezza: immagine.larghezza, altezza: immagine.altezza, qualita };
    }
    latoCorrente = Math.round(latoCorrente * 0.75);
  }
  throw new ErroreMiniatura('troppo_grande', 'miniatura oltre il massimo anche ridotta');
}
