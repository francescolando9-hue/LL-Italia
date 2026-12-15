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

// Nella Coda invii la frase corta (Designer, 15/12/2026): cantiere e fase stanno
// già nella riga della n. X, e la frase lunga andava su tre righe.
export function fraseSostituitaBreve(sostituta) {
  return `Già corretta: la sostituisce la ${N}${sostituta.progressivo}.`;
}

// Il riquadro al posto di «Correggi questa bolla», nel visore dello storico.
export function riquadroGiaCorretta(sostituta) {
  return `
    <div class="bolle-correzione bolle-gia-corretta" id="riquadro-gia-corretta">
      <p class="titolo">${scappaHtml(fraseSostituita(sostituta))}</p>
      <p class="tenue">Si corregge una volta sola: se è sbagliata anche la ${N}${sostituta.progressivo}, correggi quella.</p>
    </div>`;
}
