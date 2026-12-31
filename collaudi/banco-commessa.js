// Il banco della pagina «Commessa»: lo usano il collaudo 176 e le tavole (schermate-commessa.js).
// Funzioni vere su liste, archivio e anagrafica finti. DATI INVENTATI; le date si contano da oggi.
//
// SNZ2.2, il cantiere pieno:
//   Segnalazioni  5 aperte (ferme da 12, 7, 4, 1 e 0 giorni), una chiusa; una aperta in un altro cantiere
//   Ordini        5: due passati, uno in arrivo, due senza data; uno evaso
//   Bolle         4 da registrare (una ferma da 20 giorni), una registrata, una scartata
//   Fatture       5 da pagare: due scadute (una col cantiere secondario), una pagata, una di un altro cantiere
//   Arrivato      4 bolle di materiali (la D-101 con la foto) e un noleggio
//   SAL           4 emessi, uno di un altro cantiere
//   Foto          5 e un video negli ultimi giorni
// MAR, quasi vuoto: solo un noleggio arrivato e la fattura divisa. TN1: niente.
const path = require('path');
const { pathToFileURL } = require('url');

const TOKEN = 'LLI-SEGN-collaudo-0840';
const PIENO = 'SNZ2.2';
// `tutto` e `fatture` amministrano: solo a loro lo Stato fatture disegna «Apri la scheda». Il SAL è a livello Supervisiona,
// tranne per `girati` e `sal`, che vedono solo ciò che è girato a loro. Il Magazzino, che per le persone nasce acceso,
// è spento a chi qui non ce l'ha.
const AMMINISTRANO = ['tutto', 'fatture'];
const SOLO_GIRATI = ['girati', 'sal'];
const PERSONE = {
  tutto: ['segnalazioni', 'magazzino', 'stato-fatture', 'sal', 'foto'],
  due: ['segnalazioni', 'foto'],
  cantiere: ['segnalazioni', 'magazzino', 'foto'],
  fatture: ['stato-fatture'],
  sal: ['sal'],
  girati: ['segnalazioni', 'sal'],
  segnalazioni: ['segnalazioni'],
  foto: ['foto'],
  niente: ['bolle'],
};

const due = n => String(n).padStart(2, '0');
const giorno = fa => { const d = new Date(Date.now() - fa * 86400000); return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`; };
const compatto = fa => `${giorno(fa).replace(/-/g, '')}000100`;
// «GG/MM» come lo scrive la pagina, coll'anno se non è quello di adesso.
const detto = fa => { const [a, m, g] = giorno(fa).split('-'); return a === giorno(0).slice(0, 4) ? `${g}/${m}` : `${g}/${m}/${a}`; };

function datiMagazzino() {
  const chi = id => ({ FornitoreRif: { Title: id === 41 ? 'Alfa Laterizi srl' : 'Beta Edilizia srl' }, FornitoreRifId: id });
  const ordine = (ID, fatto, consegna, fornitore = 41, x = {}) => ({
    ID, Title: `ORD${giorno(fatto).replace(/-/g, '')}0${ID % 10}`, Commessa: PIENO, DataOrdine: `${giorno(fatto)}T12:00:00Z`, ConsegnaPrevista: consegna === null ? null : `${giorno(consegna)}T12:00:00Z`,
    Stato: 'Pending', ...chi(fornitore), Created: `${giorno(fatto)}T12:00:00Z`, ...x,
  });
  const Ordini = [
    ordine(601, 28, 12), ordine(602, 25, 5, 42), ordine(603, 15, -13), ordine(604, 33, null, 42), ordine(605, 30, null),
    ordine(606, 40, 20, 41, { Stato: 'Evaso' }), ordine(607, 20, 3, 41, { Commessa: 'MNG' }),
  ];
  const bolla = (ID, Stato, fa, x = {}) => ({
    ID, IdClient: `scatto-${ID}`, Commessa: PIENO, Operatore: 'Operaio Uno', DataScatto: `${giorno(fa)}T09:14:00+01:00`, Stato, Fase: 'Murature', FaseProposta: 'Murature', FaseCorretta: null,
    RigheGenerate: Stato === 'Lavorata' ? 1 : 0, Created: `${giorno(fa)}T09:14:00+01:00`, FileRef: `/sites/prova/BolleInArrivo/scatto-${ID}.jpg`, File: { Length: '11173' }, ...x,
  });
  const carico = (ID, Title, numero, fa, x = {}) => ({
    ID, Title, Natura: 'Materiale', ...chi(41), NumeroBolla: numero, IdClient: `SenzaFoto-${ID}`, DataConsegna: `${giorno(fa)}T11:00:00Z`, Quantita: 10, UnitaMisura: 'pz',
    Commessa: PIENO, Fase: { Title: 'Murature' }, StatoAttribuzione: 'Automatico', ...x,
  });
  return {
    Ordini,
    OrdiniRighe: Ordini.flatMap(o => ['Blocchi per tramezzi, sp. 10 cm', 'Colla per blocchi'].map((t, n) => ({ ID: o.ID * 10 + n, OrdineId: o.ID, Title: t, Quantita: 10, UnitaMisura: 'pz', QuantitaConsegnata: null }))),
    BolleInArrivo: [bolla(501, 'Nuova', 1), bolla(502, 'Proposta', 2), bolla(503, 'Nuova', 20), bolla(504, 'Nuova', 0), bolla(505, 'Lavorata', 3), bolla(506, 'Scartata', 4)],
    Carichi: [
      carico(1, 'Colla per blocchi', 'D-101', 3, { IdClient: 'scatto-505', Quantita: 60, UnitaMisura: 'sacco' }),
      carico(2, 'Rete in fibra', 'D-102', 6, chi(42)), carico(3, 'Tasselli', 'D-103', 9), carico(4, 'Profili', 'D-104', 12),
      carico(5, 'Trabattello', 'D-105', 1, { Natura: 'Nolo' }), carico(6, 'Trabattello', 'D-106', 1, { Natura: 'Nolo', Commessa: 'MAR' }),
    ],
  };
}

function righeFatture() {
  const f = (ID, Stato, fa, x = {}) => ({
    ID, Title: 'Alfa Laterizi srl', Numero: `${7000 + ID}`, DataFattura: `${giorno(fa)}T12:00:00Z`, Commessa: PIENO, Commesse: PIENO, Societa: 'Società di prova', Totale: 100 + ID, Stato,
    Scadenza: `${giorno(-20)}T12:00:00Z`, PagataIl: null, StatoMatrix: '', Fattura: '', Chiave: `IT00000000001|TD01|${giorno(fa).slice(0, 4)}|${7000 + ID}`, ...x,
  });
  return [
    f(1, 'Scaduta', 60, { Commessa: 'MAR', Commesse: `MAR, ${PIENO}`, Scadenza: `${giorno(30)}T12:00:00Z`, Fattura: 'https://esempio.sharepoint.invalid/copie/7001.pdf' }),
    f(2, 'Scaduta', 50, { Scadenza: `${giorno(20)}T12:00:00Z` }), f(3, 'Da pagare', 10), f(4, 'Da pagare', 11), f(5, 'Autorizzata, ancora da pagare', 12),
    f(6, 'Pagata', 5, { PagataIl: `${giorno(1)}T12:00:00Z` }), f(7, 'Scaduta', 55, { Commessa: 'MNG', Commesse: 'MNG' }),
  ];
}

async function creaBancoCommessa({ browser, indirizzo, flow, aiuto }) {
  const imp = f => import(pathToFileURL(path.join(__dirname, '..', 'funzioni', f)).href);
  const { creaIdentita } = await imp('src/identita.js');
  const { creaAccesso } = await imp('src/accesso.js');
  const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
  const { creaAnagraficaFornitori } = await imp('src/anagrafica-fornitori.js');
  const { creaListeMagazzino } = await imp('src/liste-magazzino.js');
  const { creaMagazzino } = await imp('src/magazzino.js');
  const { conArchivioCarichi, creaDatabaseCarichi } = await imp('src/carichi-database.js');
  const { creaDatabaseCarichiFinto, daListaADatabase } = await imp('collaudi/database-carichi-finto.js');
  const { creaListaStatoFatture } = await imp('src/lista-stato-fatture.js');
  const { creaStatoFatture } = await imp('src/stato-fatture.js');
  const { creaListaValidazioni } = await imp('src/lista-validazioni.js');
  const { creaListaValidazioniFinta } = await imp('collaudi/lista-validazioni-finta.js');
  const { creaListeSal } = await imp('src/liste-sal.js');
  const { creaSal } = await imp('src/sal.js');
  const { creaListeMagazzinoFinte } = await imp('collaudi/liste-magazzino-finte.js');
  const { creaListaFinta } = await imp('collaudi/lista-finta.js');
  const { creaListeSalFinte, datiSalInventati, COLONNE } = await imp('collaudi/liste-sal-finte.js');
  const regole = await imp('src/regole.js');
  const { creaMemoria } = await imp('src/memoria.js');
  const { codificaJpeg } = await imp('src/miniature.js');

  const sito = 'https://esempio.sharepoint.invalid/sites/prova';
  const identita = creaIdentita({
    dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    personeIniziali: Object.entries(PERSONE).map(([nome, moduli]) => ({ nome: `Persona ${nome}`, ufficio: '', tipo: 'persona', moduli, ruoli: ['firma', 'apre', 'riceve'] })),
  });
  // Cosa cambia da un caso all'altro: `guasti` i moduli (o `modulo/azione`) che non rispondono, `spenti` quelli che
  // il server dice spenti mentre il dispositivo li crede accesi, `ferme` le risposte trattenute, `nonInviati` i SAL pronti
  // e non ancora partiti.
  const stato = { guasti: [], spenti: [], ferme: null, richieste: [], nonInviati: false };
  const anagrafica = creaAnagraficaFornitori({
    ora: Date.now,
    interroga: async () => ({ righe: [{ PartitaIva: 'IT00000000001', IdLista: 41, IdListaGruppo: null, Nome: 'Alfa Laterizi srl' }, { PartitaIva: 'IT00000000002', IdLista: 42, IdListaGruppo: null, Nome: 'Beta Edilizia srl' }] }),
  });

  const datiSal = datiSalInventati();
  const modello = datiSal.SalEmessiSalProva[0];
  datiSal.SalEmessiSalProva = [[1, 25, PIENO], [2, 40, PIENO], [3, 55, PIENO], [4, 70, PIENO], [5, 10, 'MAR']].map(([n, fa, Commessa]) => ({
    ...modello, ID: 9000 + n, Title: `SalProva${n}`, Fornitore: 'Alfa Laterizi srl', Commessa, SerieSal: '', NumeroSal: n, DataSal: `${giorno(fa)}T12:00:00Z`, ChiaveConteggio: '',
  }));
  const sal = creaSal({ identita, anagrafica, token: TOKEN, liste: creaListeSal({ sito, chiama: creaListeSalFinte({ dati: datiSal, colonne: COLONNE }).chiama }) });
  // I carichi dal database, come in esercizio: la lista non dice la natura (materiale, prestazione, noleggio).
  const perMagazzino = datiMagazzino();
  const carichi = creaDatabaseCarichiFinto(daListaADatabase(perMagazzino.Carichi));
  const magazzino = creaMagazzino({
    identita, anagrafica, token: TOKEN,
    liste: conArchivioCarichi({
      archivio: 'database', database: () => creaDatabaseCarichi({ interroga: carichi.interroga }),
      liste: creaListeMagazzino({ sito, chiama: creaListeMagazzinoFinte({ dati: perMagazzino }).chiama, attendi: async () => {}, scarica: async () => Buffer.alloc(0) }),
    }),
  });
  // Le validazioni servono alla scheda della fattura: senza, il server risponde che non è configurata.
  const fatture = creaStatoFatture({
    identita, anagrafica, token: TOKEN, lista: creaListaStatoFatture({ sito, chiama: creaListaFinta({ righe: righeFatture() }).chiama }),
    validazioni: creaListaValidazioni({ sito, chiama: creaListaValidazioniFinta().chiama }),
  });
  const accesso = creaAccesso({ identita, token: TOKEN });

  const archivio = creaMemoria();
  const segnalazione = (n, titolo, fa, x = {}) => archivio.creaSegnalazione({
    IdSegnalazione: `segnalazione-prova-${n}`, Commessa: PIENO, Ambito: 'Alloggio', Piano: 'P2', Unita: '2B', Titolo: titolo, Testo: titolo, Stato: 'Aperta',
    ApertaDa: 'Operaio Uno', ToccaA: 'Operaio Due', ApertaIl: compatto(fa + 1), UltimoIntervento: compatto(fa), ...x,
  });
  await segnalazione(1, 'Infiltrazione dal balcone', 12);
  await segnalazione(2, 'Porta che non chiude', 7);
  await segnalazione(3, 'Presa da spostare', 4, { ToccaA: 'Persona tutto' });
  await segnalazione(4, 'Corrimano da fissare', 1);
  await segnalazione(5, 'Luce delle scale', 0);
  await segnalazione(6, 'Già sistemata', 15, { Stato: 'Chiusa' });
  await segnalazione(7, 'Di un altro cantiere', 30, { Commessa: 'MNG' });
  const immagine = n => {
    const rgb = new Uint8ClampedArray(320 * 240 * 3);
    for (let i = 0; i < rgb.length; i += 3) { rgb[i] = (n * 47) % 255; rgb[i + 1] = 120; rgb[i + 2] = (i / 3) % 255; }
    return codificaJpeg({ larghezza: 320, altezza: 240, rgb }, 80);
  };
  for (let n = 0; n < 6; n += 1) {
    const IdClient = `f${n}000000-0000-4000-8000-000000000000`;
    const byte = immagine(n);
    const riga = {
      IdClient, Commessa: PIENO, Fase: 'Murature', Piano: 'P2', Unita: '', Prospetto: '', Scala: '', Operatore: 'Operaio Uno', DataScatto: compatto(n),
      Genere: n === 1 ? 'video' : 'foto', Tipo: 'AVANZAMENTO', Created: new Date(Date.now() - n * 86400000 - 60000).toISOString(), FileRef: `/sites/prova/FotoCantiere/${IdClient}.jpg`, File: { Length: String(byte.length) },
    };
    archivio.invii.foto.push(riga);
    archivio.fileFoto.set(riga.FileRef, byte);
  }

  // Le letture di Segnalazioni e Foto passano dalla stessa funzione: qui hanno il nome del modulo.
  const quale = (url, d) => ['magazzino', 'stato-fatture', 'sal'].find(m => url.startsWith(`/${m}`)) || (d && d.foto === 'cantiere' ? 'foto' : 'segnalazioni');
  flow.stato.risposte = async (d, _n, url) => {
    if (url.startsWith('/accesso')) return accesso.gestisci(d);
    const modulo = quale(url, d);
    const azione = (d && d.azione) || (modulo === 'foto' ? d.formato || 'elenco' : 'elenco');
    stato.richieste.push({ modulo, azione, parametri: (d && d.parametri) || {} });
    if (stato.ferme) await stato.ferme;
    if (stato.spenti.includes(modulo)) return { stato: 403, corpo: { esito: modulo === 'stato-fatture' ? 'non_abilitato' : 'modulo_spento', modulo } };
    if (stato.guasti.includes(modulo) || stato.guasti.includes(`${modulo}/${azione}`)) {
      return { stato: 502, corpo: { esito: { 'stato-fatture': 'lista_non_letta', foto: 'errore_lettura_foto', segnalazioni: 'errore_lettura_elenco' }[modulo] || 'errore_lista' } };
    }
    if (modulo === 'sal') {
      const r = await sal.gestisci(d, { registra: () => {} });
      if (stato.nonInviati && azione === 'emessi') {
        r.corpo.invioAttivo = true;
        for (const x of r.corpo.sal) Object.assign(x, { pdf: 'prova.pdf', invio: { a: 'A: prova@esempio.invalid', esito: '' } });
      }
      return r;
    }
    if (modulo === 'magazzino') return magazzino.gestisci(d, {});
    if (modulo === 'stato-fatture') return fatture.gestisci(d, {});
    return regole.leggi(d, archivio, { token: TOKEN, identita });
  };

  const persone = await identita.elencoPersone();
  for (const p of persone) {
    const nome = p.nome.replace('Persona ', '');
    const livelli = Object.fromEntries(Object.entries(p.livelli).filter(([m]) => PERSONE[nome].includes(m)));
    if (livelli.sal && !SOLO_GIRATI.includes(nome)) livelli.sal = 'supervisiona';
    // La scheda della fattura vuole la Validazione fatture, che non è un modulo di questa pagina: `fatture` resta con uno solo.
    if (AMMINISTRANO.includes(nome)) livelli['validazione-fatture'] = 'supervisiona';
    await identita.salvaPersona({ ...p, scriviLivelli: true, livelli, caselle: AMMINISTRANO.includes(nome) ? ['amministra'] : [] });
  }
  const segnalazioni = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
  async function dispositivo(persona, opzioni, tema = '') {
    const t = await aiuto.nuovoTelefono(browser, opzioni);
    if (tema) await t.contesto.addInitScript(x => localStorage.setItem('llitalia.tema', x), tema);
    await t.pagina.goto(`${indirizzo}/index.html`);
    await aiuto.attendiInstallazione(t.pagina);
    await t.pagina.evaluate(s => {
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
    }, segnalazioni);
    const impronta = await t.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const { idDispositivo } = await import('./core/dispositivo.js');
      await a.chiamaAccesso('chiedi', { nome: 'Dispositivo di prova', tipo: 'pc', idDispositivo: await idDispositivo() });
      return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
    });
    const chi = persone.find(p => p.nome === `Persona ${persona}`).id;
    await identita.dispositivi.sposta(await identita.dispositivo(impronta), 'abilitati', { Abilitato: new Date().toISOString(), Persona: chi });
    await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
    return t;
  }
  async function vai(t, hash, sel) {
    await t.pagina.goto(`${indirizzo}/index.html${hash}`);
    await t.pagina.reload();
    await t.pagina.waitForSelector(sel, { timeout: 20000 });
    await t.pagina.waitForFunction(() => !/Sto leggendo…/.test(document.querySelector('#vista').innerText)
      && ![...document.querySelectorAll('.pu-quadro')].some(q => q.textContent === '…'), null, { timeout: 20000 });
    await t.pagina.waitForTimeout(250);
  }
  return { stato, dispositivo, vai };
}

const pc = (width, height = 1000) => ({ viewport: { width, height }, isMobile: false, hasTouch: false });
const telefono = (width, height = 844) => ({ viewport: { width, height }, isMobile: true, hasTouch: true });
module.exports = { creaBancoCommessa, pc, telefono, detto };
