// L'identità per dispositivo e il gestionale (dalla 0.57.0, specifica identità
// §3–§6). Dispositivi finti con chiavi P-256 generate qui; tabelle in memoria;
// archivio delle segnalazioni in memoria (src/memoria.js). Nomi inventati.
//
// PREVISIONE, scritta prima di girarlo:
//   - persone seminate = 13 di oggi + Roberta, Alessia, Riunione, Telefono
//     aziendale = 17; ruoli uguali agli elenchi di oggi (POSSONO_APRIRE,
//     COORDINANO, SENZA_TODO) e i nomi uguali a core/operatori.js;
//   - registrazione: chiedi → in attesa col codice; abilita senza persona 400,
//     codice sbagliato 409, giusto con persona → stato registrato, coi moduli;
//   - firma vecchia: rifiutata da `accesso` (401), accettata dallo Stato fatture;
//   - migrazione: un telefono abilitato nella tabella vecchia legge lo Stato
//     fatture senza far niente; la tabella vecchia non cambia; `migra` due
//     volte copia 1 e poi 0; assegnato a chi ha lo Stato fatture spento, lo
//     accende e lo scrive nel registro;
//   - nonce: lo stesso nonce su due istanze che condividono la tabella → la
//     seconda 401 `nonce_ripetuto`;
//   - segnalazioni firmate: operatore = la persona, non il corpo; modulo spento
//     403; senza ruolo «apre» 403; senza firma e interruttore spento come oggi
//     (e contato fra chi usa l'app senza registrazione); interruttore acceso:
//     senza firma 401 `solo_registrati`; dispositivo revocato 403.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi, firmaDi, idPersonaDa, VERSIONE_FIRMA_STATO_FATTURE,
} from '../src/identita.js';
import { PERSONE_DELLA_SEMINA } from './persone-della-semina.js';
import { creaAccesso } from '../src/accesso.js';
import { creaStatoFatture } from '../src/stato-fatture.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria, creaTabella } from '../src/tabelle.js';
import { creaListaStatoFatture } from '../src/lista-stato-fatture.js';
import { creaListaFinta } from './lista-finta.js';
import { creaMemoria } from '../src/memoria.js';
import * as regole from '../src/regole.js';

const { riceviPasso, leggi } = regole;
import { SENZA_TODO } from '../src/todo.js';
import { APRONO_DI_PROVA } from './identita-di-prima.js';

const TOKEN = 'LLI-SEGN-collaudo-0570';
let orologio = Date.UTC(2026, 11, 7, 16, 0, 0);

function nuovoDispositivo(id) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { id, privateKey, spki, impronta: improntaDi(spki) };
}
const firma = (dev, d, versione) => crypto.sign('sha256', Buffer.from(testoDaFirmare(d, versione), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
const nonceNuovo = () => crypto.randomBytes(16).toString('base64url');

function richiesta(dev, azione, parametri = {}, { versione, nonce = nonceNuovo(), istante = orologio } = {}) {
  const d = { token: TOKEN, azione, impronta: dev.impronta, istante, nonce, parametri };
  d.firma = firma(dev, d, versione);
  if (azione === 'chiedi') d.chiavePubblica = dev.spki;
  return d;
}

// Un invio di Segnalazioni firmato come lo firma l'app (core/firma.js).
function firmaInvio(dev, corpo, azione = 'segnalazioni') {
  const { token, ...parametri } = corpo;
  void token;
  const f = { impronta: dev.impronta, istante: orologio, nonce: nonceNuovo() };
  f.firma = firma(dev, { ...f, azione, parametri });
  return { ...corpo, firmaDispositivo: f };
}

function ambiente({ vecchi = null } = {}) {
  const dispositivi = creaTelefoniInMemoria();
  const persone = creaTabellaInMemoria();
  const gestione = creaTabellaInMemoria();
  const senzaRegistrazione = creaTabellaInMemoria();
  const nonceTab = creaTabellaInMemoria();
  const F = nuovoDispositivo('F');
  // Il primo dispositivo di Francesco: in esercizio è nella tabella dei telefoni
  // e la sua impronta in STATO_FATTURE_AMMINISTRATORI (la scorta).
  void dispositivi.scrivi('in-attesa', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
  const opzioni = {
    personeIniziali: PERSONE_DELLA_SEMINA, dispositivi, vecchiTelefoni: vecchi, persone, gestione, senzaRegistrazione, nonce: creaNonceTabella(nonceTab), amministratori: [F.impronta], ora: () => orologio,
  };
  const identita = creaIdentita(opzioni);
  const registro = [];
  const accesso = creaAccesso({ identita, token: TOKEN, ora: () => orologio, registra: (p, e) => registro.push(`${p}: ${e && e.message}`) });
  const finta = creaListaFinta({});
  const lista = creaListaStatoFatture({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finta.chiama, ora: () => orologio });
  const sf = creaStatoFatture({ identita, lista, token: TOKEN });
  const archivio = creaMemoria();
  return {
    dispositivi, persone, gestione, senzaRegistrazione, nonceTab, F, identita, accesso, sf, archivio, opzioni, registro,
  };
}

async function registra(env, dev, persona, nome = `Telefono di ${dev.id}`) {
  const c = await env.accesso.gestisci(richiesta(dev, 'chiedi', { nome, tipo: 'telefono', idDispositivo: `disp-${dev.id}-0001` }));
  assert.equal(c.corpo.esito, 'in_attesa', JSON.stringify(c.corpo));
  const a = await env.accesso.gestisci(richiesta(env.F, 'abilita', { dispositivo: dev.impronta, codice: c.corpo.codice, persona }));
  assert.equal(a.corpo.esito, 'ok', JSON.stringify(a.corpo));
}

const apertura = (operatore, extra = {}) => ({
  token: TOKEN, azione: 'apertura', idClient: `cli-${crypto.randomBytes(4).toString('hex')}`, idSegnalazione: `seg-${crypto.randomBytes(4).toString('hex')}`,
  dataIntervento: '2026-12-07T16:00:00+01:00', operatore, commessa: 'MNG', unita: '1.01', testo: 'Prova', titolo: 'Prova', foto: [], ...extra,
});

test('persone iniziali: 17, nomi di core/operatori.js più Roberta, Alessia e il Telefono aziendale; ruoli uguali agli elenchi di oggi', async () => {
  assert.equal(PERSONE_DELLA_SEMINA.length, 17);
  const testo = await readFile(new URL('../../core/operatori.js', import.meta.url), 'utf8');
  const blocco = testo.slice(testo.indexOf('export const OPERATORI = ['), testo.indexOf('];', testo.indexOf('export const OPERATORI = [')));
  const operatori = [...blocco.matchAll(/'([^']+)'/g)].map(m => m[1]);
  const firme = PERSONE_DELLA_SEMINA.map(firmaDi);
  // L'elenco dell'app è quello del server, meno il Telefono aziendale (che non
  // si sceglie dalla tendina: esiste solo per i dispositivi registrati).
  assert.deepEqual([...operatori].sort(), firme.filter(f => f !== 'Telefono aziendale').sort());
  for (const p of PERSONE_DELLA_SEMINA) {
    const f = firmaDi(p);
    assert.equal(p.ruoli.includes('apre'), APRONO_DI_PROVA.includes(f), `apre: ${f}`);
    // `coordina` alla semina (decisione 8 del 20/11/2026): dato della tabella
    // vuota, non più un elenco di regole (consegna 0.63.0 §12).
    assert.equal(p.ruoli.includes('coordina'), ['Francesco Lando', 'Paolo Sanzarello'].includes(f), `coordina: ${f}`);
    if (SENZA_TODO.includes(f)) assert.ok(!p.ruoli.includes('todo'), `todo: ${f}`);
    assert.equal(p.ruoli.includes('amministra'), f === 'Francesco Lando', `amministra: ${f}`);
  }
  const di = f => PERSONE_DELLA_SEMINA.find(p => firmaDi(p) === f);
  for (const f of ['Roberta (Contabilità)', 'Alessia (Segreteria)']) {
    assert.deepEqual([...di(f).moduli].sort(), ['bolle', 'segnalazioni', 'stato-fatture']);
    assert.ok(di(f).ruoli.includes('apre') && di(f).ruoli.includes('riceve'));
  }
  const t = di('Telefono aziendale');
  assert.equal(t.tipo, 'servizio');
  assert.deepEqual(t.moduli, ['bolle']);
  assert.deepEqual(t.ruoli, ['firma']);
  const r = di('Riunione');
  assert.equal(r.tipo, 'servizio');
  assert.ok(!r.ruoli.includes('todo') && !r.ruoli.includes('firma'));
  assert.equal(idPersonaDa('Roberta (Contabilità)'), 'roberta-contabilita');
});

// «Tutti tutto» (Francesco, 08/12/2026; Responsabile App 09/12/2026): il
// Magazzino parte acceso per tutte le persone attive, anche quelle già in
// tabella, senza riscrivere le righe; chi amministra lo spegne, e lo spento
// resta scritto. I servizi (Riunione, Telefono aziendale) non lo prendono.
test('magazzino: acceso per le persone già in tabella; spento da chi amministra resta spento; i servizi no', async () => {
  const env = ambiente();
  await env.persone.inserisci('persone', 'prova-vecchia', { Nome: 'Prova vecchia', Ufficio: '', Tipo: 'persona', Moduli: 'bolle,segnalazioni', Ruoli: 'firma', FiltroFatture: '', Attiva: true });
  await env.persone.inserisci('persone', 'servizio-prova', { Nome: 'Servizio prova', Ufficio: '', Tipo: 'servizio', Moduli: 'bolle', Ruoli: 'firma', FiltroFatture: '', Attiva: true });
  const vecchia = await env.identita.persona('prova-vecchia');
  assert.ok(vecchia.moduli.includes('magazzino'), JSON.stringify(vecchia.moduli));
  assert.ok(!(await env.identita.persona('servizio-prova')).moduli.includes('magazzino'));
  await env.identita.salvaPersona({ ...vecchia, moduli: vecchia.moduli.filter(m => m !== 'magazzino') });
  const spenta = await env.identita.persona('prova-vecchia');
  assert.ok(!spenta.moduli.includes('magazzino'), JSON.stringify(spenta.moduli));
  assert.deepEqual(spenta.moduli, ['bolle', 'segnalazioni']);
  await env.identita.salvaPersona({ ...spenta, moduli: [...spenta.moduli, 'magazzino'] });
  assert.ok((await env.identita.persona('prova-vecchia')).moduli.includes('magazzino'));
  // Persona creata dal gestionale (moduli: []): nasce col Magazzino acceso
  // (revisore, bloccante 1); un servizio nuovo no.
  await env.identita.salvaPersona({ id: 'persona-creata', nome: 'Persona creata', ufficio: '', tipo: 'persona', moduli: [], ruoli: [], filtroFatture: '', attiva: true });
  assert.ok((await env.identita.persona('persona-creata')).moduli.includes('magazzino'));
  await env.identita.salvaPersona({ id: 'servizio-creato', nome: 'Servizio creato', ufficio: '', tipo: 'servizio', moduli: [], ruoli: [], filtroFatture: '', attiva: true });
  assert.ok(!(await env.identita.persona('servizio-creato')).moduli.includes('magazzino'));
  // Tabella nuova, seminata: le persone attive lo hanno, i servizi no.
  const nuovo = ambiente();
  const tutte = await nuovo.identita.elencoPersone();
  const conta = tutte.filter(p => p.tipo === 'persona' && p.attiva && p.moduli.includes('magazzino')).length;
  assert.equal(conta, tutte.filter(p => p.tipo === 'persona').length);
  assert.ok(tutte.filter(p => p.tipo === 'servizio').every(p => !p.moduli.includes('magazzino')));
});

test('registrazione: chiedi → in attesa; abilita senza persona 400, codice sbagliato 409; con persona → registrato coi suoi moduli', async () => {
  const env = ambiente();
  const C = nuovoDispositivo('C');
  const corto = await env.accesso.gestisci(richiesta(C, 'chiedi', { nome: 'ab', tipo: 'telefono', idDispositivo: 'disp-C-0001' }));
  assert.equal(corto.corpo.campo, 'nome');
  const c = await env.accesso.gestisci(richiesta(C, 'chiedi', { nome: 'Telefono di Carlo', tipo: 'telefono', idDispositivo: 'disp-C-0001' }));
  assert.equal(c.corpo.esito, 'in_attesa');
  const s0 = await env.accesso.gestisci(richiesta(C, 'stato'));
  assert.equal(s0.corpo.partizione, 'in-attesa');
  assert.equal(s0.corpo.registrato, false);
  assert.equal(s0.corpo.codice, c.corpo.codice);
  // C non amministra: niente gestionale.
  assert.equal((await env.accesso.gestisci(richiesta(C, 'elenco'))).corpo.esito, 'non_amministratore');
  const senza = await env.accesso.gestisci(richiesta(env.F, 'abilita', { dispositivo: C.impronta, codice: c.corpo.codice }));
  assert.equal(senza.stato, 400);
  assert.equal(senza.corpo.campo, 'persona');
  const sbagliato = await env.accesso.gestisci(richiesta(env.F, 'abilita', { dispositivo: C.impronta, codice: 'AAAAAA', persona: 'paolo-sanzarello' }));
  assert.equal(sbagliato.corpo.esito, 'codice_diverso');
  const a = await env.accesso.gestisci(richiesta(env.F, 'abilita', { dispositivo: C.impronta, codice: c.corpo.codice, persona: 'paolo-sanzarello' }));
  assert.equal(a.corpo.esito, 'ok');
  const s = await env.accesso.gestisci(richiesta(C, 'stato'));
  assert.equal(s.corpo.registrato, true);
  assert.equal(s.corpo.persona.firma, 'Paolo Sanzarello');
  // Il Magazzino si aggiunge da sé alle persone («Tutti tutto», dalla 0.62.0).
  assert.deepEqual(s.corpo.moduli, ['bolle', 'foto', 'segnalazioni', 'magazzino']);
  assert.ok(s.corpo.ruoli.includes('coordina'));
  assert.equal(s.corpo.amministra, false);
  assert.equal(s.corpo.soloRegistrati, false);
  // Dalla grafica della 0.57.0: la data dell'abilitazione («registrato il …»).
  assert.equal(s0.corpo.dispositivo.abilitato, '');
  assert.equal(s.corpo.dispositivo.nome, 'Telefono di Carlo');
  assert.equal(s.corpo.dispositivo.abilitato, new Date(orologio).toISOString());
  // Nel registro: chi, quando, cosa.
  const reg = (await env.accesso.gestisci(richiesta(env.F, 'registro'))).corpo.registro;
  assert.equal(reg.length, 1);
  assert.equal(reg[0].azione, 'abilita');
  assert.equal(reg[0].oggetto, 'Telefono di Carlo');
});

test('firma: la vecchia dello Stato fatture non vale per l\'accesso, vale per lo Stato fatture; parametri cambiati 401', async () => {
  const env = ambiente();
  const C = nuovoDispositivo('C');
  const vecchia = await env.accesso.gestisci(richiesta(C, 'chiedi', { nome: 'Telefono di Carlo', tipo: 'telefono', idDispositivo: 'disp-C-0001' }, { versione: VERSIONE_FIRMA_STATO_FATTURE }));
  assert.equal(vecchia.corpo.esito, 'firma_non_valida');
  const sfVecchia = await env.sf.gestisci(richiesta(C, 'chiedi', { nome: 'Carlo', idDispositivo: 'disp-C-0001' }, { versione: VERSIONE_FIRMA_STATO_FATTURE }));
  assert.equal(sfVecchia.corpo.esito, 'in_attesa');
  const sfNuova = await env.sf.gestisci(richiesta(C, 'stato', {}));
  assert.equal(sfNuova.corpo.esito, 'ok');
  const d = richiesta(C, 'stato', { a: 1 });
  d.parametri = { a: 2 };
  assert.equal((await env.accesso.gestisci(d)).corpo.esito, 'firma_non_valida');
});

test('migrazione: chi leggeva lo Stato fatture continua; la tabella vecchia non cambia; migra è rieseguibile; assegnato, lo Stato fatture resta acceso', async () => {
  const vecchi = creaTelefoniInMemoria();
  const P = nuovoDispositivo('P');
  await vecchi.scrivi('abilitati', P.impronta, {
    ChiavePubblica: P.spki, IdDispositivo: 'disp-P-0001', Nome: 'Persona inventata', Codice: 'ACDEFG', Richiesta: '2026-12-04T10:00:00.000Z', Abilitato: '2026-12-04T10:05:00.000Z',
  });
  const Q = nuovoDispositivo('Q');
  await vecchi.scrivi('in-attesa', Q.impronta, { ChiavePubblica: Q.spki, IdDispositivo: 'disp-Q-0001', Nome: 'Altra inventata', Codice: 'HJKMNP', Richiesta: '2026-12-05T10:00:00.000Z' });
  const prima = JSON.stringify([...vecchi.righe.entries()]);
  const env = ambiente({ vecchi });
  // P cerca senza aver fatto niente.
  const cerca = await env.sf.gestisci(richiesta(P, 'cerca', { cantiere: 'MNG' }, { versione: VERSIONE_FIRMA_STATO_FATTURE }));
  assert.equal(cerca.corpo.esito, 'ok', JSON.stringify(cerca.corpo));
  // Il dispositivo di Francesco e quello copiato; Q no, finché nessuno lo cerca.
  assert.equal(env.dispositivi.righe.size, 2);
  const copiata = await env.dispositivi.leggi(P.impronta);
  assert.equal(copiata.Migrato, true);
  assert.equal(copiata.NomeDichiarato, 'Persona inventata');
  assert.equal(copiata.LeggevaStatoFatture, true);
  assert.equal(await env.identita.migra(), 1);
  assert.equal(await env.identita.migra(), 0);
  assert.equal(JSON.stringify([...vecchi.righe.entries()]), prima, 'la tabella vecchia è cambiata');
  // Nel gestionale: P fra i dispositivi da assegnare, Q fra le richieste.
  const el = (await env.accesso.gestisci(richiesta(env.F, 'elenco'))).corpo;
  assert.deepEqual(el.daAssegnare.map(x => x.nomeDichiarato).filter(n => n !== ''), ['Persona inventata']);
  assert.deepEqual(el.inAttesa.map(x => x.nome), ['Altra inventata']);
  assert.equal(el.persone.length, 17);
  // Assegnato a Enzo (Stato fatture spento): lo Stato fatture si accende.
  const a = await env.accesso.gestisci(richiesta(env.F, 'assegna', { dispositivo: P.impronta, persona: 'enzo-santovito' }));
  assert.equal(a.corpo.acceso, 'stato-fatture');
  assert.ok((await env.identita.persona('enzo-santovito')).moduli.includes('stato-fatture'));
  const s = await env.sf.gestisci(richiesta(P, 'stato'));
  assert.equal(s.corpo.abilitato, true);
  assert.equal(s.corpo.persona, 'Enzo Santovito');
  const reg = (await env.accesso.gestisci(richiesta(env.F, 'registro'))).corpo.registro;
  assert.deepEqual(reg.map(r => r.azione).sort(), ['assegna', 'modulo']);
  // Spento dal gestionale, lo Stato fatture si chiude anche a lui.
  const enzo = await env.identita.persona('enzo-santovito');
  const off = await env.accesso.gestisci(richiesta(env.F, 'persona', { ...enzo, moduli: enzo.moduli.filter(m => m !== 'stato-fatture') }));
  assert.equal(off.corpo.esito, 'ok');
  assert.equal((await env.sf.gestisci(richiesta(P, 'cerca', { cantiere: 'MNG' }))).corpo.esito, 'non_abilitato');
});

test('nonce in tabella: lo stesso nonce su due istanze → la seconda lo rifiuta', async () => {
  const env = ambiente();
  const seconda = creaAccesso({ identita: creaIdentita(env.opzioni), token: TOKEN, ora: () => orologio });
  const d = richiesta(env.F, 'stato');
  assert.equal((await env.accesso.gestisci(d)).corpo.esito, 'ok');
  assert.equal((await seconda.gestisci(d)).corpo.esito, 'nonce_ripetuto');
  assert.equal(env.nonceTab.righe.size, 1);
});

test('segnalazioni firmate: operatore dalla persona; modulo spento 403; senza «apre» 403; revocato 403', async () => {
  const env = ambiente();
  const C = nuovoDispositivo('C');
  await registra(env, C, 'paolo-sanzarello');
  // Il corpo dice un altro nome: vale la persona del dispositivo.
  const d = firmaInvio(C, apertura('Enzo Santovito'));
  const r = await riceviPasso(d, env.archivio, { token: TOKEN, identita: env.identita });
  assert.equal(r.corpo.esito, 'ok', JSON.stringify(r.corpo));
  const seg = await env.archivio.cercaSegnalazione(d.idSegnalazione);
  assert.equal(seg.ApertaDa, 'Paolo Sanzarello');
  // Corpo cambiato dopo la firma: 401.
  const alterato = firmaInvio(C, apertura('Paolo Sanzarello'));
  alterato.testo = 'altro';
  assert.equal((await riceviPasso(alterato, env.archivio, { token: TOKEN, identita: env.identita })).corpo.esito, 'firma_non_valida');
  // Andrea Gondos: apre oggi; tolto «apre» dal gestionale, non apre più.
  const G = nuovoDispositivo('G');
  await registra(env, G, 'emanuele-zaccaro');
  const noApre = await riceviPasso(firmaInvio(G, apertura('Emanuele Zaccaro')), env.archivio, { token: TOKEN, identita: env.identita });
  assert.equal(noApre.corpo.esito, 'operatore_non_ammesso');
  // Segnalazioni spente per Paolo: 403 modulo_spento.
  const paolo = await env.identita.persona('paolo-sanzarello');
  await env.accesso.gestisci(richiesta(env.F, 'persona', { ...paolo, moduli: ['bolle', 'foto'] }));
  const spento = await riceviPasso(firmaInvio(C, apertura('Paolo Sanzarello')), env.archivio, { token: TOKEN, identita: env.identita });
  assert.equal(spento.corpo.esito, 'modulo_spento');
  // Revocato: 403.
  await env.accesso.gestisci(richiesta(env.F, 'revoca', { dispositivo: G.impronta }));
  const rev = await riceviPasso(firmaInvio(G, apertura('Emanuele Zaccaro')), env.archivio, { token: TOKEN, identita: env.identita });
  assert.equal(rev.corpo.esito, 'dispositivo_non_registrato');
});

// Dalla 0.62.0 (decisione di Francesco dell'08/12/2026, «Sì, dal gestionale»).
// Previsione: prima della 0.62.0 `destinatari` non esiste (la lettura va
// all'elenco) e un passaggio a «Mario Inventato» firmato passa (ok).
test('destinatari: persone attive con Segnalazioni più «Riunione»; un passo firmato verso altri → 403 destinatario_non_ammesso; senza firma come prima', async () => {
  const env = ambiente();
  const C = nuovoDispositivo('C');
  await registra(env, C, 'paolo-sanzarello');
  const enzo = await env.identita.persona('enzo-santovito');
  await env.accesso.gestisci(richiesta(env.F, 'persona', { ...enzo, moduli: enzo.moduli.filter(m => m !== 'segnalazioni') }));
  const rosario = await env.identita.persona('rosario-incarbone');
  await env.accesso.gestisci(richiesta(env.F, 'persona', { ...rosario, attiva: false }));
  const l = await leggi(firmaInvio(C, { token: TOKEN, destinatari: true }, 'segnalazioni-elenco'), env.archivio, { token: TOKEN, identita: env.identita });
  assert.equal(l.corpo.modalita, 'destinatari', JSON.stringify(l.corpo));
  const nomi = l.corpo.nomi;
  for (const n of ['Paolo Sanzarello', 'Francesco Lando', 'Roberta (Contabilità)', 'Riunione']) assert.ok(nomi.includes(n), `manca ${n}: ${nomi}`);
  for (const n of ['Enzo Santovito', 'Rosario Incarbone', 'Telefono aziendale']) assert.ok(!nomi.includes(n), `c'è ${n}: ${nomi}`);
  // Dalla 0.63.0 anche i supervisori, a cui si passa «Lavoro finito» (§8).
  assert.deepEqual(Object.keys(l.corpo).sort(), ['esito', 'modalita', 'nomi', 'supervisori'], 'solo i nomi');
  assert.deepEqual(l.corpo.supervisori, ['Francesco Lando', 'Paolo Sanzarello']);
  // Senza identità: nomi null, l'app tiene l'elenco fisso.
  assert.equal((await leggi({ token: TOKEN, destinatari: true }, env.archivio, { token: TOKEN })).corpo.nomi, null);

  const ap = firmaInvio(C, apertura('Paolo Sanzarello', { passaA: 'Riunione' }));
  assert.equal((await riceviPasso(ap, env.archivio, { token: TOKEN, identita: env.identita })).corpo.esito, 'ok');
  const passa = (a, extra = {}) => firmaInvio(C, {
    token: TOKEN, azione: 'passaggio', idClient: `cli-${crypto.randomBytes(4).toString('hex')}`, idSegnalazione: ap.idSegnalazione,
    dataIntervento: '2026-12-07T16:05:00+01:00', operatore: 'Paolo Sanzarello', passaA: a, testo: 'Passo', foto: [], ...extra,
  });
  for (const a of ['Mario Inventato', 'Enzo Santovito', 'Rosario Incarbone', 'Telefono aziendale']) {
    const r = await riceviPasso(passa(a), env.archivio, { token: TOKEN, identita: env.identita });
    assert.equal(r.stato, 403, `${a}: ${JSON.stringify(r)}`);
    assert.equal(r.corpo.esito, 'destinatario_non_ammesso');
  }
  const seg = await env.archivio.cercaSegnalazione(ap.idSegnalazione);
  assert.equal(seg.ToccaA, 'Riunione', 'i rifiuti non hanno cambiato la segnalazione');
  assert.equal((await riceviPasso(passa('Francesco Lando'), env.archivio, { token: TOKEN, identita: env.identita })).corpo.esito, 'ok');
  // Apertura firmata verso uno che non c'è: rifiutata anche lei.
  const apNo = await riceviPasso(firmaInvio(C, apertura('Paolo Sanzarello', { passaA: 'Mario Inventato' })), env.archivio, { token: TOKEN, identita: env.identita });
  assert.equal(apNo.corpo.esito, 'destinatario_non_ammesso');
  // Revisore 0.62.0: un passo già scritto, ripetuto dopo che il destinatario è
  // stato spento, è `gia_presente`, non un rifiuto (idempotenza via idClient).
  const aRoberta = passa('Roberta (Contabilità)');
  assert.equal((await riceviPasso(aRoberta, env.archivio, { token: TOKEN, identita: env.identita })).corpo.esito, 'ok');
  const roberta = (await env.identita.elencoPersone()).find(p => p.nome === 'Roberta' && p.ufficio === 'Contabilità');
  assert.ok(roberta, 'Roberta fra le persone');
  const spenta = await env.accesso.gestisci(richiesta(env.F, 'persona', { ...roberta, attiva: false }));
  assert.equal(spenta.corpo.esito, 'ok', JSON.stringify(spenta.corpo));
  assert.ok(!(await env.identita.destinatariSegnalazioni()).includes('Roberta (Contabilità)'), 'Roberta spenta non è più fra i destinatari');
  const { firmaDispositivo: _vecchia, ...corpoRoberta } = aRoberta;
  void _vecchia;
  const ripetuto = firmaInvio(C, corpoRoberta);
  assert.equal((await riceviPasso(ripetuto, env.archivio, { token: TOKEN, identita: env.identita })).corpo.esito, 'gia_presente');
  // Senza firma (interruttore spento): dalla 0.63.0 chi non è registrato non
  // apre (Responsabile App, 09/12/2026, con la regola del §12).
  const libero = await riceviPasso(apertura('Paolo Sanzarello', { passaA: 'Enzo Santovito', idDispositivo: 'disp-vecchio-0001' }), env.archivio, { token: TOKEN, identita: env.identita });
  assert.equal(libero.stato, 403);
  assert.equal(libero.corpo.esito, 'operatore_non_ammesso');
});

// Dalla 0.63.0 (consegna §8, Francesco 09/12/2026: «dovrebbe essere
// risolvibile, chiudi, solo da me e Paolo»): chiude solo chi supervisiona le
// Segnalazioni (livello ricavato da «coordina», o dato nel gestionale).
// Previsione sulla 0.62.0: Roberta chiude quella che ha in carico (ok), e il
// primo controllo è rosso.
test('chiusura: solo chi supervisiona; chi la tiene e non supervisiona → 403; la scorta chiude; senza firma nessuno', async () => {
  const env = ambiente();
  const C = nuovoDispositivo('C');
  await registra(env, C, 'paolo-sanzarello');
  const R = nuovoDispositivo('R');
  await registra(env, R, 'roberta-contabilita');
  const chiudi = (dev, idSegnalazione, operatore) => {
    const d = {
      token: TOKEN, azione: 'chiusura', idClient: `cli-${crypto.randomBytes(4).toString('hex')}`, idSegnalazione,
      dataIntervento: '2026-12-09T23:50:00+01:00', operatore, passaA: '', testo: 'Fatto', foto: [],
    };
    return dev ? firmaInvio(dev, d) : { ...d, idDispositivo: 'disp-vecchio-0001' };
  };
  const opz = { token: TOKEN, identita: env.identita };
  // 1. Tocca a Roberta (Lavora): non la chiude, anche con la chiamata diretta.
  const a1 = firmaInvio(C, apertura('Paolo Sanzarello', { passaA: 'Roberta (Contabilità)' }));
  assert.equal((await riceviPasso(a1, env.archivio, opz)).corpo.esito, 'ok');
  const no = await riceviPasso(chiudi(R, a1.idSegnalazione, 'Roberta (Contabilità)'), env.archivio, opz);
  assert.equal(no.stato, 403, JSON.stringify(no));
  assert.equal(no.corpo.esito, 'chiusura_non_ammessa');
  assert.equal((await env.archivio.cercaSegnalazione(a1.idSegnalazione)).Stato, 'Aperta');
  // 2. Paolo (Supervisiona) la chiude anche se tocca a Roberta.
  assert.equal((await riceviPasso(chiudi(C, a1.idSegnalazione, 'Paolo Sanzarello'), env.archivio, opz)).corpo.esito, 'ok');
  // 3. Francesco (Supervisiona) chiude anche se non tocca a lui.
  const a2 = firmaInvio(C, apertura('Paolo Sanzarello', { passaA: 'Riunione' }));
  await riceviPasso(a2, env.archivio, opz);
  const T = nuovoDispositivo('T');
  await registra(env, T, 'francesco-lando');
  assert.equal((await riceviPasso(chiudi(T, a2.idSegnalazione, 'x'), env.archivio, opz)).corpo.esito, 'ok');
  // 4. La scorta di chi amministra, assegnata a una persona che non supervisiona: chiude.
  const a4 = firmaInvio(C, apertura('Paolo Sanzarello', { passaA: 'Riunione' }));
  await riceviPasso(a4, env.archivio, opz);
  await registra(env, env.F, 'roberta-contabilita');
  const scorta = await riceviPasso(chiudi(env.F, a4.idSegnalazione, 'x'), env.archivio, opz);
  assert.equal(scorta.corpo.esito, 'ok', JSON.stringify(scorta));
  // 5. Senza firma, a interruttore spento: dalla 0.63.0 (consegna §12) non
  // chiude nessuno, nemmeno col nome di chi supervisiona: il server rifiuta.
  const a5 = firmaInvio(C, apertura('Paolo Sanzarello', { passaA: 'Roberta (Contabilità)' }));
  await riceviPasso(a5, env.archivio, opz);
  assert.equal((await riceviPasso(chiudi(null, a5.idSegnalazione, 'Roberta (Contabilità)'), env.archivio, opz)).corpo.esito, 'chiusura_non_ammessa');
  const nonRegistrato = await riceviPasso(chiudi(null, a5.idSegnalazione, 'Paolo Sanzarello'), env.archivio, opz);
  assert.equal(nonRegistrato.stato, 403, JSON.stringify(nonRegistrato));
  assert.equal(nonRegistrato.corpo.esito, 'chiusura_non_ammessa');
  assert.equal((await env.archivio.cercaSegnalazione(a5.idSegnalazione)).Stato, 'Aperta');
  // 6. Le segnalazioni già chiuse restano chiuse.
  assert.equal((await env.archivio.cercaSegnalazione(a1.idSegnalazione)).Stato, 'Chiusa');
});

// Dalla 0.63.0 (Responsabile App, 09/12/2026, con la regola della consegna
// §12): niente elenco POSSONO_APRIRE. Apre chi ha il ruolo «apre», da un
// dispositivo registrato; chi non è registrato non apre e non cambia la data
// dei to do, nemmeno col nome di chi apriva. Previsione sulla 0.62.0: l'apertura
// senza firma col nome di Paolo è «ok», e il primo controllo è rosso.
test('apertura: senza firma nessuno apre, nemmeno col nome di chi apriva; da registrato apre chi ha il ruolo', async () => {
  const env = ambiente();
  const opz = { token: TOKEN, identita: env.identita };
  for (const nome of ['Paolo Sanzarello', 'Francesco Lando', 'Riunione']) {
    const no = await riceviPasso(apertura(nome, { idDispositivo: 'disp-vecchio-0003' }), env.archivio, opz);
    assert.equal(no.stato, 403, `${nome}: ${JSON.stringify(no)}`);
    assert.equal(no.corpo.esito, 'operatore_non_ammesso');
  }
  assert.equal(regole.POSSONO_APRIRE, undefined);
  const scadenza = await riceviPasso({ token: TOKEN, azione: 'scadenza', idTask: 'SegnalazioneAbCd1234202612091800-01', operatore: 'Paolo Sanzarello', scadenza: '2026-12-20', idDispositivo: 'disp-vecchio-0003' }, env.archivio, opz);
  assert.equal(scadenza.stato, 403, JSON.stringify(scadenza));
  assert.equal(scadenza.corpo.esito, 'operatore_non_ammesso');
  const C = nuovoDispositivo('C');
  await registra(env, C, 'paolo-sanzarello');
  assert.equal((await riceviPasso(firmaInvio(C, apertura('Paolo Sanzarello')), env.archivio, opz)).corpo.esito, 'ok');
  // Registrata ma senza il ruolo «apre»: rifiutata.
  const G = nuovoDispositivo('G');
  await registra(env, G, 'giovanni-lippolis');
  const senzaRuolo = await riceviPasso(firmaInvio(G, apertura('Giovanni Lippolis')), env.archivio, opz);
  assert.equal(senzaRuolo.corpo.esito, 'operatore_non_ammesso', JSON.stringify(senzaRuolo));
});

test('interruttore: spento = come oggi (e si conta chi non è registrato); acceso = senza firma 401; elenco firmato usa la persona', async () => {
  const env = ambiente();
  // Dalla 0.63.0 chi non è registrato non apre, ma l'invio si conta lo stesso.
  const senza = await riceviPasso(apertura('Paolo Sanzarello', { idDispositivo: 'disp-vecchio-0001' }), env.archivio, { token: TOKEN, identita: env.identita });
  assert.equal(senza.corpo.esito, 'operatore_non_ammesso');
  const el = (await env.accesso.gestisci(richiesta(env.F, 'elenco'))).corpo;
  assert.equal(el.soloRegistrati, false);
  assert.deepEqual(el.senzaRegistrazione.map(x => x.nome), ['Paolo Sanzarello']);
  const acceso = await env.accesso.gestisci(richiesta(env.F, 'interruttore', { acceso: true }));
  assert.equal(acceso.corpo.soloRegistrati, true);
  const rifiuto = await riceviPasso(apertura('Paolo Sanzarello'), env.archivio, { token: TOKEN, identita: env.identita });
  assert.equal(rifiuto.stato, 401);
  assert.equal(rifiuto.corpo.esito, 'solo_registrati');
  const elencoSenza = await leggi({ token: TOKEN }, env.archivio, { token: TOKEN, identita: env.identita });
  assert.equal(elencoSenza.corpo.esito, 'solo_registrati');
  const C = nuovoDispositivo('C');
  await registra(env, C, 'paolo-sanzarello');
  const ok = await riceviPasso(firmaInvio(C, apertura('Paolo Sanzarello')), env.archivio, { token: TOKEN, identita: env.identita });
  assert.equal(ok.corpo.esito, 'ok');
  const elenco = await leggi(firmaInvio(C, { token: TOKEN }, 'segnalazioni-elenco'), env.archivio, { token: TOKEN, identita: env.identita });
  assert.equal(elenco.corpo.esito, 'ok');
  // Senza identità (memoria tabelle assente) nessuno è registrato: dalla 0.63.0
  // non apre nessuno.
  assert.equal((await riceviPasso(apertura('Paolo Sanzarello'), env.archivio, { token: TOKEN })).corpo.esito, 'operatore_non_ammesso');
});

test('senza registrazione: gli invii si contano in memoria e si sommano alla riga a ogni scrittura (al massimo una all\'ora); un guasto non perde il conto', async () => {
  const env = ambiente();
  const inizio = orologio;
  const invia = async n => {
    for (let i = 0; i < n; i += 1) {
      // Dalla 0.63.0 l'apertura senza firma è rifiutata, ma si conta lo stesso.
      const r = await riceviPasso(apertura('Paolo Sanzarello', { idDispositivo: 'disp-vecchio-0002' }), env.archivio, { token: TOKEN, identita: env.identita });
      assert.equal(r.corpo.esito, 'operatore_non_ammesso');
    }
  };
  const invii = async () => (await env.accesso.gestisci(richiesta(env.F, 'elenco'))).corpo.senzaRegistrazione.map(x => x.invii);
  try {
    await invia(3); // il primo scrive (1), gli altri due restano in memoria
    assert.deepEqual(await invii(), [1]);
    orologio += 61 * 60 * 1000;
    await invia(1); // passata l'ora: 1 + 2 + 1
    assert.deepEqual(await invii(), [4]);
    orologio += 61 * 60 * 1000;
    env.senzaRegistrazione.stato.guasto = 'scrivi';
    await invia(2); // la scrittura fallisce: i 2 restano da sommare
    env.senzaRegistrazione.stato.guasto = '';
    assert.deepEqual(await invii(), [4]);
    orologio += 61 * 60 * 1000;
    await invia(1); // 4 + 2 + 1
    assert.deepEqual(await invii(), [7]);
  } finally {
    orologio = inizio;
  }
});

test('gestionale: persona nuova, doppia 409; chi amministra non si toglie il ruolo né revoca sé stesso; rinomina; filtro fatture non ancora attivo', async () => {
  const env = ambiente();
  const n = await env.accesso.gestisci(richiesta(env.F, 'persona', { nome: 'Carlo Rossi', ufficio: '', tipo: 'persona', moduli: ['bolle'], ruoli: ['firma'] }));
  assert.equal(n.corpo.esito, 'ok');
  assert.equal(n.corpo.persona.id, 'carlo-rossi');
  const doppia = await env.accesso.gestisci(richiesta(env.F, 'persona', { nome: 'carlo rossi', ufficio: '', tipo: 'persona', moduli: [], ruoli: [] }));
  assert.equal(doppia.corpo.esito, 'persona_doppia');
  const filtro = await env.accesso.gestisci(richiesta(env.F, 'persona', { id: 'carlo-rossi', nome: 'Carlo Rossi', tipo: 'persona', moduli: [], ruoli: [], filtroFatture: 'tecniche' }));
  assert.equal(filtro.corpo.esito, 'filtro_non_attivo');
  // Francesco registra il suo telefono (non di scorta) e prova a togliersi amministra.
  const T = nuovoDispositivo('T');
  await registra(env, T, 'francesco-lando');
  const fra = await env.identita.persona('francesco-lando');
  const via = await env.accesso.gestisci(richiesta(T, 'persona', { ...fra, ruoli: fra.ruoli.filter(r => r !== 'amministra') }));
  assert.equal(via.corpo.esito, 'non_su_se_stesso');
  assert.equal((await env.accesso.gestisci(richiesta(T, 'revoca', { dispositivo: T.impronta }))).corpo.esito, 'non_su_se_stesso');
  assert.equal((await env.accesso.gestisci(richiesta(T, 'revoca', { dispositivo: env.F.impronta }))).corpo.esito, 'amministratore_non_revocabile');
  const rin = await env.accesso.gestisci(richiesta(T, 'rinomina', { dispositivo: T.impronta, nome: 'Telefono di Carlo' }));
  assert.equal(rin.corpo.esito, 'ok');
  const el = (await env.accesso.gestisci(richiesta(T, 'elenco'))).corpo;
  assert.equal(el.filtroFattureAttivo, false);
  const francesco = el.persone.find(p => p.id === 'francesco-lando');
  assert.deepEqual(francesco.dispositivi.map(x => x.nome), ['Telefono di Carlo']);
  const reg = (await env.accesso.gestisci(richiesta(T, 'registro'))).corpo.registro;
  assert.equal(reg[0].azione, 'rinomina');
  assert.equal(reg[0].chi, 'Francesco Lando');
});

test('tabella generica: inserimento doppio → falso (409); elenco segue le pagine del servizio', async () => {
  const chiamate = [];
  const fetchFn = async (url, opzioni) => {
    chiamate.push(`${opzioni.method} ${url}`);
    if (opzioni.method === 'POST' && url.endsWith('/Tables')) return { ok: false, status: 409 };
    if (opzioni.method === 'POST') return { ok: false, status: 409 };
    if (url.includes('NextPartitionKey')) return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ value: [{ PartitionKey: 'p', RowKey: 'b' }] }) };
    return {
      ok: true, status: 200, headers: { get: n => (n === 'x-ms-continuation-NextPartitionKey' ? 'p' : n === 'x-ms-continuation-NextRowKey' ? 'b' : null) },
      json: async () => ({ value: [{ PartitionKey: 'p', RowKey: 'a' }] }),
    };
  };
  const t = creaTabella('DefaultEndpointsProtocol=https;AccountName=prova;AccountKey=AAAA;EndpointSuffix=core.windows.net', { fetchFn, tabella: 'Prova' });
  assert.equal(await t.inserisci('p', 'x', {}), false);
  assert.deepEqual((await t.elenca('p')).map(r => r.rk), ['a', 'b']);
  assert.ok(chiamate.some(c => c.includes('NextRowKey=b')));
});


// --- Livelli per modulo (dalla 0.63.0, consegna §9 B) -----------------------
// Previsione, scritta prima: la conversione dai Moduli e Ruoli veri dà la
// tabella del §3; salvare coi livelli scrive `Livelli` e lascia `Ruoli`
// ricavati; «Cosa cambia» elenca solo chi cambia; per ogni modulo e livello
// una prova di permesso e una di rifiuto. Sulla 0.62.0 non c'è niente di tutto
// questo: il file livelli.js non esiste e i controlli sono rossi.
test('livelli: conversione dei ruoli di oggi secondo la tabella approvata', async () => {
  const { livelliDaRuoli, ruoliDaLivelli, caselleDaRuoli } = await import('../src/livelli.js');
  const caso = (moduli, ruoli) => livelliDaRuoli({ moduli, ruoli });
  assert.deepEqual(caso(['bolle', 'foto'], ['firma']), { bolle: 'lavora', foto: 'lavora' });
  assert.deepEqual(caso(['bolle', 'foto'], []), {}, 'Bolle e Foto senza firma: modulo spento');
  assert.deepEqual(caso(['segnalazioni'], ['riceve']), { segnalazioni: 'vede' });
  assert.deepEqual(caso(['segnalazioni'], ['apre', 'riceve']), { segnalazioni: 'lavora' });
  assert.deepEqual(caso(['segnalazioni'], ['apre']), { segnalazioni: 'lavora' });
  assert.deepEqual(caso(['segnalazioni'], ['riceve', 'coordina']), { segnalazioni: 'supervisiona' });
  assert.deepEqual(caso(['stato-fatture', 'validazione-fatture', 'magazzino'], []), { 'stato-fatture': 'vede', 'validazione-fatture': 'lavora', magazzino: 'vede' });
  // SAL e Validazione fatture restano come sono (consegna 0.66.7, punto 9).
  assert.deepEqual(caso([], ['amministra']), { 'validazione-fatture': 'supervisiona', sal: 'supervisiona' });
  // Dalla 0.66.7 (Francesco, 15/12/2026: «amministra è quel discorso che ti
  // dicevo io e poi ogni modulo è attivabile/disattivabile») amministra non dà
  // più Supervisiona nelle Segnalazioni: lo dà il livello scritto, o «coordina».
  assert.deepEqual(caso(['segnalazioni'], ['amministra', 'apre', 'riceve']), { segnalazioni: 'lavora', 'validazione-fatture': 'supervisiona', sal: 'supervisiona' });
  assert.deepEqual(caso(['segnalazioni'], ['amministra', 'riceve']), { segnalazioni: 'vede', 'validazione-fatture': 'supervisiona', sal: 'supervisiona' });
  assert.deepEqual(caselleDaRuoli(['firma', 'todo', 'amministra']), ['todo', 'amministra']);
  // Chi apre senza ricevere entra fra chi riceve (decisione del 09/12).
  assert.ok(ruoliDaLivelli({ segnalazioni: 'lavora' }).ruoli.includes('riceve'));
  assert.deepEqual(ruoliDaLivelli({ segnalazioni: 'supervisiona', bolle: 'lavora' }, ['todo']).ruoli, ['firma', 'apre', 'riceve', 'coordina', 'todo']);
});

test('livelli: il gestionale salva livelli e caselle; «Cosa cambia» dai dati veri; le app di prima salvano ancora', async () => {
  const env = ambiente();
  const el0 = (await env.accesso.gestisci(richiesta(env.F, 'elenco'))).corpo;
  assert.ok(el0.livelliDelModulo.sal && el0.caselle.includes('amministra'));
  const per = (el, id) => el.persone.find(p => p.id === id);
  // Paolo: guadagna la chiusura di tutte; Rosario: perde la chiusura delle sue;
  // Francesco: niente; il Telefono aziendale (senza Segnalazioni): niente.
  assert.match(per(el0, 'paolo-sanzarello').cosaCambia.join(' | '), /da ora chiude qualunque/);
  assert.match(per(el0, 'rosario-incarbone').cosaCambia.join(' | '), /non chiude più/);
  assert.deepEqual(per(el0, 'francesco-lando').cosaCambia, []);
  assert.deepEqual(per(el0, 'telefono-aziendale').cosaCambia, []);
  assert.equal(per(el0, 'rosario-incarbone').convertita, false);
  // Maurizio Lando: deve poter aprire (Francesco, 09/12/2026) → Segnalazioni Lavora.
  const mau = per(el0, 'maurizio-lando');
  assert.equal(mau.livelli.segnalazioni, 'vede');
  const r = await env.accesso.gestisci(richiesta(env.F, 'persona', {
    id: mau.id, nome: mau.nome, ufficio: mau.ufficio, tipo: mau.tipo, attiva: true,
    livelli: { ...mau.livelli, segnalazioni: 'lavora' }, caselle: mau.caselle,
  }));
  assert.equal(r.corpo.esito, 'ok', JSON.stringify(r.corpo));
  const riga = await env.persone.leggi('persone', mau.id);
  assert.match(riga.Livelli, /segnalazioni:lavora/);
  assert.ok(riga.Ruoli.split(',').includes('apre'), riga.Ruoli);
  const el1 = (await env.accesso.gestisci(richiesta(env.F, 'elenco'))).corpo;
  assert.equal(per(el1, mau.id).convertita, true);
  assert.deepEqual(per(el1, mau.id).cosaCambia, [], 'una persona salvata non ha più «cosa cambia»');
  const reg = (await env.accesso.gestisci(richiesta(env.F, 'registro'))).corpo.registro;
  assert.match(reg[0].dettaglio, /segnalazioni lavora/);
  // Un livello che il modulo non ha: rifiutato.
  const male = await env.accesso.gestisci(richiesta(env.F, 'persona', {
    id: mau.id, nome: mau.nome, ufficio: mau.ufficio, tipo: mau.tipo, attiva: true, livelli: { bolle: 'supervisiona' }, caselle: [],
  }));
  assert.deepEqual([male.stato, male.corpo.esito, male.corpo.campo], [400, 'payload_incompleto', 'livelli']);
  // Un'app di prima (moduli e ruoli): Foto spenta, e la riga si converte.
  const enzo = per(el1, 'enzo-santovito');
  const vecchia = await env.accesso.gestisci(richiesta(env.F, 'persona', {
    id: enzo.id, nome: enzo.nome, ufficio: enzo.ufficio, tipo: enzo.tipo, attiva: true, moduli: enzo.moduli.filter(m => m !== 'foto'), ruoli: enzo.ruoli,
  }));
  assert.equal(vecchia.corpo.esito, 'ok');
  assert.equal((await env.identita.persona(enzo.id)).livelli.foto, undefined);
  // Chi amministra non si toglie la casella «Amministra l'app».
  const T = nuovoDispositivo('T');
  await registra(env, T, 'francesco-lando');
  const fra = await env.identita.persona('francesco-lando');
  const via = await env.accesso.gestisci(richiesta(T, 'persona', {
    id: fra.id, nome: fra.nome, ufficio: fra.ufficio, tipo: fra.tipo, attiva: true, livelli: fra.livelli, caselle: fra.caselle.filter(x => x !== 'amministra'),
  }));
  assert.equal(via.corpo.esito, 'non_su_se_stesso');
});

// «Conferma» del riquadro «Cosa cambia» (consegna §10). Previsione, scritta
// prima: confermare scrive `Livelli` e toglie la persona dal riquadro, ma i
// livelli, le caselle, i moduli e i ruoli che il server legge sono gli stessi
// prima e dopo; chi non amministra riceve 403; un id che non c'è, 404. Sulla
// 0.62.0 l'azione non esiste: 400 `azione`.
test('livelli: «Conferma» segna la persona come vista senza cambiare i permessi', async () => {
  const env = ambiente();
  const el0 = (await env.accesso.gestisci(richiesta(env.F, 'elenco'))).corpo;
  const con = el0.persone.filter(p => p.cosaCambia.length).map(p => p.id);
  assert.ok(con.length >= 2, 'servono almeno due persone nel riquadro');
  const prima = {};
  for (const id of con) prima[id] = await env.identita.persona(id);
  const una = await env.accesso.gestisci(richiesta(env.F, 'conferma', { persone: [con[0]] }));
  assert.deepEqual([una.stato, una.corpo.confermate], [200, [con[0]]]);
  const tutte = await env.accesso.gestisci(richiesta(env.F, 'conferma', { persone: con }));
  assert.deepEqual(tutte.corpo.confermate, con.slice(1), 'chi è già confermato non si riscrive');
  for (const id of con) {
    const dopo = await env.identita.persona(id);
    assert.deepEqual([dopo.livelli, dopo.caselle, dopo.moduli, dopo.ruoli], [prima[id].livelli, prima[id].caselle, prima[id].moduli, prima[id].ruoli], id);
    assert.equal(dopo.convertita, true);
    assert.ok((await env.persone.leggi('persone', id)).Livelli);
  }
  const el1 = (await env.accesso.gestisci(richiesta(env.F, 'elenco'))).corpo;
  assert.deepEqual(el1.persone.filter(p => p.cosaCambia.length), []);
  const reg = (await env.accesso.gestisci(richiesta(env.F, 'registro'))).corpo.registro;
  assert.equal(reg.filter(r => r.dettaglio === 'livelli nuovi').length, con.length);
  assert.equal((await env.accesso.gestisci(richiesta(env.F, 'conferma', { persone: ['nessuno-qui'] }))).stato, 404);
  assert.equal((await env.accesso.gestisci(richiesta(env.F, 'conferma', { persone: [] }))).stato, 400);
  // Chi non amministra: rifiutato.
  const R = nuovoDispositivo('R');
  await registra(env, R, 'rosario-incarbone');
  const no = await env.accesso.gestisci(richiesta(R, 'conferma', { persone: con }));
  assert.deepEqual([no.stato, no.corpo.esito], [403, 'non_amministratore']);
});
test('livelli: per ogni modulo e livello, permesso e rifiuto nel contesto del server; Segnalazioni fino al passo', async () => {
  const env = ambiente();
  const D = nuovoDispositivo('D');
  await registra(env, D, 'alessio-ferrara');
  const p0 = await env.identita.persona('alessio-ferrara');
  const metti = async (livelli, caselle = []) => {
    const r = await env.accesso.gestisci(richiesta(env.F, 'persona', { id: p0.id, nome: p0.nome, ufficio: p0.ufficio, tipo: p0.tipo, attiva: true, livelli, caselle }));
    assert.equal(r.corpo.esito, 'ok', JSON.stringify(r.corpo));
    return (await env.accesso.gestisci(richiesta(D, 'stato'))).corpo;
  };
  const { LIVELLI_DEL_MODULO } = await import('../src/livelli.js');
  for (const [modulo, livelli] of Object.entries(LIVELLI_DEL_MODULO)) {
    for (const livello of livelli) {
      const s = await metti({ [modulo]: livello });
      assert.ok(s.moduli.includes(modulo), `${modulo} ${livello}: acceso`);
      assert.equal(s.livelli[modulo], livello);
      assert.equal(s.supervisiona.includes(modulo), livello === 'supervisiona', `${modulo} ${livello}: supervisiona`);
    }
    const s = await metti({});
    assert.ok(!s.moduli.includes(modulo), `${modulo} spento: rifiutato`);
  }
  // Segnalazioni: Vede non apre, Lavora apre; Lavora non chiude, Supervisiona chiude.
  const opz = { token: TOKEN, identita: env.identita };
  await metti({ segnalazioni: 'vede' });
  assert.equal((await riceviPasso(firmaInvio(D, apertura('Alessio Ferrara')), env.archivio, opz)).corpo.esito, 'operatore_non_ammesso');
  await metti({ segnalazioni: 'lavora' });
  const ap = firmaInvio(D, apertura('Alessio Ferrara'));
  assert.equal((await riceviPasso(ap, env.archivio, opz)).corpo.esito, 'ok');
  const chiudi = () => firmaInvio(D, {
    token: TOKEN, azione: 'chiusura', idClient: `cli-${crypto.randomBytes(4).toString('hex')}`, idSegnalazione: ap.idSegnalazione,
    dataIntervento: '2026-12-09T23:55:00+01:00', operatore: 'Alessio Ferrara', passaA: '', testo: 'Fatto', foto: [],
  });
  assert.equal((await riceviPasso(chiudi(), env.archivio, opz)).corpo.esito, 'chiusura_non_ammessa');
  await metti({ segnalazioni: 'supervisiona' });
  assert.equal((await riceviPasso(chiudi(), env.archivio, opz)).corpo.esito, 'ok');
  // Spento: il passo è rifiutato.
  await metti({});
  assert.equal((await riceviPasso(firmaInvio(D, apertura('Alessio Ferrara')), env.archivio, opz)).corpo.esito, 'modulo_spento');
});
// Dalla 0.63.0 (consegna §12, Responsabile App 09/12/2026): niente nomi nel
// codice. Fino alla 0.66.6, se nessuno supervisionava le Segnalazioni, il
// ripiego era il ruolo amministra. Dalla 0.66.7 (Francesco, 15/12/2026:
// «amministra» apre solo persone e dispositivi, ogni modulo si accende e si
// spegne da sé) il ripiego non c'è più: chiude e riapre chi supervisiona.
test('nessun supervisore: nessun ripiego su chi amministra, né nell\'elenco né nella chiusura (0.66.7)', async () => {
  const env = ambiente();
  // Coi livelli ricavati dai ruoli chi amministra supervisiona già
  // (src/livelli.js): il caso nasce coi livelli salvati nel gestionale, dove a
  // nessuno resta Supervisiona sulle Segnalazioni.
  const tutte = await env.identita.elencoPersone();
  for (const p of tutte.filter(x => x.livelli.segnalazioni === 'supervisiona')) {
    await env.identita.salvaPersona({ ...p, scriviLivelli: true, livelli: { ...p.livelli, segnalazioni: 'lavora' } });
  }
  assert.deepEqual(await env.identita.supervisoriSegnalazioni({ conRipiego: false }), []);
  assert.deepEqual(await env.identita.supervisoriSegnalazioni(), [], 'niente ripiego su chi amministra');
  const T = nuovoDispositivo('T');
  await registra(env, T, 'francesco-lando');
  const R = nuovoDispositivo('R');
  await registra(env, R, 'roberta-contabilita');
  const opz = { token: TOKEN, identita: env.identita };
  const chiudi = (dev, idSegnalazione) => firmaInvio(dev, {
    token: TOKEN, azione: 'chiusura', idClient: `cli-${crypto.randomBytes(4).toString('hex')}`, idSegnalazione,
    dataIntervento: '2026-12-09T23:50:00+01:00', operatore: 'x', passaA: '', testo: 'Fatto', foto: [],
  });
  const a1 = firmaInvio(T, apertura('Francesco Lando', { passaA: 'Roberta (Contabilità)' }));
  assert.equal((await riceviPasso(a1, env.archivio, opz)).corpo.esito, 'ok');
  assert.equal((await riceviPasso(chiudi(R, a1.idSegnalazione), env.archivio, opz)).corpo.esito, 'chiusura_non_ammessa');
  // Chi amministra senza Supervisiona non chiude una segnalazione che tocca a un altro.
  assert.equal((await riceviPasso(chiudi(T, a1.idSegnalazione), env.archivio, opz)).corpo.esito, 'chiusura_non_ammessa');
  assert.equal((await env.archivio.cercaSegnalazione(a1.idSegnalazione)).Stato, 'Aperta');
  // Paolo torna a supervisionare: il ripiego non vale più.
  const paolo = (await env.identita.elencoPersone()).find(p => p.id === 'paolo-sanzarello');
  await env.identita.salvaPersona({ ...paolo, scriviLivelli: true, livelli: { ...paolo.livelli, segnalazioni: 'supervisiona' } });
  assert.deepEqual(await env.identita.supervisoriSegnalazioni(), ['Paolo Sanzarello']);
  const a2 = firmaInvio(T, apertura('Francesco Lando', { passaA: 'Roberta (Contabilità)' }));
  await riceviPasso(a2, env.archivio, opz);
  assert.equal((await riceviPasso(chiudi(T, a2.idSegnalazione), env.archivio, opz)).corpo.esito, 'chiusura_non_ammessa');
  assert.equal(regole.COORDINANO, undefined);
});

test('pulizia della semina (0.64.0): il server non ha più nomi da seminare; una tabella vuota resta vuota', async () => {
  const { PERSONE_INIZIALI } = await import('../src/identita.js');
  assert.deepEqual(PERSONE_INIZIALI, []);
  const codice = await readFile(new URL('../src/identita.js', import.meta.url), 'utf8');
  for (const nome of ['NOMI_DI_OGGI', 'COORDINANO_ALLA_SEMINA', 'APRONO_ALLA_SEMINA', "'Francesco Lando'", "'Paolo Sanzarello'"]) {
    assert.ok(!codice.includes(nome), nome);
  }
  const identita = creaIdentita({
    dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
  });
  assert.deepEqual(await identita.elencoPersone(), []);
});
