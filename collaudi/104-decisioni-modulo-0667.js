// Collaudo 104 — Decisioni come modulo dato persona per persona (0.66.7,
// consegna punto 8).
//
// Parole di Francesco (15/12/2026, 23:5x): «al momento il modulo decisioni ce
// l'ho solo io in prova, eventualmente ce lo potrebbero avere anche Giovanni e
// Maurizio, ma gli altri non devono averlo». Fino alla 0.66.6 il modulo lo
// vedeva chi amministra o chi compariva fra «chi decide». Dalla 0.66.7 si dà
// nel gestionale come gli altri moduli: «amministra» da solo non basta.
//
// Banco: quello del collaudo 64 (funzioni vere, lista finta), con persone sue.
// DATI INVENTATI.
//   - «Amministratore di prova»: amministra, SENZA il modulo, una decisione sua;
//   - «Bruno Prova»: senza il modulo, due decisioni sue;
//   - «Carla Prova»: col modulo, nessuna decisione;
//   - «Anna Prova»: col modulo e le sue decisioni.
//
// PREVISIONE, scritta prima (sulla 0.66.6 falliscono 1, 2, 3 e 5):
//   1  chi amministra senza modulo: da PC niente voce «Decisioni» nella barra e
//      niente riquadro in Home; su #/decisioni «Questo modulo non è attivo per
//      te.»; nessuna risposta della funzione gli porta decisioni;
//   2  chi compare fra chi decide ma non ha il modulo (telefono): niente
//      tessera; su #/decisioni la pagina spenta;
//   3  chi ha il modulo senza decisioni (PC): la voce c'è e la pagina si apre;
//   4  chi ha il modulo e le decisioni: voce col numero (come nel 64);
//   5  nel gestionale «Decisioni» è un modulo con l'interruttore, acceso per
//      Anna e spento per l'amministratore; acceso dall'amministratore per
//      Bruno, si salva sul server.
const { banco } = require('./64-decisioni');

const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture', 'segnalazioni'], ruoli: ['amministra', 'apre', 'riceve'] },
  { nome: 'Anna Prova', ufficio: '', tipo: 'persona', moduli: ['bolle', 'decisioni'], ruoli: [] },
  { nome: 'Bruno Prova', ufficio: '', tipo: 'persona', moduli: ['bolle'], ruoli: [] },
  { nome: 'Carla Prova', ufficio: '', tipo: 'persona', moduli: ['bolle', 'decisioni'], ruoli: [] },
];

module.exports = {
  nome: 'Decisioni: modulo dato persona per persona, «amministra» non basta (0.66.7)',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const b = await banco({ browser, app, flow, aiuto, personeDelBanco: PERSONE });
    const { dispositivo, vai, conta, aspetta, risposteDecisioni } = b;
    const F = await dispositivo('F', 'Amministratore di prova');
    const B = await dispositivo('B', 'Bruno Prova', { opzioni: TELEFONO });
    const C = await dispositivo('C', 'Carla Prova');
    const A = await dispositivo('A', 'Anna Prova');

    registro.titolo('1 Chi amministra senza il modulo');
    await vai(F, '#/home', '#barra-moduli');
    await F.pagina.waitForTimeout(2500);
    await vai(F, '#/home', '#barra-moduli');
    registro.controlla('niente voce «Decisioni» nella barra', await conta(F.pagina, '#barra-moduli .voce-moduli[data-modulo="decisioni"]') === 0);
    registro.controlla('niente riquadro «Decisioni da prendere» in Home', await conta(F.pagina, '#dec-home') === 0);
    await vai(F, '#/decisioni', '#vista');
    await F.pagina.waitForTimeout(500);
    registro.controlla('su #/decisioni «Questo modulo non è attivo per te.»', /Questo modulo non è attivo per te\./.test(await testo(F.pagina, '#vista')), await testo(F.pagina, '#vista'));
    const aF = risposteDecisioni.filter(r => r.corpo && Array.isArray(r.corpo.aperte) && r.corpo.aperte.some(x => /amministratore/i.test(x.titolo || x.domanda || JSON.stringify(x))));
    registro.controlla('nessuna risposta della funzione gli porta la sua decisione', aF.length === 0, String(aF.length));

    registro.titolo('2 Chi decide ma non ha il modulo, al telefono');
    await vai(B, '#/home', '.griglia-moduli');
    await B.pagina.waitForTimeout(2500);
    await vai(B, '#/home', '.griglia-moduli');
    registro.controlla('niente tessera «Decisioni»', await conta(B.pagina, '.griglia-moduli a[href="#/decisioni"]') === 0);
    await vai(B, '#/decisioni', '#vista');
    await B.pagina.waitForTimeout(500);
    registro.controlla('su #/decisioni la pagina spenta', /Questo modulo non è attivo per te\./.test(await testo(B.pagina, '#vista')));

    registro.titolo('3 Chi ha il modulo senza decisioni');
    await vai(C, '#/home', '#barra-moduli');
    const voceC = await aspetta(C.pagina, () => Boolean(document.querySelector('#barra-moduli .voce-moduli[data-modulo="decisioni"]')));
    registro.controlla('la voce «Decisioni» c\'è', voceC);
    await vai(C, '#/decisioni', '#vista');
    await C.pagina.waitForTimeout(800);
    registro.controlla('la pagina si apre (non è spenta)', !/Questo modulo non è attivo per te\./.test(await testo(C.pagina, '#vista')), await testo(C.pagina, '#vista'));

    registro.titolo('4 Chi ha il modulo e le decisioni');
    await vai(A, '#/home', '#barra-moduli');
    const voceA = await aspetta(A.pagina, () => ((document.querySelector('#barra-moduli .voce-moduli[data-modulo="decisioni"] .voce-numero') || {}).innerText || '').trim() !== '');
    registro.controlla('la voce col numero delle sue', voceA, await testo(A.pagina, '#barra-moduli .voce-moduli[data-modulo="decisioni"]'));

    registro.titolo('5 Il modulo nel gestionale');
    await vai(F, '#/gestione', '[data-apri="anna-prova"]');
    const sel = id => `.g-persona[data-persona="${id}"] input[data-gruppo="moduli"][data-chiave="decisioni"]`;
    const stato = async id => {
      if (!(await F.pagina.$(sel(id)))) {
        await F.pagina.click(`[data-apri="${id}"]`).catch(() => {});
        await F.pagina.waitForSelector(sel(id), { state: 'attached', timeout: 8000 }).catch(() => {});
      }
      return F.pagina.$eval(sel(id), e => e.checked).catch(() => null);
    };
    registro.controlla('«Decisioni» c\'è fra i moduli: acceso per Anna', await stato('anna-prova') === true, String(await stato('anna-prova')));
    registro.controlla('spento per chi amministra', await stato('amministratore-di-prova') === false, String(await stato('amministratore-di-prova')));
    const etichetta = await F.pagina.$eval(sel('amministratore-di-prova'), e => (e.closest('label').querySelector('.g-nome') || {}).textContent).catch(() => '');
    registro.controlla('il nome a video è «Decisioni»', etichetta === 'Decisioni', etichetta);
    registro.controlla('spento per Bruno', await stato('bruno-prova') === false);
    await F.pagina.click(sel('bruno-prova')).catch(() => {});
    const salvato = await aspetta(F.pagina, () => true).then(async () => {
      for (let i = 0; i < 50; i += 1) {
        const p = (await b.identita.elencoPersone()).find(x => x.id === 'bruno-prova');
        if (p && p.moduli.includes('decisioni')) return true;
        await new Promise(r => setTimeout(r, 200));
      }
      return false;
    });
    registro.controlla('acceso per Bruno, si salva sul server', salvato);

    for (const t of b.tutti) await t.contesto.close();
  },
};
