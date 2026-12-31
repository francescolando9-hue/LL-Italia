// Il banco della pagina «Fornitore»: lo usano il collaudo 175 e le tavole (schermate-fornitore.js).
// Funzioni vere su liste e anagrafica finte. DATI INVENTATI. Le date sono scritte come al 30/12/2026 e si spostano tutte
// insieme a oggi (`spostata`): ciò che è passato, in arrivo o di un altro anno resta tale in qualunque giorno si lanci.
//
// Anagrafica: 41 Alfa (stesso gruppo di 45), 42 Beta (senza niente di aperto), 43 Gamma (solo noleggi).
// Alfa, 41:
//   Ordini   5, in tre cantieri: uno passato, uno in arrivo, tre senza data (uno di un altro anno)
//   Arrivi   7 bolle: la 1204 con la foto e due materiali, la 1190 su due cantieri, la 1183 senza foto…
//   Fatture  12 da pagare (due scadute, una su due cantieri), una pagata; Beta ne ha una col NOME di Alfa
//   SAL      2, più uno di un altro fornitore; il numero c'è solo con `stato.salCollegati`
const path = require('path');
const { pathToFileURL } = require('url');

const TOKEN = 'LLI-SEGN-collaudo-0830';
const PIVA = { 41: 'IT00000000001', 42: 'IT00000000002', 43: 'IT00000000003', 45: 'ATU00000001' };
// Il SAL è a livello Supervisiona, tranne per `sal`, che vede solo ciò che è girato a lui. Il Magazzino, che per le
// persone nasce acceso, è spento a chi qui non ce l'ha.
const PERSONE = {
  tutto: ['magazzino', 'stato-fatture', 'sal'],
  due: ['magazzino', 'stato-fatture'],
  fatture: ['stato-fatture'],
  magazzino: ['magazzino'],
  sal: ['sal', 'magazzino'],
  niente: ['bolle'],
};

const due = n => String(n).padStart(2, '0');
const spostata = s => {
  const [a, m, g] = s.split('-').map(Number);
  const oggi = new Date();
  const giorni = Math.round((Date.UTC(oggi.getFullYear(), oggi.getMonth(), oggi.getDate()) - Date.UTC(2026, 11, 30)) / 86400000);
  const d = new Date(Date.UTC(a, m - 1, g + giorni));
  return `${d.getUTCFullYear()}-${due(d.getUTCMonth() + 1)}-${due(d.getUTCDate())}`;
};
// «GG/MM» come lo scrive la pagina, coll'anno se non è quello di adesso.
const detto = s => { const [a, m, g] = spostata(s).split('-'); return Number(a) === new Date().getFullYear() ? `${g}/${m}` : `${g}/${m}/${a}`; };

function datiFornitore() {
  const ordine = (ID, Commessa, data, consegna, fornitore = 41, altro = {}) => ({
    ID, Title: `ORD${data.replace(/-/g, '')}0${ID % 10}`, Commessa, DataOrdine: `${spostata(data)}T12:00:00Z`, ConsegnaPrevista: consegna ? `${spostata(consegna)}T12:00:00Z` : null, Stato: 'Pending',
    FornitoreRif: { Title: fornitore === 41 ? 'Alfa Laterizi srl' : 'Beta Edilizia srl' }, FornitoreRifId: fornitore, Created: `${spostata(data)}T12:00:00Z`, ...altro,
  });
  const Ordini = [
    ordine(601, 'SNZ2.2', '2026-12-02', '2026-12-18'), ordine(602, 'SNZ2.2', '2026-12-15', '2027-01-12'), ordine(603, 'MAR', '2026-12-09', ''),
    ordine(604, 'MNG', '2026-11-27', ''), ordine(605, 'MNG', '2025-11-20', ''), ordine(606, 'MNG', '2026-12-01', '', 41, { Stato: 'Evaso' }),
    ordine(701, 'MNG', '2026-12-03', '', 46, { FornitoreRif: { Title: 'Alfa Laterizi srl' } }), // stesso nome, altro numero
  ];
  const voci = { 601: ['Lastra in cartongesso idrorepellente, sp. 13 mm', 'Profili', 'Viti'], 602: ['Blocchi per tramezzi, sp. 10 cm', 'Colla'], 603: ['Colla per blocchi'] };
  const carico = (ID, Title, bolla, giorno, IdClient, x = {}) => ({
    ID, Title, Natura: 'Materiale', FornitoreRif: { Title: 'Alfa Laterizi srl' }, FornitoreRifId: 41, NumeroBolla: bolla, IdClient, DataConsegna: `${spostata(giorno)}T11:00:00Z`,
    Quantita: 10, UnitaMisura: 'pz', Commessa: 'SNZ2.2', Fase: { Title: 'Murature' }, StatoAttribuzione: 'Automatico', ...x,
  });
  const foto = (ID, IdClient, Commessa) => ({
    ID, IdClient, Commessa, Operatore: 'Operaio Uno', DataScatto: '2026-12-22T09:14:00+01:00', Stato: 'Lavorata', Fase: 'Murature', FaseProposta: 'Murature', FaseCorretta: null,
    RigheGenerate: 2, Created: '2026-12-22T09:14:00+01:00', FileRef: `/sites/prova/BolleInArrivo/${IdClient}.jpg`, File: { Length: '11173' },
  });
  return {
    Ordini,
    OrdiniRighe: Ordini.flatMap(o => (voci[o.ID] || ['Voce di prova', 'Altra voce']).map((t, n) => ({ ID: o.ID * 10 + n, OrdineId: o.ID, Title: t, Quantita: 10 * (n + 1), UnitaMisura: 'pz', QuantitaConsegnata: null }))),
    BolleInArrivo: [foto(501, 'foto-1204', 'SNZ2.2'), foto(502, 'foto-1190', 'MAR')],
    Carichi: [
      carico(1, 'Colla per blocchi', '1204', '2026-12-22', 'foto-1204', { Quantita: 60, UnitaMisura: 'sacco' }), carico(2, 'Rete in fibra', '1204', '2026-12-22', 'foto-1204'),
      carico(3, 'Trasporto', '1204', '2026-12-22', 'foto-1204', { Natura: 'Prestazione' }),
      carico(4, 'Tasselli', '1190', '2026-12-15', 'foto-1190', { Quantita: 4, UnitaMisura: 'confezione' }), carico(5, 'Tasselli', '1190', '2026-12-15', 'foto-1190', { Commessa: 'MAR' }),
      carico(6, 'Blocchi per tramezzi', '1183', '2026-12-11', 'foto-mai-letta', { Quantita: 5, UnitaMisura: 'bancale' }),
      ...[7, 8, 9, 10].map(n => carico(n, `Materiale ${n}`, `11${n}`, `2026-11-0${n - 5}`, `SenzaFoto-${n}`, { Commessa: 'MNG' })),
      carico(20, 'Trabattello', '900', '2026-12-10', 'SenzaFoto-20', { FornitoreRif: { Title: 'Gamma Noleggi srl' }, FornitoreRifId: 43, Natura: 'Nolo' }),
      carico(21, 'Colla per blocchi', '901', '2026-12-20', 'SenzaFoto-21', { FornitoreRifId: 46 }), // stesso nome, altro numero
    ],
  };
}

function righeFatture() {
  const f = (ID, Stato, data, x = {}) => ({
    ID, Title: 'Alfa Laterizi srl', Numero: `${7000 + ID}`, DataFattura: `${spostata(data)}T12:00:00Z`, Commessa: 'SNZ2.2', Commesse: 'SNZ2.2', Societa: 'Società di prova', Totale: 100 + ID, Stato,
    Scadenza: `${spostata('2026-11-30')}T12:00:00Z`, PagataIl: null, StatoMatrix: '', Fattura: '', Chiave: `${PIVA[41]}|${7000 + ID}|${data.slice(0, 4)}`, ...x,
  });
  return [
    f(3, 'Scaduta', '2026-10-30', { Commessa: 'MAR', Commesse: 'MAR', Fattura: 'https://esempio.sharepoint.invalid/copie/7003.pdf' }),
    f(1, 'Scaduta, autorizzata', '2026-09-30', { Scadenza: `${spostata('2026-11-15')}T12:00:00Z` }),
    f(18, 'Autorizzata, ancora da pagare', '2026-12-20', { Commesse: 'SNZ2.2, MAR', Fattura: 'https://esempio.sharepoint.invalid/copie/7018.pdf' }),
    ...Array.from({ length: 9 }, (_, i) => f(30 + i, 'Da pagare', `2026-12-0${i + 1}`)),
    f(50, 'Pagata', '2026-12-28', { PagataIl: '2026-12-29T12:00:00Z' }),
    f(60, 'Da pagare', '2026-12-29', { Chiave: `${PIVA[42]}|7060|2026`, Stato: 'Pagata' }), // il nome di Alfa, la partita IVA di Beta
  ];
}

async function creaBancoFornitore({ browser, indirizzo, flow, aiuto }) {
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
  const { creaListeSal } = await imp('src/liste-sal.js');
  const { creaSal } = await imp('src/sal.js');
  const { creaListeMagazzinoFinte } = await imp('collaudi/liste-magazzino-finte.js');
  const { creaListaFinta } = await imp('collaudi/lista-finta.js');
  const { creaListeSalFinte, datiSalInventati, COLONNE } = await imp('collaudi/liste-sal-finte.js');
  const regole = await imp('src/regole.js');
  const { creaMemoria } = await imp('src/memoria.js');

  const sito = 'https://esempio.sharepoint.invalid/sites/prova';
  const identita = creaIdentita({
    dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    personeIniziali: Object.entries(PERSONE).map(([nome, moduli]) => ({ nome: `Persona ${nome}`, ufficio: '', tipo: 'persona', moduli, ruoli: ['firma'] })),
  });
  // Cosa cambia da un caso all'altro: `guasti` i moduli che non rispondono, `prima` le funzioni di
  // prima della 0.83.0 (il filtro non lo conoscono), `ferme` le risposte trattenute.
  const stato = { guasti: [], prima: false, salCollegati: false, senzaAnagrafica: false, ferme: null, richieste: [] };
  const anagrafica = creaAnagraficaFornitori({
    ora: (() => { let t = 0; return () => { t += 3600e3; return t; }; })(), // ogni richiesta rilegge
    interroga: async () => {
      if (stato.senzaAnagrafica) throw new Error('anagrafica giù');
      return { righe: [[41, null, 'Alfa Laterizi srl'], [42, null, 'Beta Edilizia srl'], [43, null, 'Gamma Noleggi srl'], [45, 41, 'Alfa Austria GmbH']]
        .map(([IdLista, IdListaGruppo, Nome]) => ({ PartitaIva: PIVA[IdLista], IdLista, IdListaGruppo, Nome })) };
    },
  });
  const datiSal = datiSalInventati();
  const modello = datiSal.SalEmessiSalProva[0];
  const sal1 = (n, data, x) => ({ ...modello, ID: 9000 + n, Title: `SalProva${n}`, Fornitore: 'Alfa Laterizi srl', Commessa: 'SNZ2.2', SerieSal: '', NumeroSal: n, DataSal: `${spostata(data)}T12:00:00Z`, ChiaveConteggio: '', PartitaIvaFornitore: PIVA[41], ...x });
  datiSal.SalEmessiSalProva = [sal1(4, '2026-12-05'), sal1(3, '2026-11-08'), sal1(9, '2026-12-20', { PartitaIvaFornitore: null })];
  const salDi = colonne => creaSal({ identita, anagrafica, token: TOKEN, liste: creaListeSal({ sito, chiama: creaListeSalFinte({ dati: datiSal, colonne }).chiama }) });
  const sal = { con: salDi({ ...COLONNE, SalEmessiSalProva: [...COLONNE.SalEmessiSalProva, 'PartitaIvaFornitore'] }), senza: salDi(COLONNE) };
  // I carichi dal database, come in esercizio: la lista non dice la natura (materiale, prestazione, noleggio).
  const datiMagazzino = datiFornitore();
  // Il database finto fa un fornitore per nome: qui due hanno lo stesso nome, quindi si passa il numero e il nome torna dopo.
  const inTabella = daListaADatabase(datiMagazzino.Carichi.map(c => ({ ...c, FornitoreRif: { Title: `n. ${c.FornitoreRifId}` } })));
  for (const f of inTabella.fornitori) f.Nome = datiMagazzino.Carichi.find(c => c.FornitoreRifId === f.IdLista).FornitoreRif.Title;
  const carichi = creaDatabaseCarichiFinto(inTabella);
  const magazzino = creaMagazzino({
    identita, anagrafica, token: TOKEN,
    liste: conArchivioCarichi({
      archivio: 'database', database: () => creaDatabaseCarichi({ interroga: carichi.interroga }),
      liste: creaListeMagazzino({ sito, chiama: creaListeMagazzinoFinte({ dati: datiMagazzino }).chiama, attendi: async () => {}, scarica: async () => Buffer.alloc(0) }),
    }),
  });
  const fatture = creaStatoFatture({ identita, anagrafica, token: TOKEN, lista: creaListaStatoFatture({ sito, chiama: creaListaFinta({ righe: righeFatture() }).chiama }) });
  const accesso = creaAccesso({ identita, token: TOKEN });
  const archivio = creaMemoria();

  flow.stato.risposte = async (d, _n, url) => {
    if (url.startsWith('/accesso')) return accesso.gestisci(d);
    const modulo = ['magazzino', 'stato-fatture', 'sal'].find(m => url.startsWith(`/${m}`));
    if (!modulo) return regole.leggi(d, archivio, { token: TOKEN, identita });
    const azione = d && d.azione;
    stato.richieste.push({ modulo, azione, parametri: (d && d.parametri) || {} });
    if (stato.ferme) await stato.ferme;
    if (stato.guasti.includes(modulo) || stato.guasti.includes(`${modulo}/${azione}`)) return { stato: 502, corpo: { esito: modulo === 'stato-fatture' ? 'lista_non_letta' : 'errore_lista' } };
    // Le funzioni di prima: il filtro ignoto non c'è, e la risposta non dice di chi è.
    const togli = stato.prima && azione === 'cerca' && d.parametri.idFornitore;
    if (stato.prima && modulo === 'magazzino' && d.parametri && d.parametri.fornitore) return { stato: 400, corpo: { esito: 'payload_incompleto', campo: 'commessa' } };
    const r = modulo === 'sal' ? await sal[stato.salCollegati ? 'con' : 'senza'].gestisci(d, { registra: () => {} })
      : await (modulo === 'magazzino' ? magazzino : fatture).gestisci(d, {});
    if (togli && r.corpo) delete r.corpo.fornitore;
    return r;
  };

  const persone = await identita.elencoPersone();
  for (const p of persone) {
    const suoi = PERSONE[p.nome.replace('Persona ', '')];
    const livelli = Object.fromEntries(Object.entries(p.livelli).filter(([m]) => suoi.includes(m)));
    if (livelli.sal && p.nome !== 'Persona sal') livelli.sal = 'supervisiona';
    await identita.salvaPersona({ ...p, scriviLivelli: true, livelli });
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
    await t.pagina.waitForFunction(() => !/Sto leggendo…/.test(document.querySelector('#vista').innerText), null, { timeout: 20000 });
    await t.pagina.waitForTimeout(250);
  }
  return { stato, dispositivo, vai, identita };
}

const pc = (width, height = 1000) => ({ viewport: { width, height }, isMobile: false, hasTouch: false });
const telefono = (width, height = 844) => ({ viewport: { width, height }, isMobile: true, hasTouch: true });
module.exports = { creaBancoFornitore, pc, telefono, detto, PIVA };
