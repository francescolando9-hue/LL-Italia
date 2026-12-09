# Ritorno a Cowork — modulo Magazzino (0.62.0, consegna §B, lavoro parallelo «Magazzino»)

Creato il 09/12/2026 alle 00:16 (ora da `date`). Ramo `claude/lavoro0620-magazzino-7907a8`, partito da `84d476d`. Da consegnare alla sessione principale: **non rilasciato, non unito su main, funzioni non distribuite**.

## 1. Commit

| Commit | Contenuto |
|---|---|
| `4078807` | Funzione `magazzino`: lettura di Ordini, OrdiniRighe, BolleInArrivo, Carichi per commessa (filtro sul server, paginazione, 429 con Retry-After) |
| `64f7190` | Modulo Magazzino dell'app: scelta del cantiere, Bolle, Ordini aperti, Arrivato; interruttore nel gestionale |
| `27c3dfe` | README e collaudi/LEGGIMI.md |
| `0da9914` | Script delle schermate (390 e 1536, chiaro e scuro), fasi vere nei dati finti |
| `461442c` | Colonne allineate allo schema vivo (ritorno del Magazzino dell'08/12 23:47) |
| `e5d0ddc` | Correzioni della revisione |
| `30a2993` | Arrivato al telefono: niente di tagliato (dal collaudo da telefono) |

File nuovi: `funzioni/src/magazzino.js`, `funzioni/src/liste-magazzino.js`, `funzioni/collaudi/magazzino.test.js`, `funzioni/collaudi/liste-magazzino-finte.js`, `modules/magazzino/{index.js, servizio.js, stati.js, magazzino.css}`, `collaudi/57-magazzino.js`, `collaudi/schermate-0620-magazzino.js`.

## 2. Righe toccate fuori dal modulo

- `core/app.js`: import di `moduloMagazzino`, in fondo a `moduli`.
- `core/barra-moduli.js`: `PRIMA_DEL_FILO` con `'magazzino'` dopo `'stato-fatture'`.
- `core/gestione.js`: `magazzino: 'Magazzino'` in `ETICHETTE_MODULI` e `CORTI_MODULI`.
- `sw.js`: i 4 file del modulo in precache; la chiamata al Magazzino va sempre in rete. **`VERSIONE` non toccata** (resta 0.61.0, come `core/versione.js`): il rilascio porta tutte e due a 0.62.0.
- `funzioni/src/identita.js`: `'magazzino'` in `MODULI`.
- `funzioni/src/index.js`: route `magazzino` (`authLevel: function`, `Cache-Control: no-store`), letture con l'identità gestita e `SITO_URL`; nessuna impostazione nuova.
- `collaudi/aiuto.js`: porta spostabile con `COLLAUDI_PORTA` (default 8123): fuori dal Magazzino, serve a collaudare in parallelo.

## 3. Numeri del collaudo (09/12/2026, dati inventati)

- Funzioni: `npm test` **194/194**; collaudo del Magazzino **14/14**.
- Mutazioni sul collaudo delle funzioni, tutte rosse: 9/9 (primo giro), 7/7 (schema vivo: nomi vecchi delle colonne, `$expand` tolti), 6/6 (giorno di Roma, tetto delle attese, troncamenti).
- App: suite intera 1–56 verde; **57 verde** (8 sezioni, 42 controlli). Mutazioni del 57 rosse: stato «Arrivata» → «Nuova», modulo tolto dal registro, frase doppia `occupato = errore_lista`.
- Schermate: 24 PNG (390 e 1536, chiaro e scuro), 0 errori in console; restano in `collaudi/materiale/`, ignorata da git.
- Revisore: 7 rilievi «da correggere», nessun bloccante. Corretti 1, 2, 3, 4, 6, 7, e le osservazioni su data dell'Arrivato, indirizzo malformato, M2, peso 600, commessa non apribile, `hasOwn`, token di paginazione. Il 5 (indici) resta aperto: vedi §5.
- Collaudo da telefono (collaudo-mobile): vedi §6.

## 4. Ingressi che cambiano comportamento rispetto a `84d476d`

- Nuovo modulo `magazzino` nel registro dei moduli delle persone: **chi è già in tabella lo trova spento**, va acceso dal gestionale.
- Nuova funzione HTTP `magazzino` (sola lettura su 4 liste del sito Cantieri LL).
- `CARICHI_DAL = 2026-12-09T23:00:00Z` (10/12 a Roma) scritto nel codice della funzione: prima di allora `Carichi` non si legge e la vista dice da quando si vedrà (la data viene dal server).

## 5. Punti aperti

1. **Permessi non verificati**: l'identità gestita delle funzioni non è stata provata sulle 4 liste (nessun accesso da qui). Da riscontrare alla prima lettura in esercizio confrontando i conteggi (282 bolle, 87 ordini, 501 righe, 463 carichi all'08/12); se una lista risponde «lettura negata», il permesso lo dà Francesco.
2. **Stato `Annullata`** di BolleInArrivo (schema vivo): non è fra i quattro della specifica (P9). Oggi la bolla compare senza pillola di stato. Caso fuori dalla specifica: serve la decisione (pillola propria o esclusione dalla vista).
3. **Indice su `Commessa`**: nessuna lista lo ha; sotto le 5.000 righe non serve. Il riepilogo filtra su `Stato ne 'Evaso'` e su `Created ge`, che non passano da `Commessa`: oltre le 5.000 righe di Ordini o BolleInArrivo la scelta del cantiere risponderà `soglia` (previsione dal codice, non osservata). Va deciso col Magazzino prima di quella soglia.
4. **Scritta dell'Arrivato**: testo proposto («È quello che è arrivato in cantiere, non quello che c'è ancora: le uscite non si contano.»), da far decidere a principale e Designer.
5. **Miniatura delle bolle (M4)**: non fatta.
6. **Versione** non incrementata: il ramo non va unito su main finché il rilascio non porta `sw.js` e `core/versione.js` a 0.62.0.
7. **Distribuzione**: l'app dipende dalla funzione nuova `magazzino`; va distribuita e riscontrata sul server prima dell'unione.
8. Le frasi d'errore della firma ora vengono da `core/accesso.js` (`FRASI_ACCESSO`); lo Stato fatture ne tiene ancora una copia propria (precedente, non toccato).

## 6. Collaudo da telefono

Esito di collaudo-mobile (390×844 e 360×800, Playwright, dati inventati): 57 con 41/41 controlli, funzioni 194/194, nessuno scorrimento orizzontale, nessun comando del Magazzino sotto 44×44.

- **Corretto** (commit `30a2993`): nell'Arrivato al telefono «da confermare» e il numero di bolla finivano tagliati dai puntini (a 360 il marcatore era invisibile). Ora la seconda riga va a capo e il marcatore sta su una riga propria. Il 57 ha un controllo nuovo («nessuna riga tagliata e «da confermare» intera»), visto fallire sul codice di prima con 3 righe tagliate. Dopo la correzione: **57 verde, 42 controlli**.
- **Fuori dal modulo, non toccati** (shell, da valutare a parte):
  - la testata sticky (`core/ui.css:99`) copre a metà i comandi che le passano sotto durante lo scorrimento: scheda persona del gestionale, `select#mg-cantiere` a 360;
  - `a.marchio` misura 40×40, con un'area di tocco di circa 56×56 per il `::after` (`core/ui.css:132`).
- **Errori in console**: solo le risorse 503 e 502 negli stati di guasto provocati (SharePoint occupato, lettura negata); 0 negli stati normali.
