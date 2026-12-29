// La validazione delle fatture (dalla 0.60.0, specifica del pannello di
// validazione §3, fase 1). Dispositivi con chiavi P-256 generate qui, persone e
// dispositivi in memoria, lista dello Stato fatture finta (6.000 righe
// inventate) e lista delle validazioni finta (collaudi/lista-validazioni-finta.js).
//
// PREVISIONE, scritta prima di girarlo:
//   - chi valida (G, modulo acceso) non gira (403 non_amministratore) e non
//     cerca in tutta la lista (403 non_abilitato): 0 scritture, 0 letture;
//   - F (amministra) vede fra i validatori G e D, non R (modulo spento) né la
//     persona disattivata; gira K1 a G → 1 riga con Esito vuoto; di nuovo →
//     409 gia_girata; stesso idEvento → 200 «gia», sempre 1 riga; a R → 409
//     persona_senza_validazione; a chi è disattivata → 409 persona_disattivata;
//     chiave che non c'è → 404 fattura_non_trovata;
//   - G vede K1 in «Da validare»; D non vede niente;
//   - D chiede la scheda di K1 → 403 non_girata, e la lista dello Stato fatture
//     NON è letta in quella chiamata (0 richieste): il filtro è sul server, prima
//     della lettura;
//   - G apre K1: la fattura, e al massimo 20 precedenti dello stesso fornitore,
//     tutte con data ≤ quella di K1, senza K1, dalla più recente;
//   - G valida «Va bene», poi «Da rivedere»: 3 righe (giro + 2), nessuna
//     cancellata; conta l'ultima («Da rivedere»); lo storico ne ha 2;
//   - D valida K1 → 403 non_girata, 0 scritture; nota di 501 caratteri → 400
//     nota_lunga; esito fuori elenco → 400 esito_mancante;
//   - G disattivato → 403 persona_non_attiva; modulo spento → 403
//     validazione_spenta; dispositivo senza persona → 403
//     dispositivo_non_registrato;
//   - lista assente → 502 validazioni_non_trovata; scrittura negata → 502
//     validazioni_scrittura_negata; un campo che manca → 502
//     validazioni_campi_mancanti;
//   - con K1 girata anche a D e validata da D, G nella scheda vede solo le sue
//     righe; F le vede tutte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { creaStatoFatture, testoDaFirmareUnica, improntaDi } from '../src/stato-fatture.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { creaIdentita, creaNonceTabella } from '../src/identita.js';
import { creaListaStatoFatture, CHIAVE_FATTURA } from '../src/lista-stato-fatture.js';
import { creaListaValidazioni, NOTA_MAX } from '../src/lista-validazioni.js';
import { riassumi } from '../src/validazione.js';
import { creaLettoreCopie, percorsoNellaRaccolta } from '../src/copia-fattura.js';
import { creaListaFinta } from './lista-finta.js';
import { creaListaValidazioniFinta } from './lista-validazioni-finta.js';
import { creaListaEsitiRighe } from '../src/lista-esiti-righe.js';
import { creaListaEsitiRigheFinta, righeDiProva } from './lista-esiti-righe-finta.js';
import { suLista, lettoriDi } from './archivio-delle-fatture.js';

const TOKEN = 'LLI-SEGN-collaudo-0600';
const SITO = 'https://esempio.sharepoint.invalid/sites/prova';
let orologio = Date.UTC(2026, 11, 8, 15, 0, 0);
const nuovoNonce = () => crypto.randomBytes(16).toString('base64url');

function nuovoDispositivo(id) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { id, privateKey, spki, impronta: improntaDi(spki) };
}

function richiesta(dev, azione, parametri = {}) {
  const d = { token: TOKEN, azione, impronta: dev.impronta, istante: orologio, nonce: nuovoNonce(), parametri };
  d.firma = crypto.sign('sha256', Buffer.from(testoDaFirmareUnica(d), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return d;
}

// Persone inventate: nessun nome vero.
const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture', 'validazione-fatture'], ruoli: ['amministra'] },
  { nome: 'Validatore Gamma', ufficio: '', tipo: 'persona', moduli: ['validazione-fatture'], ruoli: ['firma'] },
  { nome: 'Validatore Delta', ufficio: '', tipo: 'persona', moduli: ['validazione-fatture'], ruoli: ['firma'] },
  { nome: 'Lettrice Erre', ufficio: 'Contabilità', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['firma'] },
  { nome: 'Validatore Spento', ufficio: '', tipo: 'persona', moduli: ['validazione-fatture'], ruoli: ['firma'] },
];

async function ambiente() {
  const finta = creaListaFinta();
  const vfinta = creaListaValidazioniFinta();
  const rfinta = creaListaEsitiRigheFinta();
  const { lista, validazioni, righe } = lettoriDi({ finta, vfinta, rfinta, sito: SITO, ora: () => orologio });
  const dispositivi = creaTelefoniInMemoria();
  const persone = creaTabellaInMemoria();
  const F = nuovoDispositivo('F');
  const identita = creaIdentita({
    dispositivi, persone, gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [F.impronta], ora: () => orologio, personeIniziali: PERSONE,
  });
  const elenco = await identita.elencoPersone();
  const id = nome => elenco.find(p => p.nome === nome).id;
  const spento = elenco.find(p => p.nome === 'Validatore Spento');
  await identita.salvaPersona({ ...spento, attiva: false });
  const dev = async (nomeDev, persona) => {
    const d = nuovoDispositivo(nomeDev);
    await dispositivi.scrivi('abilitati', d.impronta, { ChiavePubblica: d.spki, Nome: `PC ${nomeDev}`, ...(persona ? { Persona: id(persona) } : {}) });
    return d;
  };
  await dispositivi.scrivi('abilitati', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC F', Persona: id('Amministratore di prova') });
  const G = await dev('G', 'Validatore Gamma');
  const D = await dev('D', 'Validatore Delta');
  const R = await dev('R', 'Lettrice Erre');
  const senzaPersona = await dev('X', null);
  const registro = [];
  const accessi = [];
  // Le copie leggibili: nella raccolta del sito, come le vere (06/12/2026), con
  // un PDF inventato per ciascuna; `file` dice cosa risponde il server finto.
  for (const r of finta.righe) if (r.Fattura) r.Fattura = r.Fattura.replace('http://server-di-prova.invalid/fatture/', `${SITO}/CopieLeggibiliFatture/`);
  const copieFinte = { letti: [], file: new Map(), guasto: null };
  const copie = creaLettoreCopie({
    sito: SITO,
    massimo: 4096,
    chiama: async indirizzo => {
      const percorso = decodeURIComponent(/decodedurl='([^']*)'/.exec(indirizzo)[1]).replace(/''/g, "'");
      copieFinte.letti.push(percorso);
      if (copieFinte.guasto) throw copieFinte.guasto;
      const byte = copieFinte.file.get(percorso) || Buffer.from(`%PDF-1.7\n% copia inventata di ${percorso}\n%%EOF\n`);
      return { byte: new Uint8Array(byte) };
    },
  });
  // Gli esiti per riga (dalla 0.61.0): righe inventate, scritte qui come le
  // scriverebbe il giro.
  const sf = creaStatoFatture({
    identita, lista, validazioni, copie, righe, token: TOKEN,
    registra: (passo, e) => registro.push(`${passo}: ${e && e.message}`), accesso: t => accessi.push(t), ora: () => orologio,
  });
  const chiama = async (devX, azione, parametri) => {
    orologio += 1000;
    return sf.gestisci(richiesta(devX, azione, parametri));
  };
  // K1: una fattura di un fornitore con molte fatture, a metà dell'elenco.
  const K1 = finta.righe[3000].Chiave;
  return {
    finta, vfinta, rfinta, identita, F, G, D, R, senzaPersona, sf, chiama, registro, accessi, id, K1, copieFinte, lista, validazioni,
  };
}

const evento = () => crypto.randomUUID();

test('le chiavi della lista finta hanno la forma delle Fatture; una chiave strana non passa', () => {
  const finta = creaListaFinta({ righe: undefined });
  assert.ok(finta.righe.every(r => CHIAVE_FATTURA.test(r.Chiave)));
  for (const k of ['', 'senza-barre', 'a|b|c', "a|b|c|d<script>", 'a|b|c|d|e']) assert.ok(!CHIAVE_FATTURA.test(k), k);
});

test('chi valida non gira e non cerca in tutta la lista: 0 scritture, 0 letture', async () => {
  const env = await ambiente();
  const s = await env.chiama(env.G, 'stato');
  assert.deepEqual([s.corpo.abilitato, s.corpo.validaFatture, s.corpo.amministratore], [false, true, false]);
  const g = await env.chiama(env.G, 'gira', { chiave: env.K1, persona: env.id('Validatore Gamma'), idEvento: evento() });
  assert.deepEqual([g.stato, g.corpo.esito], [403, 'non_amministratore']);
  const c = await env.chiama(env.G, 'cerca', { cantiere: 'MNG' });
  assert.deepEqual([c.stato, c.corpo.esito], [403, 'non_abilitato']);
  const v = await env.chiama(env.G, 'validatori');
  assert.deepEqual([v.stato, v.corpo.esito], [403, 'non_amministratore']);
  assert.equal(env.vfinta.stato.scritture.length, 0);
  assert.equal(env.finta.stato.richieste.length, 0, '0 letture della lista dello Stato fatture');
  const vuoto = await env.chiama(env.G, 'da-validare');
  assert.deepEqual([vuoto.stato, vuoto.corpo.righe.length], [200, 0]);
});

test('giro: validatori, gira, già girata, stesso evento, persona senza modulo o disattivata, fattura che non c\'è', async () => {
  const env = await ambiente();
  const v = await env.chiama(env.F, 'validatori');
  assert.equal(v.stato, 200);
  assert.deepEqual(v.corpo.persone.map(p => p.firma), ['Amministratore di prova', 'Validatore Delta', 'Validatore Gamma']);

  const idEv = evento();
  const g = await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Gamma'), nota: 'Guarda il trasporto.', idEvento: idEv });
  assert.deepEqual([g.stato, g.corpo.esito, g.corpo.persona], [200, 'ok', 'Validatore Gamma']);
  assert.equal(env.vfinta.stato.righe.length, 1);
  const riga = env.vfinta.stato.righe[0];
  assert.equal(riga.Esito, undefined, 'il giro ha l\'esito vuoto (non mandato)');
  assert.deepEqual([riga.Chiave, riga.IdPersona, riga.Persona, riga.GiratoDa, riga.Nota, riga.Dispositivo, riga.Title],
    [env.K1, env.id('Validatore Gamma'), 'Validatore Gamma', 'Amministratore di prova', 'Guarda il trasporto.', env.F.impronta, idEv]);

  const ancora = await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Gamma'), idEvento: evento() });
  assert.deepEqual([ancora.stato, ancora.corpo.esito, ancora.corpo.giratoIl], [409, 'gia_girata', riga.GiratoIl]);
  const ripetuta = await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Gamma'), idEvento: idEv });
  assert.deepEqual([ripetuta.stato, ripetuta.corpo.gia], [200, true]);
  assert.equal(env.vfinta.stato.righe.length, 1, 'nessuna riga in più');

  const r = await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Lettrice Erre'), idEvento: evento() });
  assert.deepEqual([r.stato, r.corpo.esito], [409, 'persona_senza_validazione']);
  const s = await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Spento'), idEvento: evento() });
  assert.deepEqual([s.stato, s.corpo.esito], [409, 'persona_disattivata']);
  const n = await env.chiama(env.F, 'gira', { chiave: 'ZZPROVA999|TD01|2025|NON-C-E', persona: env.id('Validatore Gamma'), idEvento: evento() });
  assert.deepEqual([n.stato, n.corpo.esito], [404, 'fattura_non_trovata']);
  const senza = await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Delta') });
  assert.deepEqual([senza.stato, senza.corpo.campo], [400, 'idEvento']);
  assert.equal(env.vfinta.stato.righe.length, 1);
});

test('filtro per persona sul server: D non vede la fattura girata a G, e la lista non si legge', async () => {
  const env = await ambiente();
  await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Gamma'), idEvento: evento() });
  const g = await env.chiama(env.G, 'da-validare');
  assert.equal(g.stato, 200);
  assert.deepEqual(g.corpo.righe.map(r => [r.chiave, r.persona, r.nellaLista, r.validazione]), [[env.K1, 'Validatore Gamma', true, null]]);
  assert.equal(g.corpo.righe[0].fornitore, env.finta.righe[3000].Title);
  const d = await env.chiama(env.D, 'da-validare');
  assert.deepEqual([d.stato, d.corpo.righe.length], [200, 0]);

  const lettePrima = env.finta.stato.richieste.length;
  const scheda = await env.chiama(env.D, 'scheda', { chiave: env.K1 });
  assert.deepEqual([scheda.stato, scheda.corpo.esito], [403, 'non_girata']);
  assert.equal(env.finta.stato.richieste.length, lettePrima, '0 letture dello Stato fatture per una fattura non girata');
  assert.ok(!JSON.stringify(scheda.corpo).includes(env.finta.righe[3000].Title), 'niente dati della fattura');
  // Nemmeno chi ha lo Stato fatture (R) apre la scheda senza la validazione.
  const r = await env.chiama(env.R, 'scheda', { chiave: env.K1 });
  assert.deepEqual([r.stato, r.corpo.esito], [403, 'validazione_spenta']);
});

test('scheda: la fattura e al massimo 20 precedenti dello stesso fornitore, senza di lei', async () => {
  const env = await ambiente();
  await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Gamma'), idEvento: evento() });
  const k1 = env.finta.righe[3000];
  const s = await env.chiama(env.G, 'scheda', { chiave: env.K1 });
  assert.equal(s.stato, 200, JSON.stringify(s.corpo));
  assert.equal(s.corpo.fattura.chiave, env.K1);
  const attese = env.finta.righe.filter(r => r.Title === k1.Title && r.Chiave !== env.K1 && r.DataFattura.slice(0, 10) <= k1.DataFattura.slice(0, 10));
  assert.ok(attese.length > 20, `il fornitore ha ${attese.length} fatture fino a quel giorno`);
  assert.equal(s.corpo.precedenti.length, 20);
  assert.ok(s.corpo.precedenti.every(p => p.fornitore === k1.Title && p.chiave !== env.K1 && p.data <= k1.DataFattura.slice(0, 10)));
  const date = s.corpo.precedenti.map(p => p.data);
  assert.deepEqual(date, [...date].sort().reverse(), 'dalla più recente');
  assert.deepEqual(s.corpo.girate.map(x => x.persona), ['Validatore Gamma']);
  assert.equal(s.corpo.storico.length, 0);
});

test('scheda per numero di riga: la stessa di quella per chiave, con gli stessi controlli', async () => {
  const env = await ambiente();
  const id = String(env.finta.righe[3000].ID);
  await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Gamma'), idEvento: evento() });
  if (!suLista) {
    // Il database non ha ancora un numero di riga: non lo dà e non lo riconosce.
    const s = await env.chiama(env.F, 'scheda', { chiave: env.K1 });
    assert.equal('id' in s.corpo.fattura, false);
    assert.equal((await env.chiama(env.F, 'scheda', { id })).stato, 404);
    return;
  }
  for (const chi of [env.F, env.G]) {
    const perId = await env.chiama(chi, 'scheda', { id });
    assert.equal(perId.stato, 200, JSON.stringify(perId.corpo));
    assert.equal(perId.corpo.fattura.id, id);
    assert.deepEqual(perId.corpo, (await env.chiama(chi, 'scheda', { chiave: env.K1 })).corpo);
    assert.ok(perId.corpo.precedenti.every(p => /^\d+$/.test(p.id)));
  }
  // Una fattura non sua e un numero che non c'è danno a chi valida la stessa risposta.
  const altra = await env.chiama(env.G, 'scheda', { id: String(env.finta.righe[10].ID) });
  const assente = await env.chiama(env.G, 'scheda', { id: '999999999' });
  assert.deepEqual([altra.stato, altra.corpo], [403, { esito: 'non_girata' }]);
  assert.deepEqual([assente.stato, assente.corpo], [altra.stato, altra.corpo]);
  assert.deepEqual((await env.chiama(env.F, 'scheda', { id: '999999999' })).corpo, { esito: 'fattura_non_trovata' });
  // Chi non ha la validazione si ferma prima di ogni lettura.
  assert.equal((await env.chiama(env.R, 'scheda', { id })).corpo.esito, 'validazione_spenta');
  for (const male of ['0', '-1', '1 or 1 eq 1', '12345678901', "1'", '']) {
    assert.equal((await env.chiama(env.F, 'scheda', { id: male })).corpo.esito, 'payload_incompleto', male);
  }
});

test('validare: conta l\'ultima, lo storico resta; D non valida; nota lunga ed esito sbagliato rifiutati', async () => {
  const env = await ambiente();
  await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Gamma'), idEvento: evento() });
  const a = await env.chiama(env.G, 'valida', { chiave: env.K1, esito: 'Va bene', idEvento: evento() });
  assert.deepEqual([a.stato, a.corpo.esito], [200, 'ok']);
  const b = await env.chiama(env.G, 'valida', { chiave: env.K1, esito: 'Da rivedere', nota: 'Il trasporto non era concordato.', idEvento: evento() });
  assert.equal(b.stato, 200);
  assert.equal(env.vfinta.stato.righe.length, 3, 'giro + 2 validazioni, nessuna cancellata');
  const ultima = env.vfinta.stato.righe[2];
  assert.deepEqual([ultima.Esito, ultima.GiratoDa, ultima.IdPersona, ultima.Dispositivo], ['Da rivedere', 'Amministratore di prova', env.id('Validatore Gamma'), env.G.impronta]);

  const dv = await env.chiama(env.G, 'da-validare');
  assert.deepEqual([dv.corpo.righe[0].validazione.esito, dv.corpo.righe[0].validazione.nota], ['Da rivedere', 'Il trasporto non era concordato.']);
  const s = await env.chiama(env.G, 'scheda', { chiave: env.K1 });
  assert.deepEqual(s.corpo.storico.map(x => x.esito), ['Da rivedere', 'Va bene']);

  const d = await env.chiama(env.D, 'valida', { chiave: env.K1, esito: 'Non va bene', idEvento: evento() });
  assert.deepEqual([d.stato, d.corpo.esito], [403, 'non_girata']);
  const lunga = await env.chiama(env.G, 'valida', { chiave: env.K1, esito: 'Va bene', nota: 'x'.repeat(NOTA_MAX + 1), idEvento: evento() });
  assert.deepEqual([lunga.stato, lunga.corpo.esito], [400, 'nota_lunga']);
  const giusta = 'x'.repeat(NOTA_MAX);
  const alLimite = await env.chiama(env.G, 'valida', { chiave: env.K1, esito: 'Va bene', nota: giusta, idEvento: evento() });
  assert.equal(alLimite.stato, 200, '500 caratteri passano');
  const strano = await env.chiama(env.G, 'valida', { chiave: env.K1, esito: 'Ok', idEvento: evento() });
  assert.deepEqual([strano.stato, strano.corpo.esito], [400, 'esito_mancante']);
  assert.equal(env.vfinta.stato.righe.length, 4);
  // La validazione non tocca lo Stato fatture: nessuna scrittura nella sua lista.
  assert.ok(env.finta.stato.richieste.every(u => !/^POST /.test(u)));
});

test('persona disattivata, modulo spento, dispositivo senza persona: ognuno col suo caso', async () => {
  const env = await ambiente();
  await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Gamma'), idEvento: evento() });
  const p = await env.identita.persona(env.id('Validatore Gamma'));
  await env.identita.salvaPersona({ ...p, attiva: false });
  const lettureCopie = env.copieFinte.letti.length;
  for (const azione of ['da-validare', 'scheda', 'valida', 'copia']) {
    const r = await env.chiama(env.G, azione, { chiave: env.K1, esito: 'Va bene', idEvento: evento() });
    assert.deepEqual([azione, r.stato, r.corpo.esito], [azione, 403, 'persona_non_attiva']);
  }
  assert.equal(env.copieFinte.letti.length, lettureCopie, 'alla persona disattivata nessuna lettura della copia');
  await env.identita.salvaPersona({ ...p, attiva: true, moduli: ['bolle'] });
  const spento = await env.chiama(env.G, 'scheda', { chiave: env.K1 });
  assert.deepEqual([spento.stato, spento.corpo.esito], [403, 'validazione_spenta']);
  const x = await env.chiama(env.senzaPersona, 'da-validare');
  assert.deepEqual([x.stato, x.corpo.esito], [403, 'dispositivo_non_registrato']);
  assert.equal(env.vfinta.stato.righe.length, 1, 'nessuna scrittura');
});

test('lista delle validazioni: assente, scrittura negata, campo mancante', async () => {
  const env = await ambiente();
  await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Gamma'), idEvento: evento() });
  env.vfinta.stato.guasto = 'scrittura_negata';
  const w = await env.chiama(env.G, 'valida', { chiave: env.K1, esito: 'Va bene', idEvento: evento() });
  assert.deepEqual([w.stato, w.corpo.esito], [502, 'validazioni_scrittura_negata']);
  const letta = await env.chiama(env.G, 'da-validare');
  assert.equal(letta.stato, 200, 'la lettura passa con la sola scrittura negata');
  env.vfinta.stato.guasto = 'negato';
  const n = await env.chiama(env.G, 'da-validare');
  assert.deepEqual([n.stato, n.corpo.esito], [502, 'validazioni_accesso_negato']);
  env.vfinta.stato.guasto = 'non_trovata';
  const t = await env.chiama(env.G, 'da-validare');
  assert.deepEqual([t.stato, t.corpo.esito], [502, 'validazioni_non_trovata']);
  env.vfinta.stato.guasto = '';
  env.vfinta.stato.colonne.delete('Dispositivo');
  orologio += 11 * 60 * 1000; // dopo la rilettura dei campi
  const c = await env.chiama(env.G, 'da-validare');
  assert.deepEqual([c.stato, c.corpo.esito], [502, 'validazioni_campi_mancanti']);
  assert.ok(env.registro.some(r => (suLista ? /campi mancanti nella lista ValidazioniFatture: Dispositivo/ : /Invalid column name 'Dispositivo'/).test(r)));
  const senzaLista = creaStatoFatture({ identita: env.identita, lista: { STATI_FILTRO: [] }, token: TOKEN, ora: () => orologio });
  orologio += 1000;
  const nc = await senzaLista.gestisci(richiesta(env.G, 'da-validare'));
  assert.deepEqual([nc.stato, nc.corpo.esito], [503, 'validazione_non_configurata']);
});

test('una fattura girata a due: chi valida vede le validazioni di tutti, non la nota del giro altrui', async () => {
  const env = await ambiente();
  await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Gamma'), nota: 'Nota per Gamma.', idEvento: evento() });
  await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Delta'), nota: 'Nota per Delta.', idEvento: evento() });
  await env.chiama(env.D, 'valida', { chiave: env.K1, esito: 'Non va bene', nota: 'Parere di Delta.', idEvento: evento() });
  await env.chiama(env.G, 'valida', { chiave: env.K1, esito: 'Va bene', idEvento: evento() });
  const g = await env.chiama(env.G, 'scheda', { chiave: env.K1 });
  assert.deepEqual(g.corpo.storico.map(x => [x.persona, x.mia]), [['Validatore Gamma', true], ['Validatore Delta', false]]);
  assert.deepEqual(g.corpo.girate.map(x => [x.persona, x.mia]).sort(), [['Validatore Delta', false], ['Validatore Gamma', true]]);
  assert.ok(JSON.stringify(g.corpo).includes('Parere di Delta'), 'il parere di Delta si vede');
  assert.ok(JSON.stringify(g.corpo).includes('Nota per Gamma.'), 'la sua nota del giro sì');
  assert.ok(!JSON.stringify(g.corpo).includes('Nota per Delta.'), 'la nota del giro a Delta no');
  const f = await env.chiama(env.F, 'scheda', { chiave: env.K1 });
  assert.ok(JSON.stringify(f.corpo).includes('Nota per Delta.'), 'chi amministra legge tutte le note del giro');
  assert.deepEqual(f.corpo.storico.map(x => x.persona), ['Validatore Gamma', 'Validatore Delta']);
  assert.deepEqual(f.corpo.girate.map(x => [x.persona, x.validazione.esito]).sort(), [['Validatore Delta', 'Non va bene'], ['Validatore Gamma', 'Va bene']]);
  const dv = await env.chiama(env.F, 'da-validare');
  assert.equal(dv.corpo.righe.length, 2, 'una riga per persona');
  // Francesco valida anche una fattura non girata, con la sua persona.
  const altra = env.finta.righe[10].Chiave;
  const fv = await env.chiama(env.F, 'valida', { chiave: altra, esito: 'Va bene', idEvento: evento() });
  assert.equal(fv.stato, 200);
  assert.equal(env.vfinta.stato.righe.at(-1).GiratoDa, undefined, 'niente giro');
});

// --- La copia leggibile in pagina (decisione di Francesco del 08/12/2026 15:31) ---
// PREVISIONE, scritta prima di girarlo:
//   - percorsoNellaRaccolta accetta solo https, stesso host del sito, dentro
//     /sites/prova/CopieLeggibiliFatture/, .pdf, senza «..»; tutto il resto ''.
//   - G (K1 girata a lui) riceve il PDF di K1: 200, binario «%PDF-», tipo PDF;
//   - D chiede K1 → 403 non_girata e NESSUNA lettura: né della lista dello
//     Stato fatture né del file;
//   - G chiede una precedente di K1 con girata=K1 → 200; una fattura di un altro
//     fornitore con girata=K1 → 403; una dello stesso fornitore più recente → 403;
//   - F (amministra) legge qualsiasi fattura con copia;
//   - fattura senza copia → 404 copia_assente; file oltre il massimo → 413
//     copia_troppo_grande; file che non comincia con %PDF- → 502 copia_non_pdf;
//     404 di SharePoint → 404 copia_non_trovata; 403 → 502 copia_accesso_negato.
test('percorsoNellaRaccolta: solo dentro la raccolta del sito, solo PDF', () => {
  const ok = `${SITO}/CopieLeggibiliFatture/Societ%C3%A0/2026/P-1.pdf`;
  assert.equal(percorsoNellaRaccolta(ok, SITO), '/sites/prova/CopieLeggibiliFatture/Società/2026/P-1.pdf');
  for (const no of [
    'http://esempio.sharepoint.invalid/sites/prova/CopieLeggibiliFatture/P-1.pdf',
    'https://altro.sharepoint.invalid/sites/prova/CopieLeggibiliFatture/P-1.pdf',
    `${SITO}/Documenti/P-1.pdf`,
    `${SITO}/CopieLeggibiliFatture/../Documenti/P-1.pdf`,
    `${SITO}/CopieLeggibiliFatture/%2E%2E/Documenti/P-1.pdf`,
    `${SITO}/CopieLeggibiliFatture/P-1.exe`,
    'http://server-di-prova.invalid/fatture/Prova/P-1.pdf',
    '', 'non è un indirizzo',
  ]) assert.equal(percorsoNellaRaccolta(no, SITO), '', no);
});

test('la copia: a chi è girata sì, agli altri no e senza leggere niente; le precedenti solo dello stesso fornitore', async () => {
  const env = await ambiente();
  await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Gamma'), idEvento: evento() });
  const g = await env.chiama(env.G, 'copia', { chiave: env.K1 });
  assert.equal(g.stato, 200);
  assert.equal(g.tipo, 'application/pdf');
  assert.equal(Buffer.from(g.binario.slice(0, 5)).toString(), '%PDF-');
  assert.equal(env.copieFinte.letti.length, 1);

  const prima = { lista: env.finta.stato.richieste.length, file: env.copieFinte.letti.length };
  const d = await env.chiama(env.D, 'copia', { chiave: env.K1 });
  assert.deepEqual([d.stato, d.corpo.esito], [403, 'non_girata']);
  assert.equal(env.finta.stato.richieste.length, prima.lista, 'la lista dello Stato fatture non è letta');
  assert.equal(env.copieFinte.letti.length, prima.file, 'il file non è letto');

  const s = await env.chiama(env.G, 'scheda', { chiave: env.K1 });
  const conCopia = s.corpo.precedenti.find(p => p.fattura);
  assert.ok(conCopia, 'una precedente con la copia');
  const p = await env.chiama(env.G, 'copia', { chiave: conCopia.chiave, girata: env.K1 });
  assert.equal(p.stato, 200, 'la precedente sì');
  const k1 = env.finta.righe[3000];
  const altroFornitore = env.finta.righe.find(r => r.Title !== k1.Title && r.Fattura);
  const a = await env.chiama(env.G, 'copia', { chiave: altroFornitore.Chiave, girata: env.K1 });
  assert.deepEqual([a.stato, a.corpo.esito], [403, 'non_girata'], 'altro fornitore no');
  const dopo = env.finta.righe.find(r => r.Title === k1.Title && r.Fattura && r.DataFattura > k1.DataFattura);
  assert.ok(dopo, 'una fattura più recente dello stesso fornitore');
  const piuRecente = await env.chiama(env.G, 'copia', { chiave: dopo.Chiave, girata: env.K1 });
  assert.deepEqual([piuRecente.stato, piuRecente.corpo.esito], [403, 'non_girata'], 'più recente no');
  const senzaGirata = await env.chiama(env.G, 'copia', { chiave: conCopia.chiave });
  assert.deepEqual([senzaGirata.stato, senzaGirata.corpo.esito], [403, 'non_girata'], 'la precedente da sola no');

  const f = await env.chiama(env.F, 'copia', { chiave: altroFornitore.Chiave });
  assert.equal(f.stato, 200, 'chi amministra legge qualsiasi fattura');
});

// Dalla 0.61.0 (decisione di Francesco del 08/12/2026: «Tutti dovrebbero
// poterle vedere»): da «Cerca le fatture» chi ha il modulo Stato fatture legge
// la copia di qualsiasi fattura, senza giro. Chi valida soltanto resta com'era.
test('la copia da «Cerca»: chi ha Stato fatture sì, chi valida soltanto no, la persona disattivata no', async () => {
  const env = await ambiente();
  const k1 = env.finta.righe[3000];
  const altra = env.finta.righe.find(r => r.Title !== k1.Title && r.Fattura);
  const r = await env.chiama(env.R, 'copia', { chiave: altra.Chiave });
  assert.equal(r.stato, 200, 'chi ha Stato fatture legge una fattura non girata');
  assert.equal(Buffer.from(r.binario.slice(0, 5)).toString(), '%PDF-');
  assert.ok(env.accessi.some(a => a.startsWith('copia ') && a.includes('Lettrice Erre')), 'la lettura è nel registro');

  const prima = env.copieFinte.letti.length;
  const g = await env.chiama(env.G, 'copia', { chiave: altra.Chiave });
  assert.deepEqual([g.stato, g.corpo.esito], [403, 'non_girata'], 'chi valida soltanto: solo le girate');
  const p = await env.identita.persona(env.id('Lettrice Erre'));
  await env.identita.salvaPersona({ ...p, attiva: false });
  const spenta = await env.chiama(env.R, 'copia', { chiave: altra.Chiave });
  assert.deepEqual([spenta.stato, spenta.corpo.esito], [403, 'persona_non_attiva']);
  await env.identita.salvaPersona({ ...p, attiva: true, moduli: ['bolle'] });
  const senzaModulo = await env.chiama(env.R, 'copia', { chiave: altra.Chiave });
  assert.equal(senzaModulo.stato, 403, 'senza il modulo Stato fatture no');
  assert.equal(env.copieFinte.letti.length, prima, 'ai rifiutati nessuna lettura della copia');
});

test('la copia: i casi del file, ognuno col suo esito', async () => {
  const env = await ambiente();
  const senza = env.finta.righe.find(r => !r.Fattura);
  const conCopia = env.finta.righe.find(r => r.Fattura && r.Chiave !== env.K1);
  const percorso = decodeURIComponent(new URL(conCopia.Fattura).pathname);
  const casi = [];
  casi.push(['senza copia', await env.chiama(env.F, 'copia', { chiave: senza.Chiave })]);
  env.copieFinte.file.set(percorso, Buffer.alloc(5000, 0x25));
  casi.push(['troppo grande', await env.chiama(env.F, 'copia', { chiave: conCopia.Chiave })]);
  env.copieFinte.file.set(percorso, Buffer.from('<html>non un PDF</html>'));
  casi.push(['non PDF', await env.chiama(env.F, 'copia', { chiave: conCopia.Chiave })]);
  env.copieFinte.file.delete(percorso);
  env.copieFinte.guasto = Object.assign(new Error('SharePoint GET 404'), { stato: 404 });
  casi.push(['non trovata', await env.chiama(env.F, 'copia', { chiave: conCopia.Chiave })]);
  env.copieFinte.guasto = Object.assign(new Error('SharePoint GET 403'), { stato: 403 });
  casi.push(['negata', await env.chiama(env.F, 'copia', { chiave: conCopia.Chiave })]);
  env.copieFinte.guasto = Object.assign(new Error('copia di 9999999 byte'), { troppoGrande: true });
  casi.push(['dichiarata grande', await env.chiama(env.F, 'copia', { chiave: conCopia.Chiave })]);
  assert.deepEqual(casi.map(([n, r]) => [n, r.stato, r.corpo && r.corpo.esito]), [
    ['senza copia', 404, 'copia_assente'],
    ['troppo grande', 413, 'copia_troppo_grande'],
    ['non PDF', 502, 'copia_non_pdf'],
    ['non trovata', 404, 'copia_non_trovata'],
    ['negata', 502, 'copia_accesso_negato'],
    ['dichiarata grande', 413, 'copia_troppo_grande'],
  ]);
  assert.ok(casi.every(([, r]) => !r.binario), 'nessun byte con un errore');
  const senzaCopie = creaStatoFatture({
    identita: env.identita, lista: env.lista, validazioni: env.validazioni, token: TOKEN, ora: () => orologio,
  });
  orologio += 1000;
  const nc = await senzaCopie.gestisci(richiesta(env.F, 'copia', { chiave: conCopia.Chiave }));
  assert.deepEqual([nc.stato, nc.corpo.esito], [503, 'validazione_non_configurata']);
});

test('riassumi: per coppia il giro e l\'ultima validazione; le righe di linea si saltano', () => {
  const r = (id, quando, extra) => ({ id, quando, chiave: 'k', idPersona: 'p', persona: 'P', esito: '', nota: '', numeroLinea: null, giratoDa: 'F', giratoIl: '', ...extra });
  const c = riassumi([r(1, '2026-12-08T10:00:00Z'), r(2, '2026-12-08T11:00:00Z', { esito: 'Va bene' }), r(3, '2026-12-08T11:00:00Z', { esito: 'Non va bene' }), r(4, '2026-12-08T12:00:00Z', { esito: 'Da rivedere', numeroLinea: 3 })]);
  assert.equal(c.length, 1);
  assert.deepEqual([c[0].giro.id, c[0].ultima.id], [1, 3], 'a parità di ora conta l\'ID più alto');
});

// --- 0.61.0: le righe colorate, il listino, il concordato e il SAL ----------------------
// PREVISIONE, scritta prima di girarlo:
//   - G apre K1 girata a lui: 5 righe, prima le 3 della fattura (1, 2, 3: verde,
//     giallo, rosso, col motivo), poi le 2 voci del SAL 7 (12 e 12#2), col link al
//     SAL sul sito; le righe di un'altra fattura non ci sono;
//   - D (non girata) → 403 non_girata e 0 letture degli esiti;
//   - un colore fuori elenco resta vuoto; un link al SAL fuori dal sito sparisce;
//   - lista assente → la scheda si apre lo stesso (200), righe null, casoRighe
//     righe_non_trovata, e la riga nel registro; un campo che manca →
//     righe_campi_mancanti; nessuna scrittura sugli esiti, mai.
test('0.61.0 la scheda porta le righe colorate col motivo, il listino, il concordato e il SAL', async () => {
  const env = await ambiente();
  const altra = env.finta.righe[3001].Chiave;
  env.rfinta.stato.righe.push(...righeDiProva(env.K1, { sito: SITO, sal: true }), ...righeDiProva(altra, { sito: SITO, primoId: 100 }));
  env.rfinta.stato.righe.push({ ...righeDiProva(env.K1, { sito: SITO, primoId: 200 })[0], NumeroLinea: '4', ChiaveRiga: `${env.K1}|4`, Colore: 'Viola', LinkSal: 'https://altro-sito.invalid/x.pdf' });
  await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Gamma'), idEvento: evento() });
  const lettePrima = env.rfinta.stato.richieste.length;
  const d = await env.chiama(env.D, 'scheda', { chiave: env.K1 });
  assert.deepEqual([d.stato, d.corpo.esito], [403, 'non_girata']);
  assert.equal(env.rfinta.stato.richieste.length, lettePrima, '0 letture degli esiti per una fattura non girata');

  const s = await env.chiama(env.G, 'scheda', { chiave: env.K1 });
  assert.equal(s.stato, 200);
  assert.equal(s.corpo.casoRighe, undefined);
  const righe = s.corpo.righe;
  assert.deepEqual(righe.map(r => r.chiaveRiga.slice(env.K1.length)), ['|1', '|2', '|3', '|4', '|S7|12', '|S7|12#2']);
  assert.deepEqual(righe.map(r => r.colore), ['Verde', 'Giallo', 'Rosso', '', 'Verde', 'Rosso']);
  assert.ok(righe.every(r => r.motivo), 'ogni riga ha il motivo');
  assert.deepEqual([righe[0].prezzoAtteso, righe[0].fontePrezzo, righe[0].dataPrezzo, righe[0].documentoConcordato, righe[0].paginaConcordato],
    [100, 'Concordato', '2026-01-10', 'Listino di prova 2026', '3']);
  assert.deepEqual([righe[2].differenza, righe[1].prezzoAtteso], [20, null]);
  assert.deepEqual(righe[4].voceSal, { certificato: '7', riga: '12', ripetuta: null });
  assert.deepEqual(righe[5].voceSal, { certificato: '7', riga: '12', ripetuta: 2 });
  assert.equal(righe[4].linkSal, `${SITO}/CertificatiSal/sal-di-prova-7.pdf`);
  assert.equal(righe[3].linkSal, '', 'un link fuori dal sito non passa');
  assert.ok(!JSON.stringify(s.corpo).includes(altra), 'niente righe di altre fatture');
  assert.ok(env.rfinta.stato.richieste.every(r => r.startsWith('GET ')), 'gli esiti si leggono e basta');
  if (suLista) assert.ok(env.rfinta.stato.richieste.some(r => decodeURIComponent(r).includes(`$filter=Chiave eq '${env.K1}'`)), 'un filtro solo, su Chiave');

  // F (amministra) le vede anche senza giro.
  const f = await env.chiama(env.F, 'scheda', { chiave: env.K1 });
  assert.equal(f.corpo.righe.length, 6);

  // La lista non risponde: la scheda si apre lo stesso, e dice perché.
  env.rfinta.stato.guasto = 'non_trovata';
  const senza = await env.chiama(env.G, 'scheda', { chiave: env.K1 });
  assert.deepEqual([senza.stato, senza.corpo.righe, senza.corpo.casoRighe], [200, null, 'righe_non_trovata']);
  assert.ok(senza.corpo.fattura && senza.corpo.fattura.chiave === env.K1);
  assert.ok(env.registro.some(x => x.startsWith('righe: ')));
  env.rfinta.stato.guasto = 'soglia';
  if (suLista) assert.equal((await env.chiama(env.G, 'scheda', { chiave: env.K1 })).corpo.casoRighe, 'righe_soglia');
  env.rfinta.stato.guasto = '';
  env.rfinta.stato.colonne.delete('Motivo');
  const manca = await env.chiama(env.G, 'scheda', { chiave: env.K1 });
  assert.deepEqual([manca.stato, manca.corpo.casoRighe], [200, 'righe_campi_mancanti']);
  // Nel registro le colonne che mancano, per nome, senza dati della fattura.
  const riga = env.registro.filter(x => x.startsWith('righe: ')).pop();
  assert.equal(riga, suLista ? 'righe: campi mancanti nella lista EsitiRigheFatture: Motivo' : "righe: database: Invalid column name 'Motivo'.");
});

test('0.61.0 senza la lista degli esiti la scheda dice righe_non_configurate', async () => {
  const env = await ambiente();
  const sf = creaStatoFatture({ identita: env.identita, lista: env.lista, validazioni: env.validazioni, token: TOKEN, ora: () => orologio });
  orologio += 1000;
  const s = await sf.gestisci(richiesta(env.F, 'scheda', { chiave: env.K1 }));
  assert.deepEqual([s.stato, s.corpo.righe, s.corpo.casoRighe], [200, null, 'righe_non_configurate']);
});

test('0.61.0 le righe a pagine: oltre 500 si leggono tutte fino al tetto, in ordine', async () => {
  const rf = creaListaEsitiRigheFinta();
  const chiave = 'ZZPROVA001|TD01|2026|P-1';
  for (let i = 1; i <= 620; i += 1) rf.stato.righe.push({ ID: i, Chiave: chiave, NumeroLinea: 621 - i, ChiaveRiga: `${chiave}|${621 - i}`, Colore: 'Verde', Motivo: 'ok' });
  const l = creaListaEsitiRighe({ sito: SITO, chiama: rf.chiama });
  const righe = await l.dellaFattura(chiave);
  assert.equal(righe.length, 500, 'il tetto per fattura');
  assert.deepEqual(righe.slice(0, 3).map(r => r.numeroLinea), [121, 122, 123]);
  assert.ok(rf.stato.richieste.filter(r => r.includes('/items')).length >= 1);
});

// Troppe richieste (nota del Capo del 08/12/2026: alla prima scrittura grossa
// di Fatture SharePoint ha risposto 429). Si aspetta il Retry-After e si
// riprova una volta sola; poi `righe_occupata`, senza righe a metà.
const listaConAttese = rf => {
  const attese = [];
  const l = creaListaEsitiRighe({ sito: SITO, chiama: rf.chiama, attendi: async ms => { attese.push(ms); } });
  return { l, attese };
};
const letture = rf => rf.stato.richieste.filter(r => r.includes('/items')).length;

test('0.61.0 429: si aspetta il Retry-After e si riprova una volta, poi le righe intere', async () => {
  const rf = creaListaEsitiRigheFinta();
  const chiave = 'ZZPROVA001|TD01|2026|P-2';
  rf.stato.righe.push(...righeDiProva(chiave, { sito: SITO }));
  rf.stato.troppe = 1;
  rf.stato.riprovaDopo = 3;
  const { l, attese } = listaConAttese(rf);
  const righe = await l.dellaFattura(chiave);
  assert.equal(righe.length, 3);
  assert.deepEqual(attese, [3000], 'l\'attesa è quella del Retry-After');
  assert.equal(letture(rf), 2, 'una lettura e un solo nuovo tentativo');
});

test('0.61.0 429 due volte: righe_occupata, niente righe, nessun terzo tentativo', { skip: suLista ? false : 'il 429 è di SharePoint' }, async () => {
  const env = await ambiente();
  env.rfinta.stato.righe.push(...righeDiProva(env.K1, { sito: SITO }));
  env.rfinta.stato.troppe = 2;
  env.rfinta.stato.riprovaDopo = 0;
  const s = await env.chiama(env.F, 'scheda', { chiave: env.K1 });
  assert.equal(s.stato, 200, 'la scheda si apre lo stesso');
  assert.deepEqual([s.corpo.righe, s.corpo.casoRighe], [null, 'righe_occupata']);
  assert.equal(letture(env.rfinta), 2);
  assert.equal(env.rfinta.stato.troppe, 0);
  assert.ok(env.registro.some(x => /^righe: SharePoint GET 429 /.test(x)), env.registro.join(' | '));
});

test('0.61.0 429 sulla seconda pagina: nessuna riga a metà', async () => {
  const rf = creaListaEsitiRigheFinta();
  const chiave = 'ZZPROVA001|TD01|2026|P-3';
  for (let i = 1; i <= 520; i += 1) rf.stato.righe.push({ ID: i, Chiave: chiave, NumeroLinea: String(i), ChiaveRiga: `${chiave}|${i}`, Colore: 'Giallo', Motivo: 'prova' });
  // Con $top=500 e il tetto a 500 la seconda pagina non si legge: si abbassa il
  // passo della finta per avere davvero due pagine.
  const chiamaPiccola = async indirizzo => rf.chiama(indirizzo.replace('%24top=500', '%24top=300').replace('$top=500', '$top=300'));
  rf.stato.troppe = 2;
  rf.stato.troppeDopo = true;
  rf.stato.riprovaDopo = 0;
  const attese = [];
  const l = creaListaEsitiRighe({ sito: SITO, chiama: chiamaPiccola, attendi: async ms => { attese.push(ms); } });
  await assert.rejects(l.dellaFattura(chiave), e => e.stato === 429);
  assert.equal(letture(rf), 3, 'prima pagina, seconda, un solo nuovo tentativo');
  assert.deepEqual(attese, [0]);
});

test('0.61.0 429 con un Retry-After oltre i 10 s: non si aspetta; senza Retry-After: 2 s', async () => {
  const rf = creaListaEsitiRigheFinta();
  const chiave = 'ZZPROVA001|TD01|2026|P-4';
  rf.stato.righe.push(...righeDiProva(chiave, { sito: SITO }));
  rf.stato.troppe = 1;
  rf.stato.riprovaDopo = 120;
  const a = listaConAttese(rf);
  await assert.rejects(a.l.dellaFattura(chiave), e => e.stato === 429);
  assert.deepEqual(a.attese, [], 'oltre il tetto non si aspetta: la scheda non resta ferma');
  assert.equal(letture(rf), 1);
  // Senza Retry-After: 2 s.
  rf.stato.troppe = 1;
  rf.stato.riprovaDopo = null;
  const b = listaConAttese(rf);
  assert.equal((await b.l.dellaFattura(chiave)).length, 3);
  assert.deepEqual(b.attese, [2000]);
});

test('0.61.0 la lettura dei campi dice se Chiave è indicizzata', async () => {
  const rf = creaListaEsitiRigheFinta();
  const l = creaListaEsitiRighe({ sito: SITO, chiama: rf.chiama });
  await l.controllaCampi();
  assert.equal(l.chiaveIndicizzata(), true);
  assert.ok(rf.stato.richieste.some(r => r.includes('Indexed')));
  const rf2 = creaListaEsitiRigheFinta();
  rf2.stato.indicizzate = new Set(['ID']);
  const l2 = creaListaEsitiRighe({ sito: SITO, chiama: rf2.chiama });
  await l2.controllaCampi();
  assert.equal(l2.chiaveIndicizzata(), false);
});
