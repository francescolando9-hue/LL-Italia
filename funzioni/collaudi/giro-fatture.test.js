// Il giro di codifica e autorizzazione delle fatture (dalla 0.71.0; decisioni di Francesco del
// 17/12/2026 22:1x). Dispositivi finti con chiavi P-256 generate qui; persone, dispositivi e
// nonce in memoria; archivio finto con DATI INVENTATI (collaudi/archivio-giro-fatture-finto.js).
//
// PREVISIONE, scritta prima di girarlo, ricavata a mano dal giro inventato (60 fatture; righe
// 1 + i%7 = 234; famiglie per i%7: A, B, C, B, D, A, nessuna):
//   - blocchi: AAutomatica 9, APreautorizzata 8, ProposteUnivoche 13, PreautorizzateBCD 14,
//     Eccezioni 4, SenzaProposta 4, SenzaFamiglia 8.
// Riscritta il 22/12/2026 per la 0.73.0 (Francesco: due conferme separate, già codificate solo da
// autorizzare, solo codifica completa), prima di girarla:
//   - uno stato per fattura: 38 da codificare (8 + 13 + 4 + 8, una Eccezione, le 4 automatiche non
//     registrate), 17 da autorizzare (14 preautorizzate, 3 Eccezioni già codificate), 5 autorizzate
//     (le automatiche registrate); da fare 55; chi codifica soltanto conta 38;
//   - le prime sei in ordine d'arrivo sono i0, i1, i2, i3, i5, i4;
//   - chi ha solo «Da pagare», chi non ha i moduli, l'amministratore senza moduli: il giro è
//     403 `modulo_spento`; un dispositivo non registrato 403;
//   - i2 (3 righe, proposte complete) autorizzata senza codifica: 409 `codifica_incompleta`; codifica e
//     autorizzazione insieme: 400 `due_conferme`; la codifica da sola: 3 eventi Confermata, in attesa del
//     giro; autorizzata prima del giro: 409 `codifica_non_registrata`, dopo: 1 evento; la stessa azione
//     di nuovo: 0, `gia`; una riga su tre: 409 `codifica_incompleta`; recepita: 409 `codifica_bloccata`;
//   - i4 (registrata in Matrix) ricodificata: 409 `codifica_bloccata`; autorizzata: 1 evento;
//     i9 (codifica non arrivata) autorizzata: 409 `codifica_non_visibile`; i51 (dal consuntivo, senza
//     lavorazione) autorizzata: 1 evento;
//   - chi codifica (Lavora) su i6 «a tutta la fattura»: 1 evento, NumeroLinea 0, Origine Scritta,
//     Importo = imponibile; autorizzare: 403 `non_autorizza`;
//   - blocco senza `cosa`: 400; `codifica` su tutte le 60, dopo i2 codificata e i4 non autorizzata: 24
//     fatte (20 in attesa del giro, 4 automatiche fra le autorizzate), 36 saltate (23 già codificate, 13
//     fuori dai blocchi ammessi), solo eventi Codifica; poi `autorizza` su tutte: 15 fatte, 45 saltate
//     (21 non registrate, 1 non visibile, 13 da codificare, 10 già decise), solo eventi Autorizzazione;
//     registrato il giro, `autorizza` di nuovo: le 21; restano da fare 14;
//   - «Da pagare» prima della registrazione: 9 (le automatiche), 15 in registrazione; dopo il primo giro
//     24, dopo il secondo 45;
//     un evento rifiutato dal giro toglie la codifica a i6 e la mostra «rifiutata» col motivo;
//   - ChiudiGiro: una richiesta, una notifica a chi ha «Da pagare»; di nuovo: 409
//     `richiesta_in_corso`; da chi codifica: 403; chiuso il giro, decidi: 409 `giro_chiuso`;
//   - copia: chi ha solo «Da pagare» legge una fattura da pagare e non un'altra (404); senza
//     collegamento: 404 `copia_assente`; una «Da pagare» mai passata da una coda si legge lo stesso;
//   - guasti: tabella che non c'è → conta ok senza tabelle, giro 502 `tabella_non_trovata`;
//     permesso negato → `lettura_negata` / `scrittura_negata`;
//   - le colonne dell'archivio sono quelle del file SQL; l'archivio vero fa UNA interrogazione
//     per azione e divide le righe per `Insieme`; 150 eventi vanno in 2 scritture.
// Dalla 0.71.0 (schema `fatture` delle Fatture, 18/12/2026), PREVISIONE scritta prima:
//   - l'archivio legge solo viste e GiriCodifica concesse a fatture_app nel file delle Fatture
//     (7 oggetti, tutti nei GRANT SELECT), scrive solo con le 2 procedure (nei GRANT EXECUTE),
//     nessun INSERT, UPDATE o DELETE nei suoi testi; le colonne lette stanno nelle viste; i
//     parametri scritti sono esattamente quelli delle procedure (17 e 5);
//   - le commesse vengono da fatture.VistaCommesse con SceltaInCodifica = 1, in un punto solo
//     (VISTA_COMMESSE); nel finto 8 cantieri + UFF + 3 inventate = 12, SNZ (altro nome) no;
//   - SNZ scritta a mano: 400 `commessa_non_trovata`; MNG (un cantiere): 200;
//   - un rifiuto della procedura all'atto di scrivere: 52003 → 409 `giro_chiuso`, 52006 → 400
//     `commessa_non_trovata`, 52099 → 502 `scrittura_rifiutata`;
//   - 150 eventi: 2 interrogazioni con 100 e 50 EXEC, scritte = quanto dicono i due esiti;
//   - la copia del file SQL nel repository è uguale all'originale delle Fatture (se L: c'è).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi } from '../src/identita.js';
import { creaAccesso } from '../src/accesso.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { creaLettoreCopie } from '../src/copia-fattura.js';
import {
  creaGiroFatture, idDerivato, ID_UUID, BLOCCHI_IN_BLOCCO, NOTIFICA_CHIUSURA, AZIONI_GIRO_FATTURE,
} from '../src/giro-fatture.js';
import * as archivioVero from '../src/archivio-giro-fatture.js';
import {
  creaArchivioGiroFatture, COLONNE, SCRITTE, EVENTI_PER_SCRITTURA, VISTE, VISTA_COMMESSE, PROCEDURE,
} from '../src/archivio-giro-fatture.js';
import {
  creaArchivioGiroFattureFinto, giroInventato, colonneDelFileSql, colonneDellaVista, parametriDellaProcedura, concessiA, SCELTE_FINTE, FILE_SQL,
} from './archivio-giro-fatture-finto.js';
import fs from 'node:fs';
import { CANTIERI } from '../../core/cantieri.js';

const TOKEN = 'LLI-SEGN-collaudo-0690';
const orologio = Date.UTC(2026, 11, 17, 15, 0, 0);
const SITO = 'https://esempio.sharepoint.invalid/sites/prova';

function nuovoDispositivo(id) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { id, privateKey, spki, impronta: improntaDi(spki) };
}
function richiesta(dev, azione, parametri = {}) {
  const d = { token: TOKEN, azione, impronta: dev.impronta, istante: orologio, nonce: crypto.randomBytes(16).toString('base64url'), parametri };
  d.firma = crypto.sign('sha256', Buffer.from(testoDaFirmare(d), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  if (azione === 'chiedi') d.chiavePubblica = dev.spki;
  return d;
}
const uuid = () => crypto.randomUUID();

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] },
  { nome: 'Persona Autorizza', ufficio: '', tipo: 'persona', moduli: ['giro-fatture'], ruoli: [], scriviLivelli: true, livelli: { 'giro-fatture': 'supervisiona' }, caselle: [] },
  { nome: 'Persona Codifica', ufficio: '', tipo: 'persona', moduli: ['giro-fatture'], ruoli: [] },
  { nome: 'Persona Contabilita', ufficio: '', tipo: 'persona', moduli: ['da-pagare'], ruoli: [] },
  { nome: 'Persona Altra', ufficio: '', tipo: 'persona', moduli: ['bolle'], ruoli: [] },
];

async function ambiente({ archivio = creaArchivioGiroFattureFinto({ ora: () => orologio }) } = {}) {
  const dispositivi = creaTelefoniInMemoria();
  const F = nuovoDispositivo('F');
  await dispositivi.scrivi('in-attesa', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
  const identita = creaIdentita({
    dispositivi, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [F.impronta], ora: () => orologio, personeIniziali: PERSONE,
  });
  const accesso = creaAccesso({ identita, token: TOKEN, ora: () => orologio });
  const avvisi = [];
  const notifiche = { avvisa: async (nome, m) => { avvisi.push({ nome, m }); return { mandate: 1 }; } };
  const copie = creaLettoreCopie({ sito: SITO, chiama: async () => ({ byte: new Uint8Array(Buffer.from('%PDF-1.4\n%%EOF')) }) });
  const registro = [];
  const giro = creaGiroFatture({ identita, archivio, copie, notifiche, token: TOKEN, ora: () => orologio });
  const manda = (dev, azione, parametri) => giro.gestisci(richiesta(dev, azione, parametri), { registra: (p, e) => registro.push(`${p}: ${e && e.message}`) });
  // Come fa l'app: con un'autorizzazione e col blocco viaggia la codifica vista a video, letta adesso dal giro. Chi
  // prova una codifica vista prima, o mancante, la passa da sé (`vista`, `fatture`) o usa `manda`.
  const chiedi = async (dev, azione, parametri = {}) => {
    const blocco = azione === 'blocco' && Array.isArray(parametri.chiavi);
    const aut = azione === 'decidi' && parametri.decisione === 'Autorizzata' && parametri.vista === undefined;
    if (!blocco && !aut) return manda(dev, azione, parametri);
    const fatture = (await manda(dev, 'giro')).corpo.fatture || [];
    const codificaDi = k => (fatture.find(f => f.chiave === k) || { codifica: [] }).codifica;
    if (aut) return manda(dev, azione, { ...parametri, vista: codificaDi(parametri.chiave) });
    const { chiavi, ...altri } = parametri;
    return manda(dev, azione, { ...altri, fatture: chiavi.map(k => ({ chiave: k, codifica: codificaDi(k) })) });
  };
  const registra = async (dev, persona) => {
    const c = await accesso.gestisci(richiesta(dev, 'chiedi', { nome: `PC ${dev.id}`, tipo: 'pc', idDispositivo: `disp-${dev.id}-0001` }));
    assert.equal(c.corpo.esito, 'in_attesa', JSON.stringify(c.corpo));
    const a = await accesso.gestisci(richiesta(F, 'abilita', { dispositivo: dev.impronta, codice: c.corpo.codice, persona }));
    assert.equal(a.corpo.esito, 'ok', JSON.stringify(a.corpo));
  };
  const AM = nuovoDispositivo('AM'); await registra(AM, 'amministratore-di-prova');
  const FR = nuovoDispositivo('FR'); await registra(FR, 'persona-autorizza');
  const CO = nuovoDispositivo('CO'); await registra(CO, 'persona-codifica');
  const RB = nuovoDispositivo('RB'); await registra(RB, 'persona-contabilita');
  const AL = nuovoDispositivo('AL'); await registra(AL, 'persona-altra');
  const NR = nuovoDispositivo('NR');
  return { chiedi, manda, archivio, avvisi, registro, AM, FR, CO, RB, AL, NR };
}

const DATI = giroInventato();
// L'originale dello schema delle Fatture, sul server (solo dalla sede).
const ORIGINALE_SQL = 'L:/123/Claude/Progetti/Fatture/04Script/Database/FattureDatabase.sql';
const chiaveDi = i => DATI.coda[i].Chiave;
const righeDi = i => DATI.righe.filter(r => r.Chiave === chiaveDi(i));
const propostaDi = r => ({ numeroLinea: r.NumeroLinea, commessa: r.Commessa, fase: r.Fase, attivita: r.Attivita, lavorazione: r.Lavorazione });

test('i dati inventati sono quelli della previsione', () => {
  assert.equal(DATI.coda.length, 60);
  assert.equal(DATI.righe.length, 234);
  const conta = b => DATI.coda.filter(c => c.Blocco === b).length;
  assert.deepEqual(
    ['AAutomatica', 'APreautorizzata', 'ProposteUnivoche', 'PreautorizzateBCD', 'Eccezioni', 'SenzaProposta', 'SenzaFamiglia'].map(conta),
    [9, 8, 13, 14, 4, 4, 8],
  );
  assert.equal(DATI.coda.filter(c => BLOCCHI_IN_BLOCCO.includes(c.Blocco)).length, 30);
});

test('il giro: chi lo vede, ordine di arrivo e numeri', async () => {
  const a = await ambiente();
  const r = await a.chiedi(a.FR, 'giro');
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.equal(r.corpo.fatture.length, 60);
  assert.deepEqual(r.corpo.fatture.slice(0, 6).map(f => f.chiave), [0, 1, 2, 3, 5, 4].map(chiaveDi));
  const n = r.corpo.numeri;
  assert.deepEqual([n.daFare, n.daCodificare, n.inAttesa, n.daAutorizzare, n.autorizzate, n.nonAutorizzate, n.rinviate], [55, 38, 0, 17, 5, 0, 0]);
  assert.equal(n.daCodificare + n.inAttesa + n.daAutorizzare + n.autorizzate + n.nonAutorizzate + n.rinviate, n.fatture);
  assert.deepEqual(['daCodificare', 'inAttesa', 'daAutorizzare', 'autorizzate', 'daFare'].map(k => r.corpo.perSocieta.reduce((t, s) => t + s[k], 0)), [38, 0, 17, 5, 55]);
  assert.equal((await a.chiedi(a.FR, 'conta')).corpo.giro.daFare, 55);
  assert.equal((await a.chiedi(a.CO, 'conta')).corpo.giro.daFare, 38);
  // La codifica in breve, senza aprire la fattura; bloccate le registrate e le già codificate.
  const di = i => r.corpo.fatture.find(f => f.chiave === chiaveDi(i));
  assert.deepEqual([di(4).bloccata, di(4).codificaVisibile, di(4).stato], [true, true, 'da-autorizzare']);
  assert.deepEqual([di(9).bloccata, di(9).codificaVisibile, di(9).stato], [true, false, 'da-autorizzare']);
  assert.deepEqual([di(51).bloccata, di(51).codificaVisibile, di(51).registrataMatrix, di(51).dubbio], [true, true, false, 'codifica dal consuntivo storico senza lavorazione']);
  assert.deepEqual([di(37).bloccata, di(37).stato, di(37).propostaCompleta], [false, 'da-codificare', false]);
  assert.deepEqual([di(14).decisione, di(14).stato, di(0).stato], ['AutorizzataAutomatica', 'da-codificare', 'autorizzata']);
  assert.deepEqual([di(2).propostaCompleta, di(2).codifica.reduce((t, x) => t + x.righe, 0)], [true, 3]);
  assert.equal(r.corpo.autorizza, true);
  assert.equal(r.corpo.giro.aperto, true);
  assert.equal(r.corpo.perSocieta.length, 3);
  // Chi codifica vede il giro ma non autorizza.
  const c = await a.chiedi(a.CO, 'giro');
  assert.equal(c.stato, 200);
  assert.equal(c.corpo.autorizza, false);
  for (const dev of [a.RB, a.AL, a.AM]) {
    const x = await a.chiedi(dev, 'giro');
    assert.equal(x.stato, 403, dev.id);
    assert.equal(x.corpo.esito, 'modulo_spento', dev.id);
  }
  const nr = await a.chiedi(a.NR, 'giro');
  assert.equal(nr.stato >= 400 && nr.stato < 500, true);
  assert.equal(AZIONI_GIRO_FATTURE.length, 9);
});

test('scelte e scheda', async () => {
  const a = await ambiente();
  const s = await a.chiedi(a.FR, 'scelte');
  // Cinque fasi di cantiere più gen e tec, le fasi di UFF (dal 18/12/2026), e le tre fasi di
  // cantiere senza attività: Acquisto terreno, Extra, Marketing (dal 18/12/2026 13:11), e cespiti,
  // fase di ambito generale come gen e tec (dal 18/12/2026 15:18).
  assert.equal(s.corpo.fasi.length, 11);
  // Le fasi di ambito generale, le sole di UFF, arrivano con le scelte (lette dal master).
  assert.deepEqual(s.corpo.fasiGenerali, ['gen', 'tec', 'cespiti']);
  assert.equal(s.corpo.lavorazioni.length, 21);
  // Dal 18/12/2026 (Responsabile App): l'elenco delle commesse col quale si controlla un codice scritto a mano.
  assert.ok(Array.isArray(s.corpo.commesse) && s.corpo.commesse.includes('CED') && !s.corpo.commesse.includes('ZZZ9'), JSON.stringify(s.corpo.commesse));
  // Dalla 0.71.0: quelle della vista che si scelgono (SNZ è un altro nome di SNZ2.1: non si sceglie).
  assert.equal(s.corpo.commesse.length, CANTIERI.length + 4, JSON.stringify(s.corpo.commesse));
  assert.ok(!s.corpo.commesse.includes('SNZ') && s.corpo.commesse.includes('SNZ2.1') && s.corpo.commesse.includes('UFF'), JSON.stringify(s.corpo.commesse));
  const sc = await a.chiedi(a.FR, 'scheda', { chiave: chiaveDi(2) });
  assert.equal(sc.stato, 200, JSON.stringify(sc.corpo));
  assert.equal(sc.corpo.righe.length, 3);
  assert.ok(sc.corpo.righe.every(r => r.proposta.lavorazione && r.codifica === null));
  const no = await a.chiedi(a.FR, 'scheda', { chiave: 'IT00000000099|TD01|2026|1/2026' });
  assert.equal(no.corpo.esito, 'fattura_non_trovata');
});

test('codifica e autorizzazione di una fattura', async () => {
  const a = await ambiente();
  const k2 = chiaveDi(2);
  const senza = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k2, decisione: 'Autorizzata' });
  assert.equal(senza.stato, 409);
  assert.equal(senza.corpo.esito, 'codifica_incompleta');
  const insieme = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k2, codifica: righeDi(2).map(propostaDi), decisione: 'Autorizzata' });
  assert.deepEqual([insieme.stato, insieme.corpo.esito], [400, 'due_conferme']);
  const parte = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k2, codifica: righeDi(2).slice(0, 1).map(propostaDi) });
  assert.deepEqual([parte.stato, parte.corpo.esito], [409, 'codifica_incompleta']);
  assert.equal(a.archivio.stato.decisioni.length, 0);
  const par = { idEvento: uuid(), chiave: k2, codifica: righeDi(2).map(propostaDi) };
  const cod2 = await a.chiedi(a.FR, 'decidi', par);
  assert.equal(cod2.stato, 200, JSON.stringify(cod2.corpo));
  assert.equal(cod2.corpo.scritte, 3);
  assert.deepEqual([cod2.corpo.fattura.stato, cod2.corpo.fattura.decisione, cod2.corpo.fattura.bloccata, cod2.corpo.fattura.daFare], ['in-attesa', null, false, false]);
  const di = await a.chiedi(a.FR, 'decidi', par);
  assert.equal(di.corpo.scritte, 0);
  assert.equal(di.corpo.gia, true);
  // Codifica data e non registrata: non si autorizza, né da sola né in blocco; dopo il giro sì.
  const presto = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k2, decisione: 'Autorizzata' });
  assert.deepEqual([presto.stato, presto.corpo.esito], [409, 'codifica_non_registrata']);
  const inBlocco = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', chiavi: [k2] });
  assert.deepEqual([inBlocco.corpo.fatte, inBlocco.corpo.saltate, inBlocco.corpo.scritte], [[], [{ chiave: k2, motivo: 'codifica_non_registrata' }], 0]);
  // Registrate due righe su tre: aspetta ancora.
  const righe2 = a.archivio.stato.decisioni.filter(d => d.Chiave === k2);
  for (const d of righe2.slice(0, 2)) d.Recepimento = 'Registrata';
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k2, decisione: 'Autorizzata' })).corpo.esito, 'codifica_non_registrata');
  assert.equal(a.archivio.stato.decisioni.length, 3);
  a.archivio.registra();
  assert.deepEqual((({ stato, bloccata, daFare }) => [stato, bloccata, daFare])((await a.chiedi(a.FR, 'scheda', { chiave: k2 })).corpo.fattura), ['da-autorizzare', true, true]);
  const ok = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k2, decisione: 'Autorizzata' });
  assert.equal(ok.stato, 200, JSON.stringify(ok.corpo));
  assert.equal(ok.corpo.scritte, 1);
  const ev = a.archivio.stato.decisioni.filter(d => d.Chiave === k2);
  assert.deepEqual(ev.map(d => d.Tipo).sort(), ['Autorizzazione', 'Codifica', 'Codifica', 'Codifica']);
  assert.ok(ev.filter(d => d.Tipo === 'Codifica').every(d => d.Origine === 'Confermata'));
  assert.deepEqual([ok.corpo.fattura.decisione, ok.corpo.fattura.stato, ok.corpo.fattura.registrazione], ['Autorizzata', 'autorizzata', 'in-registrazione']);
  assert.equal(a.archivio.stato.decisioni.length, 4);

  // Chi codifica: tutta la fattura, senza proposta.
  const k6 = chiaveDi(6);
  const r1 = righeDi(6)[0];
  const lav = SCELTE_FINTE.lavorazioni[0];
  const cod = await a.chiedi(a.CO, 'decidi', { idEvento: uuid(), chiave: k6, codifica: [{ numeroLinea: 0, commessa: 'CED', fase: lav.fase, attivita: lav.attivita, lavorazione: lav.codice }] });
  assert.equal(cod.stato, 200, JSON.stringify(cod.corpo));
  assert.equal(cod.corpo.scritte, 1);
  const e6 = a.archivio.stato.decisioni.find(d => d.Chiave === k6);
  assert.equal(e6.NumeroLinea, 0);
  assert.equal(e6.Origine, 'Scritta');
  assert.equal(e6.Importo, DATI.coda[6].Imponibile);
  assert.equal(cod.corpo.fattura.codificata, true);
  assert.deepEqual([cod.corpo.fattura.stato, cod.corpo.fattura.daFare], ['in-attesa', false]);
  assert.ok(r1);
  const vieta = await a.chiedi(a.CO, 'decidi', { idEvento: uuid(), chiave: k6, decisione: 'Autorizzata' });
  assert.equal(vieta.stato, 403);
  assert.equal(vieta.corpo.esito, 'non_autorizza');
});

// Francesco, 22/12/2026: «noi lo possiamo solo autorizzare con la codifica che c'è già».
test('già codificata: si autorizza e basta, e solo se la codifica si vede', async () => {
  const a = await ambiente();
  const cod = { numeroLinea: 0, commessa: 'MNG', ...(({ fase, attivita, codice }) => ({ fase, attivita, lavorazione: codice }))(SCELTE_FINTE.lavorazioni[0]) };
  for (const i of [4, 9, 23, 51]) {
    const r = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(i), codifica: [cod] });
    assert.deepEqual([r.stato, r.corpo.esito], [409, 'codifica_bloccata'], String(i));
  }
  const nonVista = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(9), decisione: 'Autorizzata' });
  assert.deepEqual([nonVista.stato, nonVista.corpo.esito], [409, 'codifica_non_visibile']);
  assert.equal(a.archivio.stato.decisioni.length, 0);
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(9), decisione: 'NonAutorizzata', motivo: 'Doppia' })).corpo.fattura.stato, 'non-autorizzata');
  for (const i of [4, 23, 51]) {
    const r = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(i), decisione: 'Autorizzata' });
    assert.deepEqual([r.stato, r.corpo.scritte, r.corpo.fattura.stato], [200, 1, 'autorizzata'], String(i));
  }
  assert.ok(a.archivio.stato.decisioni.every(d => d.Tipo === 'Autorizzazione'));
  // Una codifica data nell'app si corregge finché il giro non l'ha presa; poi no.
  const k6 = chiaveDi(6);
  for (const commessa of ['MNG', 'CED']) assert.equal((await a.chiedi(a.CO, 'decidi', { idEvento: uuid(), chiave: k6, codifica: [{ ...cod, commessa }] })).stato, 200);
  a.archivio.registra();
  assert.equal((await a.chiedi(a.CO, 'decidi', { idEvento: uuid(), chiave: k6, codifica: [cod] })).corpo.esito, 'codifica_bloccata');
  // In attesa del giro si può ancora non autorizzare o rinviare.
  const k13 = chiaveDi(13);
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k13, codifica: [cod] })).corpo.fattura.stato, 'in-attesa');
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k13, decisione: 'Rinviata', nota: 'Dopo' })).corpo.fattura.stato, 'rinviata');
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k13, decisione: 'NonAutorizzata', motivo: 'Doppia' })).corpo.fattura.stato, 'non-autorizzata');
  // Non autorizzata ma senza codifica: resta da codificare.
  const no = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), decisione: 'NonAutorizzata', motivo: 'Prezzo' });
  assert.deepEqual([no.corpo.fattura.stato, no.corpo.fattura.decisione, no.corpo.fattura.daFare], ['da-codificare', 'NonAutorizzata', true]);
});

// Le Fatture, 22/12/2026: le righe a importo zero restano senza FonteProposta; una fattura è già codificata
// se ALMENO UNA riga porta Registro o StoriaConsuntivo, e per vederla contano solo quelle righe.
// PREVISIONE sul codice di prima (d392649, che chiedeva la fonte su tutte le righe): rosso.
test('una riga a importo zero senza fonte non toglie la codifica che c\'è già', async () => {
  for (const i of [17, 23]) assert.deepEqual(righeDi(i).filter(r => !r.FonteProposta).map(r => [r.Importo, r.Commessa]), [[0, null]], String(i));
  const a = await ambiente();
  const g = await a.chiedi(a.FR, 'giro');
  for (const i of [17, 23]) {
    const f = g.corpo.fatture.find(x => x.chiave === chiaveDi(i));
    assert.deepEqual([f.stato, f.bloccata, f.codificaVisibile], ['da-autorizzare', true, true], String(i));
    const r = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(i), decisione: 'Autorizzata' });
    assert.deepEqual([r.stato, r.corpo.scritte], [200, 1], String(i));
  }
});

// Le Fatture, 22/12/2026 21:18: tre automatiche registrate in Matrix e divise su più fasi. Il blocco guarda
// la fattura, non il gruppo: ricodificarle su una fase sola perderebbe la divisione.
test('un\'automatica registrata in Matrix e divisa non si ricodifica', async () => {
  const k = chiaveDi(40);
  assert.ok(DATI.coda[40].Blocco === 'AAutomatica' && DATI.coda[40].RegistrataMatrix && righeDi(40).every(r => r.Commessa && !r.Fase && /codifica divisa/.test(r.Motivo)));
  const a = await ambiente();
  const f = (await a.chiedi(a.FR, 'scheda', { chiave: k })).corpo.fattura;
  assert.deepEqual([f.stato, f.bloccata, f.codificaVisibile, f.propostaCompleta, f.dubbio], ['autorizzata', true, true, false, 'codifica divisa fra Strutture e Murature']);
  const l = SCELTE_FINTE.lavorazioni[0];
  const una = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k, codifica: [{ numeroLinea: 0, commessa: 'MNG', fase: l.fase, attivita: l.attivita, lavorazione: l.codice }] });
  assert.deepEqual([una.stato, una.corpo.esito], [409, 'codifica_bloccata']);
  const b = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'codifica', chiavi: [k] });
  assert.deepEqual([b.corpo.fatte, b.corpo.saltate], [[], [{ chiave: k, motivo: 'gia_codificata' }]]);
  assert.equal(a.archivio.stato.decisioni.length, 0);
});

// Se si torna indietro solo col giro, le righe tornano senza codifica decisa. PREVISIONE: gli stessi numeri
// (38, 0, 17, 5), nessuna delle 22 già codificate si vede né si autorizza, nessuna si ricodifica.
test('righe senza la codifica decisa: gli stati reggono e non si autorizza né si ricodifica', async () => {
  const dati = giroInventato();
  for (const r of dati.righe) if (['Registro', 'StoriaConsuntivo'].includes(r.FonteProposta)) Object.assign(r, { Commessa: null, Fase: null, Attivita: null, Lavorazione: null, FonteProposta: null, Motivo: null });
  const a = await ambiente({ archivio: creaArchivioGiroFattureFinto({ dati, ora: () => orologio }) });
  const g = (await a.chiedi(a.FR, 'giro')).corpo;
  assert.deepEqual([g.numeri.daCodificare, g.numeri.inAttesa, g.numeri.daAutorizzare, g.numeri.autorizzate], [38, 0, 17, 5]);
  const gia = g.fatture.filter(f => f.bloccata);
  assert.equal(gia.length, 22);
  assert.ok(gia.every(f => !f.codificaVisibile && !f.propostaCompleta));
  const chiavi = gia.map(f => f.chiave);
  const cod = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'codifica', chiavi });
  const aut = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', chiavi });
  assert.deepEqual([cod.corpo.fatte.length, aut.corpo.fatte.length, aut.corpo.saltate.filter(x => x.motivo === 'codifica_non_visibile').length], [0, 0, 17]);
  assert.equal(a.archivio.stato.decisioni.length, 0);
});

// La fonte Registro basta da sola: senza Matrix, fuori dai gruppi delle già codificate e senza la frase del motivo.
// PREVISIONE sul codice di prima: rosso (tornano da codificare).
test('la fonte Registro di una riga basta a dire già codificata', async () => {
  const dati = giroInventato();
  for (const i of [17, 23]) Object.assign(dati.coda[i], { RegistrataMatrix: false, Blocco: 'ProposteUnivoche', MotivoBlocco: null });
  const a = await ambiente({ archivio: creaArchivioGiroFattureFinto({ dati, ora: () => orologio }) });
  const g = await a.chiedi(a.FR, 'giro');
  for (const i of [17, 23]) {
    const f = g.corpo.fatture.find(x => x.chiave === chiaveDi(i));
    assert.deepEqual([f.stato, f.bloccata, f.codificaVisibile], ['da-autorizzare', true, true], String(i));
  }
});

// Revisione del 22/12/2026 (rilievo 1): il giro scrive `StoriaConsuntivo` anche per le proposte prese dalla storia del
// fornitore. È una codifica già data solo nelle Eccezioni «aperta, fuori dal giro»; altrove è una proposta.
// PREVISIONE sul codice di 441d97f: rosso (da autorizzare, e il blocco la autorizza senza codifica).
test('una proposta dal consuntivo storico non è una codifica già data', async () => {
  const dati = giroInventato();
  const dalConsuntivo = i => { for (const r of dati.righe.filter(x => x.Chiave === chiaveDi(i))) r.FonteProposta = 'StoriaConsuntivo'; };
  dalConsuntivo(2); // ProposteUnivoche, tre righe complete
  dalConsuntivo(5); // APreautorizzata
  Object.assign(dati.coda[51], { MotivoBlocco: 'Prezzo sopra la mediana su una riga' }); // Eccezione, ma non «aperta, fuori dal giro»
  const a = await ambiente({ archivio: creaArchivioGiroFattureFinto({ dati, ora: () => orologio }) });
  const g = (await a.chiedi(a.FR, 'giro')).corpo;
  const di = i => g.fatture.find(x => x.chiave === chiaveDi(i));
  for (const i of [2, 5]) assert.deepEqual([di(i).stato, di(i).bloccata, di(i).codificaVisibile, di(i).propostaCompleta], ['da-codificare', false, false, true], String(i));
  assert.deepEqual([di(51).stato, di(51).bloccata, di(51).codificaVisibile], ['da-codificare', false, false]);
  const s2 = (await a.chiedi(a.FR, 'scheda', { chiave: chiaveDi(2) })).corpo;
  assert.ok(s2.righe.every(r => r.decisa === false && r.proposta.fonte === 'StoriaConsuntivo'));
  const aut = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', chiavi: [chiaveDi(2), chiaveDi(5)] });
  assert.deepEqual([aut.corpo.fatte, aut.corpo.saltate.map(x => x.motivo)], [[], ['da_codificare', 'da_codificare']]);
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), decisione: 'Autorizzata' })).corpo.esito, 'codifica_incompleta');
  const cod = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'codifica', chiavi: [chiaveDi(2), chiaveDi(5)] });
  assert.deepEqual([cod.corpo.fatte.length, cod.corpo.saltate], [2, []]);
  assert.ok(a.archivio.stato.decisioni.every(d => d.Tipo === 'Codifica'));
  // Le Eccezioni «aperta, fuori dal giro» restano come prima.
  const b = await ambiente();
  const f51 = (await b.chiedi(b.FR, 'scheda', { chiave: chiaveDi(51) })).corpo;
  assert.deepEqual([f51.fattura.stato, f51.fattura.bloccata, f51.fattura.codificaVisibile, f51.righe.every(r => r.decisa)], ['da-autorizzare', true, true, true]);
});

// Due guasti messi apposta dalla revisione che i collaudi non vedevano.
test('già codificata: una riga decisa senza commessa non si vede; le preautorizzate bastano da sole', async () => {
  const dati = giroInventato();
  dati.righe.find(r => r.Chiave === chiaveDi(3) && r.NumeroLinea === 2).Commessa = null;
  dati.coda[4].RegistrataMatrix = false;
  for (const r of dati.righe.filter(x => x.Chiave === chiaveDi(4))) r.FonteProposta = null;
  const a = await ambiente({ archivio: creaArchivioGiroFattureFinto({ dati, ora: () => orologio }) });
  const g = (await a.chiedi(a.FR, 'giro')).corpo;
  const [f3, f4] = [3, 4].map(i => g.fatture.find(x => x.chiave === chiaveDi(i)));
  assert.deepEqual([f3.stato, f3.codificaVisibile], ['da-autorizzare', false]);
  assert.deepEqual([f4.stato, f4.bloccata, f4.codificaVisibile], ['da-autorizzare', true, false]);
});

// Revisione del 22/12/2026 (rilievo 3): la pagina aperta prima del giro mostra la codifica di prima.
// PREVISIONE sul codice di 441d97f: rosso (scrive la codifica nuova, mai vista, e autorizza).
test('si scrive solo la codifica vista: se il giro l\'ha cambiata si salta', async () => {
  const a = await ambiente();
  const g = (await a.manda(a.FR, 'giro')).corpo;
  const vista = i => ({ chiave: chiaveDi(i), codifica: g.fatture.find(f => f.chiave === chiaveDi(i)).codifica });
  for (const i of [2, 3]) for (const r of a.archivio.stato.righe.filter(x => x.Chiave === chiaveDi(i))) r.Commessa = 'MNG';
  const cod = await a.manda(a.FR, 'blocco', { idEvento: uuid(), cosa: 'codifica', fatture: [vista(2), vista(5)] });
  assert.deepEqual([cod.corpo.fatte, cod.corpo.saltate], [[chiaveDi(5)], [{ chiave: chiaveDi(2), motivo: 'codifica_cambiata' }]]);
  const aut = await a.manda(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', fatture: [vista(3), vista(1)] });
  assert.deepEqual([aut.corpo.fatte, aut.corpo.saltate], [[chiaveDi(1)], [{ chiave: chiaveDi(3), motivo: 'codifica_cambiata' }]]);
  const una = await a.manda(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(3), decisione: 'Autorizzata', vista: vista(3).codifica });
  assert.deepEqual([una.stato, una.corpo.esito], [409, 'codifica_cambiata']);
  const proposta2 = await a.manda(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica: righeDi(2).map(propostaDi), vista: vista(2).codifica });
  assert.deepEqual([proposta2.stato, proposta2.corpo.esito], [409, 'codifica_cambiata']);
  assert.ok(!a.archivio.stato.decisioni.some(d => [chiaveDi(2), chiaveDi(3)].includes(d.Chiave)));
  // Senza la codifica vista la richiesta non passa.
  for (const fatture of [[{ chiave: chiaveDi(11) }], [vista(11), { chiave: chiaveDi(8), codifica: null }]]) {
    const r = await a.manda(a.FR, 'blocco', { idEvento: uuid(), cosa: 'codifica', fatture });
    assert.deepEqual([r.stato, r.corpo.esito, r.corpo.campo], [400, 'payload_incompleto', 'codifica']);
  }
  const senza = await a.manda(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(3), decisione: 'Autorizzata' });
  assert.deepEqual([senza.stato, senza.corpo.campo], [400, 'vista']);
  // Riletta, passa.
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(3), decisione: 'Autorizzata' })).corpo.scritte, 1);
});

// Revisione del 22/12/2026 (rilievo 6). PREVISIONE sul codice di 441d97f: rosso (MNG su 3 righe più le tre corrette).
test('codifica in breve: quella generale conta solo le righe non corrette', async () => {
  const a = await ambiente();
  const k = chiaveDi(2);
  const lav = SCELTE_FINTE.lavorazioni[0];
  const base = { fase: lav.fase, attivita: lav.attivita, lavorazione: lav.codice };
  const breve = r => r.corpo.fattura.codifica.map(v => `${v.commessa} ${v.righe}`).sort();
  await a.chiedi(a.CO, 'decidi', { idEvento: uuid(), chiave: k, codifica: [{ numeroLinea: 0, commessa: 'MNG', ...base }] });
  // Una riga corretta da sola (la scrive il database: dall'app arrivano tutte insieme).
  // Istanti distinti: a parità di istante l'ordine lo farebbe l'identificativo.
  const generale = a.archivio.stato.decisioni[0];
  const primaDi = ms => new Date(Date.parse(generale.Quando) - ms).toISOString();
  a.archivio.stato.decisioni.push({ ...generale, IdEvento: uuid(), NumeroLinea: 2, Commessa: 'CED', Quando: primaDi(1000) });
  generale.Quando = primaDi(2000);
  assert.deepEqual(breve(await a.chiedi(a.CO, 'scheda', { chiave: k })), ['CED 1', 'MNG 2']);
  const tutte = await a.chiedi(a.CO, 'decidi', { idEvento: uuid(), chiave: k, codifica: ['BOS', 'BOS', 'CED'].map((commessa, i) => ({ numeroLinea: i + 1, commessa, ...base })) });
  assert.equal(tutte.stato, 200, JSON.stringify(tutte.corpo));
  assert.deepEqual(breve(tutte), ['BOS 2', 'CED 1']);
});

test('le regole della decisione e della codifica', async () => {
  const a = await ambiente();
  const k4 = chiaveDi(4);
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k4, decisione: 'NonAutorizzata' })).corpo.esito, 'motivo_obbligatorio');
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k4, decisione: 'Rinviata' })).corpo.esito, 'nota_obbligatoria');
  const no = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k4, decisione: 'NonAutorizzata', motivo: 'Già pagata' });
  assert.equal(no.stato, 200, JSON.stringify(no.corpo));
  assert.equal(no.corpo.fattura.decisione, 'NonAutorizzata');
  const rin = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(11), decisione: 'Rinviata', nota: 'La vediamo la settimana prossima' });
  assert.equal(rin.corpo.fattura.decisione, 'Rinviata');
  const r = righeDi(2)[0];
  const altra = SCELTE_FINTE.lavorazioni.find(l => l.fase !== r.Fase);
  const sbagliata = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica: [{ ...propostaDi(r), lavorazione: altra.codice }] });
  assert.equal(sbagliata.corpo.esito, 'codifica_non_valida');
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica: [{ ...propostaDi(r), commessa: 'x' }] })).corpo.esito, 'commessa_non_valida');
  // Un codice ben scritto ma che non è fra le commesse del gruppo né proposto per la fattura.
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica: [{ ...propostaDi(r), commessa: 'ZZZ9' }] })).corpo.esito, 'commessa_non_trovata');
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica: [{ ...propostaDi(r), numeroLinea: 99 }] })).corpo.esito, 'riga_non_valida');
  // Dalla 0.71.0: un altro nome (SNZ) non si sceglie; un cantiere dell'elenco sì.
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica: [{ ...propostaDi(r), commessa: 'SNZ' }] })).corpo.esito, 'commessa_non_trovata');
  const mng = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica: righeDi(2).map(x => ({ ...propostaDi(x), commessa: 'MNG' })) });
  assert.equal(mng.stato, 200, JSON.stringify(mng.corpo));
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: 'non-un-id', chiave: chiaveDi(2), decisione: 'Rinviata', nota: 'x' })).corpo.campo, 'idEvento');
});

// Francesco, 18/12/2026 12:5x: «Sempre sui cantieri, UFF esclusa». La lavorazione è obbligatoria
// su ogni riga di una commessa di cantiere; le spese generali UFF hanno solo la fase (gen o tec),
// senza attività né lavorazione (skill, codifica-costi.md). Procedura e vincolo del database sono
// delle Fatture: finché non cambiano, una codifica UFF passa la funzione e si ferma su 52007.
// PREVISIONE sul codice di prima (1fdbd8c): rossi la codifica UFF scritta (la funzione la rifiuta
// da sé, senza arrivare alla procedura) e la fattura UFF nella conferma in blocco (saltata).
test('UFF senza attività né lavorazione; sui cantieri la lavorazione resta obbligatoria', async () => {
  const lav = SCELTE_FINTE.lavorazioni[0];
  const uff = (fase, altro = {}) => ({ numeroLinea: 0, commessa: 'UFF', fase, attivita: '', lavorazione: '', ...altro });
  const k2 = chiaveDi(2);

  // Lo schema in esercizio su LLItaliaDati dal 18/12/2026 16:1x (ritorno delle Fatture delle 16:17):
  // il finto lo simula sempre.
  const a = await ambiente();
  const g = await a.chiedi(a.CO, 'decidi', { idEvento: uuid(), chiave: k2, codifica: [uff('gen')] });
  assert.equal(g.stato, 200, JSON.stringify(g.corpo));
  const e2 = a.archivio.stato.decisioni.find(d => d.Chiave === k2);
  assert.deepEqual([e2.Commessa, e2.Fase, e2.Attivita, e2.Lavorazione], ['UFF', 'gen', null, null]);
  const k6 = chiaveDi(6);
  await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k6, codifica: [uff('tec')] });
  a.archivio.registra();
  const t = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k6, decisione: 'Autorizzata' });
  assert.equal(t.stato, 200, JSON.stringify(t.corpo));
  assert.equal(t.corpo.fattura.decisione, 'Autorizzata');

  // I rifiuti della funzione stessa: non arrivano alla procedura e non scrivono niente.
  const prima = a.archivio.stato.decisioni.length;
  const k4 = chiaveDi(11);
  // Dal ritorno del Designer del 18/12/2026 16:17: il rifiuto che riguarda la fase (UFF, fase
  // generale su un cantiere, fasi con la sola fase) è `fase_non_valida`, quello sulla terna
  // `codifica_non_valida`: l'app dice il campo.
  for (const [caso, cod, esito] of [
    ['UFF con una fase di cantiere', uff(lav.fase), 'fase_non_valida'],
    ['UFF con attività e lavorazione', uff('gen', { attivita: lav.attivita, lavorazione: lav.codice }), 'fase_non_valida'],
    ['UFF con una fase che non c\'è', uff('xyz'), 'fase_non_valida'],
    ['cantiere senza lavorazione', { numeroLinea: 0, commessa: 'MNG', fase: lav.fase, attivita: lav.attivita, lavorazione: '' }, 'codifica_non_valida'],
    ['cantiere con la fase gen', { numeroLinea: 0, commessa: 'MNG', fase: 'gen', attivita: '', lavorazione: '' }, 'fase_non_valida'],
  ]) {
    const r = await a.chiedi(a.CO, 'decidi', { idEvento: uuid(), chiave: k4, codifica: [cod] });
    assert.equal(r.corpo.esito, esito, `${caso}: ${JSON.stringify(r.corpo)}`);
  }
  assert.equal(a.archivio.stato.decisioni.length, prima);
  assert.ok(!a.registro.some(x => x.includes('terna non in uso')));
});

// Conferma in blocco: una fattura con le proposte UFF gen si autorizza, una di cantiere con
// una riga senza lavorazione resta da fare (stessa decisione del 18/12/2026).
test('conferma in blocco: UFF senza lavorazione sì, cantiere senza lavorazione no', async () => {
  const dati = giroInventato();
  const ammesse = dati.coda.filter(c => BLOCCHI_IN_BLOCCO.includes(c.Blocco) && !c.RegistrataMatrix);
  const [ku, kc] = [ammesse[0].Chiave, ammesse[1].Chiave];
  for (const r of dati.righe.filter(x => x.Chiave === ku)) Object.assign(r, { Commessa: 'UFF', Fase: 'gen', Attivita: null, Lavorazione: null });
  dati.righe.find(x => x.Chiave === kc).Lavorazione = null;
  const b = await ambiente({ archivio: creaArchivioGiroFattureFinto({ dati, ora: () => orologio }) });
  const bl = await b.chiedi(b.FR, 'blocco', { idEvento: uuid(), cosa: 'codifica', chiavi: [ku, kc] });
  assert.equal(bl.stato, 200, JSON.stringify(bl.corpo));
  assert.deepEqual(bl.corpo.fatte, [ku]);
  assert.deepEqual(bl.corpo.saltate, [{ chiave: kc, motivo: 'proposta_incompleta' }]);
  const eu = b.archivio.stato.decisioni.filter(d => d.Chiave === ku && d.Tipo === 'Codifica');
  assert.ok(eu.length > 0 && eu.every(d => d.Commessa === 'UFF' && d.Fase === 'gen' && d.Attivita === null && d.Lavorazione === null));
});

// Francesco, 18/12/2026 13:11, alle Fatture: «Solo la fase (Consigliato)». Sui cantieri le fasi
// Acquisto terreno, Extra e Marketing hanno la sola fase, senza attività né lavorazione, come UFF;
// le altre fasi di cantiere vogliono la terna. Procedura e vincolo sono delle Fatture, in esercizio
// su LLItaliaDati dal 18/12/2026 16:1x.
// PREVISIONE sul codice di prima (0401748): rossi la codifica scritta (rifiutata dalla funzione
// prima della procedura, quindi niente «terna non in uso» nel registro) e la conferma in blocco
// (fattura saltata con proposta_incompleta); i rifiuti restano rifiuti anche prima.
test('cantieri: Acquisto terreno, Extra e Marketing con la sola fase', async () => {
  const lav = SCELTE_FINTE.lavorazioni[0];
  const sola = (fase, altro = {}) => ({ numeroLinea: 0, commessa: 'MNG', fase, attivita: '', lavorazione: '', ...altro });
  const k2 = chiaveDi(2);

  const a = await ambiente();
  for (const [k, fase] of [[k2, 'Extra'], [chiaveDi(6), 'Acquisto terreno'], [chiaveDi(8), 'Marketing']]) {
    const g = await a.chiedi(a.CO, 'decidi', { idEvento: uuid(), chiave: k, codifica: [sola(fase)] });
    assert.equal(g.stato, 200, `${fase}: ${JSON.stringify(g.corpo)}`);
    const e = a.archivio.stato.decisioni.find(d => d.Chiave === k);
    assert.deepEqual([e.Commessa, e.Fase, e.Attivita, e.Lavorazione], ['MNG', fase, null, null]);
  }

  const prima = a.archivio.stato.decisioni.length;
  const k4 = chiaveDi(11);
  for (const [caso, cod, esito] of [
    ['Extra con attività e lavorazione', sola('Extra', { attivita: lav.attivita, lavorazione: lav.codice }), 'fase_non_valida'],
    ['Marketing con la sola attività', sola('Marketing', { attivita: lav.attivita }), 'fase_non_valida'],
    ['UFF con la fase Marketing', sola('Marketing', { commessa: 'UFF' }), 'fase_non_valida'],
    ['fase di cantiere con attività senza lavorazione', sola(lav.fase, { attivita: lav.attivita }), 'codifica_non_valida'],
  ]) {
    const r = await a.chiedi(a.CO, 'decidi', { idEvento: uuid(), chiave: k4, codifica: [cod] });
    assert.equal(r.corpo.esito, esito, `${caso}: ${JSON.stringify(r.corpo)}`);
  }
  assert.equal(a.archivio.stato.decisioni.length, prima);

  // Conferma in blocco: proposte Acquisto terreno senza attività né lavorazione si autorizzano.
  const dati = giroInventato();
  const kb = dati.coda.filter(c => BLOCCHI_IN_BLOCCO.includes(c.Blocco) && !c.RegistrataMatrix)[0].Chiave;
  for (const r of dati.righe.filter(x => x.Chiave === kb)) Object.assign(r, { Commessa: 'MNG', Fase: 'Acquisto terreno', Attivita: null, Lavorazione: null });
  const b = await ambiente({ archivio: creaArchivioGiroFattureFinto({ dati, ora: () => orologio }) });
  const bl = await b.chiedi(b.FR, 'blocco', { idEvento: uuid(), cosa: 'codifica', chiavi: [kb] });
  assert.equal(bl.stato, 200, JSON.stringify(bl.corpo));
  assert.deepEqual(bl.corpo.fatte, [kb], JSON.stringify(bl.corpo));
  const eb = b.archivio.stato.decisioni.filter(d => d.Chiave === kb && d.Tipo === 'Codifica');
  assert.ok(eb.length > 0 && eb.every(d => d.Fase === 'Acquisto terreno' && d.Attivita === null && d.Lavorazione === null));
});

// Francesco, 23/11/2026 («fase cespiti in UFF»), ritorno delle Fatture del 18/12/2026 15:18: su
// UFF le fasi sono quelle di ambito «generale» del master (gen, tec, cespiti), lette dal master;
// sui cantieri le fasi generali non si scelgono. PREVISIONE sul codice di prima (e3ae2a8): rossa
// la codifica UFF · cespiti (la funzione conosceva solo gen e tec); i rifiuti restano rifiuti.
test('UFF con la fase cespiti; sui cantieri niente fasi generali', async () => {
  const a = await ambiente({ archivio: creaArchivioGiroFattureFinto({ ora: () => orologio }) });
  const k2 = chiaveDi(2);
  const g = await a.chiedi(a.CO, 'decidi', { idEvento: uuid(), chiave: k2, codifica: [{ numeroLinea: 0, commessa: 'UFF', fase: 'cespiti', attivita: '', lavorazione: '' }] });
  assert.equal(g.stato, 200, JSON.stringify(g.corpo));
  const e = a.archivio.stato.decisioni.find(d => d.Chiave === k2);
  assert.deepEqual([e.Commessa, e.Fase, e.Attivita, e.Lavorazione], ['UFF', 'cespiti', null, null]);
  const prima = a.archivio.stato.decisioni.length;
  for (const fase of ['cespiti', 'tec']) {
    const r = await a.chiedi(a.CO, 'decidi', { idEvento: uuid(), chiave: chiaveDi(11), codifica: [{ numeroLinea: 0, commessa: 'MNG', fase, attivita: '', lavorazione: '' }] });
    assert.equal(r.corpo.esito, 'fase_non_valida', `MNG · ${fase}: ${JSON.stringify(r.corpo)}`);
  }
  assert.equal(a.archivio.stato.decisioni.length, prima);
});

test('conferma in blocco, «Da pagare» e registrazione del giro', async () => {
  const a = await ambiente();
  await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica: righeDi(2).map(propostaDi) });
  await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(4), decisione: 'NonAutorizzata', motivo: 'Già pagata' });
  const tutte = DATI.coda.map(c => c.Chiave);
  const conta = (r, motivo) => r.corpo.saltate.filter(s => s.motivo === motivo).length;
  const senzaCosa = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), chiavi: tutte });
  assert.deepEqual([senzaCosa.stato, senzaCosa.corpo.campo], [400, 'cosa']);
  assert.equal((await a.chiedi(a.CO, 'blocco', { idEvento: uuid(), cosa: 'autorizza', chiavi: tutte })).corpo.esito, 'non_autorizza');
  const prima = a.archivio.stato.decisioni.length;
  const b = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'codifica', chiavi: tutte });
  assert.equal(b.stato, 200, JSON.stringify(b.corpo));
  assert.deepEqual([b.corpo.fatte.length, b.corpo.saltate.length, conta(b, 'gia_codificata'), conta(b, 'blocco_non_ammesso')], [24, 36, 23, 13]);
  // Una codifica per riga (una sola se le righe coincidono), nessuna autorizzazione.
  const codifiche = a.archivio.stato.decisioni.slice(prima);
  assert.ok(codifiche.length === b.corpo.scritte && codifiche.every(d => d.Tipo === 'Codifica' && d.Origine === 'Confermata' && d.Commessa && d.Lavorazione));
  assert.deepEqual([...new Set(codifiche.map(d => d.Chiave))].sort(), [...b.corpo.fatte].sort());
  const dopoCodifiche = a.archivio.stato.decisioni.length;
  const nn = (await a.chiedi(a.FR, 'giro')).corpo.numeri;
  assert.deepEqual([nn.daCodificare, nn.inAttesa, nn.daAutorizzare, nn.autorizzate, nn.nonAutorizzate, nn.daFare], [13, 21, 16, 9, 1, 29]);
  assert.equal(nn.daCodificare + nn.inAttesa + nn.daAutorizzare + nn.autorizzate + nn.nonAutorizzate + nn.rinviate, nn.fatture);
  const z = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', chiavi: tutte });
  assert.deepEqual([z.corpo.fatte.length, z.corpo.scritte, z.corpo.saltate.length], [15, 15, 45]);
  assert.deepEqual(['codifica_non_registrata', 'codifica_non_visibile', 'da_codificare', 'gia_decisa'].map(m => conta(z, m)), [21, 1, 13, 10]);
  assert.ok(a.archivio.stato.decisioni.slice(dopoCodifiche).every(d => d.Tipo === 'Autorizzazione' && d.Decisione === 'Autorizzata'));

  const p1 = await a.chiedi(a.RB, 'da-pagare');
  assert.equal(p1.stato, 200, JSON.stringify(p1.corpo));
  assert.equal(p1.corpo.righe.length, 9);
  assert.equal(p1.corpo.inRegistrazione, 15);
  // Il giro delle Fatture registra tutto, tranne la codifica di i6 se ci fosse (non c'è qui): da lì si
  // autorizzano anche le codificate nell'app.
  a.archivio.registra();
  assert.equal((await a.chiedi(a.RB, 'da-pagare')).corpo.righe.length, 24);
  const z2 = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', chiavi: tutte });
  assert.deepEqual([z2.corpo.fatte.length, z2.corpo.scritte], [21, 21]);
  a.archivio.registra();
  const p2 = await a.chiedi(a.RB, 'da-pagare');
  assert.equal(p2.corpo.righe.length, 45);
  assert.equal(p2.corpo.inRegistrazione, 0);
  assert.equal(p2.corpo.perSocieta.reduce((t, s) => t + s.fatture, 0), 45);
  assert.ok(p2.corpo.righe.every(r => r.commesse));
  // Chi codifica senza «Da pagare» non la vede; chi autorizza sì.
  assert.equal((await a.chiedi(a.CO, 'da-pagare')).corpo.esito, 'modulo_spento');
  assert.equal((await a.chiedi(a.FR, 'da-pagare')).corpo.righe.length, 45);
  const g = await a.chiedi(a.FR, 'giro');
  assert.equal(g.corpo.numeri.daFare, 14);
});

test('un evento rifiutato dal giro delle Fatture', async () => {
  const a = await ambiente();
  const k6 = chiaveDi(6);
  const lav = SCELTE_FINTE.lavorazioni[0];
  await a.chiedi(a.CO, 'decidi', { idEvento: uuid(), chiave: k6, codifica: [{ numeroLinea: 0, commessa: 'CED', fase: lav.fase, attivita: lav.attivita, lavorazione: lav.codice }] });
  a.archivio.registra({ rifiuta: d => (d.Chiave === k6 ? 'Commessa chiusa per questa società' : null) });
  const sc = await a.chiedi(a.FR, 'scheda', { chiave: k6 });
  assert.equal(sc.corpo.fattura.registrazione, 'rifiutata');
  assert.equal(sc.corpo.fattura.motivoRifiuto, 'Commessa chiusa per questa società');
  assert.equal(sc.corpo.fattura.codificata, false);
  assert.deepEqual([sc.corpo.fattura.stato, sc.corpo.fattura.bloccata], ['da-codificare', false]);
  assert.equal(sc.corpo.storia[0].recepimento, 'Rifiutata');
});

// B2 punto 4 (Responsabile App, 21/12/2026 ~17:25). Previsione scritta prima: «da fare» da 55 a 53
// (cinque già codificate); k[5], non autorizzata e senza codifica, resta da codificare (0.73.0).
// Nel giro 6, di prima: k[0] Autorizzata registrata e k[1] NonAutorizzata registrata escono;
// k[2] Rinviata registrata, k[3] Autorizzata ancora Nuova, k[4] Autorizzata poi Rinviata (registrate) restano.
test('una fattura decisa e registrata in un giro di prima non torna «da fare»', async () => {
  const dati = giroInventato();
  const k = [...dati.coda.filter(c => c.Blocco === 'PreautorizzateBCD').slice(0, 5), dati.coda.find(c => c.Blocco === 'ProposteUnivoche')].map(c => c.Chiave);
  let n = 0;
  const ev = (chiave, Decisione, Recepimento, ore) => ({
    IdEvento: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, IdGiro: 6, Chiave: chiave, NumeroLinea: 0, Tipo: 'Autorizzazione', Commessa: null, Fase: null,
    Attivita: null, Lavorazione: null, Importo: null, Origine: null, Decisione, Motivo: Decisione === 'NonAutorizzata' ? 'Doppia' : null,
    Nota: Decisione === 'Rinviata' ? 'Dopo' : null, Persona: 'Persona Autorizza', IdPersona: 'persona-autorizza', Quando: `2026-12-10T0${ore}:00:00.000Z`,
    Dispositivo: 'd', Recepimento, RecepitaIl: Recepimento === 'Registrata' ? `2026-12-10T0${ore}:30:00.000Z` : null, MotivoRifiuto: null,
  });
  dati.decisioni.push(ev(k[0], 'Autorizzata', 'Registrata', 1), ev(k[1], 'NonAutorizzata', 'Registrata', 1), ev(k[2], 'Rinviata', 'Registrata', 1),
    ev(k[3], 'Autorizzata', 'Nuova', 1), ev(k[4], 'Autorizzata', 'Registrata', 1), ev(k[4], 'Rinviata', 'Registrata', 2), ev(k[5], 'NonAutorizzata', 'Registrata', 1));
  const a = await ambiente({ archivio: creaArchivioGiroFattureFinto({ dati, ora: () => orologio }) });
  const g = await a.chiedi(a.FR, 'giro');
  assert.equal(g.stato, 200, JSON.stringify(g.corpo));
  assert.equal(g.corpo.numeri.daFare, 53);
  const di = ch => g.corpo.fatture.find(f => f.chiave === ch);
  assert.deepEqual([di(k[0]).daFare, di(k[0]).decisione, di(k[0]).registrazione], [false, 'Autorizzata', 'registrata']);
  assert.deepEqual([di(k[1]).daFare, di(k[1]).decisione], [false, 'NonAutorizzata']);
  assert.deepEqual([di(k[5]).stato, di(k[5]).decisione], ['da-codificare', 'NonAutorizzata']);
  assert.deepEqual([k[2], k[3], k[4]].map(ch => di(ch).daFare), [true, true, true]);
  const sc = await a.chiedi(a.FR, 'scheda', { chiave: k[0] });
  assert.equal(sc.corpo.storia.length, 1);
  assert.equal(sc.corpo.storia[0].giroPrima, true);
});

test('richieste: chiusura del giro con la notifica, giro straordinario', async () => {
  const a = await ambiente();
  assert.equal((await a.chiedi(a.CO, 'richiedi', { idRichiesta: uuid(), tipo: 'ChiudiGiro' })).corpo.esito, 'non_autorizza');
  const id = uuid();
  const c = await a.chiedi(a.FR, 'richiedi', { idRichiesta: id, tipo: 'ChiudiGiro' });
  assert.equal(c.stato, 200, JSON.stringify(c.corpo));
  assert.equal(c.corpo.avvisate, 1);
  assert.deepEqual(a.avvisi.map(x => x.nome), ['Persona Contabilita']);
  assert.equal(a.avvisi[0].m.url, NOTIFICA_CHIUSURA.url);
  assert.equal(a.archivio.stato.richieste.length, 1);
  const di = await a.chiedi(a.FR, 'richiedi', { idRichiesta: id, tipo: 'ChiudiGiro' });
  assert.equal(di.corpo.gia, true);
  assert.equal((await a.chiedi(a.FR, 'richiedi', { idRichiesta: uuid(), tipo: 'ChiudiGiro' })).corpo.esito, 'richiesta_in_corso');
  assert.equal((await a.chiedi(a.FR, 'richiedi', { idRichiesta: uuid(), tipo: 'GiroStraordinario' })).stato, 200);
  assert.equal((await a.chiedi(a.FR, 'richiedi', { idRichiesta: uuid(), tipo: 'GiroStraordinario' })).corpo.esito, 'richiesta_in_corso');
  a.archivio.chiudi(7);
  const chiuso = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(11), decisione: 'Rinviata', nota: 'x' });
  assert.equal(chiuso.corpo.esito, 'giro_chiuso');
  const g = await a.chiedi(a.FR, 'giro');
  assert.equal(g.corpo.giro.aperto, false);
  assert.equal(g.corpo.richieste.find(r => r.tipo === 'ChiudiGiro').stato, 'Fatta');
});

test('copia della fattura: chi può leggerla', async () => {
  const a = await ambiente();
  a.archivio.registra();
  const auto = DATI.coda.find(c => c.Blocco === 'AAutomatica' && c.CopiaLeggibile);
  const altra = DATI.coda.find(c => c.Blocco === 'Eccezioni' && c.CopiaLeggibile);
  const si = await a.chiedi(a.RB, 'copia', { chiave: auto.Chiave });
  assert.equal(si.stato, 200, JSON.stringify(si.corpo));
  assert.equal(si.tipo, 'application/pdf');
  assert.equal((await a.chiedi(a.RB, 'copia', { chiave: altra.Chiave })).corpo.esito, 'fattura_non_trovata');
  assert.equal((await a.chiedi(a.FR, 'copia', { chiave: altra.Chiave })).stato, 200);
  const senza = DATI.coda.find(c => !c.CopiaLeggibile);
  assert.equal((await a.chiedi(a.FR, 'copia', { chiave: senza.Chiave })).corpo.esito, 'copia_assente');
});

// 22/12/2026: «Da pagare» comprende le autorizzate nel registro delle Fatture (Francesco: «Dovrebbero
// solo essere da codificare o da pagare»), che non sono mai passate da una coda.
test('copia di una «Da pagare» mai passata da una coda', async () => {
  const modello = DATI.coda.find(c => c.CopiaLeggibile);
  const riga = (Chiave, CopiaLeggibile) => ({
    Chiave, Societa: modello.Societa, Fornitore: 'Fornitore inventato', Numero: 'R-1', DataFattura: modello.DataFattura, Scadenza: modello.Scadenza, Totale: 100,
    Protocollo: null, RegistrataMatrix: true, CopiaLeggibile, AutorizzataIl: null, IdGiro: null, Commesse: null,
  });
  const conCopia = `${modello.Chiave}R1`;
  const senzaCopia = `${modello.Chiave}R2`;
  const a = await ambiente({ archivio: creaArchivioGiroFattureFinto({ ora: () => orologio, soloRegistro: [riga(conCopia, modello.CopiaLeggibile), riga(senzaCopia, null)] }) });
  const elenco = await a.chiedi(a.RB, 'da-pagare', {});
  assert.equal(elenco.corpo.righe.find(r => r.chiave === conCopia).copia, true, JSON.stringify(elenco.corpo));
  assert.deepEqual([elenco.corpo.righe.find(r => r.chiave === conCopia).autorizzataIl, elenco.corpo.righe.find(r => r.chiave === senzaCopia).copia], [null, false]);
  const si = await a.chiedi(a.RB, 'copia', { chiave: conCopia });
  assert.deepEqual([si.stato, si.tipo], [200, 'application/pdf'], JSON.stringify(si.corpo));
  assert.equal((await a.chiedi(a.RB, 'copia', { chiave: senzaCopia })).corpo.esito, 'copia_assente');
  assert.equal((await a.chiedi(a.RB, 'copia', { chiave: `${modello.Chiave}R3` })).corpo.esito, 'fattura_non_trovata');
});

test('copiaDi dell\'archivio vero: prima la coda, poi «Da pagare»', async () => {
  const con = righe => creaArchivioGiroFatture({ interroga: async () => ({ righe }) }).copiaDi(chiaveDi(0));
  const coda = { Insieme: 'coda', IdGiro: 7, CopiaLeggibile: 'dalla-coda' };
  const pagare = { Insieme: 'pagare', Chiave: chiaveDi(0), CopiaLeggibile: 'dalla-vista' };
  assert.equal(await con([]), null);
  assert.deepEqual(await con([coda]), { idGiro: 7, collegamento: 'dalla-coda', daPagare: false });
  assert.deepEqual(await con([coda, pagare]), { idGiro: 7, collegamento: 'dalla-coda', daPagare: true });
  assert.deepEqual(await con([{ ...coda, CopiaLeggibile: null }, pagare]), { idGiro: 7, collegamento: 'dalla-vista', daPagare: true });
  assert.deepEqual(await con([pagare]), { idGiro: null, collegamento: 'dalla-vista', daPagare: true });
  assert.deepEqual(await con([{ ...pagare, CopiaLeggibile: null }]), { idGiro: null, collegamento: '', daPagare: true });
});

test('guasti del database', async () => {
  const mancante = creaArchivioGiroFattureFinto({ guasto: () => Object.assign(new Error('Invalid object name'), { number: 208, casoDatabase: 'tabella_non_trovata' }) });
  const a = await ambiente({ archivio: mancante });
  const c = await a.chiedi(a.FR, 'conta');
  assert.equal(c.stato, 200);
  assert.equal(c.corpo.tabelle, false);
  const g = await a.chiedi(a.FR, 'giro');
  assert.equal(g.stato, 502);
  assert.equal(g.corpo.esito, 'tabella_non_trovata');
  const negata = creaArchivioGiroFattureFinto({ guasto: p => Object.assign(new Error('permesso'), { number: 229, casoDatabase: p === 'scrivi' ? 'scrittura_negata' : 'lettura_negata' }) });
  const b = await ambiente({ archivio: negata });
  assert.equal((await b.chiedi(b.FR, 'giro')).corpo.esito, 'lettura_negata');
  const sololettura = creaArchivioGiroFattureFinto({ guasto: p => (p === 'scrivi' ? Object.assign(new Error('permesso'), { number: 229, casoDatabase: 'scrittura_negata' }) : null) });
  const s = await ambiente({ archivio: sololettura });
  const w = await s.chiedi(s.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(11), decisione: 'Rinviata', nota: 'x' });
  assert.equal(w.corpo.esito, 'scrittura_negata');
  const rete = creaArchivioGiroFattureFinto({ guasto: () => Object.assign(new Error('ETIMEOUT'), { casoDatabase: 'dato_non_disponibile' }) });
  const r = await ambiente({ archivio: rete });
  const x = await r.chiedi(r.FR, 'giro');
  assert.equal(x.stato, 503);
  assert.equal(x.corpo.esito, 'dato_non_disponibile');
});

test('le colonne dell\'archivio sono quelle del file SQL', () => {
  // Dalla 0.71.0 si legge dalle viste (e da GiriCodifica): ogni colonna letta sta nella sua vista.
  for (const t of Object.keys(COLONNE)) {
    const dalFile = VISTE[t] === 'fatture.GiriCodifica' ? colonneDelFileSql('GiriCodifica').map(c => c.nome) : colonneDellaVista(VISTE[t]);
    assert.ok(dalFile.length > 0, `${t}: ${VISTE[t]} non è nel file`);
    const mancano = COLONNE[t].filter(c => !dalFile.includes(c));
    assert.deepEqual(mancano, [], `${t} (${VISTE[t]})`);
  }
  // Si scrive coi parametri delle procedure, né uno in più né uno in meno.
  assert.deepEqual([...SCRITTE.DecisioniApp].sort(), parametriDellaProcedura(PROCEDURE.DecisioniApp).sort());
  assert.deepEqual([...SCRITTE.RichiesteGiro].sort(), parametriDellaProcedura(PROCEDURE.RichiesteGiro).sort());
  assert.equal(SCRITTE.DecisioniApp.length, 17);
  assert.equal(SCRITTE.RichiesteGiro.length, 5);
});

test('lo schema delle Fatture: l\'app legge ciò che le è concesso e scrive solo con le procedure', async () => {
  const concessi = concessiA('fatture_app');
  const letti = [...new Set(Object.values(VISTE))];
  assert.equal(letti.length, 7);
  assert.deepEqual(letti.filter(v => !concessi.SELECT.includes(v)), [], 'letti senza GRANT SELECT');
  assert.deepEqual(Object.values(PROCEDURE).filter(p => !concessi.EXECUTE.includes(p)), [], 'procedure senza GRANT EXECUTE');
  assert.deepEqual(concessi.scritture, [], 'scritture dirette concesse a fatture_app');
  assert.equal(VISTA_COMMESSE, 'fatture.VistaCommesse');
  assert.equal(archivioVero.COMMESSE_DEL_GRUPPO, undefined, 'l\'elenco delle commesse nel codice si toglie');
  // I testi di tutte le azioni: niente INSERT, UPDATE o DELETE sulle tabelle, niente tabelle lette.
  const testi = [];
  const interroga = async (testo) => {
    testi.push(testo);
    if (testo.includes('EXEC ')) return { righe: [{ Insieme: 'esito', Scritte: 1 }] };
    if (testo.includes("N'commessa' AS Insieme")) {
      return { righe: [{ Insieme: 'fase', Fase: 'gen', Ordine: 1, Ambito: 'generale' }, { Insieme: 'fase', Fase: 'Strutture', Ordine: 2, Ambito: 'cantiere' },
        { Insieme: 'commessa', Codice: 'MNG', SceltaInCodifica: true }, { Insieme: 'commessa', Codice: 'SNZ', SceltaInCodifica: false }] };
    }
    return { righe: [] };
  };
  const arc = creaArchivioGiroFatture({ interroga });
  await arc.quadro({ conRighe: true, chiave: chiaveDi(0) });
  const sc = await arc.scelte();
  await arc.scriviDecisioni([{ IdEvento: uuid(), IdGiro: 7, Chiave: chiaveDi(0), NumeroLinea: 0, Tipo: 'Autorizzazione', Decisione: 'Rinviata', Nota: 'x', Persona: 'P', IdPersona: 'p' }]);
  await arc.scriviRichiesta({ IdRichiesta: uuid(), Tipo: 'GiroStraordinario', IdGiro: null, Persona: 'P', IdPersona: 'p' });
  await arc.daPagare();
  await arc.copiaDi(chiaveDi(0));
  const tutto = testi.join('\n');
  assert.doesNotMatch(tutto, /\b(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+fatture\./i);
  const oggetti = [...new Set([...tutto.matchAll(/\b(?:FROM|JOIN)\s+(fatture\.[A-Za-z]+)/g)].map(m => m[1]))];
  assert.deepEqual(oggetti.filter(o => !concessi.SELECT.includes(o)), [], 'letto qualcosa che fatture_app non può leggere');
  assert.ok(tutto.includes(`FROM ${VISTA_COMMESSE} WHERE SceltaInCodifica = 1`));
  assert.deepEqual(sc.commesse, ['MNG']);
  // Dal 18/12/2026 15:18: l'ambito della fase si legge dal master; le fasi generali sono quelle di UFF.
  assert.ok(tutto.includes('Ordine, Ambito FROM codifica.Fasi'));
  assert.deepEqual([sc.fasi, sc.fasiGenerali], [['gen', 'Strutture'], ['gen']]);
  assert.ok(tutto.includes(`EXEC ${PROCEDURE.DecisioniApp} `) && tutto.includes(`EXEC ${PROCEDURE.RichiesteGiro} `));
});

test('i rifiuti delle procedure arrivano all\'app col loro esito', async () => {
  const conNumero = n => creaArchivioGiroFattureFinto({ ora: () => orologio, guasto: p => (p === 'scrivi' ? Object.assign(new Error(`errore ${n}`), { number: n, casoDatabase: 'scrittura_rifiutata' }) : null) });
  // 52008 (UFF), 52009 (Acquisto terreno, Extra, Marketing) e 52010 (fase generale su un cantiere):
  // codici delle Fatture del 18/12/2026, rifiuti sulla fase (`fase_non_valida`); 52007 sulla terna.
  const attesi = [[52003, 409, 'giro_chiuso'], [52006, 400, 'commessa_non_trovata'], [52007, 400, 'codifica_non_valida'],
    [52008, 400, 'fase_non_valida'], [52009, 400, 'fase_non_valida'], [52010, 400, 'fase_non_valida'], [52099, 502, 'scrittura_rifiutata']];
  for (const [n, stato, esito] of attesi) {
    const a = await ambiente({ archivio: conNumero(n) });
    const r = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(11), decisione: 'Rinviata', nota: 'x' });
    assert.equal(r.stato, stato, `${n}: ${JSON.stringify(r.corpo)}`);
    assert.equal(r.corpo.esito, esito, String(n));
  }
  // Il finto fa gli stessi controlli della procedura: una riga che non c'è dà 52005.
  const f = creaArchivioGiroFattureFinto({ ora: () => orologio });
  await assert.rejects(f.scriviDecisioni([{ IdEvento: uuid(), IdGiro: 7, Chiave: chiaveDi(2), NumeroLinea: 99, Tipo: 'Autorizzazione', Decisione: 'Rinviata', Nota: 'x', Persona: 'P', IdPersona: 'p' }]), e => e.number === 52005);
  // E lo schema in esercizio su LLItaliaDati dal 18/12/2026 16:1x: 52008, 52009 e 52010; la fase
  // generale su un cantiere si ferma prima del controllo della terna, come nella procedura.
  const n = creaArchivioGiroFattureFinto({ ora: () => orologio });
  const codifica = (Commessa, Fase, Attivita, Lavorazione = null) => [{ IdEvento: uuid(), IdGiro: 7, Chiave: chiaveDi(2), NumeroLinea: 0, Tipo: 'Codifica', Commessa, Fase, Attivita, Lavorazione, Origine: 'Scritta', Persona: 'P', IdPersona: 'p' }];
  await assert.rejects(n.scriviDecisioni(codifica('UFF', 'gen', 'Getti in opera')), e => e.number === 52008);
  await assert.rejects(n.scriviDecisioni(codifica('MNG', 'Extra', 'Getti in opera')), e => e.number === 52009);
  for (const fase of ['gen', 'tec', 'cespiti']) await assert.rejects(n.scriviDecisioni(codifica('MNG', fase, null)), e => e.number === 52010, fase);
  const lav = SCELTE_FINTE.lavorazioni[0];
  await assert.rejects(n.scriviDecisioni(codifica('MNG', lav.fase, lav.attivita)), e => e.number === 52007);
});

test('la copia del file SQL è uguale all\'originale delle Fatture', { skip: fs.existsSync(ORIGINALE_SQL) ? false : 'L: non raggiungibile da qui' }, () => {
  assert.equal(fs.readFileSync(FILE_SQL, 'utf8'), fs.readFileSync(ORIGINALE_SQL, 'utf8'));
});

test('l\'archivio vero: una interrogazione per azione, righe divise per insieme, scritture a blocchi', async () => {
  const chiamate = [];
  const interroga = async (testo, parametri) => {
    chiamate.push({ testo, parametri });
    if (testo.includes("N'giro' AS Insieme")) {
      return {
        righe: [
          { Insieme: 'giro', IdGiro: 7, Tipo: 'Straordinario', ApertoIl: new Date('2026-12-17T13:00:00Z'), AggiornatoIl: new Date('2026-12-17T13:30:00Z'), ChiusoIl: null, EsitoChiusura: null },
          { Insieme: 'coda', ...DATI.coda[0], DataFattura: new Date(`${DATI.coda[0].DataFattura}T00:00:00Z`), ArrivoIl: new Date(DATI.coda[0].ArrivoIl), RegistrataMatrix: 1 },
          { Insieme: 'sintesi', Chiave: DATI.coda[0].Chiave, Commessa: 'MNG', Fase: 'Strutture', Attivita: null, Lavorazione: null, FonteProposta: 'Registro', Righe: 1, Rosse: 0, Gialle: 1, Dubbio: 'dubbio: x' },
          { Insieme: 'precedente', IdEvento: '0000000A-0000-4000-8000-000000000001', IdGiro: 6, Chiave: DATI.coda[0].Chiave, NumeroLinea: 0, Tipo: 'Autorizzazione', Decisione: 'Autorizzata', Recepimento: 'Registrata', Quando: new Date('2026-12-10T09:00:00Z') },
        ],
      };
    }
    if (testo.includes('EXEC fatture.ScriviDecisione')) return { righe: [{ IdEvento: 'riga della procedura, senza Insieme' }, { Insieme: 'esito', Scritte: (testo.match(/EXEC /g) || []).length }] };
    return { righe: [] };
  };
  const arc = creaArchivioGiroFatture({ interroga });
  const q = await arc.quadro();
  assert.equal(chiamate.length, 1);
  assert.equal(q.giro.IdGiro, 7);
  assert.equal(q.giro.ApertoIl, '2026-12-17T13:00:00Z');
  assert.equal(q.coda[0].DataFattura, DATI.coda[0].DataFattura);
  assert.equal(q.coda[0].RegistrataMatrix, true);
  assert.deepEqual(q.sintesi, [{ Chiave: DATI.coda[0].Chiave, Commessa: 'MNG', Fase: 'Strutture', Attivita: null, Lavorazione: null, FonteProposta: 'Registro', Righe: 1, Rosse: 0, Gialle: 1, Dubbio: 'dubbio: x' }]);
  // B2 punto 4: le autorizzazioni registrate dei giri di prima, nella stessa interrogazione, in sola lettura.
  assert.equal(q.precedenti.length, 1);
  assert.equal(q.precedenti[0].IdEvento, '0000000a-0000-4000-8000-000000000001');
  assert.ok(chiamate[0].testo.includes("WHERE IdGiro <> @G AND Tipo = N'Autorizzazione' AND Recepimento = N'Registrata' AND Chiave IN (SELECT Chiave FROM fatture.VistaCoda"), chiamate[0].testo);
  assert.ok(!/\b(INSERT|UPDATE|DELETE|MERGE|EXEC)\b/.test(chiamate[0].testo));
  assert.deepEqual(chiamate[0].parametri.IdGiro, { tipo: 'Int', valore: null });
  const eventi = Array.from({ length: 150 }, (_, n) => ({
    IdEvento: crypto.randomUUID(), IdGiro: 7, Chiave: chiaveDi(n % 60), NumeroLinea: 0, Tipo: 'Autorizzazione', Commessa: null, Fase: null, Attivita: null,
    Lavorazione: null, Importo: null, Origine: null, Decisione: 'Rinviata', Motivo: null, Nota: 'x', Persona: 'P', IdPersona: 'p', Dispositivo: 'd',
  }));
  const scritte = await arc.scriviDecisioni(eventi);
  assert.equal(chiamate.length, 3);
  assert.equal(scritte, 150);
  assert.equal(EVENTI_PER_SCRITTURA, 100);
  assert.ok(chiamate[1].testo.includes('EXEC fatture.ScriviDecisione @IdEvento = @IdEvento_0, @IdGiro = @IdGiro_0'));
  assert.equal((chiamate[1].testo.match(/EXEC /g) || []).length, 100);
  assert.equal((chiamate[2].testo.match(/EXEC /g) || []).length, 50);
  assert.ok(chiamate[1].testo.includes('BEGIN TRANSACTION') && chiamate[1].testo.includes('COMMIT TRANSACTION'));
  assert.deepEqual(chiamate[1].parametri.NumeroLinea_0, { tipo: 'Int', valore: 0 });
  assert.ok(Object.keys(chiamate[1].parametri).length <= 2100);
});

test('id derivati: stessa azione stesso id, forma di uuid', () => {
  const a = idDerivato('11111111-1111-4111-8111-111111111111', 'X', 'Codifica', 0);
  assert.equal(a, idDerivato('11111111-1111-4111-8111-111111111111', 'X', 'Codifica', 0));
  assert.notEqual(a, idDerivato('11111111-1111-4111-8111-111111111111', 'X', 'Codifica', 1));
  assert.ok(ID_UUID.test(a), a);
});
