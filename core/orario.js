// L'ora del dispositivo, scritta come viaggia verso il flow.
//
// Formato: ISO 8601 con il fuso **esplicito** — `2026-09-14T08:31:39+02:00`.
// L'offset non è un dettaglio di stile: senza, chi riceve deve indovinare se
// quelle cifre sono ora locale o UTC, e sbagliando sposta tutto di due ore.
// Il flow poi compatta la stringa a dodici cifre `AAAAMMGGHHMM` prima di
// scriverla in raccolta, perché il connettore di SharePoint riscrive qualunque
// cosa somigli a una data (nove ore di lavoro per scoprirlo: non si torna
// indietro).
//
// Sta nella shell perché era scritto due volte, identico, in
// `modules/bolle/coda.js` e `modules/foto/coda.js`: due copie della stessa
// funzione sono due verità che prima o poi divergono, e qui a divergere
// sarebbe il modo in cui l'app dichiara *quando* è successo qualcosa.

export function timestampDispositivo(data = new Date()) {
  const scarto = -data.getTimezoneOffset();
  const segno = scarto >= 0 ? '+' : '-';
  const p = n => String(Math.abs(n)).padStart(2, '0');
  return `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}` +
    `T${p(data.getHours())}:${p(data.getMinutes())}:${p(data.getSeconds())}` +
    `${segno}${p(Math.floor(Math.abs(scarto) / 60))}:${p(Math.abs(scarto) % 60)}`;
}

// La stessa forma, ma con un offset che arriva da fuori (l'EXIF della foto sa
// il fuso in cui è stata scattata, che non è per forza quello di adesso).
export function timestampConOffset(pezzi, offsetMinuti) {
  const p = n => String(Math.abs(n)).padStart(2, '0');
  const segno = offsetMinuti >= 0 ? '+' : '-';
  return `${String(pezzi.anno).padStart(4, '0')}-${p(pezzi.mese)}-${p(pezzi.giorno)}` +
    `T${p(pezzi.ore)}:${p(pezzi.minuti)}:${p(pezzi.secondi)}` +
    `${segno}${p(Math.floor(Math.abs(offsetMinuti) / 60))}:${p(Math.abs(offsetMinuti) % 60)}`;
}

// L'ora nella riga di «Oggi» in Bolle e Foto (testo deciso dal Designer il
// 09/12/2026 alle 01:31: la scheda si chiama già «Oggi», la data non si ripete).
// Un elemento rimasto in coda da un altro giorno tiene la data: senza, «01:23»
// sembrerebbe di oggi.
export function oraNellaRiga(ms, adesso = new Date()) {
  const q = quando(ms, adesso);
  return q.oggi ? q.ora : `${q.data} ${q.ora}`;
}

// Un momento letto per i testi a video: «HH:MM», «GG/MM/AAAA» e se è di oggi.
// In un posto solo (revisione C): la usano la riga di «Oggi» e «Elenco
// aggiornato alle …» delle segnalazioni (H6).
export function quando(ms, adesso = new Date()) {
  const d = new Date(ms);
  const p = n => String(n).padStart(2, '0');
  return {
    ora: `${p(d.getHours())}:${p(d.getMinutes())}`,
    data: `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`,
    oggi: d.getFullYear() === adesso.getFullYear() && d.getMonth() === adesso.getMonth() && d.getDate() === adesso.getDate(),
  };
}

// «oggi alle 09:12», «ieri alle 16:30», «23/12 alle 15:40»: un istante come si dice, sull'ora
// del dispositivo. L'anno solo se non è quello di adesso. `conIl`: «il 23/12 alle 15:40».
export function giornoEOra(istante, { conIl = false, ora = new Date() } = {}) {
  const d = new Date(istante);
  if (!istante || Number.isNaN(d.getTime())) return '';
  const p = n => String(n).padStart(2, '0');
  const mezzanotte = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const giorni = Math.round((mezzanotte(ora) - mezzanotte(d)) / 86400000);
  const giorno = giorni === 0 ? 'oggi' : giorni === 1 ? 'ieri'
    : `${conIl ? 'il ' : ''}${p(d.getDate())}/${p(d.getMonth() + 1)}${d.getFullYear() === ora.getFullYear() ? '' : `/${d.getFullYear()}`}`;
  return `${giorno} alle ${p(d.getHours())}:${p(d.getMinutes())}`;
}
