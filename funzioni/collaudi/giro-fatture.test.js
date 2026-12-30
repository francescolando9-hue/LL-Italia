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
//     autorizzazione insieme: 400 `due_conferme`; la codifica da sola: 3 eventi Confermata, da autorizzare;
//     autorizzata subito, senza aspettare il giro (23/12/2026): 1 evento; la stessa azione
//     di nuovo: 0, `gia`; una riga su tre: 409 `codifica_incompleta`; recepita: 409 `codifica_bloccata`;
//   - i4 (registrata in Matrix) ricodificata: 409 `codifica_bloccata`; autorizzata: 1 evento;
//     i9 (codifica non arrivata) autorizzata: 409 `codifica_non_visibile`; i51 (dal consuntivo, senza
//     lavorazione) autorizzata: 1 evento;
//   - chi codifica (Lavora) su i6 «a tutta la fattura»: 1 evento, NumeroLinea 0, Origine Scritta,
//     Importo = imponibile; autorizzare: 403 `non_autorizza`;
//   - blocco senza `cosa`: 400; `codifica` su tutte le 60, dopo i2 codificata e i4 non autorizzata: 24
//     fatte (20 da autorizzare, 4 automatiche fra le autorizzate), 36 saltate (23 già codificate, 13
//     fuori dai blocchi ammessi), solo eventi Codifica; poi `autorizza` su tutte, senza aspettare il giro
//     (23/12/2026): 36 fatte (15 + le 21 codificate nell'app), 24 saltate (1 non visibile, 13 da codificare,
//     10 già decise), solo eventi Autorizzazione; restano da fare 14;
//   - «Da pagare» prima della registrazione: 9 (le automatiche), 36 in registrazione; dopo il giro 45;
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
//     (8 oggetti con VistaFasiAmmesse, tutti nei GRANT SELECT), scrive solo con le 2 procedure (nei GRANT EXECUTE),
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
  creaGiroFatture, idDerivato, ID_UUID, BLOCCHI_IN_BLOCCO, NOTIFICA_CHIUSURA, AZIONI_GIRO_FATTURE, codificaVista, statoFattura,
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
  { nome: 'Persona Entrambe', ufficio: '', tipo: 'persona', moduli: ['giro-fatture', 'validazione-fatture'], ruoli: [], scriviLivelli: true, livelli: { 'giro-fatture': 'supervisiona', 'validazione-fatture': 'supervisiona' }, caselle: [] },
  { nome: 'Persona Codifica', ufficio: '', tipo: 'persona', moduli: ['giro-fatture'], ruoli: [] },
  { nome: 'Persona Contabilita', ufficio: '', tipo: 'persona', moduli: ['da-pagare'], ruoli: [] },
  { nome: 'Persona Altra', ufficio: '', tipo: 'persona', moduli: ['bolle'], ruoli: [] },
];

async function ambiente({ archivio = creaArchivioGiroFattureFinto({ ora: () => orologio }), statoFatture = null } = {}) {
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
  const giro = creaGiroFatture({ identita, archivio, copie, notifiche, token: TOKEN, ora: () => orologio, statoFatture });
  const manda = (dev, azione, parametri) => giro.gestisci(richiesta(dev, azione, parametri), { registra: (p, e) => registro.push(`${p}: ${e && e.message}`) });
  // Come fa l'app: con un'autorizzazione e col blocco viaggia la codifica vista a video, letta adesso dal giro. Chi
  // prova una codifica vista prima, o mancante, la passa da sé (`vista`, `fatture`) o usa `manda`.
  const chiedi = async (dev, azione, parametri = {}) => {
    const blocco = azione === 'blocco' && Array.isArray(parametri.chiavi);
    const aut = azione === 'decidi' && parametri.decisione === 'Autorizzata' && parametri.vista === undefined;
    if (!blocco && !aut) return manda(dev, azione, parametri);
    const fatture = (await manda(dev, 'giro')).corpo.fatture || [];
    const codificaDi = k => (fatture.find(f => f.chiave === k) || { codifica: [] }).codifica;
    const dubbioDi = k => (fatture.find(f => f.chiave === k) || { dubbio: '' }).dubbio;
    if (aut) return manda(dev, azione, { ...parametri, vista: codificaDi(parametri.chiave), dubbio: dubbioDi(parametri.chiave) });
    const { chiavi, ...altri } = parametri;
    return manda(dev, azione, { ...altri, fatture: chiavi.map(k => ({ chiave: k, codifica: codificaDi(k), dubbio: dubbioDi(k) })) });
  };
  const registra = async (dev, persona) => {
    const c = await accesso.gestisci(richiesta(dev, 'chiedi', { nome: `PC ${dev.id}`, tipo: 'pc', idDispositivo: `disp-${dev.id}-0001` }));
    assert.equal(c.corpo.esito, 'in_attesa', JSON.stringify(c.corpo));
    const a = await accesso.gestisci(richiesta(F, 'abilita', { dispositivo: dev.impronta, codice: c.corpo.codice, persona }));
    assert.equal(a.corpo.esito, 'ok', JSON.stringify(a.corpo));
  };
  const AM = nuovoDispositivo('AM'); await registra(AM, 'amministratore-di-prova');
  const FR = nuovoDispositivo('FR'); await registra(FR, 'persona-autorizza');
  const EN = nuovoDispositivo('EN'); await registra(EN, 'persona-entrambe');
  const CO = nuovoDispositivo('CO'); await registra(CO, 'persona-codifica');
  const RB = nuovoDispositivo('RB'); await registra(RB, 'persona-contabilita');
  const AL = nuovoDispositivo('AL'); await registra(AL, 'persona-altra');
  const NR = nuovoDispositivo('NR');
  return { chiedi, manda, archivio, avvisi, registro, AM, EN, FR, CO, RB, AL, NR };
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
  assert.deepEqual([n.daFare, n.daCodificare, n.daAutorizzare, n.autorizzate, n.nonAutorizzate, n.rinviate], [55, 38, 17, 5, 0, 0]);
  assert.equal(n.inAttesa, undefined);
  assert.equal(n.daCodificare + n.daAutorizzare + n.autorizzate + n.nonAutorizzate + n.rinviate, n.fatture);
  assert.deepEqual(['daCodificare', 'daAutorizzare', 'autorizzate', 'daFare'].map(k => r.corpo.perSocieta.reduce((t, s) => t + s[k], 0)), [38, 17, 5, 55]);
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
  assert.deepEqual([cod2.corpo.fattura.stato, cod2.corpo.fattura.decisione, cod2.corpo.fattura.bloccata, cod2.corpo.fattura.daFare, cod2.corpo.fattura.aspettaGiro], ['da-autorizzare', null, false, true, true]);
  const di = await a.chiedi(a.FR, 'decidi', par);
  assert.equal(di.corpo.scritte, 0);
  assert.equal(di.corpo.gia, true);
  assert.equal(a.archivio.stato.decisioni.length, 3);
  // Codifica data e non ancora registrata: si autorizza subito (Francesco, 23/12/2026).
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
  assert.deepEqual([cod.corpo.fattura.stato, cod.corpo.fattura.daFare], ['da-autorizzare', true]);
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
  // Prima che il giro la registri si può anche non autorizzare o rinviare.
  const k13 = chiaveDi(13);
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k13, codifica: [cod] })).corpo.fattura.stato, 'da-autorizzare');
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
// (38, 17, 5), nessuna delle 22 già codificate si vede né si autorizza, nessuna si ricodifica.
test('righe senza la codifica decisa: gli stati reggono e non si autorizza né si ricodifica', async () => {
  const dati = giroInventato();
  for (const r of dati.righe) if (['Registro', 'StoriaConsuntivo'].includes(r.FonteProposta)) Object.assign(r, { Commessa: null, Fase: null, Attivita: null, Lavorazione: null, FonteProposta: null, Motivo: null });
  const a = await ambiente({ archivio: creaArchivioGiroFattureFinto({ dati, ora: () => orologio }) });
  const g = (await a.chiedi(a.FR, 'giro')).corpo;
  assert.deepEqual([g.numeri.daCodificare, g.numeri.daAutorizzare, g.numeri.autorizzate], [38, 17, 5]);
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
  const vista = i => (({ codifica, dubbio }) => ({ chiave: chiaveDi(i), codifica, dubbio }))(g.fatture.find(f => f.chiave === chiaveDi(i)));
  for (const i of [2, 3]) for (const r of a.archivio.stato.righe.filter(x => x.Chiave === chiaveDi(i))) r.Commessa = 'MNG';
  const cod = await a.manda(a.FR, 'blocco', { idEvento: uuid(), cosa: 'codifica', fatture: [vista(2), vista(5)] });
  assert.deepEqual([cod.corpo.fatte, cod.corpo.saltate], [[chiaveDi(5)], [{ chiave: chiaveDi(2), motivo: 'codifica_cambiata' }]]);
  const aut = await a.manda(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', fatture: [vista(3), vista(1)] });
  assert.deepEqual([aut.corpo.fatte, aut.corpo.saltate], [[chiaveDi(1)], [{ chiave: chiaveDi(3), motivo: 'codifica_cambiata' }]]);
  const una = await a.manda(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(3), decisione: 'Autorizzata', vista: vista(3).codifica, dubbio: vista(3).dubbio });
  assert.deepEqual([una.stato, una.corpo.esito], [409, 'codifica_cambiata']);
  const proposta2 = await a.manda(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica: righeDi(2).map(propostaDi), vista: vista(2).codifica, dubbio: vista(2).dubbio });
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
  assert.deepEqual([nn.daCodificare, nn.daAutorizzare, nn.autorizzate, nn.nonAutorizzate, nn.daFare], [13, 37, 9, 1, 50]);
  assert.equal(nn.daCodificare + nn.daAutorizzare + nn.autorizzate + nn.nonAutorizzate + nn.rinviate, nn.fatture);
  const z = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', chiavi: tutte });
  assert.deepEqual([z.corpo.fatte.length, z.corpo.scritte, z.corpo.saltate.length], [36, 36, 24]);
  assert.deepEqual(['codifica_non_visibile', 'da_codificare', 'gia_decisa', 'decisione_cambiata'].map(m => conta(z, m)), [1, 13, 9, 1]);
  assert.ok(a.archivio.stato.decisioni.slice(dopoCodifiche).every(d => d.Tipo === 'Autorizzazione' && d.Decisione === 'Autorizzata'));

  const p1 = await a.chiedi(a.RB, 'da-pagare');
  assert.equal(p1.stato, 200, JSON.stringify(p1.corpo));
  assert.equal(p1.corpo.righe.length, 9);
  assert.equal(p1.corpo.inRegistrazione, 36);
  // Il giro delle Fatture registra tutto in un passaggio: codifiche e autorizzazioni.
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
  // Si scrive coi parametri delle procedure, né uno in più né uno in meno. `CodificaVista` è della procedura nuova delle
  // Fatture (23/12/2026 09:07), facoltativo e in coda: finché la copia del file SQL è quella di prima qui si aggiunge.
  assert.deepEqual([...SCRITTE.DecisioniApp].sort(), [...new Set([...parametriDellaProcedura(PROCEDURE.DecisioniApp), 'CodificaVista'])].sort());
  assert.equal(SCRITTE.DecisioniApp[17], 'CodificaVista');
  assert.deepEqual([...SCRITTE.RichiesteGiro].sort(), parametriDellaProcedura(PROCEDURE.RichiesteGiro).sort());
  assert.equal(SCRITTE.DecisioniApp.length, 18);
  assert.equal(SCRITTE.RichiesteGiro.length, 5);
});

test('lo schema delle Fatture: l\'app legge ciò che le è concesso e scrive solo con le procedure', async () => {
  const concessi = concessiA('fatture_app');
  const letti = [...new Set(Object.values(VISTE))];
  assert.equal(letti.length, 8);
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
    [52008, 400, 'fase_non_valida'], [52009, 400, 'fase_non_valida'], [52010, 400, 'fase_non_valida'], [52013, 400, 'fase_non_valida'],
    [52014, 409, 'gia_decisa'], [52015, 409, 'codifica_autorizzata'], [52016, 409, 'codifica_cambiata'], [52017, 503, 'occupato'], [52099, 502, 'scrittura_rifiutata']];
  for (const [n, stato, esito] of attesi) {
    const a = await ambiente({ archivio: conNumero(n) });
    const r = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(11), decisione: 'Rinviata', nota: 'x' });
    assert.equal(r.stato, stato, `${n}: ${JSON.stringify(r.corpo)}`);
    assert.equal(r.corpo.esito, esito, String(n));
  }
  // Il finto fa gli stessi controlli della procedura: una riga che non c'è dà 52005.
  const numeri = async (arc, eventi) => (await arc.scriviDecisioni(eventi)).errori.map(x => x.errore.number);
  const f = creaArchivioGiroFattureFinto({ ora: () => orologio });
  assert.deepEqual(await numeri(f, [{ IdEvento: uuid(), IdGiro: 7, Chiave: chiaveDi(2), NumeroLinea: 99, Tipo: 'Autorizzazione', Decisione: 'Rinviata', Nota: 'x', Persona: 'P', IdPersona: 'p' }]), [52005]);
  // E lo schema in esercizio su LLItaliaDati dal 18/12/2026 16:1x: 52008, 52009 e 52010; la fase
  // generale su un cantiere si ferma prima del controllo della terna, come nella procedura.
  const n = creaArchivioGiroFattureFinto({ ora: () => orologio });
  const codifica = (Commessa, Fase, Attivita, Lavorazione = null) => [{ IdEvento: uuid(), IdGiro: 7, Chiave: chiaveDi(2), NumeroLinea: 0, Tipo: 'Codifica', Commessa, Fase, Attivita, Lavorazione, Origine: 'Scritta', Persona: 'P', IdPersona: 'p' }];
  assert.deepEqual(await numeri(n, codifica('UFF', 'gen', 'Getti in opera')), [52008]);
  assert.deepEqual(await numeri(n, codifica('MNG', 'Extra', 'Getti in opera')), [52009]);
  for (const fase of ['gen', 'tec', 'cespiti']) assert.deepEqual(await numeri(n, codifica('MNG', fase, null)), [52010], fase);
  const lav = SCELTE_FINTE.lavorazioni[0];
  assert.deepEqual(await numeri(n, codifica('MNG', lav.fase, lav.attivita)), [52007]);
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
          { Insieme: 'sintesi', Chiave: DATI.coda[0].Chiave, Commessa: 'MNG', Fase: 'Strutture', Attivita: null, Lavorazione: null, FonteProposta: 'Registro', Righe: 1, Linee: '1', Rosse: 0, Gialle: 1, Dubbio: 'dubbio: x' },
          { Insieme: 'precedente', IdEvento: '0000000A-0000-4000-8000-000000000001', IdGiro: 6, Chiave: DATI.coda[0].Chiave, NumeroLinea: 0, Tipo: 'Autorizzazione', Decisione: 'Autorizzata', Recepimento: 'Registrata', Quando: new Date('2026-12-10T09:00:00Z') },
        ],
      };
    }
    if (testo.includes('EXEC fatture.ScriviDecisione')) {
      const per = new Map();
      for (const x of JSON.parse(parametri.Eventi)) per.set(x.Gruppo, (per.get(x.Gruppo) || 0) + 1);
      return { righe: [{ IdEvento: 'riga della procedura, senza Insieme' }, ...[...per].map(([Gruppo, Scritte]) => ({ Insieme: 'esito', Gruppo, Scritte, Numero: null, Messaggio: null }))] };
    }
    return { righe: [] };
  };
  const arc = creaArchivioGiroFatture({ interroga });
  const q = await arc.quadro();
  assert.equal(chiamate.length, 1);
  assert.equal(q.giro.IdGiro, 7);
  assert.equal(q.giro.ApertoIl, '2026-12-17T13:00:00Z');
  assert.equal(q.coda[0].DataFattura, DATI.coda[0].DataFattura);
  assert.equal(q.coda[0].RegistrataMatrix, true);
  assert.deepEqual(q.sintesi, [{ Chiave: DATI.coda[0].Chiave, Commessa: 'MNG', Fase: 'Strutture', Attivita: null, Lavorazione: null, FonteProposta: 'Registro', Righe: 1, Linee: '1', Rosse: 0, Gialle: 1, Dubbio: 'dubbio: x' }]);
  assert.ok(chiamate[0].testo.includes("STRING_AGG(CONVERT(nvarchar(max), NumeroLinea), N',') WITHIN GROUP (ORDER BY NumeroLinea) AS Linee"));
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
  const r = await arc.scriviDecisioni(eventi);
  assert.equal(chiamate.length, 3);
  assert.deepEqual(r, { scritte: 150, errori: [] });
  assert.equal(EVENTI_PER_SCRITTURA, 100);
  // Un parametro solo, in JSON; 150 eventi di 60 fatture (30 da 3, 30 da 2): 100 nella prima richiesta, 50 nella seconda,
  // e nessuna fattura in tutte e due.
  const mandati = chiamate.slice(1).map(c => JSON.parse(c.parametri.Eventi));
  assert.deepEqual(chiamate.slice(1).map(c => Object.keys(c.parametri)), [['Eventi'], ['Eventi']]);
  assert.equal(mandati[0].length + mandati[1].length, 150);
  assert.ok(mandati[0].length <= 100);
  assert.deepEqual(mandati[0].filter(x => mandati[1].some(y => y.Chiave === x.Chiave)), []);
  assert.deepEqual([mandati[0][0].N, mandati[0][0].Gruppo, mandati[0][0].NumeroLinea, mandati[0][0].Motivo], [0, 0, 0, null]);
  assert.ok(chiamate[1].testo.includes('EXEC fatture.ScriviDecisione @IdEvento = @IdEvento, @IdGiro = @IdGiro'));
  assert.ok(chiamate[1].testo.includes('BEGIN TRANSACTION') && chiamate[1].testo.includes('COMMIT TRANSACTION') && chiamate[1].testo.includes('ROLLBACK TRANSACTION'));
});

// Consegna del Responsabile App, 23/12/2026 09:07: la codifica vista e una transazione per fattura.
// PREVISIONE, scritta prima di girarli.
//   richieste: fatture da 60, 50 e 130 righe → [60], [50], [130]: mai a metà, e quella da 130 intera in una richiesta;
//   vuoto resta vuoto, assente resta NULL; un errore di una fattura sta solo su di lei; cade la seconda richiesta: la
//   prima resta scritta, le altre due hanno l'errore e non si tenta la terza; cade la prima: errore di tutta la chiamata.
test('scritture: una fattura non si divide mai, il testo vuoto resta vuoto, gli errori sono per fattura', async () => {
  const ev = (i, n, altro = {}) => ({ IdEvento: uuid(), IdGiro: 7, Chiave: chiaveDi(i), NumeroLinea: n, Tipo: 'Codifica', Commessa: 'CED', Persona: 'P', IdPersona: 'p', ...altro });
  const divisa = (i, righe) => Array.from({ length: righe }, (_, n) => ev(i, n + 1));
  const eventi = [...divisa(0, 60), ...divisa(1, 50), ...divisa(2, 130)];
  const prova = async (rispondi) => {
    const mandati = [];
    const arc = creaArchivioGiroFatture({ interroga: async (testo, p) => { const e = JSON.parse(p.Eventi); mandati.push(e); return rispondi(e, mandati.length); } });
    return { mandati, arc };
  };
  const bene = e => ({ righe: [...new Set(e.map(x => x.Gruppo))].map(Gruppo => ({ Insieme: 'esito', Gruppo, Scritte: e.filter(x => x.Gruppo === Gruppo).length, Numero: null })) });
  const a = await prova(bene);
  assert.deepEqual(await a.arc.scriviDecisioni(eventi), { scritte: 240, errori: [] });
  assert.deepEqual(a.mandati.map(e => [e.length, new Set(e.map(x => x.Chiave)).size]), [[60, 1], [50, 1], [130, 1]]);
  // Vuoto e assente.
  const b = await prova(bene);
  await b.arc.scriviDecisioni([ev(0, 0, { CodificaVista: '' }), ev(1, 0, { CodificaVista: 'x' }), ev(2, 0, { Nota: '' })]);
  assert.deepEqual(b.mandati[0].map(x => [x.CodificaVista, x.Nota]), [['', null], ['x', null], [null, null]]);
  // Una rifiutata fra tre.
  const c = await prova(e => ({ righe: bene(e).righe.map(r => (r.Gruppo === 1 ? { ...r, Scritte: 0, Numero: 52016, Messaggio: 'cambiata' } : r)) }));
  const rc = await c.arc.scriviDecisioni([ev(0, 0), ev(1, 0), ev(2, 0)]);
  assert.deepEqual([rc.scritte, rc.errori.map(x => [x.chiave, x.errore.number, x.errore.casoDatabase, x.errore.message])], [2, [[chiaveDi(1), 52016, 'scrittura_rifiutata', 'cambiata']]]);
  // La rete cade alla seconda richiesta, o alla prima.
  const cade = quale => (e, n) => { if (n === quale) throw new Error('rete'); return bene(e); };
  const d = await prova(cade(2));
  const rd = await d.arc.scriviDecisioni(eventi);
  assert.deepEqual([rd.scritte, rd.errori.map(x => [x.chiave, x.errore.casoDatabase]), d.mandati.length], [60, [[chiaveDi(1), 'dato_non_disponibile'], [chiaveDi(2), 'dato_non_disponibile']], 2]);
  await assert.rejects((await prova(cade(1))).arc.scriviDecisioni(eventi), e => e.casoDatabase === 'dato_non_disponibile');
  // Un esito che manca non conta come scritto.
  const f = await prova(() => ({ righe: [] }));
  assert.equal((await f.arc.scriviDecisioni([ev(0, 0)])).errori.length, 1);
});

//   vista: dal giro ''; codificata, l'id di quell'evento; corretta, il secondo; divisa in tre, uno dei tre con l'ora
//   massima; divisa e corretta, la correzione; rifiutata dal giro e codificata di nuovo, la nuova; codificata in un giro
//   chiuso, ''. Codifiche, «Non autorizzare» e «Rinvia» non la mandano.
test('CodificaVista: quale evento si manda, scheda e blocco', async () => {
  for (const inBlocco of [false, true]) {
    const a = await ambiente({ archivio: conOrologio() });
    const { stato } = a.archivio;
    const mandati = [];
    const scrivi = a.archivio.scriviDecisioni;
    a.archivio.scriviDecisioni = async (eventi) => { mandati.push(...eventi); return scrivi(eventi); };
    const autorizza = async (i) => {
      const r = inBlocco ? await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', chiavi: [chiaveDi(i)] })
        : await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(i), decisione: 'Autorizzata' });
      assert.deepEqual([r.stato, r.corpo.scritte], [200, 1], `i${i} ${JSON.stringify(r.corpo.saltate || r.corpo.esito)}`);
      return mandati[mandati.length - 1].CodificaVista;
    };
    const codifica = (i, lista) => a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(i), codifica: lista });
    const diverse = i => righeDi(i).map((r, n) => TUTTA(n % 2 ? 'BOS' : 'CED', r.NumeroLinea));
    const cod = i => stato.decisioni.filter(d => d.Chiave === chiaveDi(i) && d.Tipo === 'Codifica');
    assert.equal(await autorizza(1), '', 'dal giro');
    await codifica(2, [TUTTA('CED')]); await codifica(2, [TUTTA('BOS')]);
    assert.equal(await autorizza(2), cod(2)[1].IdEvento, 'corretta: la seconda');
    await codifica(5, diverse(5));
    const tre = cod(5);
    assert.ok(tre.length > 2);
    const vista = await autorizza(5);
    assert.equal(vista, tre[tre.length - 1].IdEvento, 'divisa: l\'ultima per ora');
    await codifica(8, diverse(8)); await codifica(8, [TUTTA('CED')]);
    assert.equal(await autorizza(8), cod(8).find(d => d.NumeroLinea === 0).IdEvento, 'divisa e corretta');
    await codifica(6, [TUTTA('CED')]);
    a.archivio.registra({ rifiuta: d => (d.Chiave === chiaveDi(6) ? 'No' : null) });
    await codifica(6, [TUTTA('BOS')]);
    assert.equal(await autorizza(6), cod(6)[1].IdEvento, 'rifiutata e codificata di nuovo');
    // Codificata in un giro di prima, e di nuovo in coda già codificata: per questo giro viene dal giro.
    stato.decisioni.push({ ...cod(2)[0], IdEvento: uuid(), Chiave: chiaveDi(3), IdGiro: 6, Recepimento: 'Registrata', Quando: '2026-12-10T08:00:00.000Z' });
    assert.equal(await autorizza(3), '', 'giro di prima');
    // Registrata in Matrix con l'ultima codifica dell'app rifiutata dal giro: si autorizza, e l'evento visto è quello rifiutato
    // (la procedura guarda gli eventi «recepiti o no»: col testo vuoto la rifiuterebbe sempre).
    const no = { ...cod(2)[0], IdEvento: uuid(), Chiave: chiaveDi(4), Recepimento: 'Rifiutata', MotivoRifiuto: 'No' };
    stato.decisioni.push(no);
    assert.equal(stato.coda.find(c => c.Chiave === chiaveDi(4)).RegistrataMatrix, true);
    assert.equal(await autorizza(4), no.IdEvento, 'rifiutata, registrata in Matrix');
    await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(9), decisione: 'Rinviata', nota: 'x' });
    await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(11), decisione: 'NonAutorizzata', motivo: 'x' });
    assert.deepEqual(mandati.filter(e => 'CodificaVista' in e && e.Decisione !== 'Autorizzata'), []);
  }
});
test('CodificaVista: due codifiche nello stesso secondo si distinguono al millesimo', async () => {
  // Gli id sono al contrario dell'ora: chi ordinasse per id, o per l'ora troncata al secondo, prenderebbe la prima.
  let t = orologio;
  const a = await ambiente({ archivio: creaArchivioGiroFattureFinto({ ora: () => { t += 5; return t; } }) });
  await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica: [TUTTA('CED')] });
  await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica: [TUTTA('BOS')] });
  const [una, due] = a.archivio.stato.decisioni;
  una.IdEvento = 'ffffffff-0000-4000-8000-000000000001'; due.IdEvento = '00000000-0000-4000-8000-000000000002';
  const q = await a.archivio.quadro();
  assert.equal(q.decisioni[0].Quando, q.decisioni[1].Quando);
  assert.equal(codificaVista(q, chiaveDi(2)), due.IdEvento);
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), decisione: 'Autorizzata' })).corpo.scritte, 1);
});

//   Fra la lettura e la scrittura passa la scelta di un'altra persona: scheda 409/409/409/503, blocco di tre con la seconda
//   rifiutata due fatte e una saltata col motivo. Poi si riprova con lo stesso id: le fatte restano fatte, una volta sola.
test('due persone nello stesso istante: si ferma solo quella fattura, scheda e blocco', async () => {
  const chiavi = [2, 5, 8].map(chiaveDi);
  const altra = { IdGiro: 7, Persona: 'Altra', IdPersona: 'altra', Dispositivo: 'd' };
  const correzione = () => ({ ...altra, IdEvento: uuid(), Chiave: chiavi[1], NumeroLinea: 0, Tipo: 'Codifica', Commessa: 'BOS', Fase: L0.fase, Attivita: L0.attivita, Lavorazione: L0.codice, Origine: 'Corretta' });
  const aut = () => ({ ...altra, IdEvento: uuid(), Chiave: chiavi[1], NumeroLinea: 0, Tipo: 'Autorizzazione', Decisione: 'Autorizzata' });
  const casi = [
    ['gia_decisa', 409, 'autorizza', arc => arc.transazione([aut()])],
    ['codifica_cambiata', 409, 'autorizza', arc => arc.transazione([correzione()])],
    ['occupato', 503, 'autorizza', arc => arc.occupate.add(chiavi[1])],
    ['codifica_autorizzata', 409, 'codifica', arc => arc.transazione([aut()])],
    ['occupato', 503, 'codifica', arc => arc.occupate.add(chiavi[1])],
  ];
  for (const [motivo, stato, cosa, intanto] of casi) {
    for (const inBlocco of [false, true]) {
      const nome = `${motivo} ${cosa} ${inBlocco ? 'blocco' : 'scheda'}`;
      const a = await ambiente({ archivio: conOrologio() });
      if (cosa === 'autorizza') await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'codifica', chiavi });
      const partenza = a.archivio.stato.decisioni.length;
      const scrivi = a.archivio.scriviDecisioni;
      let passata = 0;
      a.archivio.scriviDecisioni = async (eventi) => { a.archivio.scriviDecisioni = scrivi; intanto(a.archivio); passata = a.archivio.stato.decisioni.length; return scrivi(eventi); };
      const idEvento = uuid();
      if (!inBlocco) {
        const r = await a.chiedi(a.FR, 'decidi', { idEvento, chiave: chiavi[1], ...(cosa === 'autorizza' ? { decisione: 'Autorizzata' } : { codifica: [TUTTA('CED')] }) });
        assert.deepEqual([r.stato, r.corpo.esito, a.archivio.stato.decisioni.length], [stato, motivo, passata], nome);
        continue;
      }
      const parametri = { idEvento, cosa, chiavi };
      const r = await a.chiedi(a.FR, 'blocco', parametri);
      assert.deepEqual([r.stato, r.corpo.fatte, r.corpo.saltate], [200, [chiavi[0], chiavi[2]], [{ chiave: chiavi[1], motivo }]], nome);
      const mie = () => a.archivio.stato.decisioni.slice(partenza).filter(d => d.IdPersona !== 'altra').map(d => d.Chiave);
      assert.equal(mie().includes(chiavi[1]), false, nome);
      assert.equal(mie().length, r.corpo.scritte, nome);
      if (motivo !== 'occupato') continue;
      // «Riprova» con lo stesso id, tutte e tre: due già fatte, una scritta adesso.
      a.archivio.occupate.clear();
      const quante = mie().length;
      const di = await a.chiedi(a.FR, 'blocco', parametri);
      assert.deepEqual([[...di.corpo.fatte].sort(), di.corpo.saltate], [[...chiavi].sort(), []], nome);
      assert.equal(mie().length, quante + di.corpo.scritte, nome);
      assert.deepEqual([...new Set(mie().slice(quante))], [chiavi[1]], nome);
    }
  }
});

//   Una fattura divisa e rifiutata sull'ultima riga: nessun evento, le altre scritte.
test('una fattura divisa rifiutata a metà non lascia righe scritte', async () => {
  const arc = conOrologio();
  const ev = (i, n, Commessa) => ({ IdEvento: uuid(), IdGiro: 7, Chiave: chiaveDi(i), NumeroLinea: n, Tipo: 'Codifica', Commessa, Fase: L0.fase, Attivita: L0.attivita, Lavorazione: L0.codice, Origine: 'Scritta', Persona: 'P', IdPersona: 'p' });
  const r = await arc.scriviDecisioni([ev(2, 1, 'CED'), ev(2, 2, 'CED'), ev(2, 3, 'SNZ'), ev(5, 0, 'CED')]);
  assert.deepEqual([r.scritte, r.errori.map(x => [x.chiave, x.errore.number]), arc.stato.decisioni.map(d => d.Chiave)], [1, [[chiaveDi(2), 52006]], [chiaveDi(5)]]);
});

// ---------------------------------------------------------------------------------------------
// Francesco, 23/12/2026, «Sì, toglila»: si autorizza appena la codifica è data, senza aspettare il giro.
// PREVISIONE, scritta prima di girarli; sul codice di 52af640 rossi tutti salvo dove si dice.
// L'orologio dell'archivio va avanti di un secondo a ogni scrittura: gli eventi si ordinano per istante.
const conOrologio = (opzioni = {}) => { let t = orologio; return creaArchivioGiroFattureFinto({ ...opzioni, ora: () => { t += 1000; return t; } }); };
const L0 = SCELTE_FINTE.lavorazioni[0];
const TUTTA = (commessa, n = 0) => ({ numeroLinea: n, commessa, fase: L0.fase, attivita: L0.attivita, lavorazione: L0.codice });
const vedi = (f, ...campi) => campi.map(k => f[k]);

// Caso 1: due eventi distinti, prima la codifica e poi l'autorizzazione; al contrario la seconda si rifiuta.
test('caso 1: codifico e autorizzo di seguito, una per una e in blocco', async () => {
  const a = await ambiente({ archivio: conOrologio() });
  const stato = a.archivio.stato;
  const k6 = chiaveDi(6);
  const primaDellaCodifica = await a.manda(a.FR, 'decidi', { idEvento: uuid(), chiave: k6, decisione: 'Autorizzata', vista: [{ ...TUTTA('CED'), righe: 7, linee: [1, 2, 3, 4, 5, 6, 7] }], dubbio: '' });
  assert.deepEqual([primaDellaCodifica.stato, primaDellaCodifica.corpo.esito, stato.decisioni.length], [409, 'codifica_incompleta', 0]);
  await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k6, codifica: [TUTTA('CED')] });
  await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k6, decisione: 'Autorizzata' });
  assert.deepEqual(stato.decisioni.map(d => [d.Tipo, d.Decisione, d.Recepimento]), [['Codifica', null, 'Nuova'], ['Autorizzazione', 'Autorizzata', 'Nuova']]);
  assert.ok(stato.decisioni[0].Quando < stato.decisioni[1].Quando && stato.decisioni[0].IdEvento !== stato.decisioni[1].IdEvento);
  const chiavi = [2, 5, 8].map(chiaveDi);
  const cod = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'codifica', chiavi });
  const aut = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', chiavi });
  assert.deepEqual([cod.corpo.fatte, aut.corpo.fatte, aut.corpo.saltate, aut.corpo.scritte], [chiavi, chiavi, [], 3]);
  for (const k of chiavi) {
    const miei = stato.decisioni.filter(d => d.Chiave === k);
    assert.equal(miei[miei.length - 1].Tipo, 'Autorizzazione', k);
    assert.ok(miei.length >= 2 && miei.slice(0, -1).every(d => d.Tipo === 'Codifica' && d.Quando < miei[miei.length - 1].Quando), k);
  }
});

// Caso 2, nei tre modi in cui può arrivare l'autorizzazione sotto cui il giro rifiuta la codifica: registrata (il giro
// di prima di f47f79d), rifiutata anche lei (f47f79d), ancora da recepire. A video non cambia niente fra i tre.
test('caso 2: la codifica rifiutata dal giro fa cadere l\'autorizzazione già data', async () => {
  const MOTIVO = 'Commessa chiusa per questa società';
  for (const autorizzazione of ['Registrata', 'Rifiutata', 'Nuova']) {
    const a = await ambiente({ archivio: conOrologio() });
    const stato = a.archivio.stato;
    const k = chiaveDi(2);
    await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k, codifica: righeDi(2).map(propostaDi) });
    await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k, decisione: 'Autorizzata' });
    // Una riga rifiutata su tre basta.
    for (const d of stato.decisioni) {
      if (d.Tipo === 'Autorizzazione') Object.assign(d, { Recepimento: autorizzazione, MotivoRifiuto: autorizzazione === 'Rifiutata' ? `codifica della stessa fattura rifiutata: ${MOTIVO}` : null });
      else Object.assign(d, d.NumeroLinea === 2 ? { Recepimento: 'Rifiutata', MotivoRifiuto: MOTIVO } : { Recepimento: 'Registrata' });
    }
    const f = (await a.chiedi(a.FR, 'scheda', { chiave: k })).corpo.fattura;
    assert.deepEqual(vedi(f, 'stato', 'daFare', 'decisione', 'decaduta', 'registrazione', 'motivoRifiuto', 'bloccata'), ['da-codificare', true, null, true, 'rifiutata', MOTIVO, false], autorizzazione);
    const no = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k, decisione: 'Autorizzata' });
    assert.deepEqual([no.stato, no.corpo.esito], [409, 'codifica_rifiutata'], autorizzazione);
    const nb = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', chiavi: [k] });
    assert.deepEqual([nb.corpo.fatte, nb.corpo.saltate], [[], [{ chiave: k, motivo: 'codifica_rifiutata' }]], autorizzazione);
    // Col giro corretto l'autorizzazione è rifiutata con la sua codifica; finché non lo è la procedura nuova la conta (52015).
    if (autorizzazione !== 'Rifiutata') {
      const ferma = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k, codifica: [TUTTA('CED')] });
      assert.deepEqual([ferma.stato, ferma.corpo.esito], [409, 'codifica_autorizzata'], autorizzazione);
      Object.assign(stato.decisioni.find(d => d.Tipo === 'Autorizzazione'), { Recepimento: 'Rifiutata', MotivoRifiuto: MOTIVO });
    }
    // Codificata di nuovo: l'autorizzazione di prima non torna, ne serve una nuova.
    const di = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k, codifica: [TUTTA('CED')] });
    assert.deepEqual(vedi(di.corpo.fattura, 'stato', 'decisione', 'registrazione'), ['da-autorizzare', null, 'in-registrazione'], autorizzazione);
    const si = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k, decisione: 'Autorizzata' });
    assert.deepEqual([si.corpo.scritte, ...vedi(si.corpo.fattura, 'stato', 'decaduta')], [1, 'autorizzata', false], autorizzazione);
  }
});

// Registrata in Matrix (Fatture, 23/12/2026 09:39, punto 2; `Nuova` del Responsabile App, 09:40): la codifica non si rifà, quindi
// una dell'app rifiutata non fa cadere l'autorizzazione. Se no la fattura torna da autorizzare e il secondo tentativo prende
// 52014, senza uscita. PREVISIONE su 8cacc92: rosse le tre con Matrix (decade in tutti e tre i casi), verdi le tre senza.
for (const matrix of [true, false]) {
  for (const autorizzazione of ['Registrata', 'Nuova', 'Rifiutata']) {
    test(`codifica dell'app rifiutata e autorizzazione ${autorizzazione}, ${matrix ? 'registrata in Matrix' : 'non in Matrix'}`, async () => {
      const a = await ambiente({ archivio: conOrologio() });
      const { stato } = a.archivio;
      const k = chiaveDi(2);
      const manda = p => a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k, ...p });
      await manda({ codifica: [TUTTA('BOS')] });
      if (matrix) {
        // La contabilità la registra intanto; il giro rifiuta la codifica dell'app, poi si autorizza.
        a.archivio.registra({ rifiuta: () => 'già registrata in Matrix' });
        stato.coda.find(c => c.Chiave === k).RegistrataMatrix = true;
        for (const r of stato.righe.filter(x => x.Chiave === k)) r.FonteProposta = 'Registro';
      }
      assert.equal((await manda({ decisione: 'Autorizzata' })).corpo.scritte, 1);
      for (const d of stato.decisioni.filter(x => x.Tipo === 'Codifica')) Object.assign(d, { Recepimento: 'Rifiutata', MotivoRifiuto: 'no' });
      const aut = stato.decisioni.find(d => d.Tipo === 'Autorizzazione');
      Object.assign(aut, { Recepimento: autorizzazione, MotivoRifiuto: autorizzazione === 'Rifiutata' ? 'Rifiutata dal giro' : null });
      const s = (await a.chiedi(a.FR, 'scheda', { chiave: k })).corpo.fattura;
      const atteso = !matrix ? ['da-codificare', null, true, 'rifiutata', false]
        : { Registrata: ['autorizzata', 'Autorizzata', false, 'registrata', true], Nuova: ['autorizzata', 'Autorizzata', false, 'in-registrazione', true], Rifiutata: ['da-autorizzare', null, false, 'rifiutata', true] }[autorizzazione];
      assert.deepEqual(vedi(s, 'stato', 'decisione', 'decaduta', 'registrazione', 'bloccata'), atteso);
      if (!matrix) return;
      // Autorizzata: il secondo tentativo lo ferma l'app. Rifiutata: si autorizza di nuovo.
      const quanti = stato.decisioni.length;
      const di = await manda({ decisione: 'Autorizzata' });
      assert.deepEqual([di.stato, stato.decisioni.length - quanti], autorizzazione === 'Rifiutata' ? [200, 1] : [409, 0]);
      if (autorizzazione !== 'Rifiutata') assert.equal(di.corpo.esito, 'gia_decisa');
      else assert.equal(di.corpo.fattura.stato, 'autorizzata');
    });
  }
}

//   Le regole confermate dalle Fatture il 23/12/2026 alle 09:39, nell'archivio finto: 52014 guarda le non rifiutate di questo giro
//   e, degli altri, solo le `Registrata`; 52015 solo questo giro.
test('archivio finto: quali giri guardano 52014 e 52015', () => {
  const ev = (Tipo, altro = {}) => ({ IdEvento: uuid(), IdGiro: 7, Chiave: chiaveDi(2), NumeroLinea: 0, Tipo, Persona: 'P', IdPersona: 'p', ...(Tipo === 'Codifica' ? { Commessa: 'CED', Fase: L0.fase, Attivita: L0.attivita, Lavorazione: L0.codice, Origine: 'Scritta' } : { Decisione: 'Autorizzata' }), ...altro });
  const prova = (IdGiro, Recepimento, tipo) => {
    const arc = conOrologio();
    arc.stato.decisioni.push({ ...ev('Autorizzazione'), IdGiro, Recepimento, Quando: '2026-12-10T08:00:00.000Z' });
    try { arc.transazione([ev(tipo)]); return null; } catch (e) { return e.number; }
  };
  const tabella = tipo => [[7, 'Nuova'], [7, 'Registrata'], [7, 'Rifiutata'], [6, 'Nuova'], [6, 'Registrata'], [6, 'Rifiutata']].map(([g, r]) => prova(g, r, tipo));
  assert.deepEqual(tabella('Autorizzazione'), [52014, 52014, null, null, 52014, null]);
  assert.deepEqual(tabella('Codifica'), [52015, 52015, null, null, null, null]);
});

test('caso 2: cosa non decade', async () => {
  const a = await ambiente({ archivio: conOrologio() });
  const rifiutaCodifiche = () => a.archivio.registra({ rifiuta: d => (d.Tipo === 'Codifica' ? 'Commessa chiusa' : null) });
  const manda = (i, p) => a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(i), ...p });
  // Rinviata, poi codificata e autorizzata: rifiutata la codifica non torna «rinviata», torna da codificare.
  await manda(2, { decisione: 'Rinviata', nota: 'Dopo' });
  await manda(2, { codifica: [TUTTA('CED')] });
  await manda(2, { decisione: 'Autorizzata' });
  // Non autorizzata su una codifica poi rifiutata: resta non autorizzata, e da codificare.
  await manda(5, { codifica: [TUTTA('CED')] });
  await manda(5, { decisione: 'NonAutorizzata', motivo: 'Doppia' });
  // Automatica del giro (i14): la codifica rifiutata la rimette da codificare, l'autorizzazione del giro resta.
  await manda(14, { codifica: [TUTTA('CED')] });
  // Già codificata in Matrix (i4): nessuna codifica dell'app sotto, niente da far decadere.
  await manda(4, { decisione: 'Autorizzata' });
  rifiutaCodifiche();
  const g = (await a.chiedi(a.FR, 'giro')).corpo;
  const di = i => vedi(g.fatture.find(f => f.chiave === chiaveDi(i)), 'stato', 'decisione', 'decaduta');
  assert.deepEqual([di(2), di(5), di(14), di(4)], [['da-codificare', null, true], ['da-codificare', 'NonAutorizzata', false], ['da-codificare', 'AutorizzataAutomatica', false], ['autorizzata', 'Autorizzata', false]]);
  // Dopo la caduta si può non autorizzare o rinviare.
  assert.equal((await manda(2, { decisione: 'Rinviata', nota: 'Dopo' })).corpo.fattura.stato, 'rinviata');
});

// Fatture, 23/12/2026 00:36: rifiutata l'ultima codifica, il giro rifiuta l'autorizzazione anche se ce n'era una buona
// registrata prima. L'app non l'accetta finché non c'è una codifica nuova, e lascia ricodificare.
// PREVISIONE su 52af640: rosso (con la prima registrata l'autorizzazione passa e la codifica è bloccata).
test('caso 2: una codifica buona registrata prima di quella rifiutata non basta', async () => {
  for (const fonte of [null, 'Registro']) {
    const a = await ambiente({ archivio: conOrologio() });
    const stato = a.archivio.stato;
    const k = chiaveDi(2);
    const manda = p => a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k, ...p });
    await manda({ codifica: [TUTTA('CED')] });
    await manda({ codifica: [TUTTA('BOS')] });
    a.archivio.registra({ rifiuta: d => (d.Commessa === 'BOS' ? 'Commessa chiusa' : null) });
    // La prima, registrata, arriva nelle righe come già decisa.
    if (fonte) for (const r of stato.righe.filter(x => x.Chiave === k)) Object.assign(r, { Commessa: 'CED', Fase: L0.fase, Attivita: L0.attivita, Lavorazione: L0.codice, FonteProposta: fonte });
    const f = (await a.chiedi(a.FR, 'scheda', { chiave: k })).corpo.fattura;
    assert.deepEqual(vedi(f, 'stato', 'codificata', 'bloccata', 'registrazione', 'motivoRifiuto'), ['da-codificare', false, false, 'rifiutata', 'Commessa chiusa'], String(fonte));
    const quanti = stato.decisioni.length;
    const no = await manda({ decisione: 'Autorizzata' });
    const nb = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', chiavi: [k] });
    assert.deepEqual([no.stato, no.corpo.esito, nb.corpo.saltate[0].motivo, stato.decisioni.length], [409, 'codifica_rifiutata', 'codifica_rifiutata', quanti], String(fonte));
    // Una codifica nuova, anche uguale alla prima, e si autorizza.
    assert.equal((await manda({ codifica: [TUTTA('CED')] })).corpo.fattura.stato, 'da-autorizzare');
    assert.equal((await manda({ decisione: 'Autorizzata' })).corpo.fattura.stato, 'autorizzata');
  }
  // Registrata in Matrix: non si ricodifica, resta com'era (caso 5).
  const b = await ambiente({ archivio: conOrologio() });
  await b.chiedi(b.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica: [TUTTA('BOS')] });
  b.archivio.registra({ rifiuta: () => 'già registrata in Matrix' });
  b.archivio.stato.coda.find(c => c.Chiave === chiaveDi(2)).RegistrataMatrix = true;
  for (const r of b.archivio.stato.righe.filter(x => x.Chiave === chiaveDi(2))) r.FonteProposta = 'Registro';
  assert.deepEqual(vedi((await b.chiedi(b.FR, 'scheda', { chiave: chiaveDi(2) })).corpo.fattura, 'stato', 'bloccata'), ['da-autorizzare', true]);
});

// Caso 3, scelta A del Responsabile App (23/12/2026). PREVISIONE su 52af640: rosso, la correzione passa.
test('caso 3: con l\'autorizzazione di una persona la codifica non si corregge; prima si rinvia o non si autorizza', async () => {
  for (const toglie of [{ decisione: 'Rinviata', nota: 'Da correggere' }, { decisione: 'NonAutorizzata', motivo: 'Codifica sbagliata' }]) {
    const a = await ambiente({ archivio: conOrologio() });
    const stato = a.archivio.stato;
    const k = chiaveDi(6);
    const manda = (chi, p) => a.chiedi(chi, 'decidi', { idEvento: uuid(), chiave: k, ...p });
    await manda(a.FR, { codifica: [TUTTA('CED')] });
    await manda(a.FR, { decisione: 'Autorizzata' });
    for (const chi of [a.FR, a.CO]) {
      const no = await manda(chi, { codifica: [TUTTA('BOS')] });
      assert.deepEqual([no.stato, no.corpo.esito, stato.decisioni.length], [409, 'codifica_autorizzata', 2]);
    }
    await manda(a.FR, toglie);
    const corretta = await manda(a.FR, { codifica: [TUTTA('BOS')] });
    assert.deepEqual([corretta.stato, corretta.corpo.fattura.codifica[0].commessa], [200, 'BOS']);
    const si = await manda(a.FR, { decisione: 'Autorizzata' });
    assert.deepEqual(vedi(si.corpo.fattura, 'stato', 'decisione'), ['autorizzata', 'Autorizzata']);
    assert.deepEqual(stato.decisioni.map(d => d.Commessa || d.Decisione), ['CED', 'Autorizzata', toglie.decisione, 'BOS', 'Autorizzata']);
    assert.ok(stato.decisioni.every((d, i) => i === 0 || stato.decisioni[i - 1].Quando < d.Quando));
  }
  // L'automatica del giro resta correggibile finché la codifica non è registrata.
  const b = await ambiente({ archivio: conOrologio() });
  for (const c of ['CED', 'BOS']) {
    const r = await b.chiedi(b.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(14), codifica: [TUTTA(c)] });
    assert.deepEqual([r.stato, r.corpo.fattura.decisione, r.corpo.fattura.codifica[0].commessa], [200, 'AutorizzataAutomatica', c]);
  }
});

// Responsabile App, 23/12/2026: su 52af640 `decidi` scrive una seconda autorizzazione. PREVISIONE su 52af640: rosso.
test('una fattura già autorizzata da una persona non si autorizza due volte', async () => {
  for (const i of [2, 4]) { // codificata nell'app, già registrata in Matrix
    const a = await ambiente({ archivio: conOrologio() });
    const k = chiaveDi(i);
    const aut = () => a.archivio.stato.decisioni.filter(d => d.Tipo === 'Autorizzazione').map(d => d.Decisione);
    if (i === 2) await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k, codifica: [TUTTA('CED')] });
    const f = (await a.manda(a.FR, 'scheda', { chiave: k })).corpo.fattura;
    const A = () => ({ idEvento: uuid(), chiave: k, decisione: 'Autorizzata', vista: f.codifica, dubbio: f.dubbio });
    const una = A();
    assert.equal((await a.manda(a.FR, 'decidi', una)).corpo.scritte, 1);
    // Secondo clic, o un altro dispositivo con la pagina di prima: un'azione diversa sulla stessa codifica.
    const due = await a.manda(a.FR, 'decidi', A());
    assert.deepEqual([due.stato, due.corpo.esito, aut()], [409, 'gia_decisa', ['Autorizzata']]);
    // Lo stesso invio ripetuto è un successo, prima e dopo il giro, senza una seconda riga.
    for (const _ of [1, 2]) {
      const di = await a.manda(a.FR, 'decidi', una);
      assert.deepEqual([di.stato, di.corpo.esito, di.corpo.gia, di.corpo.scritte, aut().length], [200, 'ok', true, 0, 1]);
      a.archivio.registra();
    }
    assert.equal((await a.manda(a.FR, 'decidi', A())).corpo.esito, 'gia_decisa');
    // Si può ancora cambiare idea, e poi autorizzare di nuovo.
    for (const p of [{ decisione: 'Rinviata', nota: 'Dopo' }, { decisione: 'Autorizzata' }, { decisione: 'NonAutorizzata', motivo: 'Doppia' }, { decisione: 'Autorizzata' }]) {
      assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k, ...p })).corpo.scritte, 1, p.decisione);
    }
    assert.deepEqual(aut(), ['Autorizzata', 'Rinviata', 'Autorizzata', 'NonAutorizzata', 'Autorizzata']);
  }
  // Dove c'era solo l'automatica una persona può autorizzare, una volta sola.
  const b = await ambiente({ archivio: conOrologio() });
  const m = p => b.chiedi(b.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(14), ...p });
  await m({ codifica: [TUTTA('CED')] });
  assert.equal((await m({ decisione: 'Autorizzata' })).corpo.scritte, 1);
  assert.equal((await m({ decisione: 'Autorizzata' })).corpo.esito, 'gia_decisa');
});

// Responsabile App, 23/12/2026 12:54: «Autorizza» da una pagina di prima passava sopra il rinvio o il rifiuto di un altro.
// PREVISIONE su e4e6264: rosso, la risposta è `ok`.
const FERMATE = [{ decisione: 'Rinviata', nota: 'Manca la bolla' }, { decisione: 'NonAutorizzata', motivo: 'Doppia' }];
test('si autorizza solo sulla decisione che si è vista', async () => {
  for (const i of [2, 4, 14]) { // codificata nell'app, registrata in Matrix, automatica del giro
    for (const ferma of FERMATE) {
      const a = await ambiente({ archivio: conOrologio() });
      const k = chiaveDi(i);
      const nome = `fattura ${i}, ${ferma.decisione}`;
      const aut = () => a.archivio.stato.decisioni.filter(d => d.Tipo === 'Autorizzazione').map(d => d.Decisione);
      const manda = p => a.manda(a.FR, 'decidi', { idEvento: uuid(), chiave: k, ...p });
      if (i !== 4) await manda({ codifica: [TUTTA('CED')] });
      const scheda = async () => (await a.manda(a.FR, 'scheda', { chiave: k })).corpo.fattura;
      const A = (f, altri = {}) => ({ decisione: 'Autorizzata', vista: f.codifica, dubbio: f.dubbio, decisioneVista: [f.decisioneEvento, ...(altri.miei || [])] });
      const prima = await scheda();
      assert.equal(prima.decisioneEvento, '', nome);
      await manda(ferma);
      const no = await manda(A(prima));
      assert.deepEqual([no.stato, no.corpo.esito, aut()], [409, 'decisione_cambiata', [ferma.decisione]], nome);
      // Stessa parola ma un'altra decisione, con un'altra nota: è cambiata.
      const una = await scheda();
      await manda({ ...ferma, nota: 'Altra nota', motivo: 'Altro motivo' });
      assert.equal((await manda(A(una))).corpo.esito, 'decisione_cambiata', nome);
      // Il giro la registra: la decisione è la stessa. Chi la vede e autorizza apposta passa.
      const due = await scheda();
      a.archivio.registra();
      const si = await manda(A(due));
      assert.deepEqual([si.stato, si.corpo.esito, aut().pop()], [200, 'ok', 'Autorizzata'], nome);
    }
  }
});

test('la decisione vista: le proprie scelte, l\'invio ripetuto, l\'app di prima', async () => {
  const k = chiaveDi(2);
  const nuovo = async () => {
    const a = await ambiente({ archivio: conOrologio() });
    const manda = (p, idEvento = uuid()) => a.manda(a.FR, 'decidi', { idEvento, chiave: k, ...p });
    await manda({ codifica: [TUTTA('CED')] });
    const f = (await a.manda(a.FR, 'scheda', { chiave: k })).corpo.fattura;
    const A = decisioneVista => ({ decisione: 'Autorizzata', vista: f.codifica, dubbio: f.dubbio, ...(decisioneVista === undefined ? {} : { decisioneVista }) });
    return { a, manda, f, A, quante: () => a.archivio.stato.decisioni.length };
  };
  // La propria scelta, data dalla stessa pagina: l'app ne conosce solo l'idEvento dell'azione.
  const b = await nuovo();
  const mio = uuid();
  await b.manda(FERMATE[0], mio);
  assert.equal((await b.manda(b.A(['', mio]))).corpo.esito, 'ok');
  // La propria mai arrivata non conta: vale ancora quella vista prima.
  const d = await nuovo();
  assert.equal((await d.manda(d.A(['', uuid()]))).corpo.esito, 'ok');
  // Dopo la propria un altro ha deciso: è cambiata.
  const g = await nuovo();
  await g.manda(FERMATE[0], mio);
  await g.manda(FERMATE[1]);
  assert.equal((await g.manda(g.A(['', mio]))).corpo.esito, 'decisione_cambiata');
  // Lo stesso invio ripetuto è un successo, anche se dopo un altro ha rinviato.
  const h = await nuovo();
  const id = uuid();
  assert.equal((await h.manda(h.A(['']), id)).corpo.scritte, 1);
  await h.manda(FERMATE[0]);
  const ripetuto = await h.manda(h.A(['']), id);
  assert.deepEqual([ripetuto.corpo.esito, ripetuto.corpo.gia, ripetuto.corpo.fattura.decisione], ['ok', true, 'Rinviata']);
  // Senza il campo si fa come prima; rinviare o non autorizzare non lo guarda.
  const l = await nuovo();
  await l.manda(FERMATE[0]);
  assert.equal((await l.manda({ ...FERMATE[1], decisioneVista: [''] })).corpo.esito, 'ok');
  assert.equal((await l.manda(l.A(undefined))).corpo.esito, 'ok');
  // Un campo scritto male non passa per buono.
  const m = await nuovo();
  const n = m.quante();
  for (const x of ['', [], [null], ['x'], {}, Array(101).fill('')]) {
    const r = await m.manda(m.A(x));
    assert.deepEqual([r.stato, r.corpo.campo, m.quante()], [400, 'decisioneVista', n], JSON.stringify(x).slice(0, 40));
  }
});

// Designer, 23/12/2026 12:55: nel blocco la rinviata o rifiutata intanto ha un motivo suo. PREVISIONE su 381c6ae: rosso, `gia_decisa`.
test('blocco: la decisione cambiata da un altro si distingue dalla già autorizzata', async () => {
  const a = await ambiente({ archivio: conOrologio() });
  const [r, n, s, libera] = [2, 5, 8, 6].map(chiaveDi);
  for (const k of [r, n, s, libera]) await a.manda(a.FR, 'decidi', { idEvento: uuid(), chiave: k, codifica: [TUTTA('CED')] });
  const viste = (await a.manda(a.FR, 'giro')).corpo.fatture.filter(f => [r, n, s, libera].includes(f.chiave)).map(f => ({ chiave: f.chiave, codifica: f.codifica, dubbio: f.dubbio }));
  await a.manda(a.FR, 'decidi', { idEvento: uuid(), chiave: r, ...FERMATE[0] });
  await a.manda(a.FR, 'decidi', { idEvento: uuid(), chiave: n, ...FERMATE[1] });
  await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: s, decisione: 'Autorizzata' });
  const b = (await a.manda(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', fatture: viste })).corpo;
  assert.deepEqual([b.fatte, b.scritte], [[libera], 1]);
  assert.deepEqual(Object.fromEntries(b.saltate.map(x => [x.chiave, x.motivo])), { [r]: 'decisione_cambiata', [n]: 'decisione_cambiata', [s]: 'gia_decisa' });
});

test('la decisione vista quando la codifica decade: ricodificata, si autorizza', async () => {
  const a = await ambiente({ archivio: conOrologio() });
  const k = chiaveDi(6);
  const manda = p => a.manda(a.FR, 'decidi', { idEvento: uuid(), chiave: k, ...p });
  const scheda = async () => (await a.manda(a.FR, 'scheda', { chiave: k })).corpo.fattura;
  const A = f => ({ decisione: 'Autorizzata', vista: f.codifica, dubbio: f.dubbio, decisioneVista: [f.decisioneEvento] });
  await manda({ codifica: [TUTTA('CED')] });
  await manda(A(await scheda()));
  Object.assign(a.archivio.stato.decisioni[0], { Recepimento: 'Rifiutata', MotivoRifiuto: 'Commessa chiusa' });
  Object.assign(a.archivio.stato.decisioni[1], { Recepimento: 'Rifiutata', MotivoRifiuto: 'Codifica rifiutata' });
  const caduta = await scheda();
  assert.deepEqual([caduta.decaduta, caduta.decisione, caduta.decisioneEvento], [true, null, '']);
  const c = await manda({ codifica: [TUTTA('BOS')] });
  assert.equal((await manda({ ...A(c.corpo.fattura), decisioneVista: [caduta.decisioneEvento] })).corpo.esito, 'ok');
});

// L'autorizzazione vale solo sull'ultima codifica: il giro non lo controlla (Fatture, 23/12/2026 00:36).
test('richieste in ordine inverso: l\'autorizzazione resta solo se sotto c\'è la codifica che si è vista', async () => {
  const k = chiaveDi(6);
  const linee = righeDi(6).map(r => r.NumeroLinea);
  const C = commessa => ({ azione: 'decidi', p: { idEvento: uuid(), chiave: k, codifica: [TUTTA(commessa)] } });
  const vista = commessa => { const { numeroLinea, ...c } = TUTTA(commessa); return [{ ...c, righe: linee.length, linee }]; };
  const A = commessa => ({ azione: 'decidi', p: { idEvento: uuid(), chiave: k, decisione: 'Autorizzata', vista: vista(commessa), dubbio: '' } });
  const B = commessa => ({ azione: 'blocco', p: { idEvento: uuid(), cosa: 'autorizza', fatture: [{ chiave: k, codifica: vista(commessa), dubbio: '' }] } });
  const casi = [
    ['A prima di C', [A('CED'), C('CED')], ['codifica_incompleta', 'ok'], 'da-autorizzare', 'CED'],
    ['blocco prima di C', [B('CED'), C('CED')], ['da_codificare', 'ok'], 'da-autorizzare', 'CED'],
    ['A sulla corretta, prima della correzione', [C('CED'), A('BOS'), C('BOS')], ['ok', 'codifica_cambiata', 'ok'], 'da-autorizzare', 'BOS'],
    ['blocco sulla corretta, prima della correzione', [C('CED'), B('BOS'), C('BOS')], ['ok', 'codifica_cambiata', 'ok'], 'da-autorizzare', 'BOS'],
    ['le due codifiche scambiate', [C('BOS'), C('CED'), A('BOS')], ['ok', 'ok', 'codifica_cambiata'], 'da-autorizzare', 'CED'],
    ['correzione di un altro arrivata dopo A', [C('CED'), A('CED'), C('BOS')], ['ok', 'ok', 'codifica_autorizzata'], 'autorizzata', 'CED'],
    ['nell\'ordine giusto', [C('CED'), C('BOS'), A('BOS')], ['ok', 'ok', 'ok'], 'autorizzata', 'BOS'],
  ];
  for (const [nome, richieste, attesi, stato, commessa] of casi) {
    const a = await ambiente({ archivio: conOrologio() });
    const esiti = [];
    for (const { azione, p } of richieste) { const r = await a.manda(a.FR, azione, p); esiti.push(r.corpo.saltate && r.corpo.saltate.length ? r.corpo.saltate[0].motivo : r.corpo.esito); }
    assert.deepEqual(esiti, attesi, nome);
    const f = (await a.manda(a.FR, 'scheda', { chiave: k })).corpo.fattura;
    assert.deepEqual([f.stato, f.codifica[0].commessa], [stato, commessa], nome);
    const ev = a.archivio.stato.decisioni;
    const iA = ev.findIndex(x => x.Tipo === 'Autorizzazione');
    assert.ok(iA < 0 || iA === ev.length - 1, `${nome}: nessuna codifica dopo l'autorizzazione`);
  }
  // Partite insieme (la pagina si chiude): mai un'autorizzazione senza la sua codifica già scritta.
  const b = await ambiente({ archivio: conOrologio() });
  await Promise.all([C('CED'), A('CED')].map(({ azione, p }) => b.manda(b.FR, azione, p)));
  const ev = b.archivio.stato.decisioni;
  assert.ok(ev[0].Tipo === 'Codifica' && ev.length <= 2);
});

// La pagina, dopo una codifica saltata con «gia_codificata», manda lo stesso l'autorizzazione che la seguiva (23/12/2026): lo può fare
// solo perché qui si rifiuta se la codifica salvata non è quella vista. PREVISIONE: verde; rosso se si toglie il confronto con la vista.
test('già codificata da un\'altra persona: l\'autorizzazione passa solo se la codifica salvata è quella vista', async () => {
  const k = chiaveDi(2);
  for (const [nome, commessa, esito] of [['uguale', null, 'ok'], ['diversa', 'MNG', 'codifica_cambiata']]) {
    for (const inBlocco of [false, true]) {
      const a = await ambiente({ archivio: conOrologio() });
      const f = (await a.manda(a.FR, 'giro')).corpo.fatture.find(x => x.chiave === k);
      const altrui = righeDi(2).map(propostaDi).map(x => (commessa ? { ...x, commessa } : x));
      assert.equal((await a.manda(a.FR, 'decidi', { idEvento: uuid(), chiave: k, codifica: altrui })).corpo.esito, 'ok');
      const mia = await a.manda(a.FR, 'blocco', { idEvento: uuid(), cosa: 'codifica', fatture: [{ chiave: k, codifica: f.codifica, dubbio: f.dubbio }] });
      assert.deepEqual(mia.corpo.saltate, [{ chiave: k, motivo: 'gia_codificata' }]);
      const r = await a.manda(a.FR, inBlocco ? 'blocco' : 'decidi', inBlocco
        ? { idEvento: uuid(), cosa: 'autorizza', fatture: [{ chiave: k, codifica: f.codifica, dubbio: '' }] }
        : { idEvento: uuid(), chiave: k, decisione: 'Autorizzata', vista: f.codifica, dubbio: '' });
      const detto = inBlocco && r.corpo.saltate.length ? r.corpo.saltate[0].motivo : r.corpo.esito;
      const aut = a.archivio.stato.decisioni.filter(d => d.Tipo === 'Autorizzazione').length;
      assert.deepEqual([detto, aut], [esito, esito === 'ok' ? 1 : 0], `${nome}, ${inBlocco ? 'blocco' : 'scheda'}`);
    }
  }
});

// Caso 5: già verde sul codice di prima, deve restarlo.
test('caso 5: le già codificate e le registrate in Matrix non cambiano', async () => {
  const a = await ambiente();
  const g = (await a.chiedi(a.FR, 'giro')).corpo.fatture;
  const di = i => vedi(g.find(f => f.chiave === chiaveDi(i)), 'stato', 'bloccata', 'codificaVisibile', 'aspettaGiro');
  assert.deepEqual([4, 23, 51, 9].map(di), [['da-autorizzare', true, true, false], ['da-autorizzare', true, true, false], ['da-autorizzare', true, true, false], ['da-autorizzare', true, false, false]]);
  const r = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', chiavi: [4, 23, 51, 9].map(chiaveDi) });
  assert.deepEqual([r.corpo.fatte.length, r.corpo.saltate], [3, [{ chiave: chiaveDi(9), motivo: 'codifica_non_visibile' }]]);
  for (const i of [4, 23, 51]) assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(i), codifica: [TUTTA('CED')] })).corpo.esito, 'codifica_bloccata', String(i));
});

// Caso 4 e rilettura del 22/12/2026 (rilievo 4 e i due guasti che nessun collaudo vedeva). Una cosa per volta: la
// commessa resta uguale. PREVISIONE su 52af640: rossi righe scambiate, divisa e richieste senza righe o senza dubbio.
test('caso 4: il confronto vede lavorazione, numero di righe, righe scambiate e codifica divisa', async () => {
  const altra = SCELTE_FINTE.lavorazioni.find(l => l.fase === L0.fase && l.attivita === L0.attivita && l.codice !== L0.codice);
  const base = { Commessa: 'MNG', Fase: L0.fase, Attivita: L0.attivita, Lavorazione: L0.codice };
  const di = (stato, n) => stato.righe.find(r => r.Chiave === chiaveDi(3) && r.NumeroLinea === n);
  const divisa = x => ({ Commessa: null, Fase: null, Attivita: null, Lavorazione: null, Motivo: `dubbio: codifica divisa fra ${x} | ` });
  const casi = {
    lavorazione: [() => {}, st => { for (const n of [1, 2, 3, 4]) di(st, n).Lavorazione = altra.codice; }],
    fase: [() => {}, st => { for (const n of [1, 2, 3, 4]) di(st, n).Fase = 'Altra fase'; }],
    'attività': [() => {}, st => { for (const n of [1, 2, 3, 4]) di(st, n).Attivita = 'Altra attività'; }],
    'numero di righe': [st => { di(st, 4).Commessa = 'BOS'; }, st => { di(st, 3).Commessa = 'BOS'; }],
    'righe scambiate': [st => { di(st, 1).Commessa = 'BOS'; }, st => { di(st, 1).Commessa = 'MNG'; di(st, 4).Commessa = 'BOS'; }],
    'codifica divisa': [st => { for (const n of [1, 2, 3, 4]) Object.assign(di(st, n), divisa('AAA e BBB')); }, st => { for (const n of [1, 2, 3, 4]) Object.assign(di(st, n), divisa('AAA e CCC')); }],
  };
  assert.equal(righeDi(3).length, 4);
  for (const [nome, [prepara, cambia]] of Object.entries(casi)) {
    const a = await ambiente();
    for (const n of [1, 2, 3, 4]) Object.assign(di(a.archivio.stato, n), base, { Motivo: null });
    prepara(a.archivio.stato);
    const f = (await a.manda(a.FR, 'giro')).corpo.fatture.find(x => x.chiave === chiaveDi(3));
    assert.deepEqual([f.stato, f.codificaVisibile], ['da-autorizzare', true], nome);
    cambia(a.archivio.stato);
    const una = await a.manda(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(3), decisione: 'Autorizzata', vista: f.codifica, dubbio: f.dubbio });
    assert.deepEqual([una.stato, una.corpo.esito], [409, 'codifica_cambiata'], nome);
    const bl = await a.manda(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', fatture: [{ chiave: chiaveDi(3), codifica: f.codifica, dubbio: f.dubbio }] });
    assert.deepEqual(bl.corpo.saltate.map(x => x.motivo), ['codifica_cambiata'], nome);
    assert.equal(a.archivio.stato.decisioni.length, 0, nome);
  }
  // Una pagina di prima, che non manda le righe o il dubbio: 400, niente scritto.
  const b = await ambiente();
  const f = (await b.manda(b.FR, 'giro')).corpo.fatture.find(x => x.chiave === chiaveDi(3));
  const senzaLinee = f.codifica.map(({ linee, ...v }) => v);
  for (const [vista, dubbio] of [[senzaLinee, f.dubbio], [f.codifica, undefined]]) {
    const r = await b.manda(b.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(3), decisione: 'Autorizzata', vista, dubbio });
    assert.deepEqual([r.stato, r.corpo.esito, r.corpo.campo], [400, 'payload_incompleto', 'vista']);
    const bl = await b.manda(b.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', fatture: [{ chiave: chiaveDi(3), codifica: vista, dubbio }] });
    assert.deepEqual([bl.stato, bl.corpo.esito], [400, 'payload_incompleto']);
  }
  assert.equal(b.archivio.stato.decisioni.length, 0);
});

// La codifica in breve dice le righe di ogni voce, anche con correzioni per riga sopra quella generale.
test('codifica in breve: le righe di ogni voce', async () => {
  const a = await ambiente({ archivio: conOrologio() });
  const breve = f => f.codifica.map(v => [v.commessa, v.righe, v.linee]);
  const g = (await a.manda(a.FR, 'giro')).corpo.fatture;
  for (const f of g) {
    const linee = f.codifica.flatMap(v => v.linee);
    assert.ok(new Set(linee).size === linee.length && f.codifica.every(v => v.linee.length === v.righe) && linee.length <= f.righe, f.chiave);
  }
  const r = await a.chiedi(a.CO, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica: [TUTTA('BOS', 1), TUTTA('CED', 2), TUTTA('BOS', 3)] });
  assert.deepEqual(breve(r.corpo.fattura), [['BOS', 2, [1, 3]], ['CED', 1, [2]]]);
  assert.deepEqual(breve((await a.chiedi(a.CO, 'decidi', { idEvento: uuid(), chiave: chiaveDi(6), codifica: [TUTTA('CED')] })).corpo.fattura), [['CED', 7, [1, 2, 3, 4, 5, 6, 7]]]);
});

// Revisione del 22/12/2026, rilievo 8: la risposta si perde, «Riprova» rimanda la stessa azione.
test('la stessa azione ripetuta conta come fatta, anche se il giro l\'ha già registrata', async () => {
  const a = await ambiente({ archivio: conOrologio() });
  const chiavi = [2, 5].map(chiaveDi);
  const vista = async () => { const g = (await a.manda(a.FR, 'giro')).corpo.fatture; return chiavi.map(k => g.find(f => f.chiave === k)).map(f => ({ chiave: f.chiave, codifica: f.codifica, dubbio: f.dubbio })); };
  const cod = { idEvento: uuid(), cosa: 'codifica', fatture: await vista() };
  await a.manda(a.FR, 'blocco', cod);
  const quanti = a.archivio.stato.decisioni.length;
  const di = await a.manda(a.FR, 'blocco', cod);
  assert.deepEqual([di.corpo.fatte, di.corpo.saltate, di.corpo.scritte], [chiavi, [], 0]);
  const aut = { idEvento: uuid(), cosa: 'autorizza', fatture: await vista() };
  await a.manda(a.FR, 'blocco', aut);
  a.archivio.registra();
  for (const p of [cod, aut]) assert.deepEqual((({ fatte, saltate, scritte }) => [fatte, saltate, scritte])((await a.manda(a.FR, 'blocco', p)).corpo), [chiavi, [], 0]);
  assert.equal(a.archivio.stato.decisioni.length, quanti + 2);
  // Un'azione diversa sulle stesse fatture si salta come prima; e se intanto si è cambiata idea non torna indietro.
  assert.deepEqual((await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', chiavi })).corpo.saltate.map(x => x.motivo), ['gia_decisa', 'gia_decisa']);
  await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiavi[0], decisione: 'NonAutorizzata', motivo: 'Doppia' });
  assert.deepEqual((({ fatte, saltate }) => [fatte, saltate])((await a.manda(a.FR, 'blocco', aut)).corpo), [[chiavi[1]], [{ chiave: chiavi[0], motivo: 'decisione_cambiata' }]]);
  // La singola: la codifica ripetuta dopo che il giro l'ha registrata non è «bloccata».
  const una = { idEvento: uuid(), chiave: chiaveDi(6), codifica: [TUTTA('CED')] };
  await a.manda(a.FR, 'decidi', una);
  a.archivio.registra();
  const r = await a.manda(a.FR, 'decidi', una);
  assert.deepEqual([r.stato, r.corpo.gia, r.corpo.scritte, r.corpo.fattura.stato], [200, true, 0, 'da-autorizzare']);
});

// Revisione del 22/12/2026, rilievo 9: la fase non ammessa per il tipo di commessa (52013) si dice per nome e non fa
// cadere le altre fatture del blocco.
test('fase non ammessa per la commessa: si salta quella fattura, le altre passano', async () => {
  const p = righeDi(2)[0];
  const fasiNonAmmesse = [`${p.Commessa}|${p.Fase}`];
  const a = await ambiente({ archivio: creaArchivioGiroFattureFinto({ ora: () => orologio, fasiNonAmmesse }) });
  const colpite = i => righeDi(i).some(r => fasiNonAmmesse.includes(`${r.Commessa}|${r.Fase}`));
  const buona = [5, 10, 7, 8].find(i => BLOCCHI_IN_BLOCCO.includes(DATI.coda[i].Blocco) && !colpite(i));
  const r = await a.chiedi(a.FR, 'blocco', { idEvento: uuid(), cosa: 'codifica', chiavi: [2, buona].map(chiaveDi) });
  assert.deepEqual([r.stato, r.corpo.fatte, r.corpo.saltate], [200, [chiaveDi(buona)], [{ chiave: chiaveDi(2), motivo: 'fase_non_valida' }]]);
  const una = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica: righeDi(2).map(propostaDi) });
  assert.deepEqual([una.stato, una.corpo.esito], [400, 'fase_non_valida']);
  assert.equal(a.registro.filter(x => /52013|non ammessa/.test(x)).length, 0, 'fermata prima della procedura');
  assert.equal((await a.chiedi(a.FR, 'scelte')).corpo.fasiAmmesse, undefined);
  // Senza la vista (elenco vuoto) decide la procedura, e l'esito è lo stesso.
  const senza = creaArchivioGiroFattureFinto({ ora: () => orologio, fasiNonAmmesse });
  const scelte = senza.scelte;
  senza.scelte = async () => ({ ...await scelte(), fasiAmmesse: [] });
  const b = await ambiente({ archivio: senza });
  const s = await b.chiedi(b.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica: righeDi(2).map(propostaDi) });
  assert.deepEqual([s.stato, s.corpo.esito, b.archivio.stato.decisioni.length], [400, 'fase_non_valida', 0]);
  assert.ok(b.registro.some(x => /non ammessa/.test(x)));
});

// Revisione del 23/12/2026: guasti che nessun collaudo vedeva. PREVISIONE sul codice di 6f791a2: tutti verdi.
test('caso 3: autorizzata in un giro di prima ma senza codifica, si codifica', async () => {
  const dati = giroInventato();
  const k = chiaveDi(2);
  dati.decisioni.push({
    IdEvento: '00000000-0000-4000-8000-000000000001', IdGiro: 6, Chiave: k, NumeroLinea: 0, Tipo: 'Autorizzazione', Commessa: null, Fase: null, Attivita: null,
    Lavorazione: null, Importo: null, Origine: null, Decisione: 'Autorizzata', Motivo: null, Nota: null, Persona: 'Persona Autorizza', IdPersona: 'persona-autorizza',
    Quando: '2026-12-10T01:00:00.000Z', Dispositivo: 'd', Recepimento: 'Registrata', RecepitaIl: '2026-12-10T01:30:00.000Z', MotivoRifiuto: null,
  });
  const a = await ambiente({ archivio: conOrologio({ dati }) });
  const f = (await a.chiedi(a.FR, 'scheda', { chiave: k })).corpo.fattura;
  assert.deepEqual(vedi(f, 'stato', 'decisione'), ['da-codificare', 'Autorizzata']);
  // 52015 guarda solo il giro della chiamata (Fatture, 23/12/2026 09:39): si codifica subito, e l'autorizzazione di prima vale.
  const r = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: k, codifica: [TUTTA('CED')] });
  assert.deepEqual([r.stato, r.corpo.esito, r.corpo.scritte, r.corpo.fattura.stato], [200, 'ok', 1, 'autorizzata']);
});

test('caso 2: rifiutata quella di tutta la fattura e corretta riga per riga, si autorizza', async () => {
  const a = await ambiente({ archivio: conOrologio() });
  const manda = p => a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), ...p });
  await manda({ codifica: [TUTTA('BOS')] });
  a.archivio.registra({ rifiuta: () => 'Commessa chiusa' });
  assert.equal((await manda({ decisione: 'Autorizzata' })).corpo.esito, 'codifica_rifiutata');
  const c = await manda({ codifica: righeDi(2).map((r, i) => TUTTA(i ? 'CED' : 'BOS', r.NumeroLinea)) });
  assert.deepEqual(vedi(c.corpo.fattura, 'stato', 'codificaVisibile'), ['da-autorizzare', true]);
  assert.equal((await manda({ decisione: 'Autorizzata' })).corpo.fattura.stato, 'autorizzata');
});

test('blocco ripetuto dopo che il giro l\'ha rifiutato: non conta come fatto e non riscrive', async () => {
  const a = await ambiente({ archivio: conOrologio() });
  const k = chiaveDi(2);
  const vista = async () => (({ chiave, codifica, dubbio }) => ({ chiave, codifica, dubbio }))((await a.manda(a.FR, 'giro')).corpo.fatture.find(f => f.chiave === k));
  const cod = { idEvento: uuid(), cosa: 'codifica', fatture: [await vista()] };
  await a.manda(a.FR, 'blocco', cod);
  const aut = { idEvento: uuid(), cosa: 'autorizza', fatture: [await vista()] };
  await a.manda(a.FR, 'blocco', aut);
  a.archivio.registra({ rifiuta: () => 'Commessa chiusa' });
  const quanti = a.archivio.stato.decisioni.length;
  for (const p of [cod, aut]) {
    const r = (await a.manda(a.FR, 'blocco', p)).corpo;
    assert.deepEqual([r.fatte, r.saltate, r.scritte], [[], [{ chiave: k, motivo: 'codifica_rifiutata' }], 0], p.cosa);
  }
  assert.equal(a.archivio.stato.decisioni.length, quanti);
});

test('id derivati: stessa azione stesso id, forma di uuid', () => {
  const a = idDerivato('11111111-1111-4111-8111-111111111111', 'X', 'Codifica', 0);
  assert.equal(a, idDerivato('11111111-1111-4111-8111-111111111111', 'X', 'Codifica', 0));
  assert.notEqual(a, idDerivato('11111111-1111-4111-8111-111111111111', 'X', 'Codifica', 1));
  assert.ok(ID_UUID.test(a), a);
});

// «Già autorizzata» (Responsabile App, 28/12/2026 14:36). Le fatture autorizzate in chat hanno `StatoFattura`
// «Autorizzata, ancora da pagare» o «Scaduta, autorizzata» (li scrive solo il giro) e nessun evento dell'app: l'app le
// dava ancora «da autorizzare», e autorizzandole di nuovo il giro le rimandava alla contabilità. Regola: senza una
// decisione dell'app più recente di `AggiornataIl` (o non ancora letta dal giro) e non rifiutata, la fattura è già
// autorizzata; non si autorizza, né da sola né in blocco; «Non autorizzare» resta.
// PREVISIONE, scritta prima di girarlo; sul codice di prima rossi tutti e quattro:
//   1  la regola: i due valori sì, gli altri no; la decisione dell'app più recente prevale, la vecchia o rifiutata no;
//   2  i numeri: 15 delle 17 «da autorizzare» già autorizzate fuori dall'app → autorizzate 5 → 20, da autorizzare
//      17 → 2, da codificare 38 e da fare da 55 a 40; una automatica del giro e una senza codifica si dicono già autorizzate
//      senza cambiare numero;
//   3  `decidi`: Autorizzata 409 `gia_autorizzata`, zero eventi; la codifica 409 `codifica_autorizzata`; «Non autorizzata»
//      passa, e dopo si può di nuovo autorizzare;
//   4  `blocco`: la già autorizzata è saltata con `gia_autorizzata`, le altre si autorizzano.
const STATI_GIA = ['Autorizzata, ancora da pagare', 'Scaduta, autorizzata'];
// Le mette «già autorizzate fuori dall'app» nell'archivio finto, come le scrive il giro.
const giaFuori = (stato, posizioni, aggiornata = '2026-12-17T14:30:00Z') => {
  for (const i of posizioni) Object.assign(stato.coda.find(c => c.Chiave === chiaveDi(i)), { StatoFattura: STATI_GIA[i % 2], AggiornataIl: aggiornata });
};
const archivioDi = () => creaArchivioGiroFattureFinto({ dati: giroInventato(), ora: () => orologio });

// Le note di credito (Responsabile App, 28/12/2026 16:18): il tipo è il secondo pezzo della chiave
// (IdFiscale|TipoDocumento|Anno|Numero), oppure lo dice StatoFattura; il segno dell'importo non si guarda.
test('nota di credito: la regola', async () => {
  const { notaCreditoDi } = await import('../src/giro-fatture.js');
  const f = (tipo, altro = {}) => ({ Chiave: `IT00000000022|${tipo}|2026|101/2026`, StatoFattura: 'Da pagare', Totale: 10, ...altro });
  for (const v of [f('TD04'), f('TD08'), f('td04'), f('TD01', { StatoFattura: 'Nota di credito' }), f('TD01', { StatoFattura: ' NOTA DI CREDITO ' })]) {
    assert.equal(notaCreditoDi(v), true, JSON.stringify(v));
  }
  for (const v of [f('TD01'), f('TD24'), f('TD01', { Totale: -10 }), f('TD01', { StatoFattura: null }),
    { Chiave: '' }, { Chiave: 'TD04' }, { Chiave: 'IT00000000022|TD04' }, { Chiave: null }, {}, null]) {
    assert.equal(notaCreditoDi(v), false, JSON.stringify(v));
  }
});

test('nota di credito: il campo arriva all\'app', async () => {
  const { vistaFattura } = await import('../src/giro-fatture.js');
  const base = { Chiave: 'IT00000000022|TD04|2026|7', Blocco: 'PreautorizzateBCD', RegistrataMatrix: true, StatoFattura: 'Da pagare' };
  assert.equal(vistaFattura(base, [], []).notaCredito, true);
  assert.equal(vistaFattura({ ...base, Chiave: 'IT00000000022|TD01|2026|7' }, [], []).notaCredito, false);
});

test('già autorizzata: la regola di statoFattura', () => {
  const f = { Chiave: 'k', Blocco: 'PreautorizzateBCD', RegistrataMatrix: true, AggiornataIl: '2026-12-28T10:00:00Z', StatoFattura: STATI_GIA[0] };
  const s = (altro, eventi = []) => statoFattura({ ...f, ...altro }, eventi);
  for (const v of [...STATI_GIA, ' AUTORIZZATA, ANCORA DA PAGARE ', 'scaduta, autorizzata']) {
    const x = s({ StatoFattura: v });
    assert.deepEqual([x.giaAutorizzata, x.decisione, x.stato, x.daFare, x.decisaDa, x.decisaIl, x.decisioneEvento], [true, 'Autorizzata', 'autorizzata', false, '', '', ''], v);
  }
  for (const v of ['Da pagare', 'Scaduta', 'Autorizzata', 'Pagata', '', null, undefined]) {
    assert.deepEqual([s({ StatoFattura: v }).giaAutorizzata, s({ StatoFattura: v }).stato], [false, 'da-autorizzare'], String(v));
  }
  const ev = (Decisione, Quando, Recepimento = 'Registrata') => ({ Chiave: 'k', Tipo: 'Autorizzazione', NumeroLinea: 0, Decisione, Quando, Recepimento, Persona: 'Chi', IdEvento: 'e', Motivo: 'm', Nota: 'n' });
  const dopo = '2026-12-28T10:00:01Z';
  const prima = '2026-12-28T09:59:59Z';
  // Più recente: prevale la decisione dell'app.
  assert.deepEqual([s({}, [ev('NonAutorizzata', dopo)]).stato, s({}, [ev('NonAutorizzata', dopo)]).giaAutorizzata], ['non-autorizzata', false]);
  assert.equal(s({}, [ev('Rinviata', dopo)]).stato, 'rinviata');
  // Più vecchia e già letta dal giro: il giro ha scritto dopo, ed è autorizzata.
  assert.deepEqual([s({}, [ev('NonAutorizzata', prima)]).giaAutorizzata, s({}, [ev('Rinviata', prima)]).stato], [true, 'autorizzata']);
  // Non ancora letta dal giro: `StatoFattura` non può saperne niente, prevale.
  assert.equal(s({}, [ev('NonAutorizzata', prima, 'Nuova')]).stato, 'non-autorizzata');
  // Rifiutata dal giro: non conta.
  assert.equal(s({}, [ev('NonAutorizzata', dopo, 'Rifiutata')]).giaAutorizzata, true);
  // Autorizzata dall'app: resta la sua, con chi l'ha data, anche se il giro ha scritto dopo.
  assert.deepEqual([s({}, [ev('Autorizzata', prima)]).giaAutorizzata, s({}, [ev('Autorizzata', prima)]).decisaDa], [false, 'Chi']);
  // Senza `AggiornataIl` resta già autorizzata (dal lato che non autorizza due volte).
  assert.equal(s({ AggiornataIl: null }, [ev('NonAutorizzata', dopo)]).giaAutorizzata, true);
  // Senza codifica resta da codificare, e si dice già autorizzata.
  const senza = s({ Blocco: 'SenzaProposta', RegistrataMatrix: false });
  assert.deepEqual([senza.giaAutorizzata, senza.stato], [true, 'da-codificare']);
});

test('già autorizzata: il giro la conta fra le autorizzate', async () => {
  const archivio = archivioDi();
  const a = await ambiente({ archivio });
  const prima = (await a.chiedi(a.FR, 'giro')).corpo;
  const daAutorizzare = prima.fatture.filter(f => f.stato === 'da-autorizzare').map(f => DATI.coda.findIndex(c => c.Chiave === f.chiave));
  assert.equal(daAutorizzare.length, 17);
  giaFuori(archivio.stato, daAutorizzare.slice(0, 15));
  const automatica = DATI.coda.findIndex(c => c.Chiave === prima.fatture.find(f => f.decisione === 'AutorizzataAutomatica' && f.stato === 'autorizzata').chiave);
  const senzaCodifica = DATI.coda.findIndex(c => c.Chiave === prima.fatture.find(f => f.stato === 'da-codificare').chiave);
  giaFuori(archivio.stato, [automatica, senzaCodifica]);
  const d = (await a.chiedi(a.FR, 'giro')).corpo;
  const n = d.numeri;
  assert.deepEqual([n.daFare, n.daCodificare, n.daAutorizzare, n.autorizzate, n.fatture], [40, 38, 2, 20, 60]);
  assert.equal(n.daCodificare + n.daAutorizzare + n.autorizzate + n.nonAutorizzate + n.rinviate, n.fatture);
  assert.deepEqual(['daAutorizzare', 'autorizzate', 'daFare'].map(k => d.perSocieta.reduce((t, x) => t + x[k], 0)), [2, 20, 40]);
  const di = i => d.fatture.find(f => f.chiave === chiaveDi(i));
  assert.deepEqual([di(daAutorizzare[0]).giaAutorizzata, di(daAutorizzare[0]).decisione, di(daAutorizzare[0]).stato], [true, 'Autorizzata', 'autorizzata']);
  assert.deepEqual([di(automatica).giaAutorizzata, di(automatica).decisione], [true, 'Autorizzata']);
  assert.deepEqual([di(senzaCodifica).giaAutorizzata, di(senzaCodifica).stato], [true, 'da-codificare']);
  assert.equal(di(daAutorizzare[16]).giaAutorizzata, false);
  assert.equal((await a.chiedi(a.FR, 'conta')).corpo.giro.daFare, 40);
  const scheda = (await a.chiedi(a.FR, 'scheda', { chiave: chiaveDi(daAutorizzare[0]) })).corpo;
  assert.deepEqual([scheda.fattura.giaAutorizzata, scheda.fattura.stato], [true, 'autorizzata']);
});

test('già autorizzata: il server non la autorizza una seconda volta; «Non autorizzare» resta', async () => {
  const archivio = archivioDi();
  const a = await ambiente({ archivio });
  giaFuori(archivio.stato, [4]);
  const aut = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(4), decisione: 'Autorizzata' });
  assert.deepEqual([aut.stato, aut.corpo.esito, archivio.stato.decisioni.length], [409, 'gia_autorizzata', 0]);
  // Senza codifica ma già autorizzata: la stessa risposta, non «codifica incompleta».
  giaFuori(archivio.stato, [37]);
  const senza = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(37), decisione: 'Autorizzata' });
  assert.deepEqual([senza.stato, senza.corpo.esito], [409, 'gia_autorizzata']);
  // Codificata nell'app e poi autorizzata fuori: la codifica non si corregge più, come per l'autorizzazione di una persona.
  const codifica = righeDi(2).map(propostaDi);
  assert.equal((await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica })).stato, 200);
  giaFuori(archivio.stato, [2], '2026-12-17T16:00:00Z');
  const corretta = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(2), codifica });
  assert.deepEqual([corretta.stato, corretta.corpo.esito], [409, 'codifica_autorizzata']);
  // «Non autorizzata» passa e vale; poi si può di nuovo autorizzare (la decisione dell'app è più recente).
  const prima = archivio.stato.decisioni.length;
  const no = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(4), decisione: 'NonAutorizzata', motivo: 'di prova' });
  assert.deepEqual([no.stato, no.corpo.fattura.stato, no.corpo.fattura.giaAutorizzata, archivio.stato.decisioni.length], [200, 'non-autorizzata', false, prima + 1]);
  const si = await a.chiedi(a.FR, 'decidi', { idEvento: uuid(), chiave: chiaveDi(4), decisione: 'Autorizzata' });
  assert.deepEqual([si.stato, si.corpo.fattura.stato, si.corpo.fattura.giaAutorizzata], [200, 'autorizzata', false]);
});

test('già autorizzata: nel blocco è saltata col suo motivo, le altre si autorizzano', async () => {
  const archivio = archivioDi();
  const a = await ambiente({ archivio });
  const d = (await a.chiedi(a.FR, 'giro')).corpo;
  const pronte = d.fatture.filter(f => f.stato === 'da-autorizzare' && f.codificaVisibile).slice(0, 3);
  const k = pronte.map(f => f.chiave);
  // Vista «da autorizzare», e intanto autorizzata fuori dall'app.
  giaFuori(archivio.stato, [DATI.coda.findIndex(c => c.Chiave === k[0])]);
  const r = await a.manda(a.FR, 'blocco', { idEvento: uuid(), cosa: 'autorizza', fatture: pronte.map(f => ({ chiave: f.chiave, codifica: f.codifica, dubbio: f.dubbio })) });
  assert.deepEqual(r.corpo.fatte, [k[1], k[2]], JSON.stringify(r.corpo));
  assert.deepEqual(r.corpo.saltate, [{ chiave: k[0], motivo: 'gia_autorizzata' }]);
  assert.deepEqual(archivio.stato.decisioni.map(x => x.Chiave), [k[1], k[2]]);
});

test('il numero di riga nello Stato fatture: solo a chi può aprire quella scheda, e un guasto non ferma la schermata', async () => {
  const chiesti = [];
  const statoFatture = async chiavi => { chiesti.push(chiavi); return chiavi.slice(1).map((chiave, i) => ({ chiave, id: String(500 + i) })); };
  const a = await ambiente({ statoFatture });
  // EN supervisiona il giro e la validazione; FR supervisiona solo il giro; RB vede solo «Da pagare».
  const righe = (await a.chiedi(a.EN, 'da-pagare')).corpo.righe;
  assert.ok(righe.length > 2);
  assert.equal('idStatoFatture' in righe[0], false, 'una fattura che lì non c\'è resta senza numero');
  assert.deepEqual(righe.slice(1, 3).map(r => r.idStatoFatture), ['500', '501']);
  const chiave = DATI.coda[0].Chiave;
  const solo = await ambiente({ statoFatture: async ([k]) => [{ chiave: k, id: '77' }] });
  assert.equal((await solo.chiedi(solo.EN, 'scheda', { chiave })).corpo.idStatoFatture, '77');
  assert.equal('idStatoFatture' in (await solo.chiedi(solo.FR, 'scheda', { chiave })).corpo, false);
  const quante = chiesti.length;
  for (const chi of [a.FR, a.RB]) assert.ok((await a.chiedi(chi, 'da-pagare')).corpo.righe.every(r => !('idStatoFatture' in r)));
  assert.equal(chiesti.length, quante, 'per loro la lista non si legge');
  const rotto = await ambiente({ statoFatture: async () => { throw new Error('lista ferma'); } });
  const r = await rotto.chiedi(rotto.EN, 'da-pagare');
  assert.equal(r.stato, 200);
  assert.ok(r.corpo.righe.every(x => !('idStatoFatture' in x)));
  assert.ok(rotto.registro.some(x => /numeri di riga: lista ferma/.test(x)));
});
