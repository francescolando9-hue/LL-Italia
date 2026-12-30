// Collaudo 136 — Giro fatture: «Pagata» e «Già pagata» (23/12/2026).
// Fonte: Designer, ritorno delle 14:09 (AppRitornoPagataGiroFattureDaGrafica…) e regola del dato del Responsabile (14:08):
// una fattura è pagata se StatoFattura = «Pagata» (comprende «pagata» e «pagata all'origine» di StatoPagamento); se StatoFattura manca,
// tutto come prima.
//
// Banco: collaudi/pagina-giro-fatture.js (DATI INVENTATI), un banco nuovo per ogni parte.
//
// PREVISIONE, scritta prima di girarlo sul codice di 337049d (nessuna parola «Pagata» nell'app, `pagata` non esiste nella risposta):
//   A  funzione: pagataDi vero solo per StatoFattura «Pagata»; falso per StatoPagamento «pagata» / «pagata all'origine» senza StatoFattura (ROSSO: non esiste);
//   B  autorizzata dal giro e pagata: nell'elenco «✓ Pagata» (non «Autorizzata dal giro»), nella scheda «Pagata · autorizzata dal giro»; nei numeri resta fra le Autorizzate (ROSSO);
//   C  autorizzata da una persona e pagata: scheda «Pagata · autorizzata da Mario Rossi» (ROSSO);
//   D  da autorizzare e pagata: stato com'è, etichetta «Già pagata», frase «Già pagata: resta da autorizzare.» (ROSSO);
//   E  da codificare pagata (senza decisione): «Già pagata: resta da codificare e autorizzare.»; da codificare e già autorizzata dal giro: «…: resta da codificare.» (ROSSO);
//   F  non autorizzata e pagata: avviso giallo «Già pagata, ma non autorizzata.»; rinviata: «Già pagata: la decisione è rinviata.» (ROSSO);
//   G  senza StatoFattura (funzione o dato vecchi), anche con StatoPagamento «pagata»: tutto come oggi, nessuna parola «Pagata» (VERDE, deve restarlo);
//   H  «da pagare per società»: l'importo di una pagata esce dal totale (ROSSO).
const aiuto = require('./aiuto');
const path = require('path');
const { pathToFileURL } = require('url');
const { creaPagina, scegliFiltro, STATO_RIGA } = require('./pagina-giro-fatture');

const PORTA = aiuto.PORTA_APP + 64; // +64 app, +65 funzioni

// Tavole per il Designer (non è un controllo): SCHERMATE=<cartella> TIMBRO=<AAAAMMGGHHMM> node collaudi/esegui.js 136-giro
const SCHERMATE = process.env.SCHERMATE || '';
const TIMBRO = process.env.TIMBRO || '';
const path2 = require('path');

module.exports = {
  nome: 'Giro fatture: «Pagata» per le autorizzate già pagate, «Già pagata» per le altre',

  async esegui({ browser, registro }) {
    const { conPagina, daAltri } = creaPagina({ browser, registro, porta: PORTA });
    const src = await import(pathToFileURL(path.join(__dirname, '..', 'funzioni', 'src', 'giro-fatture.js')).href);

    registro.titolo('A La funzione: il dato');
    const casiDato = [
      [{ StatoFattura: 'Pagata', StatoPagamento: 'pagata' }, true], [{ StatoFattura: 'Pagata', StatoPagamento: "pagata all'origine" }, true],
      [{ StatoFattura: 'Da pagare', StatoPagamento: 'da pagare' }, false], [{ StatoFattura: null, StatoPagamento: 'non in Matrix' }, false],
      [{ StatoPagamento: 'pagata' }, false], [{ StatoPagamento: "pagata all'origine" }, false],
    ];
    for (const [riga, atteso] of casiDato) {
      registro.controlla(`pagataDi(${JSON.stringify(riga)}) = ${atteso}`, typeof src.pagataDi === 'function' && src.pagataDi(riga) === atteso, typeof src.pagataDi);
    }

    // Aperta la pagina, sceglie per ogni parola dello stato la prima fattura che la porta.
    let nEvento = 0;
    const prova = async (nome, rendiPagata, controlli) => {
      registro.titolo(nome);
      await conPagina(async ctx => {
        const { p, archivio, finoA } = ctx;
        await scegliFiltro(p, '#gf-filtro', 'tutte').catch(() => {});
        await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
        const righe = () => p.evaluate(String.raw`[...document.querySelectorAll('.gf-riga')].map(y => ({ chiave: y.dataset.chiave, stato: ${STATO_RIGA}(y), testo: y.innerText.replace(/\s+/g, ' ').trim() }))`);
        const prima = await righe();
        const scelte = rendiPagata(prima, archivio.stato.coda);
        registro.dice('fatture rese pagate', JSON.stringify(scelte.map(s => [s.stato, s.chiave.slice(-12), s.forma])));
        registro.controlla('ha trovato le fatture da provare', scelte.length > 0 && scelte.every(s => s.chiave), JSON.stringify(scelte.map(s => s.stato)));
        for (const s of scelte) {
          const r = archivio.stato.coda.find(c => c.Chiave === s.chiave);
          Object.assign(r, s.forma);
          if (s.evento) archivio.transazione([daAltri(archivio.stato, s.chiave, { IdEvento: `00000000-0000-4000-8000-0000000136${String(++nEvento).padStart(2, '0')}`, Tipo: 'Autorizzazione', ...s.evento })]);
        }
        await p.reload();
        await p.waitForSelector('.gf-fattura', { timeout: 20000 });
        await scegliFiltro(p, '#gf-filtro', 'tutte').catch(() => {});
        await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
        await p.waitForTimeout(400);
        await controlli({ ...ctx, righe, scelte, prima });
      });
    };
    const trova = (righe, parola, n = 0) => righe.filter(r => r.stato.replace(/\s+/g, ' ').trim() === parola)[n];
    const PAG = { StatoFattura: 'Pagata', StatoPagamento: 'pagata' };
    const ORIGINE = { StatoFattura: 'Pagata', StatoPagamento: "pagata all'origine" };
    const apri = async (p, chiave, premi) => {
      await premi(`.gf-riga[data-chiave="${chiave}"]`);
      await p.waitForFunction(k => document.querySelector('.gf-fattura')?.dataset.chiave === k, chiave, { timeout: 15000 });
      await p.waitForTimeout(150);
      return p.$eval('.gf-fattura', x => x.innerText.replace(/\s+/g, ' ').trim());
    };

    await prova('B Autorizzata dal giro, pagata (forma «pagata all\'origine»)', prima => {
      const r = trova(prima, 'Autorizzata dal giro');
      return r ? [{ ...r, forma: ORIGINE }] : [];
    }, async ({ p, righe, scelte, premi }) => {
      const r = (await righe()).find(x => x.chiave === scelte[0].chiave);
      registro.controlla('nell\'elenco si legge «Pagata», non «Autorizzata dal giro»', /Pagata/.test(r.stato) && !/Autorizzata/.test(r.stato), r.stato);
      const spunta = await p.$eval(`.gf-riga[data-chiave="${scelte[0].chiave}"] .gf-stato .gf-spunta`, () => true).catch(() => false);
      registro.controlla('con la spunta', spunta, String(spunta));
      // Designer, 29/12/2026: in chiaro la parola in app-ok faceva 4,24:1, sotto il minimo di 4,5. Parola in app-testo, verde solo la spunta.
      // PREVISIONE sul codice di cff89a6: ROSSI i due della parola (elenco e scheda), VERDI le spunte.
      const colori = sel => p.evaluate(s => {
        const el = document.querySelector(s);
        if (!el) return null;
        const token = nome => { const x = document.createElement('i'); x.style.color = `var(${nome})`; document.body.append(x); const c = getComputedStyle(x).color; x.remove(); return c; };
        const segno = el.querySelector('.gf-spunta');
        return { parola: getComputedStyle(el).color, spunta: segno ? getComputedStyle(segno).color : '', testo: token('--app-testo'), testo2: token('--app-testo-2'), ok: token('--app-ok') };
      }, sel);
      const inElenco = await colori(`.gf-riga[data-chiave="${scelte[0].chiave}"] .gf-stato`);
      registro.controlla('in elenco la parola è in app-testo', !!inElenco && inElenco.parola === inElenco.testo && inElenco.testo !== inElenco.ok, JSON.stringify(inElenco));
      registro.controlla('in elenco la spunta resta verde', !!inElenco && inElenco.spunta === inElenco.ok, JSON.stringify(inElenco));
      registro.controlla('nessuna etichetta «Già pagata»', !/Già pagata/.test(r.testo), r.testo);
      const scheda = await apri(p, scelte[0].chiave, premi);
      registro.controlla('la scheda dice «Pagata · autorizzata dal giro»', /Pagata · autorizzata dal giro/.test(scheda), scheda.slice(0, 300));
      const inScheda = await colori('.gf-decisa .gf-pagata');
      registro.controlla('nella scheda la parola è in app-testo', !!inScheda && inScheda.parola === inScheda.testo, JSON.stringify(inScheda));
      registro.controlla('nella scheda la spunta resta verde', !!inScheda && inScheda.spunta === inScheda.ok, JSON.stringify(inScheda));
      // Designer, 29/12/2026 16:12: «Autorizzata» in app-testo, senza segno; il resto della riga di una pagata in app-testo-2.
      // PREVISIONE sul codice di 3c071c3: ROSSI i tre del colore, VERDE quello del segno.
      const resto = await colori('.gf-decisa');
      registro.controlla('nella scheda il resto della riga di una pagata è in app-testo-2', !!resto && resto.parola === resto.testo2, JSON.stringify(resto));
      const altra = (await righe()).find(x => x.stato.replace(/\s+/g, ' ').trim() === 'Autorizzata dal giro');
      registro.controlla('c\'è una «Autorizzata dal giro» non pagata', !!altra, String(altra && altra.stato));
      if (altra) {
        const aut = await colori(`.gf-riga[data-chiave="${altra.chiave}"] .gf-stato`);
        registro.controlla('in elenco «Autorizzata dal giro» è in app-testo', !!aut && aut.parola === aut.testo, JSON.stringify(aut));
        registro.controlla('e non ha la spunta', !!aut && aut.spunta === '', JSON.stringify(aut));
        await aiuto.riapriElenco(p);
        await apri(p, altra.chiave, premi);
        const decisa = await colori('.gf-decisa');
        registro.controlla('nella scheda «Autorizzata dal giro» è in app-testo', !!decisa && decisa.parola === decisa.testo, JSON.stringify(decisa));
      }
    });

    await prova('C Autorizzata da una persona, pagata', prima => {
      const r = trova(prima, 'Da autorizzare');
      return r ? [{ ...r, forma: PAG, evento: { Decisione: 'Autorizzata' } }] : [];
    }, async ({ p, righe, scelte, premi }) => {
      const r = (await righe()).find(x => x.chiave === scelte[0].chiave);
      registro.controlla('nell\'elenco «Pagata»', /Pagata/.test(r.stato) && !/Autorizzata/.test(r.stato), r.stato);
      const scheda = await apri(p, scelte[0].chiave, premi);
      registro.controlla('la scheda dice «Pagata · autorizzata da …»', /Pagata · autorizzata da \S/.test(scheda), scheda.slice(0, 300));
    });

    await prova('D, E, F Pagate ma non ancora autorizzate: etichetta «Già pagata» e frase', prima => [
      ['Da autorizzare'], ['Da codificare'], ['Non autorizzata'], ['Rinviata'],
    ].flatMap(([parola], i) => {
      // «Non autorizzata» e «Rinviata» non ci sono nei dati di prova: si prendono due «Da autorizzare» e si decide come un'altra persona.
      const r = parola === 'Non autorizzata' ? trova(prima, 'Da autorizzare', 1) : parola === 'Rinviata' ? trova(prima, 'Da autorizzare', 2) : trova(prima, parola);
      const evento = parola === 'Non autorizzata' ? { Decisione: 'NonAutorizzata', Motivo: 'Prova' } : parola === 'Rinviata' ? { Decisione: 'Rinviata', Nota: 'Prova' } : null;
      return r ? [{ ...r, stato: parola, forma: PAG, ...(evento ? { evento } : {}) }] : [];
    }), async ({ p, righe, scelte, premi }) => {
      const attese = { 'Da autorizzare': 'Già pagata: resta da autorizzare.', 'Da codificare': 'Già pagata: resta da codificare e autorizzare.', 'Non autorizzata': 'Già pagata, ma non autorizzata.', Rinviata: 'Già pagata: la decisione è rinviata.' };
      registro.controlla('trovate tutte e quattro le parole dello stato', scelte.length === 4, scelte.map(s => s.stato).join(', '));
      const ora = await righe();
      for (const s of scelte) {
        const r = ora.find(x => x.chiave === s.chiave);
        registro.controlla(`«${s.stato}»: lo stato resta, e c'è l'etichetta «Già pagata»`, r.stato.replace(/[⟳\s]+/g, ' ').trim() === s.stato && /Già pagata/.test(r.testo), r.testo);
        await apri(p, s.chiave, premi);
        const frase = await p.$eval('[data-gia-pagata]', x => ({ testo: x.innerText.trim(), giallo: x.classList.contains('avviso-attenzione') })).catch(() => null);
        const att = attese[s.stato];
        registro.controlla(`«${s.stato}»: frase della scheda`, !!frase && (att instanceof RegExp ? att.test(frase.testo) : frase.testo === att), frase ? frase.testo : 'nessuna frase');
        registro.controlla(`«${s.stato}»: ${s.stato === 'Non autorizzata' ? 'avviso giallo' : 'testo normale'}`, !!frase && frase.giallo === (s.stato === 'Non autorizzata'), JSON.stringify(frase));
      }
    });

    await prova('E2 Da codificare già autorizzata dal giro e pagata', (prima, coda) => {
      // Fra le «Da codificare» quelle autorizzate dal giro: la scheda ha la decisione «Autorizzata dal giro».
      const r = prima.filter(x => x.stato.replace(/\s+/g, ' ').trim() === 'Da codificare' && coda.find(c => c.Chiave === x.chiave).Blocco === 'AAutomatica');
      return r.length ? [{ ...r[0], forma: PAG }] : [];
    }, async ({ p, scelte, premi }) => {
      let visto = null;
      for (const s of scelte) {
        const scheda = await apri(p, s.chiave, premi);
        if (/Autorizzata dal giro/.test(scheda)) { visto = await p.$eval('[data-gia-pagata]', x => x.innerText.trim()).catch(() => null); break; }
      }
      registro.controlla('una «Da codificare» già autorizzata dal giro dice «Già pagata: resta da codificare.»', visto === 'Già pagata: resta da codificare.', String(visto));
    });

    await prova('G Senza StatoFattura (dato o funzione vecchi), anche con StatoPagamento «pagata»: tutto come prima', prima => {
      const r = [trova(prima, 'Autorizzata dal giro'), trova(prima, 'Da autorizzare')].filter(Boolean);
      return r.map(x => ({ ...x, forma: { StatoFattura: null, StatoPagamento: 'pagata' } }));
    }, async ({ righe, scelte, prima }) => {
      const ora = await righe();
      registro.controlla('lo stato di ogni fattura è quello di prima', scelte.every(s => ora.find(x => x.chiave === s.chiave).stato === prima.find(x => x.chiave === s.chiave).stato), scelte.map(s => ora.find(x => x.chiave === s.chiave).stato).join(' | '));
      registro.controlla('nessuna parola «Pagata» in elenco', !ora.some(x => /pagata/i.test(x.testo)), ora.filter(x => /pagata/i.test(x.testo)).map(x => x.testo).join(' | '));
    });

    if (SCHERMATE) {
      require('fs').mkdirSync(SCHERMATE, { recursive: true });
      const scatta = async (p, nome, tema) => {
        await p.evaluate(x => window.temaApp && window.temaApp.imposta(x), tema);
        await p.waitForTimeout(250);
        await p.screenshot({ path: path2.join(SCHERMATE, `AppPagataGiroFatture0790${nome}${tema === 'chiaro' ? 'Chiaro' : 'Scuro'}${TIMBRO}Claude.png`) });
      };
      const preparaDati = async ({ p, archivio, premi }) => {
        await scegliFiltro(p, '#gf-filtro', 'tutte').catch(() => {});
        await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
        const righe = await p.evaluate(`[...document.querySelectorAll('.gf-riga')].map(y => ({ chiave: y.dataset.chiave, stato: ${STATO_RIGA}(y) }))`);
        const di = (parola, n = 0) => righe.filter(r => r.stato === parola)[n].chiave;
        const aut = di('Autorizzata dal giro'), persona = di('Da autorizzare', 0), gia = di('Da autorizzare', 1), duplice = di('Da codificare', 0), altra = di('Da codificare', 1);
        const rendi = k => Object.assign(archivio.stato.coda.find(c => c.Chiave === k), { StatoFattura: 'Pagata', StatoPagamento: 'pagata' });
        [aut, persona, gia, duplice].forEach(rendi);
        archivio.transazione([daAltri(archivio.stato, persona, { IdEvento: '00000000-0000-4000-8000-000000013690', Tipo: 'Autorizzazione', Decisione: 'Autorizzata' })]);
        // «Già pagata» e «Non registrata» insieme: la codifica ridata da un'altra persona e rifiutata dal giro.
        const riga0 = archivio.stato.righe.find(x => x.Chiave === duplice);
        archivio.transazione([daAltri(archivio.stato, duplice, { IdEvento: '00000000-0000-4000-8000-000000013691', Tipo: 'Codifica', Commessa: riga0.Commessa, Fase: riga0.Fase, Attivita: riga0.Attivita, Lavorazione: riga0.Lavorazione, Origine: 'Corretta' })]);
        for (const d of archivio.stato.decisioni.filter(x => x.Chiave === duplice)) Object.assign(d, { Recepimento: 'Rifiutata', MotivoRifiuto: 'Commessa chiusa per questa società' });
        void altra; void premi;
        return { aut, persona, gia, duplice };
      };
      const ricarica = async p => {
        await p.reload(); await p.waitForSelector('.gf-riga', { state: 'attached', timeout: 20000 });
        await scegliFiltro(p, '#gf-filtro', 'tutte').catch(() => {});
        await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
        await p.waitForTimeout(400);
      };
      registro.titolo('Tavole per il Designer (1366 chiaro; 1536 scuro)');
      await conPagina(async ctx => {
        const k = await preparaDati(ctx);
        const alRigo = (p, chiave) => p.$eval(`.gf-riga[data-chiave="${chiave}"]`, el => el.scrollIntoView({ block: 'start' }));
        await ctx.p.setViewportSize({ width: 1366, height: 1000 });
        await ricarica(ctx.p);
        // Dalla 0.77.0 l'elenco si chiude a striscia quando si apre una fattura: per la tavola si riapre.
        await aiuto.riapriElenco(ctx.p).catch(() => {});
        await alRigo(ctx.p, k.aut); await scatta(ctx.p, 'ElencoPagata1366', 'chiaro');
        await alRigo(ctx.p, k.gia); await scatta(ctx.p, 'ElencoGiaPagata1366', 'chiaro');
        await alRigo(ctx.p, k.duplice); await scatta(ctx.p, 'ElencoGiaPagataENonRegistrata1366', 'chiaro');
        await apri(ctx.p, k.persona, ctx.premi);
        await scatta(ctx.p, 'SchedaPagata1366', 'chiaro');
        await ctx.p.setViewportSize({ width: 1536, height: 1000 });
        await apri(ctx.p, k.gia, ctx.premi);
        await scatta(ctx.p, 'SchedaGiaPagata1536', 'scuro');
        await ctx.p.click('#gf-striscia').catch(() => {});
        await ctx.p.waitForSelector('.gf-riga', { state: 'visible', timeout: 5000 }).catch(() => {});
        await alRigo(ctx.p, k.gia).catch(() => {});
        await scatta(ctx.p, 'ElencoGiaPagata1536', 'scuro');
        // Le due etichette sulla stessa riga a 1536, in chiaro; poi «Da pagare» a 1536 in chiaro.
        await ctx.p.evaluate(x => window.temaApp && window.temaApp.imposta(x), 'chiaro');
        await ctx.p.click('#gf-striscia').catch(() => {});
        await ctx.p.waitForSelector('.gf-riga', { state: 'visible', timeout: 5000 }).catch(() => {});
        await alRigo(ctx.p, k.duplice).catch(() => {});
        await scatta(ctx.p, 'ElencoDueEtichette1536', 'chiaro');
        await ctx.p.goto(`${ctx.p.url().split('#')[0]}#/da-pagare`);
        await ctx.p.waitForSelector('.dp-elenco tbody tr', { timeout: 15000 });
        await scatta(ctx.p, 'DaPagare1536', 'chiaro');
        registro.controlla('tavole scattate', true, '');
      }, { width: 1366, height: 1000 });
    }

    await prova('I «Già registrata in Matrix» corta se la fattura è già autorizzata (da una persona o dal giro)', prima => {
      const r = [trova(prima, 'Autorizzata dal giro'), trova(prima, 'Da autorizzare', 0), trova(prima, 'Da autorizzare', 1)].filter(Boolean);
      return r.map((x, i) => ({ ...x, forma: { RegistrataMatrix: true }, ...(i === 1 ? { evento: { Decisione: 'Autorizzata' } } : {}) }));
    }, async ({ p, scelte, premi }) => {
      const attese = ['Già registrata in Matrix.', 'Già registrata in Matrix.', 'Già registrata in Matrix: qui scegli solo se autorizzarla.'];
      registro.controlla('ci sono i tre casi (dal giro, da una persona, non ancora decisa)', scelte.length === 3, String(scelte.length));
      for (const [i, s] of scelte.entries()) {
        await apri(p, s.chiave, premi);
        const frase = await p.$eval('.gf-ufficio #gf-sola-lettura', x => x.textContent.trim()).catch(() => null); // dal 30/12/2026 in «Per l'ufficio»
        registro.controlla(`caso ${i + 1}: «${attese[i]}»`, frase === attese[i], String(frase));
      }
    });

    // J e K — due testi del Designer (ritorno delle 14:42 del 23/12/2026, §2; consegna del 28/12/2026).
    // PREVISIONE sul codice di 458ba35 (le frasi si leggono ancora come prima): J e K ROSSI su 458ba35, verdi dopo.
    //   J  codifica già data (Blocco PreautorizzateBCD), non in Matrix: già autorizzata → «Codifica già data.»; non ancora autorizzata → resta «Codifica già data: qui scegli solo se autorizzarla.» (la seconda resta VERDE);
    //   K  codifica già data e autorizzata da una persona, decisione non ancora registrata: la nota dice «Decisione in registrazione: il giro la scrive al prossimo passaggio.»;
    //      non bloccata (la 126, scena 7) resta «In registrazione: …» (VERDE, controllata dal 126).
    await prova('J, K Codifica già data, non in Matrix: «Codifica già data.» se autorizzata; nota «Decisione in registrazione: …»', prima => {
      const r = [trova(prima, 'Da autorizzare', 0), trova(prima, 'Da autorizzare', 1)].filter(Boolean);
      return r.map((x, i) => ({ ...x, forma: { RegistrataMatrix: false, Blocco: 'PreautorizzateBCD' }, ...(i === 0 ? { evento: { Decisione: 'Autorizzata' } } : {}) }));
    }, async ({ p, scelte, premi }) => {
      registro.controlla('ci sono i due casi (autorizzata da una persona, non ancora decisa)', scelte.length === 2, String(scelte.length));
      const attese = ['Codifica già data.', 'Codifica già data: qui scegli solo se autorizzarla.'];
      for (const [i, s] of scelte.entries()) {
        await apri(p, s.chiave, premi);
        const frase = await p.$eval('.gf-ufficio #gf-sola-lettura', x => x.textContent.trim()).catch(() => null); // dal 30/12/2026 in «Per l'ufficio»
        registro.controlla(`J caso ${i + 1}: «${attese[i]}»`, frase === attese[i], String(frase));
      }
      await apri(p, scelte[0].chiave, premi);
      const nota = await p.$eval('.gf-nota-stato[data-registrazione="in"]', x => x.innerText.trim()).catch(() => null);
      registro.controlla('K la nota di registrazione dice «Decisione in registrazione: il giro la scrive al prossimo passaggio.»', nota === 'Decisione in registrazione: il giro la scrive al prossimo passaggio.', String(nota));
    });

    registro.titolo('H Da pagare per società: una pagata esce dal totale');
    {
      const base = [{ stato: 'autorizzata', societa: 'S1', totale: 100 }, { stato: 'autorizzata', societa: 'S1', totale: 40, pagata: true }, { stato: 'da-autorizzare', societa: 'S1', totale: 7 }];
      const s1 = src.riepilogoPerSocieta(base)[0];
      registro.controlla('funzione: da pagare 100 (la pagata da 40 non conta), autorizzate 2', s1.daPagare === 100 && s1.autorizzate === 2, JSON.stringify(s1));
    }
  },
};
