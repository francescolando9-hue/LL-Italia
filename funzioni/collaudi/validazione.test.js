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
import { creaListaFinta } from './lista-finta.js';
import { creaListaValidazioniFinta } from './lista-validazioni-finta.js';

const TOKEN = 'LLI-SEGN-collaudo-0600';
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
  const lista = creaListaStatoFatture({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finta.chiama, ora: () => orologio });
  const vfinta = creaListaValidazioniFinta();
  const validazioni = creaListaValidazioni({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: vfinta.chiama, ora: () => orologio });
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
  const sf = creaStatoFatture({
    identita, lista, validazioni, token: TOKEN,
    registra: (passo, e) => registro.push(`${passo}: ${e && e.message}`), accesso: t => accessi.push(t), ora: () => orologio,
  });
  const chiama = async (devX, azione, parametri) => {
    orologio += 1000;
    return sf.gestisci(richiesta(devX, azione, parametri));
  };
  // K1: una fattura di un fornitore con molte fatture, a metà dell'elenco.
  const K1 = finta.righe[3000].Chiave;
  return {
    finta, vfinta, identita, F, G, D, R, senzaPersona, sf, chiama, registro, accessi, id, K1,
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
  for (const azione of ['da-validare', 'scheda', 'valida']) {
    const r = await env.chiama(env.G, azione, { chiave: env.K1, esito: 'Va bene', idEvento: evento() });
    assert.deepEqual([azione, r.stato, r.corpo.esito], [azione, 403, 'persona_non_attiva']);
  }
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
  assert.ok(env.registro.some(r => /campi mancanti nella lista ValidazioniFatture: Dispositivo/.test(r)));
  const senzaLista = creaStatoFatture({ identita: env.identita, lista: { STATI_FILTRO: [] }, token: TOKEN, ora: () => orologio });
  orologio += 1000;
  const nc = await senzaLista.gestisci(richiesta(env.G, 'da-validare'));
  assert.deepEqual([nc.stato, nc.corpo.esito], [503, 'validazione_non_configurata']);
});

test('una fattura girata a due: chi valida vede solo le sue righe, chi amministra tutte', async () => {
  const env = await ambiente();
  await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Gamma'), idEvento: evento() });
  await env.chiama(env.F, 'gira', { chiave: env.K1, persona: env.id('Validatore Delta'), idEvento: evento() });
  await env.chiama(env.D, 'valida', { chiave: env.K1, esito: 'Non va bene', nota: 'Parere di Delta.', idEvento: evento() });
  await env.chiama(env.G, 'valida', { chiave: env.K1, esito: 'Va bene', idEvento: evento() });
  const g = await env.chiama(env.G, 'scheda', { chiave: env.K1 });
  assert.deepEqual(g.corpo.storico.map(x => x.persona), ['Validatore Gamma']);
  assert.deepEqual(g.corpo.girate.map(x => x.persona), ['Validatore Gamma']);
  assert.ok(!JSON.stringify(g.corpo).includes('Parere di Delta'), 'niente pareri degli altri');
  const f = await env.chiama(env.F, 'scheda', { chiave: env.K1 });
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

test('riassumi: per coppia il giro e l\'ultima validazione; le righe di linea si saltano', () => {
  const r = (id, quando, extra) => ({ id, quando, chiave: 'k', idPersona: 'p', persona: 'P', esito: '', nota: '', numeroLinea: null, giratoDa: 'F', giratoIl: '', ...extra });
  const c = riassumi([r(1, '2026-12-08T10:00:00Z'), r(2, '2026-12-08T11:00:00Z', { esito: 'Va bene' }), r(3, '2026-12-08T11:00:00Z', { esito: 'Non va bene' }), r(4, '2026-12-08T12:00:00Z', { esito: 'Da rivedere', numeroLinea: 3 })]);
  assert.equal(c.length, 1);
  assert.deepEqual([c[0].giro.id, c[0].ultima.id], [1, 3], 'a parità di ora conta l\'ID più alto');
});
