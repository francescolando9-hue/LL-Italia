// Il banco delle foto «Per la riunione» (collaudi 153, 154, 155 e le schermate). DATI INVENTATI.
//
// Le funzioni sono quelle vere (src/riunione.js con la firma e l'identità, src/regole.js per le
// «Ultime foto»); finti sono il database e la raccolta, tutti e due in memoria. L'archivio segue
// le procedure di funzioni/strumenti/RiunioneDatabase.sql, compreso ciò che dà fastidio: una
// frase vuota su una foto già segnata NON cancella quella di prima.
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { nuovoTelefono, attendiInstallazione, MATERIALE } = require('./aiuto');

const imp = f => import(pathToFileURL(path.join(__dirname, '..', 'funzioni', f)).href);
const TOKEN = 'LLI-SEGN-collaudo-riunione';
const PERSONE = [
  { nome: 'Persona Uno', ufficio: '', tipo: 'persona', moduli: ['foto'], ruoli: ['firma'] },
  { nome: 'Persona Due', ufficio: '', tipo: 'persona', moduli: ['foto', 'segnalazioni'], ruoli: ['firma', 'apre', 'riceve', 'todo'] },
  { nome: 'Senza Foto', ufficio: '', tipo: 'persona', moduli: ['bolle'], ruoli: ['firma'] },
  { nome: 'Riunione', ufficio: '', tipo: 'servizio', moduli: ['bolle', 'foto', 'segnalazioni'], ruoli: ['apre', 'riceve'] },
];
const CANTIERI = ['MNG', 'SNZ2.1', 'SNZ2.2', 'MAR', 'SNU', 'BRU', 'TN1'];

function creaArchivio() {
  const righe = [];
  const cambi = [];
  let n = 0;
  const trova = idFoto => righe.find(r => r.IdFoto === idFoto);
  const fatto = (idFoto, idRichiesta) => cambi.some(c => c.idFoto === idFoto && c.idRichiesta === idRichiesta);
  const segnaCambio = (idFoto, idRichiesta, cambio) => cambi.push({ idFoto, idRichiesta, cambio });
  const esito = (nome, r) => ({ esito: nome, vistaIl: (r && r.VistaIl) || null, vistaDa: (r && r.VistaDa) || '' });
  const ordinate = lista => [...lista].sort((a, b) => b.SegnataIl - a.SegnataIl || b.n - a.n);
  return {
    righe,
    cambi,
    metti(riga) { n += 1; const r = { n, Riga: null, VistaIl: null, VistaDa: null, ToltaIl: null, ...riga }; righe.push(r); return r; },
    async segna({ idFoto, commessa, riga, chi, quando, idRichiesta }) {
      const r = trova(idFoto);
      const testo = riga || null;
      if (fatto(idFoto, idRichiesta)) return esito('gia_presente', r);
      if (!CANTIERI.includes(commessa)) return esito('cantiere_sconosciuto', r);
      if (r && r.Commessa !== commessa) return esito('cantiere_diverso', r);
      if (r && r.VistaIl) return esito('gia_vista', r);
      segnaCambio(idFoto, idRichiesta, 'segnata');
      if (!r) return esito('ok', this.metti({ IdFoto: idFoto, Commessa: commessa, Riga: testo, SegnataDa: chi, SegnataIl: quando }));
      if (r.ToltaIl) { Object.assign(r, { Riga: testo, SegnataDa: chi, SegnataIl: quando, ToltaIl: null }); return esito('ok', r); }
      if (testo) r.Riga = testo;
      return esito('gia_segnata', r);
    },
    async togli({ idFoto, idRichiesta }) {
      const r = trova(idFoto);
      if (fatto(idFoto, idRichiesta)) return esito('gia_presente', r);
      if (!r) return esito('foto_non_segnata');
      if (r.VistaIl) return esito('gia_vista', r);
      if (r.ToltaIl) return esito('gia_tolta', r);
      r.ToltaIl = new Date();
      segnaCambio(idFoto, idRichiesta, 'tolta');
      return esito('ok', r);
    },
    async vista({ idFoto, chi }) {
      const r = trova(idFoto);
      if (!r || r.ToltaIl) return esito('foto_non_segnata');
      if (r.VistaIl) return esito('gia_vista', r);
      Object.assign(r, { VistaIl: new Date(), VistaDa: chi });
      return esito('ok', r);
    },
    async rimetti({ idFoto, idRichiesta }) {
      const r = trova(idFoto);
      if (fatto(idFoto, idRichiesta)) return esito('gia_presente', r);
      if (!r || r.ToltaIl) return esito('foto_non_segnata');
      if (!r.VistaIl) return esito('gia_da_vedere', r);
      Object.assign(r, { VistaIl: null, VistaDa: null });
      segnaCambio(idFoto, idRichiesta, 'rimessa');
      return esito('ok', r);
    },
    async daVedere(commessa, quante) {
      return ordinate(righe.filter(r => !r.VistaIl && !r.ToltaIl && (!commessa || r.Commessa === commessa))).slice(0, quante);
    },
    async storico(dal, al, commessa, quante) {
      return righe.filter(r => r.VistaIl && !r.ToltaIl && r.VistaIl >= dal && r.VistaIl < al && (!commessa || r.Commessa === commessa))
        .sort((a, b) => b.VistaIl - a.VistaIl).slice(0, quante);
    },
    async cerca(idFoto) { const r = trova(idFoto); return r && !r.ToltaIl ? r : null; },
  };
}

// Una data come la scrive la raccolta: 14 cifre, ora italiana.
const cifre = d => new Date(d).toLocaleString('sv-SE', { timeZone: 'Europe/Rome' }).replace(/\D/g, '');

async function creaBanco({ browser, app, flow, persone = PERSONE }) {
  const { creaIdentita } = await imp('src/identita.js');
  const { creaAccesso } = await imp('src/accesso.js');
  const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
  const { creaRiunione } = await imp('src/riunione.js');
  const { creaMemoria } = await imp('src/memoria.js');
  const regole = await imp('src/regole.js');
  const raccolta = creaMemoria();
  const archivio = creaArchivio();
  const identita = creaIdentita({
    dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: persone,
  });
  const accesso = creaAccesso({ identita, token: TOKEN });
  const servizio = accesa => creaRiunione({ identita, archivio, raccolta, token: TOKEN, accesa });
  const acceso = servizio(true);
  const spento = servizio(false);
  const campione = fs.readFileSync(path.join(MATERIALE, 'foto-cantiere.jpg'));

  const banco = {
    TOKEN, archivio, raccolta, identita, chiamate: [], mandate: [], errori: [],
    // Come sta il servizio: 'acceso', 'spento', 'assente' (404 di chi la funzione non ce l'ha).
    servizio: 'acceso',
    // Un guasto scelto dal collaudo: riceve i dati, torna una risposta (o `perso: true`: la
    // scrittura passa e la risposta no; o `lento: ms`: tutto passa, ma dopo), o niente per lasciar fare.
    guasto: () => null,
    // Le foto non arrivano finché è falso: il flusso risponde 500.
    fotoPassano: true,
    di: azione => banco.chiamate.filter(c => c.azione === azione),
    // Una foto nella raccolta, com'è dopo che il flusso l'ha scritta.
    arriva(idFoto, { byte = campione, scattata = new Date(), giorniFa = 0, ...campi } = {}) {
      const ref = `/sites/Prova/FotoCantiere/${idFoto}.jpg`;
      raccolta.fileFoto.set(ref, byte);
      raccolta.invii.foto.push({
        IdClient: idFoto, Commessa: 'MNG', Fase: 'Idraulico', Piano: '', Unita: '', Prospetto: '', Scala: '', Operatore: 'Persona Uno',
        DataScatto: cifre(scattata), Genere: 'foto', Tipo: 'ARCHIVIO', Created: new Date(Date.now() - giorniFa * 86400000).toISOString(),
        FileRef: ref, File: { Length: String(byte.length) }, ...campi,
      });
    },
    // Una foto segnata e, se non si dice di no, arrivata.
    segnata({ idFoto = require('crypto').randomUUID(), commessa = 'MNG', riga = '', da = 'Persona Uno', minutiFa = 5, vista = null, arrivata = true, ...foto } = {}) {
      const quando = new Date(Date.now() - minutiFa * 60000);
      archivio.metti({ IdFoto: idFoto, Commessa: commessa, Riga: riga || null, SegnataDa: da, SegnataIl: quando, ...(vista ? { VistaIl: vista.il, VistaDa: vista.da } : {}) });
      if (arrivata) banco.arriva(idFoto, { Commessa: commessa, scattata: quando, Operatore: da, ...foto });
      return idFoto;
    },

    // Un dispositivo registrato per `nome` (vuoto: non registrato), con Foto collegata al flusso finto.
    async telefono(nome, opzioni = {}) {
      const t = await nuovoTelefono(browser, { timezoneId: 'Europe/Rome', locale: 'it-IT', ...opzioni });
      const p = t.pagina;
      await p.goto(`${app.indirizzo}/index.html`);
      await attendiInstallazione(p);
      await p.evaluate(async s => {
        // Non registrato: un nome dell'elenco dell'app, qualunque.
        const nome = s.nome || (await import('./core/operatori.js')).PERSONE[0];
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify({ endpoint: s.ricevitore, endpointElenco: s.elenco, token: s.token }));
        localStorage.setItem('llitalia.foto', JSON.stringify({ endpoint: s.foto, token: 'PROVA', conservaUltime: 20, limiteMB: 20 }));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: nome }));
      }, { ricevitore: flow.endpoint('segnalazioni-ricevitore'), elenco: flow.endpoint('segnalazioni-elenco'), foto: flow.endpoint('foto'), token: TOKEN, nome });
      if (!nome) return t;
      const impronta = await p.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'telefono', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di ${nome}`);
      const persona = (await identita.elencoPersone()).find(x => x.nome === nome);
      await identita.dispositivi.sposta(await identita.dispositivo(impronta), 'abilitati', { Abilitato: new Date().toISOString(), Persona: persona.id });
      await p.evaluate(async () => { await (await import('./core/accesso.js')).aggiornaAccesso(); });
      return t;
    },
    // Apre una pagina da capo, come chi riapre l'app.
    async vai(t, hash, selettore) {
      await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
      await t.pagina.reload();
      await t.pagina.waitForSelector(selettore, { timeout: 20000 });
    },
    // Le righe del segno e le foto, dal database del telefono.
    leggi: t => t.pagina.evaluate(async () => {
      const db = await new Promise((ok, ko) => { const r = indexedDB.open('llitalia-foto'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
      const tutto = store => new Promise((ok, ko) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
      const foto = await tutto('foto');
      const contatore = await tutto('contatore');
      const { version } = db;
      db.close();
      return {
        versione: version,
        foto: foto.map(({ id, stato, genere, progressivo, commessa, correggeIdClient }) => ({ id, stato, genere, progressivo, commessa, correggeIdClient })),
        segni: contatore.filter(r => String(r.chiave).startsWith('riunione:')),
      };
    }),
  };

  flow.stato.riunione = async dati => {
    const azione = dati && dati.azione;
    const parametri = (dati && dati.parametri) || {};
    const segna = r => {
      banco.chiamate.push({ azione, parametri, stato: r.stato, esito: r.corpo ? r.corpo.esito : 'foto' });
      return r;
    };
    if (banco.servizio === 'assente') return segna({ stato: 404 });
    const guasto = banco.guasto(dati);
    if (guasto && guasto.lento) await new Promise(r => setTimeout(r, guasto.lento));
    else if (guasto && !guasto.perso) return segna(guasto);
    const r = await (banco.servizio === 'acceso' ? acceso : spento).gestisci(dati, { registra: (p, e) => banco.errori.push(`${p}: ${e.message}`) });
    return segna(guasto && guasto.perso ? { stato: 500, corpo: { esito: 'errore_scrittura_riunione' } } : r);
  };
  flow.stato.risposte = async (dati, _n, url) => {
    if (url.startsWith('/accesso')) return accesso.gestisci(dati);
    if (url.startsWith('/foto')) {
      if (!banco.fotoPassano) return { stato: 500, corpo: {} };
      banco.mandate.push(dati);
      const byte = Buffer.from(dati.contenutoBase64, 'base64');
      banco.arriva(dati.idClient, { byte, Commessa: dati.commessa, Fase: dati.fase, Operatore: dati.operatore, Genere: dati.genere });
      return { stato: 200, corpo: { esito: 'ok' } };
    }
    return regole.leggi(dati, raccolta, { token: TOKEN, identita });
  };
  return banco;
}

module.exports = { creaBanco, TOKEN };
