// Collaudo 75 — Magazzino per fornitore (0.63.0, consegna §7). SOLA LETTURA.
//
// Banco: le funzioni vere (src/magazzino.js, src/liste-magazzino.js,
// src/identita.js, src/accesso.js) su tabelle in memoria e sulle liste finte
// del Magazzino (funzioni/collaudi/liste-magazzino-finte.js). DATI INVENTATI:
// fornitori, materiali, persone e numeri non vengono da nessun archivio. Per MNG
// i dati di sempre (tre ordini aperti di Alfa, Beta e Gamma, con consegna
// prevista il 10/12, non indicata e il 15/12; sei carichi di Alfa, Beta, Gamma,
// Delta, Alfa, Beta) più due carichi messi qui: Alfa, «Blocchi cellulari 30 cm»
// 7 m² l'08/12 sulla bolla n. 100 (da sommare ai 5 del 02/12), e un carico
// senza fornitore, «Sabbia lavata» 3 m³, su una bolla che il cantiere non ha
// mandato.
//
// PREVISIONE, riscritta il 30/12/2026 sulla forma da PC (tabella con una riga aperta per volta),
// prima di girarlo sul codice nuovo:
//   1  il cantiere si apre su «Per fornitore», primo dei quattro segmenti; la
//      scelta del cantiere porta lì; la vista fa le tre letture di sempre
//      (ordini, arrivato, bolle), nient'altro;
//   2  da PC cinque righe chiuse, in ordine di nome: Alfa, Beta, Delta, Gamma e
//      «Fornitore non indicato» in fondo; la riga di Alfa dice 2 materiali,
//      ultimo arrivo 08/12, 1 ordine con «1 passata», 2 bolle; Delta «—» sugli ordini;
//   3  Alfa aperto: ordini, poi bolle, poi materiali; l'ordine in una riga con
//      «consegna prevista 10/12» e «Passata», senza articoli; «Bolla n. 100 · 08/12»
//      e «n. 104 · 06/12»; «Blocchi cellulari 30 cm» 12 m², «Cavo unipolare» 25 m;
//   4  una riga aperta alla volta: Beta senza data e senza «Passata»; Delta «Nessun
//      ordine aperto con questo fornitore.»; Gamma 15/12 «Passata»; senza fornitore
//      la bolla n. 999 senza collegamento;
//   5  cerca «malta»: due righe, si apre la prima (Alfa, col solo ordine); Beta ha il
//      materiale in semibold; «GAMMA»: la sola Gamma, chiusa; «zzz»: la frase;
//      settimana del 14/12: solo Gamma; con «malta» Alfa dice «0 di 2» materiali e sotto
//      «Nessuno dei 2 materiali arrivati corrisponde alla ricerca.», Beta «1 di 2»; l'ultimo
//      arrivo di Alfa resta 08/12;
//   6  dalla bolla n. 100 di Alfa si arriva alla vista «Bolle» con quella bolla
//      in evidenza;
//   7  con le liste di prima (senza `ConsegnaPrevista` e `IdClient`) la vista
//      regge: il filtro «Consegna prevista» non c'è, le bolle senza collegamento;
//   8  il lunedì delle settimane: domenica 13/12 → 07/12, lunedì 14/12 → 14/12,
//      31/12 → 28/12;
//   9  al telefono, a 390 e a 360: blocchi come prima, con «residuo» e «Passata»;
//      niente scorrimento di lato, comandi di almeno 44 × 44; poi a 390: blocchi e bolle
//      chiusi all'apertura, le tre intestazioni di settimana, residuo 10 e 30 (a zero non si
//      scrive), la bolla n. 100 con lo stato, ricerca, settimana e blocchi che restano aperti;
//      nessun errore in console.
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0620';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const STRETTO = { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['magazzino'], ruoli: ['amministra'] },
  { nome: 'Lettore Magazzino', ufficio: '', tipo: 'persona', moduli: ['bolle', 'magazzino'], ruoli: ['firma'] },
];

module.exports = {
  nome: 'Magazzino per fornitore: righe, ordini aperti, bolle, materiale arrivato',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeMagazzino } = await imp('src/liste-magazzino.js');
    const { creaMagazzino } = await imp('src/magazzino.js');
    const { creaListeMagazzinoFinte, datiInventati, COLONNE } = await imp('collaudi/liste-magazzino-finte.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();

    const dati = datiInventati();
    let id = 9000;
    dati.Carichi.push(
      {
        ID: id++, Title: 'Blocchi cellulari 30 cm', DataConsegna: '2026-12-08T11:00:00Z', FornitoreRif: { Title: 'Alfa Laterizi srl' }, NumeroBolla: '100',
        Quantita: 7, UnitaMisura: 'm²', Commessa: 'MNG', Fase: { Title: 'Bonifica' }, StatoAttribuzione: 'Automatico', IdClient: 'bolla-MNG-0',
      },
      {
        ID: id++, Title: 'Sabbia lavata', DataConsegna: '2026-12-08T11:00:00Z', FornitoreRif: null, NumeroBolla: '999',
        Quantita: 3, UnitaMisura: 'm³', Commessa: 'MNG', Fase: { Title: 'Bonifica' }, StatoAttribuzione: 'Automatico', IdClient: 'bolla-mai-mandata',
      },
    );
    const sito = 'https://esempio.sharepoint.invalid/sites/prova';
    const finte = creaListeMagazzinoFinte({ dati });
    // Le liste di prima della 0.63.0: senza le due colonne facoltative.
    const vecchieColonne = { ...COLONNE, Ordini: COLONNE.Ordini.filter(c => c !== 'ConsegnaPrevista'), Carichi: COLONNE.Carichi.filter(c => c !== 'IdClient') };
    const vecchie = creaListeMagazzinoFinte({ dati, colonne: vecchieColonne });
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const mag = creaMagazzino({ identita, liste: creaListeMagazzino({ sito, chiama: finte.chiama, attendi: async () => {} }), token: TOKEN });
    const magVecchio = creaMagazzino({ identita, liste: creaListeMagazzino({ sito, chiama: vecchie.chiama, attendi: async () => {} }), token: TOKEN });
    let usaVecchie = false;
    const azioni = [];
    const registroFunzioni = [];
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (d, _n, url) => {
      if (url.startsWith('/magazzino')) {
        azioni.push(d && d.azione);
        return (usaVecchie ? magVecchio : mag).gestisci(d, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      }
      if (url.startsWith('/accesso')) return acc.gestisci(d);
      return regole.leggi(d, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, persona, { opzioni = PC, amministra = false } = {}) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
      }, segn);
      const impronta = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di prova ${nome}`);
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(persona) });
      if (amministra) identita.scorta.add(impronta);
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      return t;
    }
    const vai = async (t, hash, sel) => {
      await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
      await t.pagina.reload();
      await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(150);
    };
    const parole = (p, sel) => p.$$eval(sel, x => x.map(e => e.innerText.trim())).catch(() => []);
    const blocco = nome => `.mg-pf-blocco[data-fornitore="${nome}"]`;
    // Da PC: la riga del fornitore e ciò che ha sotto quando è aperta.
    const rigaPc = nome => `tr.mg-tr-fornitore[data-fornitore="${nome}"]`;
    const dentro = nome => `.mg-bol-dentro[data-fornitore="${nome}"]`;
    const apri = async (p, nome) => {
      await p.click(`${rigaPc(nome)} > td:nth-child(2)`);
      await p.waitForTimeout(100);
    };
    const celle = (p, nome) => p.$$eval(`${rigaPc(nome)} > td`, x => x.slice(0, 5).map(c => c.innerText.replace(/\s+/g, ' ').trim()));
    const aperte = p => p.$$eval('tr.mg-tr-fornitore.mg-aperta', x => x.map(r => r.dataset.fornitore).join('|'));
    const materialiDi = (p, nome) => p.$$eval(`${dentro(nome)} tr[data-materiale]`, x => x.map(r => [...r.cells].map(c => c.innerText.replace(/\s+/g, ' ').trim()).join(' | ')));
    const ordiniDi = (p, nome) => p.$$eval(`${dentro(nome)} .mg-pf-ord`, x => x.map(r => r.innerText.replace(/\s+/g, ' ').trim()));
    // «GG/MM», con l'anno solo se non è quello di adesso: i dati del banco sono del 2026.
    const G = (g, m) => `${g}\\/${m}(\\/2026)?`;

    const F = await dispositivo('F', 'Amministratore di prova', { amministra: true });
    const f = F.pagina;

    // --- 8 Il lunedì delle settimane (prima: non tocca il server) ------------------------------
    registro.titolo('8 Il lunedì delle settimane');
    await vai(F, '#/home', '#barra-moduli');
    const lunedi = await f.evaluate(async () => {
      const m = await import('./modules/magazzino/fornitori.js');
      return [m.lunediDi('2026-12-13'), m.lunediDi('2026-12-14'), m.lunediDi('2026-12-31'), m.lunediDi(''), m.etichettaSettimana('2026-12-28')];
    });
    registro.controlla('13/12 → 07/12, 14/12 → 14/12, 31/12 → 28/12, vuoto → \'\'; «Settimana dal 28/12 al 03/01»',
      JSON.stringify(lunedi) === JSON.stringify(['2026-12-07', '2026-12-14', '2026-12-28', '', 'Settimana dal 28/12 al 03/01']), JSON.stringify(lunedi));

    // --- 1 Il cantiere si apre per fornitore ---------------------------------------------------
    registro.titolo('1 Il cantiere si apre su «Per fornitore»');
    await vai(F, '#/magazzino', '.mg-riga[data-commessa="MNG"]');
    const href = await f.$eval('.mg-riga[data-commessa="MNG"]', a => a.getAttribute('href'));
    registro.controlla('la scelta del cantiere porta a #/magazzino/MNG/fornitori', href === '#/magazzino/MNG/fornitori', href);
    azioni.length = 0;
    await vai(F, '#/magazzino/MNG', '.mg-pf-pc');
    const hash = await f.evaluate(() => location.hash);
    registro.controlla('#/magazzino/MNG si apre su /fornitori', hash === '#/magazzino/MNG/fornitori', hash);
    const segmenti = await parole(f, '.mg-segmento');
    const corrente = (await testo(f, '.mg-segmento[aria-current="page"]')).trim();
    registro.controlla('quattro segmenti, «Per fornitore» primo e corrente', segmenti.join('|') === 'Per fornitore|Bolle|Ordini aperti|Arrivato' && corrente === 'Per fornitore', `${segmenti.join('|')} · ${corrente}`);
    // `vai` apre e ricarica: la prima apertura può essere interrotta; contano le azioni.
    registro.controlla('solo le tre letture di sempre: ordini, arrivato, bolle', JSON.stringify([...new Set(azioni)].sort()) === JSON.stringify(['arrivato', 'bolle', 'ordini']), azioni.join(','));

    // --- 2 Le righe ------------------------------------------------------------------------------
    registro.titolo('2 Cinque righe chiuse, in ordine di nome');
    const nomi = await f.$$eval('tr.mg-tr-fornitore', x => x.map(d => d.dataset.fornitore));
    registro.controlla('Alfa, Beta, Delta, Gamma, «Fornitore non indicato» in fondo',
      nomi.join('|') === 'Alfa Laterizi srl|Beta Edilizia srl|Delta Elettroforniture spa|Gamma Idraulica srl|Fornitore non indicato', nomi.join('|'));
    registro.controlla('tutte chiuse all\'apertura', (await f.$('tr.mg-arr-dentro')) === null);
    const teste = await f.$$eval('.mg-pf-pc > thead th', x => x.map(t => t.textContent.replace(/[↕↑↓]/g, '').trim()).join('|'));
    registro.controlla('colonne: Fornitore, Materiali arrivati, Ultimo arrivo, Ordini aperti, Bolle e la freccia', teste === 'Fornitore|Materiali arrivati|Ultimo arrivo|Ordini aperti|Bolle|', teste);
    const alfa = await celle(f, 'Alfa Laterizi srl');
    registro.controlla('Alfa: 2 materiali, ultimo 08/12, 1 ordine «1 passata», 2 bolle',
      alfa[0] === 'Alfa Laterizi' && alfa[1] === '2' && new RegExp(`^${G('08', '12')}$`).test(alfa[2]) && alfa[3] === '1 1 passata' && alfa[4] === '2', alfa.join(' · '));
    const deltaRiga = await celle(f, 'Delta Elettroforniture spa');
    registro.controlla('Delta, senza ordini: «—»', deltaRiga[3] === '—', deltaRiga.join(' · '));
    const alte = await f.$$eval('tr.mg-tr-fornitore', x => x.map(r => Math.round(r.getBoundingClientRect().height)));
    registro.controlla('righe fra 50 e 56 px', alte.every(h => h >= 50 && h <= 56), alte.join());

    // --- 3 Dentro Alfa ---------------------------------------------------------------------------
    registro.titolo('3 Alfa: ordini, bolle, materiale, in quest\'ordine');
    await apri(f, 'Alfa Laterizi srl');
    const parti = await f.$$eval(`${dentro('Alfa Laterizi srl')} > section`, x => x.map(s => s.className).join('|'));
    registro.controlla('prima gli ordini, poi le bolle, poi il materiale', parti === 'mg-pf-sez-ordini|mg-pf-sez-bolle|mg-pf-sez-materiali', parti);
    const materiali = await materialiDi(f, 'Alfa Laterizi srl');
    registro.dice('materiali di Alfa', materiali.join(' / '));
    registro.controlla('«Blocchi cellulari 30 cm» 12 m², ultimo arrivo 08/12, 5 con fase da confermare (0.73.0, n. 35)',
      new RegExp(`^Blocchi cellulari 30 cm ?5 con fase da confermare \\| 12 \\| m² \\| ${G('08', '12')}$`).test(materiali[0] || ''), materiali[0]);
    registro.controlla('«Cavo unipolare 2,5 mm²» 25 m, dopo perché più vecchio', /^Cavo unipolare 2,5 mm² \| 25 \| m \| /.test(materiali[1] || '') && materiali.length === 2, materiali.join(' / '));
    const ordiniAlfa = await ordiniDi(f, 'Alfa Laterizi srl');
    registro.controlla('l\'ordine in una riga: «consegna prevista 10/12» e «Passata»',
      ordiniAlfa.length === 1 && new RegExp(`^Ordine del ${G('10', '11')} · n\\. [^ ]+ › consegna prevista ${G('10', '12')} Passata$`).test(ordiniAlfa[0]), ordiniAlfa.join(' / '));
    registro.controlla('gli articoli dell\'ordine non si ripetono', (await f.$$(`${dentro('Alfa Laterizi srl')} .mg-pf-sez-ordini table`)).length === 0);
    const bolleAlfa = await f.$$eval(`${dentro('Alfa Laterizi srl')} a.mg-pf-bolla`, x => x.map(a => a.textContent.replace(/\s+/g, ' ').trim()));
    const titoloBolle = (await testo(f, `${dentro('Alfa Laterizi srl')} .mg-pf-sez-bolle .mg-bol-titolo`)).trim();
    registro.controlla('«Bolle registrate di questo fornitore»: n. 100 del 08/12 e n. 104 del 06/12, tutte e due col collegamento',
      titoloBolle === 'Bolle registrate di questo fornitore' && bolleAlfa.length === 2
      && new RegExp(`^Bolla n\\. 100 · ${G('08', '12')} ›$`).test(bolleAlfa[0]) && new RegExp(`^Bolla n\\. 104 · ${G('06', '12')} ›$`).test(bolleAlfa[1]), `${titoloBolle} · ${bolleAlfa.join(' / ')}`);

    // --- 4 Le altre righe ------------------------------------------------------------------------
    registro.titolo('4 Beta, Delta, Gamma, senza fornitore: una riga alla volta');
    await apri(f, 'Beta Edilizia srl');
    registro.controlla('aperta solo Beta', await aperte(f) === 'Beta Edilizia srl' && (await f.$$('tr.mg-arr-dentro')).length === 1, await aperte(f));
    const oBeta = (await ordiniDi(f, 'Beta Edilizia srl')).join(' / ');
    const tBeta = await testo(f, `${dentro('Beta Edilizia srl')} .mg-pf-sez-ordini .mg-bol-titolo`);
    registro.controlla('Beta: la consegna mancante si dice nel titolo e non in riga, nessuna «Passata»',
      tBeta.trim() === 'Ordini aperti · 1 senza consegna prevista' && !oBeta.includes('non indicata') && !oBeta.includes('Passata'), `${tBeta} · ${oBeta}`);
    // La riga c'è: senza, «non indicata» e «Passata» mancherebbero lo stesso.
    registro.controlla('e la riga dell\'ordine c\'è: una', (await f.$$(`${dentro('Beta Edilizia srl')} .mg-pf-ord`)).length === 1, oBeta);
    await apri(f, 'Delta Elettroforniture spa');
    const delta = (await testo(f, dentro('Delta Elettroforniture spa'))).replace(/\s+/g, ' ');
    registro.controlla('Delta: «Nessun ordine aperto con questo fornitore.»', delta.includes('Nessun ordine aperto con questo fornitore.'), delta.slice(0, 200));
    await apri(f, 'Gamma Idraulica srl');
    const oGamma = (await ordiniDi(f, 'Gamma Idraulica srl')).join(' / ');
    registro.controlla('Gamma: «consegna prevista 15/12», «Passata»', new RegExp(`consegna prevista ${G('15', '12')} Passata$`).test(oGamma), oGamma);
    await apri(f, 'Fornitore non indicato');
    const senza = await materialiDi(f, 'Fornitore non indicato');
    const bolleSenza = (await testo(f, `${dentro('Fornitore non indicato')} .mg-pf-sez-bolle`)).replace(/\s+/g, ' ');
    registro.controlla('senza fornitore: «Sabbia lavata» 3 m³ e la bolla n. 999 senza collegamento',
      new RegExp(`^Sabbia lavata \\| 3 \\| m³ \\| ${G('08', '12')}$`).test(senza[0] || '') && (await f.$$(`${dentro('Fornitore non indicato')} a.mg-pf-bolla`)).length === 0
      && new RegExp(`Bolla n\\. 999 · ${G('08', '12')} foto non trovata`).test(bolleSenza), `${senza.join()} · ${bolleSenza}`);

    // --- 5 Cerca e settimana ---------------------------------------------------------------------
    registro.titolo('5 Cerca nel fornitore e nel materiale; la settimana filtra gli ordini');
    const righe = () => f.$$eval('tr.mg-tr-fornitore', x => x.map(r => {
      const su = r.classList.contains('mg-aperta');
      const sotto = su ? r.nextElementSibling : null;
      return { n: r.dataset.fornitore, aperto: su, mat: sotto ? sotto.querySelectorAll('[data-materiale]').length : null, ord: sotto ? sotto.querySelectorAll('.mg-pf-ord').length : null };
    }));
    const cerca = async q => {
      await f.fill('#mg-pf-cerca', q);
      await f.waitForTimeout(100);
      return righe();
    };
    const malta = await cerca('malta');
    registro.controlla('«malta»: Alfa aperta (solo l\'ordine) e Beta chiusa',
      JSON.stringify(malta) === JSON.stringify([{ n: 'Alfa Laterizi srl', aperto: true, mat: 0, ord: 1 }, { n: 'Beta Edilizia srl', aperto: false, mat: null, ord: null }]), JSON.stringify(malta));
    const alfaMalta = await celle(f, 'Alfa Laterizi srl');
    const betaMalta = await celle(f, 'Beta Edilizia srl');
    registro.controlla('con «malta» in riga: Alfa «0 di 2» materiali, ultimo 08/12, ordine e bolle interi; Beta «1 di 2»',
      alfaMalta[1] === '0 di 2' && new RegExp(`^${G('08', '12')}$`).test(alfaMalta[2]) && alfaMalta[3] === '1 1 passata' && alfaMalta[4] === '2' && betaMalta[1] === '1 di 2',
      `${alfaMalta.join(' · ')} / ${betaMalta.join(' · ')}`);
    const sottoAlfa = (await testo(f, `${dentro('Alfa Laterizi srl')} .mg-pf-sez-materiali`)).trim();
    registro.controlla('sotto Alfa: «Nessuno dei 2 materiali arrivati corrisponde alla ricerca.»', sottoAlfa === 'Nessuno dei 2 materiali arrivati corrisponde alla ricerca.', sottoAlfa);
    await apri(f, 'Beta Edilizia srl');
    const beta = await righe();
    const trovati = await f.$$eval(`${dentro('Beta Edilizia srl')} .mg-trovato`, x => x.length);
    registro.controlla('Beta: il materiale cercato, in semibold, e il suo ordine; Alfa si chiude',
      JSON.stringify(beta[1]) === JSON.stringify({ n: 'Beta Edilizia srl', aperto: true, mat: 1, ord: 1 }) && !beta[0].aperto && trovati === 1, `${JSON.stringify(beta)} · ${trovati}`);
    const gamma = await cerca('GAMMA');
    registro.controlla('«GAMMA», nel nome: la sola Gamma, che non si apre da sé', gamma.length === 1 && gamma[0].n === 'Gamma Idraulica srl' && !gamma[0].aperto, JSON.stringify(gamma));
    await apri(f, 'Gamma Idraulica srl');
    const gammaSu = await righe();
    registro.controlla('e aperta ha tutto: 1 materiale, 1 ordine', gammaSu[0].mat === 1 && gammaSu[0].ord === 1, JSON.stringify(gammaSu));
    await cerca('zzz');
    const nessuno = (await testo(f, '.mg-pf-nessuno')).trim();
    registro.controlla('«zzz»: «Nessun fornitore o materiale con «zzz».»', nessuno === 'Nessun fornitore o materiale con «zzz».', nessuno);
    await cerca('');
    const opzioni = await f.$$eval('#mg-pf-settimana option', x => x.map(o => o.textContent.trim()));
    registro.controlla('settimane: tutte, 07/12, 14/12, senza data', opzioni.join('|') === 'Tutte le settimane|Settimana dal 07/12 al 13/12|Settimana dal 14/12 al 20/12|Senza data', opzioni.join('|'));
    await f.selectOption('#mg-pf-settimana', '2026-12-14');
    await f.waitForTimeout(100);
    const sett = await f.$$eval('tr.mg-tr-fornitore', x => x.map(d => d.dataset.fornitore));
    registro.controlla('settimana del 14/12: solo Gamma', sett.join('|') === 'Gamma Idraulica srl', sett.join('|'));
    await f.selectOption('#mg-pf-settimana', '');
    await f.waitForTimeout(100);
    const tornati = await f.$$eval('tr.mg-tr-fornitore', x => x.length);
    registro.controlla('tolto il filtro tornano le cinque righe, aperta l\'ultima scelta', tornati === 5 && await aperte(f) === 'Gamma Idraulica srl', `${tornati} · ${await aperte(f)}`);

    // --- 6 Dalla bolla della riga alla vista Bolle ---------------------------------------------------
    registro.titolo('6 Dalla bolla n. 100 di Alfa alla vista «Bolle»');
    await apri(f, 'Alfa Laterizi srl');
    const idBolla = await f.$eval(`${dentro('Alfa Laterizi srl')} a.mg-pf-bolla`, a => a.dataset.bolla);
    await f.click(`${dentro('Alfa Laterizi srl')} a.mg-pf-bolla`);
    await f.waitForSelector('.mg-tabella tr.mg-evidenza', { timeout: 20000 });
    const dopo = await f.evaluate(() => ({ hash: location.hash, evid: [...document.querySelectorAll('.mg-evidenza')].map(r => r.dataset.bolla), seg: document.querySelector('.mg-segmento[aria-current="page"]').innerText.trim() }));
    registro.controlla('vista «Bolle» con la sola bolla scelta in evidenza', dopo.hash === `#/magazzino/MNG/bolle?bolla=${idBolla}` && dopo.evid.join() === idBolla && dopo.seg === 'Bolle', JSON.stringify(dopo));

    // --- 7 Liste di prima -----------------------------------------------------------------------------
    registro.titolo('7 Con le liste senza le due colonne nuove la vista regge');
    usaVecchie = true;
    await vai(F, '#/magazzino/MNG/fornitori', '.mg-pf-pc');
    await apri(f, 'Alfa Laterizi srl');
    const vecchio = await f.evaluate(() => ({
      filtro: Boolean(document.querySelector('#mg-pf-settimana')),
      ordini: [...document.querySelectorAll('.mg-pf-ord .mg-sec')].map(x => x.textContent.trim()),
      titolo: (document.querySelector('.mg-pf-sez-ordini .mg-bol-titolo')?.textContent || '').trim(),
      collegate: document.querySelectorAll('a.mg-pf-bolla').length,
      righeOrdine: document.querySelectorAll('.mg-pf-ord').length,
      righe: document.querySelectorAll('tr.mg-tr-fornitore').length,
    }));
    registro.controlla('cinque righe, senza il filtro «Consegna prevista», ordini senza data, nessuna bolla collegata',
      vecchio.righe === 5 && vecchio.righeOrdine === 1 && !vecchio.filtro && vecchio.ordini.length === 0 && vecchio.titolo === 'Ordini aperti · 1 senza consegna prevista' && vecchio.collegate === 0, JSON.stringify(vecchio));
    usaVecchie = false;

    // --- 9 Telefono --------------------------------------------------------------------------------------
    registro.titolo('9 A 390 e a 360: blocchi come prima, niente di lato, comandi di almeno 44 × 44');
    const L = await dispositivo('L', 'Lettore Magazzino', { opzioni: TELEFONO });
    const T = await dispositivo('T', 'Lettore Magazzino', { opzioni: STRETTO });
    for (const [t, larghezza] of [[L, 390], [T, 360]]) {
      await vai(t, '#/magazzino/MNG/fornitori', '.mg-pf-blocco');
      const p = t.pagina;
      await p.click(`${blocco('Alfa Laterizi srl')} > summary`);
      await p.click(`${blocco('Alfa Laterizi srl')} .mg-pf-bolle > summary`);
      await p.click(`${blocco('Beta Edilizia srl')} > summary`);
      await p.waitForTimeout(150);
      const parole = (await testo(p, blocco('Alfa Laterizi srl'))).replace(/\s+/g, ' ');
      registro.controlla(`${larghezza}: testa come prima, «residuo 10», «Passata», mai «manca» o «ritardo»`,
        parole.includes('2 materiali arrivati · 1 ordine aperto · ultimo arrivo 08/12/2026') && parole.includes('residuo 10') && parole.includes('Passata') && !/manca|ritardo/i.test(parole), parole.slice(0, 300));
      const m = await p.evaluate(() => {
        const largo = document.documentElement.scrollWidth > window.innerWidth + 1;
        const piccoli = [...document.querySelectorAll('#vista a, #vista button, #vista select, #vista input, #vista summary')]
          .filter(x => x.offsetParent !== null)
          .map(x => { const r = x.getBoundingClientRect(); return { n: (x.innerText || x.getAttribute('aria-label') || x.tagName).trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) }; })
          .filter(r => r.w < 44 || r.h < 44);
        const righe = document.querySelectorAll('.mg-pf-blocco[open] .mg-pf-riga').length;
        return { largo, piccoli, righe };
      });
      registro.controlla(`${larghezza}: niente di lato, nessun comando sotto 44, materiali in righe`, !m.largo && m.piccoli.length === 0 && m.righe === 4, JSON.stringify(m).slice(0, 240));
    }

    const q = L.pagina;
    await vai(L, '#/magazzino/MNG/fornitori', '.mg-pf-blocco');
    const stato = () => q.$$eval('.mg-pf-blocco', x => x.map(d => ({ n: d.dataset.fornitore.split(' ')[0], aperto: d.open, mat: d.querySelectorAll('[data-materiale]').length, ord: d.querySelectorAll('.mg-pf-ordine').length })));
    const su = async () => (await stato()).filter(x => x.aperto).map(x => x.n).join();
    const chiusi = await q.$$eval('.mg-pf-blocco, .mg-pf-bolle', x => x.every(d => !d.open));
    registro.controlla('telefono: blocchi e bolle chiusi all\'apertura', chiusi && (await stato()).length === 5);
    for (const n of ['Alfa Laterizi srl', 'Beta Edilizia srl', 'Gamma Idraulica srl']) await q.click(`${blocco(n)} > summary`);
    await q.waitForTimeout(150);
    const settimanaDi = n => parole(q, `${blocco(n)} .mg-pf-settimana`).then(x => x.join('|'));
    const settimane = [await settimanaDi('Alfa Laterizi srl'), await settimanaDi('Beta Edilizia srl'), await settimanaDi('Gamma Idraulica srl')];
    registro.controlla('telefono: «Settimana dal 07/12 al 13/12», «Senza data prevista», «Settimana dal 14/12 al 20/12»',
      settimane.join(' / ').toLowerCase() === 'settimana dal 07/12 al 13/12 / senza data prevista / settimana dal 14/12 al 20/12', settimane.join(' / '));
    const residui = await q.$$eval(`${blocco('Alfa Laterizi srl')} .mg-sottoriga`, x => x.map(r => (/residuo\s+(\S+)/.exec(r.textContent) || [])[1] || '0'));
    registro.controlla('telefono: residuo 0 (non scritto), 10 e 30', residui.join() === '0,10,30', residui.join());
    const bolleChiuse = await q.$eval(`${blocco('Alfa Laterizi srl')} .mg-pf-bolle`, d => !d.open && /^2 bolle/.test(d.querySelector('summary').innerText.trim()));
    registro.controlla('telefono: «2 bolle», chiuse anche a blocco aperto', bolleChiuse);
    await q.click(`${blocco('Alfa Laterizi srl')} .mg-pf-bolle > summary`);
    const prima100 = (await testo(q, `${blocco('Alfa Laterizi srl')} a.mg-pf-bolla`)).replace(/\s+/g, ' ');
    registro.controlla('telefono: «Bolla n. 100 · 08/12/2026», con lo stato', /^Bolla n\. 100 · 08\/12\/2026 Arrivata/.test(prima100), prima100);
    await q.fill('#mg-pf-cerca', 'malta');
    await q.waitForTimeout(150);
    const malto = await stato();
    registro.controlla('telefono, «malta»: Alfa (solo l\'ordine) e Beta, aperti',
      JSON.stringify(malto) === JSON.stringify([{ n: 'Alfa', aperto: true, mat: 0, ord: 1 }, { n: 'Beta', aperto: true, mat: 1, ord: 1 }]), JSON.stringify(malto));
    const dettoAlfa = (await testo(q, blocco('Alfa Laterizi srl'))).replace(/\s+/g, ' ');
    registro.controlla('telefono: «Nessuno dei 2 materiali arrivati corrisponde alla ricerca.»', dettoAlfa.includes('Nessuno dei 2 materiali arrivati corrisponde alla ricerca.'), dettoAlfa.slice(0, 300));
    await q.fill('#mg-pf-cerca', '');
    await q.waitForTimeout(150);
    registro.controlla('telefono: tolta la ricerca restano aperti i tre di prima', await su() === 'Alfa,Beta,Gamma', await su());
    await q.selectOption('#mg-pf-settimana', '2026-12-14');
    await q.waitForTimeout(150);
    registro.controlla('telefono, settimana del 14/12: solo Gamma, aperta', JSON.stringify((await stato()).map(x => [x.n, x.aperto])) === JSON.stringify([['Gamma', true]]), JSON.stringify(await stato()));
    await q.selectOption('#mg-pf-settimana', '');
    await q.waitForTimeout(150);
    registro.controlla('telefono: tolta la settimana, cinque blocchi e aperti i tre di prima', (await stato()).length === 5 && await su() === 'Alfa,Beta,Gamma', await su());

    // --- Console ---------------------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), []);
    for (const x of tutti) await x.contesto.close();
  },
};
