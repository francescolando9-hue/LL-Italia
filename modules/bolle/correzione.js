// Una bolla si corregge una volta sola (dalla 0.66.5; difetto 1 dell'elenco
// dei difetti dell'11/12/2026, aperto dalla 0.41.1).
//
// «Manda corretta» crea un invio nuovo con la stessa foto: tiene `idBolla` e
// `pagina` dell'originale (la pagina corretta resta la stessa pagina della
// stessa bolla) e prende un progressivo nuovo, più alto. Fino alla 0.66.4
// l'originale non si segnava, e la stessa bolla si poteva correggere senza
// limite. La correzione è già scritta così, sul telefono e nei dati inviati:
// per riconoscerla non serve una colonna nuova. Una bolla è SOSTITUITA quando
// c'è un altro invio, non bozza, con lo stesso `idBolla`, la stessa pagina e un
// progressivo più alto; la sostituta è il primo di questi. Le pagine diverse
// della stessa bolla hanno pagine diverse, e un «Riprova» rimanda lo stesso
// invio, con lo stesso identificativo: nessuno dei due conta come correzione.
//
// `voci`: righe dello storico (`idClient`, `commessa`) e invii della coda
// (`id`, `cantiere`, `stato`), anche mescolati. Senza `idBolla` o senza
// progressivo (storico di prima della 0.62.0) non si può dire: null.
import { scappaHtml } from '../../core/impostazioni.js';
import { etichettaCantiere } from '../../core/cantieri.js';
import { etichettaFaseOLotto } from '../../core/anagrafica.js';

const idDi = v => v.idClient || v.id;

export function sostitutaDi(bolla, voci) {
  if (!bolla || !bolla.idBolla || !Number.isInteger(bolla.progressivo)) return null;
  const pagina = Number(bolla.pagina) || 1;
  let sostituta = null;
  for (const v of voci || []) {
    if (!v || v.idBolla !== bolla.idBolla || (Number(v.pagina) || 1) !== pagina) continue;
    if (idDi(v) === idDi(bolla) || v.stato === 'bozza') continue;
    if (!Number.isInteger(v.progressivo) || v.progressivo <= bolla.progressivo) continue;
    if (!sostituta || v.progressivo < sostituta.progressivo) sostituta = v;
  }
  return sostituta;
}

// «n.» e il numero non vanno a capo separati (Designer, 15/12/2026): fra i due
// uno spazio che non va a capo.
const N = 'n.\u00a0';

// «Già corretta: la sostituisce la n. 57, su MAR · Murature.» Cantiere col
// suo nome, fase con l'etichetta, come nella riga dell'elenco.
export function fraseSostituita(sostituta) {
  const cantiere = sostituta.commessa || sostituta.cantiere || '';
  const dove = [cantiere && etichettaCantiere(cantiere), sostituta.fase && etichettaFaseOLotto(sostituta.fase)]
    .filter(Boolean).join(' · ');
  return `Già corretta: la sostituisce la ${N}${sostituta.progressivo}${dove ? `, su ${dove}` : ''}.`;
}

// Nella Coda invii la frase corta (Designer, 20/12/2026, guasto n. 47): niente numero di
// progressivo, che a chi è in cantiere non dice niente; dice dove è andata, col codice del cantiere.
export function fraseSostituitaBreve(sostituta) {
  const cantiere = sostituta.commessa || sostituta.cantiere || '';
  return cantiere ? `Già corretta: rimandata su ${cantiere}.` : 'Già corretta: rimandata.';
}

// Un collegamento: dall'indirizzo e dal testo (già HTML) al suo HTML.
export const legame = (href, html) => `<a class="bolle-legame" href="${scappaHtml(href)}">${html}</a>`;

// Il riquadro al posto di «Correggi questa bolla», nel visore dello storico. `href`: la bolla
// che la sostituisce, se è nello storico di questo telefono.
export function riquadroGiaCorretta(sostituta, href = '') {
  const frase = scappaHtml(fraseSostituita(sostituta));
  return `
    <div class="bolle-correzione bolle-gia-corretta" id="riquadro-gia-corretta">
      <p class="titolo">${href ? legame(href, frase) : frase}</p>
      <p class="tenue">Si corregge una volta sola: se è sbagliata anche la ${N}${sostituta.progressivo}, correggi quella.</p>
    </div>`;
}

// Una bolla si corregge TUTTA (dalla 0.71.2, guasto n. 47 della terza prova): «Correggi» su una
// pagina di una bolla di più pagine porta tutte le pagine sul cantiere e sulla fase nuovi, come
// una bolla sola con la stessa `idBolla`. Fino alla 0.71.1 si correggeva la sola pagina toccata:
// una pagina andava sul cantiere nuovo e le altre restavano sul vecchio, e una bolla era divisa
// su due cantieri.
//
// Le pagine della bolla sono quelle con la stessa `idBolla`, lo stesso cantiere e la stessa fase
// della pagina toccata, che non sono già sostituite da una correzione. Una pagina già corretta
// con la 0.71.1 o prima (una sola) è sostituita e non si tocca di nuovo. Senza `idBolla`
// (storico di prima della 0.62.0) la bolla è la pagina sola. `voci`: righe dello storico e invii
// della coda, anche mescolati; per ogni numero di pagina si tiene la voce con la foto.
export function pagineDellaBolla(bolla, voci) {
  if (!bolla) return [];
  if (!bolla.idBolla) return [bolla];
  const cantiereDi = v => v.commessa || v.cantiere || '';
  const perPagina = new Map();
  for (const v of voci || []) {
    if (!v || v.idBolla !== bolla.idBolla || v.stato === 'bozza') continue;
    if (cantiereDi(v) !== cantiereDi(bolla) || (v.fase || '') !== (bolla.fase || '')) continue;
    if (sostitutaDi(v, voci)) continue;
    const n = Number(v.pagina) || 1;
    // Lo stesso invio compare nella coda e nello storico: si tiene quello con la foto.
    if (!perPagina.has(n) || (v.foto && !perPagina.get(n).foto)) perPagina.set(n, v);
  }
  // La pagina toccata c'è sempre, anche se `voci` non la contiene.
  if (!perPagina.has(Number(bolla.pagina) || 1)) perPagina.set(Number(bolla.pagina) || 1, bolla);
  return [...perPagina.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
}

// Cosa dice la correzione di una bolla di più pagine (conferma e riga sotto il pulsante).
// (Designer, 20/12/2026: otto parole, senza l'azione per l'ufficio, che sta a parte: `fraseUfficioAnnullare`.)
export const fraseTutteLePagine = quante => `Le ${quante} pagine vanno insieme sul cantiere nuovo.`;
export const fraseUfficioAnnullare = 'La bolla già mandata resta in magazzino: va annullata.';
export const fraseNonArrivata = 'Una pagina di questa bolla non è ancora arrivata: aspetta che arrivi, poi correggila.';
export const fraseSenzaFoto = pagine => `Di questa bolla ${pagine.length === 1 ? `la foto della pagina ${pagine[0]} non è` : `le foto delle pagine ${pagine.join(', ')} non sono`} più sul telefono: non si può correggere tutta da qui. Avvisa l'ufficio.`;

// Cosa si può fare per questa bolla: `pagine` (le sue pagine, in ordine), e `caso`:
// 'ok' · 'gia_corretta' · 'non_arrivata' (una pagina è ancora in coda, in invio o in errore) ·
// 'senza_foto' (di una pagina la foto non è più sul telefono, `senzaFoto` dice quali).
// Non si corregge mai a metà: o tutta la bolla, o niente.
export function valutaCorrezione(bolla, voci) {
  if (!bolla || sostitutaDi(bolla, voci)) return { caso: 'gia_corretta', pagine: [], senzaFoto: [] };
  const pagine = pagineDellaBolla(bolla, voci);
  if (pagine.some(p => p.stato && p.stato !== 'inviata')) return { caso: 'non_arrivata', pagine, senzaFoto: [] };
  const senzaFoto = pagine.filter(p => !p.foto).map(p => Number(p.pagina) || 1);
  return { caso: senzaFoto.length > 0 ? 'senza_foto' : 'ok', pagine, senzaFoto };
}
