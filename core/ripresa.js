// La ripresa del collegamento (dalla 0.66.2, decisione di Francesco del
// 13/12/2026).
//
// Chiave delle funzioni (`?code=`) e codice di accesso (`token`) si devono
// poter CAMBIARE senza reinvitare i telefoni. Dopo il cambio una chiamata alle
// funzioni con i valori vecchi risponde 401: vuoto, da Azure, se è cambiata la
// chiave; `token_non_valido`, dalla funzione, se è cambiato il codice. Allora,
// solo su un dispositivo REGISTRATO e solo verso le nostre funzioni (lo stesso
// indirizzo dell'elenco delle segnalazioni), l'app chiede `rinnova` alla
// funzione senza chiave `accesso-invito` (richiesta firmata dal dispositivo,
// core/accesso.js, rinnovaCollegamento), salva i valori nuovi nelle
// impostazioni delle Segnalazioni (da cui li leggono tutti i moduli) e ripete
// la chiamata UNA volta, coi valori nuovi. Se la ripresa non riesce, la
// risposta che torna è quella di prima: l'app si comporta come prima della
// 0.66.2.
//
// La chiamata si ripete con lo stesso corpo e la stessa firma: il codice non è
// fra le cose firmate (core/firma.js) e le funzioni controllano il codice prima
// della firma, quindi il nonce non è stato ancora usato.
//
// Più chiamate rifiutate insieme fanno UNA ripresa: le altre aspettano la
// stessa, o trovano i valori già cambiati e ripetono soltanto. Dopo un
// tentativo, riuscito o no, il prossimo aspetta un minuto: con le funzioni
// configurate male un telefono non le tempesta.
//
// Nessuna chiave a video, nei log o in un indirizzo nuovo: i valori passano
// solo da una richiesta all'altra e nelle impostazioni del dispositivo, dove
// già stavano.
//
// Senza import statici: lo importa core/coda-invio.js, che sta sotto quasi
// tutto; accesso e impostazioni si caricano solo quando serve una ripresa.

export const ATTESA_FRA_RIPRESE_MS = 60 * 1000;
let ripresaInCorso = null;
let ultimoTentativo = -Infinity;

// La base delle funzioni dall'indirizzo dell'elenco: { origine, percorso, chiave, token }.
function baseDa(a) {
  if (!a) return null;
  try {
    const u = new URL(a.indirizzo);
    if (!/\/segnalazioni-elenco\/?$/.test(u.pathname)) return null;
    return { origine: u.origin, percorso: u.pathname.replace(/segnalazioni-elenco\/?$/, ''), chiave: u.searchParams.get('code') || '', token: a.token };
  } catch {
    return null;
  }
}

// I valori con cui è partita la richiesta: { chiave, token }.
function valoriDi(indirizzo, opzioni) {
  let chiave = '';
  let token = '';
  try { chiave = new URL(indirizzo, location.href).searchParams.get('code') || ''; } catch { /* resta vuota */ }
  if (typeof opzioni.body === 'string') {
    try {
      const d = JSON.parse(opzioni.body);
      if (d && typeof d === 'object' && typeof d.token === 'string') token = d.token;
    } catch { /* non è JSON */ }
  }
  return { chiave, token };
}

// La stessa richiesta coi valori nuovi: `code` nell'indirizzo, `token` nel corpo.
function riscritta(indirizzo, opzioni, nuovo) {
  const u = new URL(indirizzo, location.href);
  if (u.searchParams.has('code')) u.searchParams.set('code', nuovo.chiave);
  let { body } = opzioni;
  if (typeof body === 'string') {
    try {
      const d = JSON.parse(body);
      if (d && typeof d === 'object' && !Array.isArray(d) && typeof d.token === 'string') body = JSON.stringify({ ...d, token: nuovo.token });
    } catch { /* non è JSON: resta com'è */ }
  }
  return [u.toString(), { ...opzioni, body }];
}

// Un 401 che chiede la ripresa: vuoto (Azure) o `token_non_valido` (funzione).
async function chiedeRipresa(r) {
  if (!r || r.status !== 401) return false;
  let testo = '';
  try {
    testo = await r.clone().text();
  } catch {
    return false;
  }
  if (!testo.trim()) return true;
  try {
    const d = JSON.parse(testo);
    return Boolean(d && d.esito === 'token_non_valido');
  } catch {
    return false;
  }
}

// Una ripresa sola alla volta, e non più di una al minuto. Restituisce
// { chiave, token } salvati, o null.
export function riprendiCollegamento() {
  if (ripresaInCorso) return ripresaInCorso;
  if (Date.now() - ultimoTentativo < ATTESA_FRA_RIPRESE_MS) return Promise.resolve(null);
  ultimoTentativo = Date.now();
  ripresaInCorso = (async () => {
    const { rinnovaCollegamento } = await import('./accesso.js');
    const nuovo = await rinnovaCollegamento();
    const { salvaCollegamentoServer } = await import('./storico-server.js');
    return salvaCollegamentoServer(nuovo) ? nuovo : null;
  })().catch(() => null).finally(() => { ripresaInCorso = null; });
  return ripresaInCorso;
}

// Per i collaudi: il limite di un minuto si azzera.
export function azzeraRipresa() {
  ultimoTentativo = -Infinity;
}

// --- Le funzioni trasferite (dalla 0.70.0, disegno «Funzioni su Flex» §4) ------
// Quando le funzioni passano a un'app nuova, l'app vecchia risponde a ogni
// chiamata `410 { esito: 'trasferito', funzioni: 'https://<nuova>/api/' }`
// (funzioni/src/trasferito.js). Il telefono, se il 410 viene dalla STESSA
// origine delle funzioni salvate e l'indirizzo nuovo è https, con percorso
// `/api/` e host che finisce in `.azurewebsites.net`, cambia SOLO l'origine dei
// due indirizzi salvati nelle impostazioni delle Segnalazioni (percorso, `?code=`
// e codice restano), e ripete la chiamata UNA volta verso l'indirizzo nuovo,
// con lo stesso corpo. Un secondo 410 sulla ripetizione non si segue; un 401
// sulla ripetizione passa dalla ripresa delle chiavi qui sotto. Nessun
// indirizzo a video né in console: una riga tecnica (core/tecnico.js).
//
// La chiave è quella di modules/segnalazioni/impostazioni.js (`CHIAVE`): la
// shell non importa il modulo, e la coerenza delle due copie la prova il
// collaudo 111.
const CHIAVE_SEGNALAZIONI = 'llitalia.segnalazioni';
const SUFFISSO_FUNZIONI = '.azurewebsites.net';
// L'ultimo spostamento fatto, { da, a }: più chiamate partite insieme verso
// l'app vecchia trovano gli indirizzi già spostati e ripetono soltanto.
let ultimoTrasferimento = null;

// L'origine dell'indirizzo nuovo (`https://<host>`), o null se non è accettabile.
export function origineTrasferita(valore) {
  if (typeof valore !== 'string' || !valore.trim()) return null;
  let u;
  try {
    u = new URL(valore.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (!host.endsWith(SUFFISSO_FUNZIONI) || host.length <= SUFFISSO_FUNZIONI.length) return null;
  if (!/^\/api\/?$/.test(u.pathname)) return null;
  return `https://${host}`;
}

// L'indirizzo nuovo di un 410 «trasferito», o null.
async function chiedeTrasferimento(r) {
  if (!r || r.status !== 410) return null;
  try {
    const d = await r.clone().json();
    return d && d.esito === 'trasferito' && typeof d.funzioni === 'string' ? d.funzioni : null;
  } catch {
    return null;
  }
}

// Cambia l'origine `da` in `a` negli indirizzi salvati che l'hanno; true se
// almeno uno è cambiato ed è stato salvato.
function spostaOrigine(da, a) {
  try {
    const dati = JSON.parse(localStorage.getItem(CHIAVE_SEGNALAZIONI));
    if (!dati || typeof dati !== 'object') return false;
    let cambiati = 0;
    for (const campo of ['endpoint', 'endpointElenco']) {
      if (typeof dati[campo] !== 'string' || !dati[campo]) continue;
      const u = new URL(dati[campo]);
      if (u.origin !== da) continue;
      dati[campo] = `${a}${u.pathname}${u.search}${u.hash}`;
      cambiati += 1;
    }
    if (!cambiati) return false;
    localStorage.setItem(CHIAVE_SEGNALAZIONI, JSON.stringify(dati));
    return true;
  } catch {
    return false;
  }
}

// Dopo un 410: l'indirizzo a cui ripetere la chiamata, o null se non si segue.
async function trasferimento(indirizzo, opzioni, r) {
  try {
    if (!(typeof opzioni.body === 'string' || opzioni.body === undefined)) return null;
    const funzioni = await chiedeTrasferimento(r);
    const nuova = origineTrasferita(funzioni);
    if (!nuova) return null;
    const u = new URL(indirizzo, location.href);
    const { accessoServer } = await import('./storico-server.js');
    const base = baseDa(accessoServer());
    if (!base || !u.pathname.startsWith(base.percorso)) return null;
    const giaSpostato = ultimoTrasferimento && ultimoTrasferimento.da === u.origin && ultimoTrasferimento.a === nuova && base.origine === nuova;
    if (!giaSpostato) {
      if (u.origin !== base.origine || nuova === base.origine) return null;
      if (!spostaOrigine(base.origine, nuova)) return null;
      ultimoTrasferimento = { da: base.origine, a: nuova };
      try {
        const { nascondiTecnico } = await import('./tecnico.js');
        nascondiTecnico('Funzioni spostate sull\'indirizzo nuovo.', 'trasferito, HTTP 410');
      } catch { /* la riga tecnica non è indispensabile */ }
    }
    return `${nuova}${u.pathname}${u.search}`;
  } catch {
    return null;
  }
}

// `fetch` verso le funzioni, con il trasferimento (dalla 0.70.0) e la ripresa.
// Per ogni altro indirizzo (i flow di prima, il caricamento delle foto) è
// `fetch` e basta.
export async function fetchFunzioni(indirizzo, opzioni = {}) {
  let r = await fetch(indirizzo, opzioni);
  if (r.status === 410) {
    const nuovo = await trasferimento(indirizzo, opzioni, r);
    if (!nuovo) return r;
    indirizzo = nuovo;
    r = await fetch(indirizzo, opzioni);
  }
  if (r.status !== 401) return r;
  try {
    if (!(typeof opzioni.body === 'string' || opzioni.body === undefined)) return r;
    const { accessoServer } = await import('./storico-server.js');
    const base = baseDa(accessoServer());
    if (!base) return r;
    const u = new URL(indirizzo, location.href);
    if (u.origin !== base.origine || !u.pathname.startsWith(base.percorso) || /accesso-invito\/?$/.test(u.pathname)) return r;
    if (!(await chiedeRipresa(r))) return r;
    const { registrato } = await import('./accesso.js');
    if (!registrato()) return r;
    const usati = valoriDi(indirizzo, opzioni);
    // Un'altra richiesta ha già ripreso il collegamento: basta ripetere.
    let nuovo = (usati.chiave && usati.chiave !== base.chiave) || (usati.token && usati.token !== base.token)
      ? { chiave: base.chiave, token: base.token } : null;
    if (!nuovo) nuovo = await riprendiCollegamento();
    if (!nuovo || (nuovo.chiave === usati.chiave && nuovo.token === usati.token)) return r;
    const [i2, o2] = riscritta(indirizzo, opzioni, nuovo);
    return await fetch(i2, o2);
  } catch {
    return r;
  }
}
