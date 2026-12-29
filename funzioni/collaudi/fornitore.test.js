// Il fornitore si trova da qualsiasi parte del nome (0.58.0, consegna
// AppConsegnaSviluppo0571: un pezzo dal mezzo del nome non trovava niente).
// Lista finta di 6.000 righe (sopra la soglia di 5.000) con tre fornitori dal
// nome INVENTATO al posto di alcuni «Fornitore di prova NNN».
//
// PREVISIONE, scritta prima di girarlo:
//   - «monteve», «MONTEVERDE», «calcestruzzi monteverde» trovano solo le righe
//     di «Calcestruzzi Monteverde Srl» (50 righe: una ogni 120);
//   - «alpe» trova «Ferramenta Àlpe S.n.c.» (accento indifferente), e anche
//     «ferramenta alpe snc» (punteggiatura indifferente); «l'edile» ed «edile»
//     trovano «L'Edile Montesano»;
//   - «monte» trova due fornitori, 100 righe: due pagine da 50, e il filtro dei
//     due nomi c'è in tutte e due le richieste delle fatture;
//   - «prova» trova 116 nomi: 400 `fornitore_troppi` col testo cercato;
//     «zzzz»: 200 `fornitore_nessuno` col testo cercato; nessuna richiesta di
//     fatture in tutti e due;
//   - l'elenco dei nomi si legge a pagine da 5.000 senza filtro (2 richieste per
//     6.000 righe), una volta sola per 30 minuti; dopo 31 minuti si rilegge;
//   - nessuna richiesta tocca la soglia (la lista finta risponderebbe 500).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { creaStatoFatture, testoDaFirmare, improntaDi } from '../src/stato-fatture.js';
import { creaTelefoniInMemoria } from '../src/tabelle.js';
import { creaListaStatoFatture, normalizzaNome, filtroDi, MAX_FORNITORI } from '../src/lista-stato-fatture.js';
import { creaListaFinta, righeInventate } from './lista-finta.js';
import { suLista, lettoriDi } from './archivio-delle-fatture.js';

const TOKEN = 'LLI-SEGN-collaudo-0580-fornitore';
// L'8 ha uno spazio in coda, com'è scritto nella lista: il filtro lo vuole
// identico (revisione 0.58.0).
const NOMI = { 5: 'Calcestruzzi Monteverde Srl', 6: 'Ferramenta Àlpe S.n.c.', 7: 'L\'Edile Montesano', 8: 'Beta Ponteggi Srl ' };
// Un nome che compare SOLO dopo la riga 5.000, cioè solo nella seconda pagina
// dell'elenco dei nomi.
const SOLO_SECONDA = { 5500: 'Gamma Sabbie Unica' };
let orologio = Date.UTC(2026, 11, 7, 20, 0, 0);

function nuovoTelefono(id) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { id, privateKey, spki, impronta: improntaDi(spki) };
}
function richiesta(tel, azione, parametri = {}) {
  const d = { token: TOKEN, azione, impronta: tel.impronta, istante: orologio, nonce: crypto.randomBytes(16).toString('base64url'), parametri };
  d.firma = crypto.sign('sha256', Buffer.from(testoDaFirmare(d), 'utf8'), { key: tel.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  if (azione === 'chiedi') d.chiavePubblica = tel.spki;
  return d;
}

async function ambiente({ altri = {} } = {}) {
  const righe = righeInventate(6000).map((r, i) => {
    const t = altri[i] || SOLO_SECONDA[i] || NOMI[i % 120];
    return t ? { ...r, Title: t } : r;
  });
  const finta = creaListaFinta({ righe });
  const { lista } = lettoriDi({ finta, sito: 'https://esempio.sharepoint.invalid/sites/prova', ora: () => orologio });
  const F = nuovoTelefono('F');
  const registro = [];
  const sf = creaStatoFatture({
    telefoni: creaTelefoniInMemoria(), lista, token: TOKEN, amministratori: [F.impronta],
    registra: (passo, e) => registro.push(`${passo}: ${e && e.message}`), accesso: () => {}, ora: () => orologio,
  });
  await sf.gestisci(richiesta(F, 'chiedi', { nome: 'Amministratore di prova', idDispositivo: 'disp-F-0001' }));
  const A = nuovoTelefono('A');
  const c = await sf.gestisci(richiesta(A, 'chiedi', { nome: 'Persona di prova', idDispositivo: 'disp-A-0001' }));
  assert.equal(c.corpo.esito, 'in_attesa', JSON.stringify(c.corpo));
  const a = await sf.gestisci(richiesta(F, 'abilita', { telefono: A.impronta, codice: c.corpo.codice }));
  assert.equal(a.corpo.esito, 'ok', JSON.stringify(a.corpo));
  const cerca = parametri => sf.gestisci(richiesta(A, 'cerca', parametri));
  const delleFatture = () => finta.stato.richieste.filter(u => u.includes('/items?') && !/\$select=Title&/.test(u));
  const deiNomi = () => finta.stato.richieste.filter(u => /\/items\?\$select=Title&/.test(u));
  return { finta, cerca, delleFatture, deiNomi, registro };
}

const fornitori = r => [...new Set(r.corpo.righe.map(x => x.fornitore))].sort();

test('normalizza: minuscole, senza accenti né punteggiatura, spazi uniformi', () => {
  assert.equal(normalizzaNome('  Ferramenta  Àlpe S.n.c. '), 'ferramenta alpe snc');
  assert.equal(normalizzaNome('L\'Edile-Montano/Srl'), 'ledile montano srl');
  assert.equal(filtroDi({ cantiere: 'MNG', stato: 'Da pagare', fornitori: ['L\'Edile Montesano', 'Alfa'] }),
    "(Title eq 'L''Edile Montesano' or Title eq 'Alfa') and Commessa eq 'MNG' and Stato eq 'Da pagare'");
  assert.equal(filtroDi({ fornitori: ['Alfa'] }), "Title eq 'Alfa'");
});

test('un pezzo del nome, in qualunque punto: maiuscole, accenti e punteggiatura indifferenti', async () => {
  const env = await ambiente();
  for (const cercato of ['monteve', 'MONTEVERDE', 'calcestruzzi monteverde', 'verde srl']) {
    const r = await env.cerca({ fornitore: cercato });
    assert.equal(r.stato, 200, `${cercato}: ${JSON.stringify(r.corpo)}`);
    assert.deepEqual(fornitori(r), ['Calcestruzzi Monteverde Srl'], cercato);
    assert.equal(r.corpo.righe.length, 50, cercato);
  }
  for (const cercato of ['alpe', 'ÀLPE', 'ferramenta alpe snc']) {
    assert.deepEqual(fornitori(await env.cerca({ fornitore: cercato })), ['Ferramenta Àlpe S.n.c.'], cercato);
  }
  for (const cercato of ['l\'edile', 'edile', 'ledile']) {
    assert.deepEqual(fornitori(await env.cerca({ fornitore: cercato })), ['L\'Edile Montesano'], cercato);
  }
  assert.deepEqual(env.registro, []);
});

test('due fornitori: il filtro dei nomi resta in ogni pagina', async () => {
  const env = await ambiente();
  const p1 = await env.cerca({ fornitore: 'monte' });
  assert.equal(p1.stato, 200);
  assert.equal(p1.corpo.righe.length, 50);
  assert.ok(p1.corpo.continua, 'c\'è una seconda pagina');
  const p2 = await env.cerca({ fornitore: 'monte', continua: p1.corpo.continua });
  assert.equal(p2.corpo.righe.length, 50);
  assert.equal(p2.corpo.continua, '');
  const tutte = [...p1.corpo.righe, ...p2.corpo.righe];
  assert.deepEqual([...new Set(tutte.map(x => x.fornitore))].sort(), ['Calcestruzzi Monteverde Srl', 'L\'Edile Montesano']);
  assert.equal(new Set(tutte.map(x => x.numero)).size, 100, 'nessuna riga ripetuta');
  if (!suLista) return; // da qui gli indirizzi di SharePoint
  const richieste = env.delleFatture();
  assert.equal(richieste.length, 2);
  for (const u of richieste) {
    const filtro = new URL(u).searchParams.get('$filter');
    assert.ok(filtro.includes("Title eq 'Calcestruzzi Monteverde Srl'") && filtro.includes("Title eq 'L''Edile Montesano'"), filtro);
  }
});

test('troppi nomi o nessun nome: la frase giusta col testo cercato, nessuna richiesta di fatture', async () => {
  const env = await ambiente();
  const troppi = await env.cerca({ fornitore: 'prova' });
  assert.deepEqual([troppi.stato, troppi.corpo.esito, troppi.corpo.cercato], [400, 'fornitore_troppi', 'prova']);
  assert.ok(troppi.corpo.quanti > MAX_FORNITORI, JSON.stringify(troppi.corpo));
  const nessuno = await env.cerca({ fornitore: 'zzzz' });
  assert.deepEqual([nessuno.stato, nessuno.corpo.esito, nessuno.corpo.cercato], [200, 'fornitore_nessuno', 'zzzz']);
  // Con un cantiere insieme vale lo stesso: il fornitore si risolve prima.
  const conCantiere = await env.cerca({ fornitore: 'zzzz', cantiere: 'MNG' });
  assert.equal(conCantiere.corpo.esito, 'fornitore_nessuno');
  assert.equal(env.delleFatture().length, 0);
});

test('l\'elenco dei nomi: a pagine da 5.000 senza filtro, una volta per 30 minuti', { skip: suLista ? false : 'le pagine sono di SharePoint; la rilettura è in archivio-fatture.test.js' }, async () => {
  const env = await ambiente();
  await env.cerca({ fornitore: 'monteve' });
  await env.cerca({ fornitore: 'alpe' });
  await env.cerca({ cantiere: 'MNG' });
  const nomi = env.deiNomi();
  assert.equal(nomi.length, 2, nomi.join('\n'));
  for (const u of nomi) {
    const q = new URL(u).searchParams;
    assert.equal(q.get('$filter'), null);
    assert.equal(q.get('$top'), '5000');
  }
  orologio += 29 * 60 * 1000;
  await env.cerca({ fornitore: 'monteve' });
  assert.equal(env.deiNomi().length, 2);
  orologio += 2 * 60 * 1000;
  await env.cerca({ fornitore: 'monteve' });
  assert.equal(env.deiNomi().length, 4);
  assert.deepEqual(env.registro, []);
});

// Dai rilievi della revisione 0.58.0.
test('revisione: spazio in coda, seconda pagina, «l edile», testo vuoto, elenco guasto, nomi lunghi', async () => {
  const env = await ambiente();
  // Il nome con lo spazio in coda: il filtro lo usa com'è e trova le sue righe.
  const beta = await env.cerca({ fornitore: 'ponteggi' });
  assert.equal(beta.stato, 200, JSON.stringify(beta.corpo));
  assert.deepEqual(fornitori(beta), ['Beta Ponteggi Srl ']);
  assert.ok(beta.corpo.righe.length > 0);
  // Il nome che sta solo nella seconda pagina dell'elenco.
  const gamma = await env.cerca({ fornitore: 'sabbie unica' });
  assert.deepEqual([gamma.stato, fornitori(gamma), gamma.corpo.righe.length], [200, ['Gamma Sabbie Unica'], 1]);
  // Spazi indifferenti: «l edile» come «l'edile».
  assert.deepEqual(fornitori(await env.cerca({ fornitore: 'l edile' })), ['L\'Edile Montesano']);
  // Tre caratteri di sola punteggiatura: corto, non «tutti i fornitori».
  const vuoto = await env.cerca({ fornitore: '...' });
  assert.deepEqual([vuoto.stato, vuoto.corpo.esito], [400, 'fornitore_corto']);

  // L'elenco dei nomi con la pagina successiva illeggibile: il suo esito, non
  // «la lista non risponde».
  if (suLista) {
    const rotta = await ambiente();
    rotta.finta.stato.guasto = 'nextlink';
    const r = await rotta.cerca({ fornitore: 'monteve' });
    assert.deepEqual([r.stato, r.corpo.esito], [502, 'lista_elenco_fornitori']);
  }

  // Sedici nomi lunghi (sotto i 20) che fanno un filtro troppo lungo: «troppi».
  const lunghi = {};
  for (let i = 0; i < 16; i += 1) lunghi[200 + i] = `Società Cooperativa Edile Lunghissima del Consorzio Riunito ${i} Costruzioni e Manutenzioni Generali`;
  const env2 = await ambiente({ altri: lunghi });
  const t = await env2.cerca({ fornitore: 'lunghissima' });
  assert.deepEqual([t.stato, t.corpo.esito, t.corpo.quanti], [400, 'fornitore_troppi', 16]);
  assert.equal(env2.delleFatture().length, 0);
});
