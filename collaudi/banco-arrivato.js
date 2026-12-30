// Il banco di «Arrivato» senza prestazioni e del numero che apre la bolla: lo usano il collaudo
// 157 e le tavole (schermate-arrivato-materiali.js). Funzioni vere su liste e database finti.
// DATI INVENTATI: fornitori, articoli, numeri e chiavi non vengono da nessun archivio.
//
// MNG, 9 carichi:
//   Alfa     n. 100  02/12→08/12  Materiale, e un trasporto (Prestazione) sulla stessa foto
//   Beta     n. 105  due foto: la prima con un Minuto, la seconda con una sola Prestazione
//   Gamma    n. 100  Nessuna parentela con Alfa: stesso numero, altro fornitore
//   Delta    n. 77   Materiale e un Nolo, chiave `SenzaFoto-…`
//   Delta    n. 88   senza Natura, con una chiave che fra le bolle non c'è
//   Epsilon  n. 300  sola Prestazione
// SNZ2.2: un trasporto solo. MAR: un noleggio solo, di Zeta.
// Ogni fornitore ha il suo numero (`FornitoreRifId`), tranne Delta: i collegamenti (collaudo 158)
// vanno per numero, e senza numero il nome resta testo.
// Ordini di MNG: 601 Gamma, il più vecchio e quindi l'ultimo dell'elenco; 602 Alfa; 603 Beta, evaso;
// 604 senza fornitore; 610–617 Omega, per avere un elenco lungo.
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const TOKEN = 'LLI-SEGN-collaudo-0620';
const NOME = 'Lettore Magazzino';

async function creaBanco({ browser, indirizzo, flow, aiuto, moduli = ['bolle', 'magazzino'] }) {
  const base = path.join(__dirname, '..', 'funzioni');
  const imp = f => import(pathToFileURL(path.join(base, f)).href);
  const { creaIdentita } = await imp('src/identita.js');
  const { creaAccesso } = await imp('src/accesso.js');
  const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
  const { creaListeMagazzino } = await imp('src/liste-magazzino.js');
  const { creaMagazzino } = await imp('src/magazzino.js');
  const { conArchivioCarichi, creaDatabaseCarichi } = await imp('src/carichi-database.js');
  const { creaListeMagazzinoFinte } = await imp('collaudi/liste-magazzino-finte.js');
  const { creaDatabaseCarichiFinto, daListaADatabase } = await imp('collaudi/database-carichi-finto.js');
  const regole = await imp('src/regole.js');
  const { creaMemoria } = await imp('src/memoria.js');

  const foto = (ID, IdClient, scatto, altro = {}) => ({
    ID, IdClient, Commessa: 'MNG', Operatore: 'Operaio Uno', DataScatto: scatto, Stato: 'Lavorata', Fase: 'Murature', FaseProposta: 'Murature', FaseCorretta: null,
    RigheGenerate: 2, Created: scatto, FileRef: `/sites/prova/BolleInArrivo/${IdClient}.jpg`, File: { Length: '11173' }, ...altro,
  });
  const carico = (ID, Title, Natura, fornitore, NumeroBolla, IdClient, giorno, Quantita, UnitaMisura, altro = {}) => ({
    ID, Title, Natura, FornitoreRif: { Title: fornitore }, FornitoreRifId: numeroDi(fornitore), NumeroBolla, IdClient, DataConsegna: `${giorno}T11:00:00Z`, Quantita, UnitaMisura, Commessa: 'MNG',
    Fase: { Title: 'Murature' }, StatoAttribuzione: 'Automatico', ...altro,
  });
  const NUMERI = { Alfa: 41, Beta: 42, Gamma: 43, Epsilon: 45, Omega: 46 };
  const numeroDi = nome => NUMERI[String(nome || '').split(' ')[0]] || null;
  const ordine = (ID, giorno, fornitore, altro = {}) => ({
    ID, Title: `ORD${giorno.replace(/-/g, '')}01`, Commessa: 'MNG', DataOrdine: `${giorno}T12:00:00Z`, ConsegnaPrevista: null, Stato: 'Pending',
    FornitoreRif: fornitore ? { Title: fornitore } : null, FornitoreRifId: numeroDi(fornitore), Created: `${giorno}T12:00:00Z`, ...altro,
  });
  const Ordini = [
    ordine(601, '2026-11-02', 'Gamma Idraulica srl'), ordine(602, '2026-11-20', 'Alfa Laterizi srl'), ordine(603, '2026-11-21', 'Beta Edilizia srl', { Stato: 'Evaso' }),
    ordine(604, '2026-11-03', ''), ...Array.from({ length: 8 }, (_, i) => ordine(610 + i, `2026-11-${10 + i}`, 'Omega Ferramenta srl')),
  ];
  const dati = {
    Ordini,
    OrdiniRighe: Ordini.flatMap(o => [1, 2].map(n => ({ ID: o.ID * 10 + n, OrdineId: o.ID, Title: `Voce ${n} dell'ordine ${o.ID}`, Quantita: 10 * n, UnitaMisura: 'pz', QuantitaConsegnata: n === 1 ? 4 : null }))),
    BolleInArrivo: [
      foto(501, 'foto-alfa', '2026-12-08T09:14:00+01:00'),
      foto(502, 'foto-beta-1', '2026-12-05T10:00:00+01:00'),
      foto(503, 'foto-beta-2', '2026-12-05T10:01:00+01:00'),
      foto(504, 'foto-gamma', '2026-12-04T08:30:00+01:00'),
      foto(505, 'foto-epsilon', '2026-12-03T08:30:00+01:00'),
      foto(506, 'foto-epsilon-2', '2026-12-03T08:30:00+01:00', { Commessa: 'SNZ2.2' }),
    ],
    Carichi: [
      carico(1, 'Blocchi cellulari 30 cm', 'Materiale', 'Alfa Laterizi srl', '100', 'foto-alfa', '2026-12-08', 12, 'm²', { StatoAttribuzione: 'Proposto' }),
      carico(2, 'Trasporto in cantiere', 'Prestazione', 'Alfa Laterizi srl', '100', 'foto-alfa', '2026-12-08', 1, 'viaggio'),
      carico(3, 'Tasselli e viti', 'Minuto', 'Beta Edilizia srl', '105', 'foto-beta-1', '2026-12-05', 4, 'scatole'),
      carico(4, 'Taglio su misura', 'Prestazione', 'Beta Edilizia srl', '105', 'foto-beta-2', '2026-12-05', 6, 'tagli'),
      carico(5, 'Tubo multistrato 20 mm', 'Materiale', 'Gamma Idraulica srl', '100', 'foto-gamma', '2026-12-04', 50, 'm'),
      carico(6, 'Scatole da incasso', 'Materiale', 'Delta Elettroforniture spa', '77', 'SenzaFoto-CHIAVE-77-20261203', '2026-12-03', 1, 'pz'),
      carico(7, 'Cavo unipolare 2,5 mm²', null, 'Delta Elettroforniture spa', '88', 'foto-mai-letta', '2026-12-02', 100, 'm'),
      carico(8, 'Pompaggio', 'Prestazione', 'Epsilon Trasporti srl', '300', 'foto-epsilon', '2026-12-03', 2, 'ore'),
      carico(9, 'Trasporto in cantiere', 'Prestazione', 'Epsilon Trasporti srl', '301', 'foto-epsilon-2', '2026-12-03', 1, 'viaggio', { Commessa: 'SNZ2.2' }),
      carico(10, 'Trabattello', 'Nolo', 'Delta Elettroforniture spa', '77', 'SenzaFoto-CHIAVE-77-20261203', '2026-12-03', 1, 'pz'),
      carico(11, 'Piattaforma aerea', 'Nolo', 'Zeta Sollevamenti srl', '400', 'foto-zeta', '2026-12-03', 3, 'giorni', { Commessa: 'MAR' }),
    ],
  };

  const jpeg = fs.readFileSync(path.join(base, 'collaudi', 'jpeg', 'base420.jpg'));
  const finte = creaListeMagazzinoFinte({ dati });
  const db = creaDatabaseCarichiFinto(daListaADatabase(dati.Carichi));
  const identita = creaIdentita({
    dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    personeIniziali: [{ nome: NOME, ufficio: '', tipo: 'persona', moduli, ruoli: ['firma'] }],
  });
  // Cosa cambia da un caso all'altro. `mancanti`: quante altre foto ha la n. 105, che fra le bolle non ci sono.
  const stato = { archivio: 'database', bolle: '', mancanti: 0, apriBolle: null, azioni: [], scaricati: [] };
  const magazzinoDi = archivio => creaMagazzino({
    identita, token: TOKEN,
    liste: conArchivioCarichi({
      archivio,
      liste: creaListeMagazzino({
        sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, attendi: async () => {}, scarica: async f => { stato.scaricati.push(f); return jpeg; },
      }),
      database: () => creaDatabaseCarichi({ interroga: db.interroga }),
    }),
  });
  const magazzini = { database: magazzinoDi('database'), lista: magazzinoDi('lista') };
  const accesso = creaAccesso({ identita, token: TOKEN });
  const archivio = creaMemoria();
  flow.stato.risposte = async (d, _n, url) => {
    if (url.startsWith('/accesso')) return accesso.gestisci(d);
    if (!url.startsWith('/magazzino')) return regole.leggi(d, archivio, { token: TOKEN, identita });
    stato.azioni.push(d && d.azione);
    if (d && d.azione === 'bolle') {
      if (stato.bolle === 'ferme') await new Promise(r => { stato.apriBolle = r; });
      if (stato.bolle === 'guaste') return { stato: 502, corpo: { esito: 'errore_lista', lista: 'bolle' } };
    }
    const r = await magazzini[stato.archivio].gestisci(d, {});
    if (d && d.azione === 'arrivato' && stato.mancanti && r.corpo.carichi.some(c => c.id === 4)) {
      const taglio = r.corpo.carichi.find(c => c.id === 4);
      const altri = Array.from({ length: stato.mancanti }, (_, i) => ({ ...taglio, id: 900 + i, idClient: `foto-beta-persa-${i}` }));
      return { ...r, corpo: { ...r.corpo, carichi: [...r.corpo.carichi, ...altri] } };
    }
    // Le funzioni di prima non mandano la chiave del fornitore.
    if (stato.senzaChiave && r.corpo) for (const x of [...(r.corpo.carichi || []), ...(r.corpo.ordini || [])]) delete x.idFornitore;
    // Un elenco tagliato: la bolla più vecchia fra quelle che servono resta fuori.
    if (d && d.azione === 'bolle' && stato.bolle === 'troncate') return { ...r, corpo: { ...r.corpo, troncato: true } };
    return r;
  };
  const persona = (await identita.elencoPersone()).find(p => p.nome === NOME).id;
  const segnalazioni = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };

  async function dispositivo(nome, opzioni, tema = '') {
    const t = await aiuto.nuovoTelefono(browser, opzioni);
    if (tema) await t.contesto.addInitScript(x => localStorage.setItem('llitalia.tema', x), tema);
    await t.pagina.goto(indirizzo + '/index.html');
    await aiuto.attendiInstallazione(t.pagina);
    await t.pagina.evaluate(s => {
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
    }, segnalazioni);
    const impronta = await t.pagina.evaluate(async n => {
      const a = await import('./core/accesso.js');
      const { idDispositivo } = await import('./core/dispositivo.js');
      await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
      return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
    }, `Dispositivo di prova ${nome}`);
    await identita.dispositivi.sposta(await identita.dispositivo(impronta), 'abilitati', { Abilitato: new Date().toISOString(), Persona: persona });
    await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
    return t;
  }
  async function vai(t, hash, sel) {
    await t.pagina.goto(`${indirizzo}/index.html${hash}`);
    await t.pagina.reload();
    await t.pagina.waitForSelector(sel, { timeout: 20000 });
    await t.pagina.waitForTimeout(200);
  }
  return { stato, dispositivo, vai };
}

module.exports = {
  creaBanco,
  PC: { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false },
  TELEFONO: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  STRETTO: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true },
};
