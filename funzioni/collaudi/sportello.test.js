// L'azione `documento` della funzione `sal` (sportello dei file):
// contro la previsione scritta in `sportello/PrevisioneCollaudo.md`, sezione B.
// Relay finto (una funzione `chiama`), liste finte, identità finta, DATI INVENTATI.
// Le cose che devono combaciare con il programma dello sportello (testo del
// sigillo, gettone) si confrontano con il codice di `sportello/src`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi } from '../src/identita.js';
import { creaAccesso } from '../src/accesso.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { creaListeSal } from '../src/liste-sal.js';
import { creaSal } from '../src/sal.js';
import {
  creaSportello, riferimentoDa, personeAbilitateDa, testoDaSigillare, creaGettone, chiaveSigilloDa, MASSIMO_BYTE, firmaRitorno, ESITI_SPORTELLO,
} from '../src/sportello.js';
import { creaListeSalFinte, datiSalInventati, CHIAVE_A, CHIAVE_B, CHIAVE_EMESSO } from './liste-sal-finte.js';
import { creaVerificatore, testoDaSigillare as testoPc, firmaRitorno as ritornoPc } from '../../sportello/src/sigillo.js';
import { creaGettone as gettonePc } from '../../sportello/src/gettone.js';

const TOKEN = 'LLI-SEGN-collaudo-0720';
let orologio = Date.UTC(2026, 11, 19, 10, 0, 0);
const CHIAVE_SIGILLO = crypto.randomBytes(32).toString('base64url');
const AMBIENTE = {
  SPORTELLO_ATTIVO: 'si',
  SPORTELLO_PERSONE: 'amministratore-di-prova',
  SPORTELLO_RELAY_SPAZIO: 'spazio-finto-di-prova',
  SPORTELLO_RELAY_CONNESSIONE: 'sportello-finto',
  SPORTELLO_RELAY_REGOLA: 'chiedi',
  SPORTELLO_RELAY_CHIAVE: 'chiave-finta-del-relay',
  SPORTELLO_SIGILLO: CHIAVE_SIGILLO,
};
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(500)]);
const XLSX = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), crypto.randomBytes(500)]);
const MIME_PDF = 'application/pdf';
const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function nuovoDispositivo(id) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { id, privateKey, spki, impronta: improntaDi(spki) };
}
function richiesta(dev, azione, parametri = {}, { token = TOKEN, senzaFirma = false } = {}) {
  const d = { token, azione, impronta: dev.impronta, istante: orologio, nonce: crypto.randomBytes(16).toString('base64url'), parametri };
  d.firma = crypto.sign('sha256', Buffer.from(testoDaFirmare(d), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  if (senzaFirma) delete d.firma;
  if (azione === 'chiedi') d.chiavePubblica = dev.spki;
  return d;
}

// I dati: A ha bozza e file; l'emesso di CHIAVE_EMESSO ha un PDF; B ha i campi vuoti o strani.
function dati() {
  const d = datiSalInventati();
  const c = k => d.ConteggiSalProva.find(x => x.Title === k);
  c(CHIAVE_A).BozzaSal = `Z:${'\\'}Archivio${'\\'}Commessa1${'\\'}Fornitori${'\\'}Alfa${'\\'}SL${'\\'}Bozza01.xlsx`;
  c(CHIAVE_A).FileConteggio = `Z:${'\\'}Archivio${'\\'}Commessa1${'\\'}Fornitori${'\\'}Alfa${'\\'}SL${'\\'}Conteggio01.xlsx`;
  c(CHIAVE_B).BozzaSal = '';
  c(CHIAVE_B).FileConteggio = `${'\\'.repeat(2)}macchina${'\\'}cartella${'\\'}Conteggio02.xlsx`;
  const e = d.SalEmessiSalProva.find(x => x.ChiaveConteggio === CHIAVE_EMESSO);
  e.PercorsoPdf = `Z:${'\\'}Archivio${'\\'}Commessa1${'\\'}Fornitori${'\\'}Alfa${'\\'}SL${'\\'}Sal02.pdf`;
  return d;
}

async function banco({ ambiente = AMBIENTE, risposta = null } = {}) {
  const finte = creaListeSalFinte({ dati: dati() });
  const dispositivi = creaTelefoniInMemoria();
  const F = nuovoDispositivo('F');
  await dispositivi.scrivi('in-attesa', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
  const persone = [
    { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture', 'sal'], ruoli: ['amministra'] },
    { nome: 'Validatore Uno', ufficio: '', tipo: 'persona', moduli: ['sal'], ruoli: [] },
  ];
  const identita = creaIdentita({
    dispositivi, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [F.impronta], ora: () => orologio, personeIniziali: persone,
  });
  const accesso = creaAccesso({ identita, token: TOKEN, ora: () => orologio });
  const liste = creaListeSal({
    sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, leggiBinario: finte.leggiFile, modalita: '', ora: () => orologio,
  });
  // Il relay finto: registra ogni chiamata; `risposta` decide cosa torna.
  const chiamate = [];
  const chiama = async (url, opz) => {
    chiamate.push({ url, intestazioni: opz.headers, corpo: JSON.parse(opz.body) });
    if (risposta === 'lancia') throw new Error('rete');
    if (risposta === 'attesa') await new Promise((_, rif) => opz.signal.addEventListener('abort', () => rif(Object.assign(new Error('abort'), { name: 'AbortError' }))));
    const r = typeof risposta === 'function' ? risposta(chiamate[chiamate.length - 1]) : risposta;
    const out = r || new Response(PDF, { status: 200, headers: { 'Content-Type': MIME_PDF } });
    // Il PC vero firma la risposta: il relay finto lo fa per i 200 buoni, salvo il caso «senza sigillo» o con un sigillo già scelto.
    if (out.status === 200 && !out.headers.has('x-sportello-sigillo') && !out.headers.has('x-prova-senza-sigillo')) {
      const byte = Buffer.from(await out.clone().arrayBuffer());
      const h = new Headers(out.headers);
      h.set('X-Sportello-Sigillo', firmaRitorno(Buffer.from(ambiente.SPORTELLO_SIGILLO, 'base64url'), { nonce: chiamate[chiamate.length - 1].corpo.nonce, byte, tipo: String(out.headers.get('content-type')).split(';')[0].trim().toLowerCase() }));
      return new Response(byte, { status: 200, headers: h });
    }
    return out;
  };
  const sportello = creaSportello({ ambiente, chiama, ora: () => orologio });
  const sal = creaSal({ identita, liste, token: TOKEN, ora: () => orologio, sportello });
  const registro = [];
  const accessi = [];
  const chiedi = (dev, azione, parametri, opz) => sal.gestisci(richiesta(dev, azione, parametri, opz), {
    registra: (p, e) => registro.push(`${p}: ${e && e.message}`), accesso: t => accessi.push(t),
  });
  const registra = async (dev, persona) => {
    const c = await accesso.gestisci(richiesta(dev, 'chiedi', { nome: `Telefono ${dev.id}`, tipo: 'telefono', idDispositivo: `disp-${dev.id}-0001` }));
    assert.equal(c.corpo.esito, 'in_attesa', JSON.stringify(c.corpo));
    const a = await accesso.gestisci(richiesta(F, 'abilita', { dispositivo: dev.impronta, codice: c.corpo.codice, persona }));
    assert.equal(a.corpo.esito, 'ok', JSON.stringify(a.corpo));
  };
  const A = nuovoDispositivo('A'); await registra(A, 'amministratore-di-prova');
  const V1 = nuovoDispositivo('V1'); await registra(V1, 'validatore-uno');
  const X = nuovoDispositivo('X'); // mai registrato
  return {
    finte, chiedi, A, V1, X, chiamate, registro, accessi,
    scritture: () => finte.stato.richieste.filter(i => !i.startsWith('GET')),
  };
}

// --- Le buone --------------------------------------------------------------------------
test('F1 bozza: 200, byte uguali, sigillo valido anche per il programma dello sportello, riferimento senza lettera', async () => {
  const b = await banco();
  const r = await b.chiedi(b.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A });
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.equal(Buffer.compare(Buffer.from(r.binario), PDF), 0);
  assert.equal(b.chiamate.length, 1);
  const c = b.chiamate[0];
  assert.equal(c.url, 'https://spazio-finto-di-prova.servicebus.windows.net/sportello-finto');
  assert.match(c.intestazioni.ServiceBusAuthorization, /^SharedAccessSignature sr=.+&sig=.+&se=\d+&skn=chiedi$/);
  assert.equal(c.corpo.riferimento, 'Archivio/Commessa1/Fornitori/Alfa/SL/Bozza01.xlsx');
  assert.equal(c.corpo.tipo, 'bozza');
  assert.equal(c.corpo.chiave, CHIAVE_A);
  // Lo stesso sigillo lo accetta il verificatore del programma (testo firmato identico).
  const verifica = creaVerificatore({ chiave: chiaveSigilloDa(CHIAVE_SIGILLO), ora: () => orologio });
  assert.deepEqual(verifica(c.corpo), { ok: true });
});
test('F2 pdf emesso, per chiave del conteggio: 200', async () => {
  const b = await banco();
  const r = await b.chiedi(b.A, 'documento', { tipo: 'pdf', chiave: CHIAVE_EMESSO });
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.equal(b.chiamate.length, 1);
  assert.equal(b.chiamate[0].corpo.riferimento, 'Archivio/Commessa1/Fornitori/Alfa/SL/Sal02.pdf');
});
test('F3 conteggio del fornitore: 200 (Excel)', async () => {
  const b = await banco({ risposta: new Response(XLSX, { status: 200, headers: { 'Content-Type': MIME_XLSX } }) });
  const r = await b.chiedi(b.A, 'documento', { tipo: 'conteggio', chiave: CHIAVE_A });
  assert.equal(r.stato, 200);
  assert.equal(r.tipo, MIME_XLSX);
  assert.equal(b.chiamate[0].corpo.riferimento, 'Archivio/Commessa1/Fornitori/Alfa/SL/Conteggio01.xlsx');
});

// --- Le cattive, a zero chiamate al relay -------------------------------------------------
async function zero(b, esito, stato, azione = () => b.chiedi(b.A, 'documento', { tipo: 'pdf', chiave: CHIAVE_A })) {
  const r = await azione();
  assert.equal(r.stato, stato, JSON.stringify(r.corpo));
  assert.equal(r.corpo.esito, esito);
  assert.equal(b.chiamate.length, 0, 'il relay non doveva essere chiamato');
  return r;
}
test('F4 conteggio inesistente: 404, relay mai chiamato', async () => {
  const b = await banco();
  await zero(b, 'conteggio_non_trovato', 404, () => b.chiedi(b.A, 'documento', { tipo: 'bozza', chiave: 'Nessuno/NonEsiste.xlsx|SNZ2.2' }));
});
test('F5 tipo non ammesso: 400', async () => {
  const b = await banco();
  await zero(b, 'payload_incompleto', 400, () => b.chiedi(b.A, 'documento', { tipo: 'percorso', chiave: CHIAVE_A }));
});
test('F6 persona del SAL ma non abilitata: 403', async () => {
  const b = await banco();
  await zero(b, 'sportello_non_abilitato', 403, () => b.chiedi(b.V1, 'documento', { tipo: 'bozza', chiave: CHIAVE_A }));
});
test('F7 telefono non registrato: rifiutato dall\'identità, relay mai chiamato', async () => {
  const b = await banco();
  const r = await b.chiedi(b.X, 'documento', { tipo: 'bozza', chiave: CHIAVE_A });
  assert.ok(r.stato === 401 || r.stato === 403, `stato ${r.stato} ${JSON.stringify(r.corpo)}`);
  assert.equal(b.chiamate.length, 0);
});
test('F8 firma mancante: 400', async () => {
  const b = await banco();
  const r = await b.chiedi(b.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A }, { senzaFirma: true });
  assert.deepEqual([r.stato, r.corpo.esito], [400, 'payload_incompleto']);
  assert.equal(b.chiamate.length, 0);
});
test('F9 codice di accesso sbagliato: 401', async () => {
  const b = await banco();
  const r = await b.chiedi(b.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A }, { token: 'sbagliato' });
  assert.deepEqual([r.stato, r.corpo.esito], [401, 'token_non_valido']);
  assert.equal(b.chiamate.length, 0);
});
test('F10 interruttore spento: 503 per chi è abilitato, 403 per gli altri senza dire se è acceso', async () => {
  const b = await banco({ ambiente: { ...AMBIENTE, SPORTELLO_ATTIVO: '' } });
  await zero(b, 'sportello_non_attivo', 503, () => b.chiedi(b.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A }));
  await zero(b, 'sportello_non_abilitato', 403, () => b.chiedi(b.V1, 'documento', { tipo: 'bozza', chiave: CHIAVE_A }));
});

// --- Le cattive, con una chiamata al relay -------------------------------------------------
test('F11 relay 502 (PC spento): 503 sportello_spento, sotto 5 s', async () => {
  const b = await banco({ risposta: new Response('nessuno in ascolto', { status: 502 }) });
  const t = Date.now();
  const r = await b.chiedi(b.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A });
  assert.deepEqual([r.stato, r.corpo.esito], [503, 'sportello_spento']);
  assert.ok(Date.now() - t < 5000);
  assert.equal(b.chiamate.length, 1);
});
test('F12 relay 504: 504 sportello_scaduto', async () => {
  const b = await banco({ risposta: new Response('', { status: 504 }) });
  const r = await b.chiedi(b.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A });
  assert.deepEqual([r.stato, r.corpo.esito], [504, 'sportello_scaduto']);
  assert.equal(b.chiamate.length, 1);
});
test('F13 il PC dice file_non_trovato: 404', async () => {
  const b = await banco({ risposta: new Response(JSON.stringify({ esito: 'file_non_trovato' }), { status: 404, headers: { 'Content-Type': 'application/json' } }) });
  const r = await b.chiedi(b.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A });
  assert.deepEqual([r.stato, r.corpo.esito], [404, 'file_non_trovato']);
  assert.equal(b.chiamate.length, 1);
});
test('F14 campo vuoto nella lista: 404 documento_non_disponibile, relay mai chiamato', async () => {
  const b = await banco();
  await zero(b, 'documento_non_disponibile', 404, () => b.chiedi(b.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_B }));
});
test('F15 campo con percorso di rete: 422 percorso_non_ammesso, relay mai chiamato', async () => {
  const b = await banco();
  await zero(b, 'percorso_non_ammesso', 422, () => b.chiedi(b.A, 'documento', { tipo: 'conteggio', chiave: CHIAVE_B }));
});
test('F16 il telefono manda un riferimento: 400 sul campo riferimento, relay mai chiamato', async () => {
  const b = await banco();
  const r = await b.chiedi(b.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A, riferimento: 'Archivio/Commessa1/Fornitori/Alfa/SL/Bozza01.xlsx' });
  assert.deepEqual([r.stato, r.corpo.esito, r.corpo.campo], [400, 'payload_incompleto', 'riferimento']);
  assert.equal(b.chiamate.length, 0);
});
test('F17 il relay risponde con un tipo non ammesso: 502 risposta_non_valida', async () => {
  const b = await banco({ risposta: new Response('<html>no</html>', { status: 200, headers: { 'Content-Type': 'text/html' } }) });
  const r = await b.chiedi(b.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A });
  assert.deepEqual([r.stato, r.corpo.esito], [502, 'risposta_non_valida']);
  assert.equal(b.chiamate.length, 1);
});
test('F17b dichiara PDF ma i byte non lo sono; F17c dichiara html ma i byte sono un PDF: 502 in entrambi', async () => {
  const b1 = await banco({ risposta: new Response('<html>no</html>', { status: 200, headers: { 'Content-Type': MIME_PDF } }) });
  const r1 = await b1.chiedi(b1.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A });
  assert.deepEqual([r1.stato, r1.corpo.esito], [502, 'risposta_non_valida']);
  const b2 = await banco({ risposta: new Response(PDF, { status: 200, headers: { 'Content-Type': 'text/html' } }) });
  const r2 = await b2.chiedi(b2.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A });
  assert.deepEqual([r2.stato, r2.corpo.esito], [502, 'risposta_non_valida']);
  const b3 = await banco({ risposta: new Response(PDF, { status: 200, headers: { 'Content-Type': MIME_XLSX } }) });
  const r3 = await b3.chiedi(b3.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A });
  assert.deepEqual([r3.stato, r3.corpo.esito], [502, 'risposta_non_valida']);
});
test('F18 il relay risponde con più di 8 MiB: 413 documento_troppo_grande', async () => {
  const grande = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(MASSIMO_BYTE)]);
  const b = await banco({ risposta: new Response(grande, { status: 200, headers: { 'Content-Type': MIME_PDF } }) });
  const r = await b.chiedi(b.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A });
  assert.deepEqual([r.stato, r.corpo.esito], [413, 'documento_troppo_grande']);
  assert.equal(b.chiamate.length, 1);
});

// --- Oltre la previsione: coerenza fra le copie, scheda, nessuna scrittura ----------------------
test('coerenza: testo del sigillo e gettone sono identici a quelli del programma dello sportello', () => {
  const corpo = {
    v: 1, tipo: 'pdf', chiave: 'Alfa/File.xlsx|Cm1', riferimento: 'A/B/SL/x.pdf', impronta: 'i', istante: 5, nonce: 'n'.repeat(20),
  };
  assert.equal(testoDaSigillare(corpo), testoPc(corpo));
  const a = creaGettone({ uri: 'http://x.example/c', regola: 'r', chiave: 'k', ora: () => 7000, durataS: 30 });
  assert.equal(a, gettonePc({ uri: 'http://x.example/c', regola: 'r', chiave: 'k', ora: () => 7000, durataS: 30 }));
});
test('E1 ogni rifiuto del programma ha il suo stato, e ogni stato la sua frase nell\'app', () => {
  const leggi = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
  const delPc = [...leggi('../../sportello/src/percorso.js').matchAll(/new Rifiuto\(\d+, '([a-z_]+)'/g)].map(m => m[1]);
  assert.ok(delPc.includes('passaggio_negato') && delPc.includes('accesso_negato'));
  // Il tipo lo controlla già la funzione: dal PC non arriva.
  assert.deepEqual([...new Set(delPc)].filter(e => e !== 'tipo_non_ammesso' && !Object.hasOwn(ESITI_SPORTELLO, e)), []);
  const frasi = /export const FRASI = \{([\s\S]*?)\n\};/.exec(leggi('../../modules/sal/servizio.js'))[1];
  const senza = Object.keys(ESITI_SPORTELLO).filter(e => !new RegExp(`^  ${e}: `, 'm').test(frasi));
  assert.deepEqual(senza, []);
});
test('riferimentoDa: toglie la lettera, rifiuta il resto', () => {
  assert.equal(riferimentoDa(`Z:${'\\'}A${'\\'}B${'\\'}c.pdf`), 'A/B/c.pdf');
  assert.equal(riferimentoDa('Z:/A/B/c.pdf'), 'A/B/c.pdf');
  for (const male of ['', 'A/B/c.pdf', `${'\\'.repeat(2)}m${'\\'}c${'\\'}f.pdf`, `Z:${'\\'}A${'\\'}..${'\\'}c.pdf`, `Z:${'\\'}A${'\\'}${'\\'}c.pdf`, 'Z:/A/B/c.pdf:flusso', 'Z:/']) {
    assert.equal(riferimentoDa(male), null, male);
  }
});
test('persone abilitate: per tipo, e senza voci valide nessuno', () => {
  const m = personeAbilitateDa('francesco:pdf+bozza, altro-id ,X:pdf,   ');
  assert.deepEqual([...m.get('francesco')].sort(), ['bozza', 'pdf']);
  assert.equal(m.get('altro-id').size, 3);
  assert.equal(m.has('X'), false);
  assert.equal(personeAbilitateDa('').size, 0);
});
test('persone abilitate: i due punti senza un tipo valido non abilitano nessuno', () => {
  for (const voce of ['mario:', 'mario: ', 'mario:+', 'mario:refuso', 'mario:,']) assert.equal(personeAbilitateDa(voce).size, 0, voce);
  assert.equal(personeAbilitateDa('mario').get('mario').size, 3);
  assert.deepEqual([...personeAbilitateDa('mario:pdf+refuso').get('mario')], ['pdf']);
});
test('scheda ed emessi: «sportello» compare solo per chi è abilitato, e solo se è acceso', async () => {
  const b = await banco();
  const a = await b.chiedi(b.A, 'scheda', { chiave: CHIAVE_A });
  assert.equal(a.stato, 200, JSON.stringify(a.corpo));
  assert.deepEqual([...a.corpo.sportello].sort(), ['bozza', 'conteggio', 'pdf']);
  const e = await b.chiedi(b.A, 'emessi', {});
  assert.deepEqual([...e.corpo.sportello].sort(), ['bozza', 'conteggio', 'pdf']);
  const s = await b.chiedi(b.V1, 'elenco', {});
  assert.equal(s.stato, 200);
  const spento = await banco({ ambiente: { ...AMBIENTE, SPORTELLO_ATTIVO: '' } });
  const a2 = await spento.chiedi(spento.A, 'scheda', { chiave: CHIAVE_A });
  assert.equal('sportello' in a2.corpo, false);
});
test('nessuna scrittura sulle liste e nessuna chiamata fuori dal relay', async () => {
  const b = await banco();
  await b.chiedi(b.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A });
  await b.chiedi(b.A, 'documento', { tipo: 'pdf', chiave: CHIAVE_EMESSO });
  await b.chiedi(b.A, 'documento', { tipo: 'bozza', chiave: 'Nessuno/NonEsiste.xlsx|X' });
  assert.deepEqual(b.scritture(), []);
  assert.ok(b.chiamate.every(c => new URL(c.url).hostname === 'spazio-finto-di-prova.servicebus.windows.net'));
  assert.ok(b.accessi.some(t => t.startsWith('documento persona=')));
});
test('errore di rete verso il relay: 503 sportello_spento', async () => {
  const b = await banco({ risposta: 'lancia' });
  const r = await b.chiedi(b.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A });
  assert.deepEqual([r.stato, r.corpo.esito], [503, 'sportello_spento']);
});

// --- Dalla rilettura di sicurezza (20/12/2026) -----------------------------------------------
test('M1 il PC firma anche la risposta: senza sigillo, con sigillo sbagliato o di un altro file i byte non passano', async () => {
  // senza sigillo
  const b1 = await banco({ risposta: new Response(PDF, { status: 200, headers: { 'Content-Type': MIME_PDF, 'X-Prova-Senza-Sigillo': '1' } }) });
  const r1 = await b1.chiedi(b1.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A });
  assert.deepEqual([r1.stato, r1.corpo.esito], [502, 'risposta_non_valida']);
  assert.ok(!r1.binario, 'nessun byte passa');
  // sigillo di un altro contenuto (chi ascolta con la sola chiave del relay non conosce quella del sigillo)
  const chiaveFalsa = crypto.randomBytes(32);
  const b2 = await banco({ risposta: c => new Response(PDF, { status: 200, headers: { 'Content-Type': MIME_PDF, 'X-Sportello-Sigillo': firmaRitorno(chiaveFalsa, { nonce: c.corpo.nonce, byte: PDF, tipo: MIME_PDF }) } }) });
  const r2 = await b2.chiedi(b2.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A });
  assert.deepEqual([r2.stato, r2.corpo.esito], [502, 'risposta_non_valida']);
  // sigillo giusto ma per altri byte
  const b3 = await banco({ risposta: c => new Response(PDF, { status: 200, headers: { 'Content-Type': MIME_PDF, 'X-Sportello-Sigillo': firmaRitorno(Buffer.from(AMBIENTE.SPORTELLO_SIGILLO, 'base64url'), { nonce: c.corpo.nonce, byte: XLSX, tipo: MIME_PDF }) } }) });
  const r3 = await b3.chiedi(b3.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A });
  assert.deepEqual([r3.stato, r3.corpo.esito], [502, 'risposta_non_valida']);
  // sigillo giusto ma di un'altra richiesta (altro nonce): un ripasso di una risposta vecchia
  const b4 = await banco({ risposta: () => new Response(PDF, { status: 200, headers: { 'Content-Type': MIME_PDF, 'X-Sportello-Sigillo': firmaRitorno(Buffer.from(AMBIENTE.SPORTELLO_SIGILLO, 'base64url'), { nonce: 'altro-nonce-0000000000', byte: PDF, tipo: MIME_PDF }) } }) });
  const r4 = await b4.chiedi(b4.A, 'documento', { tipo: 'bozza', chiave: CHIAVE_A });
  assert.deepEqual([r4.stato, r4.corpo.esito], [502, 'risposta_non_valida']);
});
test('M1 il testo del sigillo di ritorno è identico a quello del programma dello sportello', () => {
  const k = crypto.randomBytes(32);
  const arg = { nonce: 'n'.repeat(20), byte: PDF, tipo: MIME_PDF };
  assert.equal(firmaRitorno(k, arg), ritornoPc(k, arg));
});
test('M3 chi è abilitato ma non supervisiona e non ha il conteggio girato: 403 non_girato, relay mai chiamato', async () => {
  const b = await banco({ ambiente: { ...AMBIENTE, SPORTELLO_PERSONE: 'amministratore-di-prova,validatore-uno' } });
  await zero(b, 'non_girato', 403, () => b.chiedi(b.V1, 'documento', { tipo: 'bozza', chiave: CHIAVE_A }));
});
