// Router hash della shell: le rotte si registrano per prefisso (es. "#/bolle").
import { liberaPostoNellaBarra } from './barra-moduli.js';
let rotte = [];
let outlet = null;

export function registraRotta(prefisso, render) {
  rotte.push({ prefisso, render });
  // Il prefisso più lungo vince: "#/bolle/impostazioni" prima di "#/bolle".
  rotte.sort((a, b) => b.prefisso.length - a.prefisso.length);
}

export function avviaRouter(elemento) {
  outlet = elemento;
  window.addEventListener('hashchange', gestisci);
  gestisci();
}

// Naviga via hash; con sostituisci=true non lascia traccia nella history.
export function naviga(hash, sostituisci = false) {
  if (sostituisci) {
    history.replaceState(null, '', hash);
    gestisci();
  } else {
    location.hash = hash;
  }
}

// Una guardia sola, della shell (dalla 0.57.0): riceve il percorso e risponde
// con l'hash dove andare invece, o ''. Con «Solo dispositivi registrati» acceso
// un dispositivo non registrato vede solo la registrazione.
let guardia = () => '';
export function impostaGuardia(funzione) {
  guardia = funzione;
}

function gestisci() {
  const grezzo = location.hash || '#/';
  // I parametri vanno dentro l'hash, non nella query della pagina: così non
  // vengono inviati al server né finiscono nei suoi log.
  const taglio = grezzo.indexOf('?');
  const percorso = taglio === -1 ? grezzo : grezzo.slice(0, taglio);
  const altrove = guardia(percorso);
  if (altrove && altrove !== percorso) {
    naviga(altrove, true);
    return;
  }
  const parametri = new URLSearchParams(taglio === -1 ? '' : grezzo.slice(taglio + 1));
  const rotta = rotte.find(r => percorso === r.prefisso || percorso.startsWith(r.prefisso + '/'));
  if (!rotta) {
    naviga('#/', true);
    return;
  }
  outlet.innerHTML = '';
  // Una vista larga (Home e Segnalazioni da PC) si segna da sola; ogni cambio di
  // pagina riparte dalla colonna normale (0.53.0).
  outlet.className = 'vista';
  // Il titolo di pagina lo dichiara di nuovo la rotta che si apre (0.62.0, C1).
  delete outlet.dataset.titolo;
  // Il posto del modulo nella barra si svuota: lo riempie la pagina che si apre.
  liberaPostoNellaBarra();
  const sottoPercorso = percorso.slice(rotta.prefisso.length).replace(/^\//, '');
  rotta.render(outlet, sottoPercorso, parametri);
  window.scrollTo(0, 0);
}

// Rilegge la rotta in corso: serve quando la finestra attraversa i 1024 px e la
// vista va ridisegnata nell'altra forma (0.53.0).
export function ridisegnaRotta() {
  if (outlet) gestisci();
}

// Rimuove i parametri dall'indirizzo senza ricaricare la vista: si usa dopo
// aver consumato un link di configurazione, per non lasciarne traccia.
export function pulisciParametri() {
  const grezzo = location.hash || '';
  const taglio = grezzo.indexOf('?');
  if (taglio === -1) return;
  history.replaceState(null, '', grezzo.slice(0, taglio));
}
