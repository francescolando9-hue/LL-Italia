# Distribuzione delle funzioni dal PC di Francesco (0.65.0)

> Revisione 1, 10/12/2026 18:25. Scritto da Claude (sessione «App · 0.65.0 · Sviluppo», sotto-compito funzioni) per il Responsabile App e per Francesco. Ramo `lavoro0650-funzioni`.
> **Niente di questo documento è stato distribuito.** Il caricamento si lancia solo col sì di Francesco.
> I nomi veri della Function App e del gruppo di risorse non stanno qui (il repository è pubblico): nei comandi sono `<app>` e `<gruppo>`, e i valori sono nella conoscenza del progetto App sul server.

## Cosa c'è

| File | Cosa fa | Tocca l'esercizio? |
|---|---|---|
| `funzioni/strumenti/PacchettoFunzioni.ps1` | Prepara lo zip da un commit dichiarato e scrive accanto commit e impronte | No |
| `funzioni/strumenti/CaricaFunzioni.ps1` | Carica uno zip preparato (Kudu zipdeploy, come il PC 24/7) | **Sì: solo col sì di Francesco** |
| `funzioni/strumenti/ProvaFunzioni.ps1` | La prova dopo: serrature e risposte (solo letture) | Legge e basta |

Servono PowerShell 7 (`pwsh`), git, node e npm, Azure CLI già autenticata (`az login`) con un account che può distribuire sulla Function App.

## 1. Cosa fa lo script del PC 24/7 (letto dal file)

Lo script dei rilasci delle Segnalazioni sul PC 24/7 (cartella degli script del progetto App, creato il 20/11/2026) fa quattro passi:

1. **Pacchetto.** Da `funzioni\` della **copia di lavoro** del repository sul PC 24/7 (non da un commit dichiarato) copia `host.json`, `package.json` e la cartella `src` in una cartella `SegnalazioniPacchetto[AAAAMMGGhhmmss]` nella cartella temporanea di sistema; lì lancia `npm install --omit=dev --no-audit --no-fund`; comprime il contenuto con `Compress-Archive -Path <cartella>\* -DestinationPath <cartella>.zip`. Nello zip finiscono quindi `host.json`, `package.json`, `package-lock.json` (lo crea npm: nel repository non c'è), `node_modules` e `src`. La cartella di lavoro e lo zip restano nella cartella temporanea.
2. **Caricamento.** `POST https://<app>.scm.azurewebsites.net/api/zipdeploy?isAsync=true` con un token Azure AD di gestione (passato come parametro, oppure chiesto con l'identità dei rilasci del PC 24/7, che firma col suo certificato); fino a 5 tentativi su 409 e 5xx, 20 secondi fra uno e l'altro; poi interroga lo stato ogni 10 secondi finché Kudu non dice «finito», e vuole lo stato 4 (riuscito).
3. **Chiavi e indirizzi.** Legge le chiavi delle funzioni (`host/default/listkeys` via Azure Resource Manager) e scrive nel **file di configurazione locale del PC 24/7** (che contiene segreti) i due indirizzi completi di chiave e l'ora dell'ultimo rilascio.
4. **Prova.** `POST` a `segnalazioni-elenco` con la chiave nell'indirizzo: col codice di accesso sbagliato deve rispondere 401, col codice giusto 200, oppure 401 `solo_registrati` con l'interruttore «Solo dispositivi registrati» acceso (dal 13/12/2026; lo script del PC 24/7 lo accetta dalla revisione del 15/12/2026, app 0.66.5).

**Impostazioni dell'app di funzioni:** lo script **non ne scrive nessuna**. Legge le chiavi (passo 3) e scrive solo il file di configurazione locale.

**Differenze di PacchettoFunzioni.ps1** rispetto al passo 1: parte da un worktree temporaneo staccato sul commit dichiarato (controlla che sia pulito e sulla testa giusta), controlla che ogni file copiato abbia la stessa impronta SHA-256 del checkout, scrive accanto allo zip un file `.json` (commit, data, byte e SHA-256 dello zip, voci e cartelle di primo livello, versioni di node, npm e `@azure/functions`, impronta di ogni file sorgente) e toglie il worktree con `git worktree remove` anche dopo un errore (provato: con un commit senza `funzioni\` lo script si ferma e il worktree non resta). I comandi di build sono gli stessi, nello stesso ordine.

**Una cosa da sapere:** senza `package-lock.json` nel repository, la versione di `@azure/functions` la sceglie npm al momento del pacchetto (`^4.5.0`). Oggi è la 4.17.1, sia nel pacchetto rifatto sia, a giudicare dalla dimensione identica, in quello distribuito. Il file `.json` accanto allo zip la registra.

## 2. Confronto: lo zip della 0.64.1 rifatto e quello distribuito

| | Zip distribuito (0.64.1) | Zip rifatto da `c6d25e1` |
|---|---|---|
| Da dove | testa `da4d3d8` di `lavoro0641`, 10/12/2026 14:15, script del PC 24/7 | `PacchettoFunzioni.ps1 -Commit c6d25e1`, 10/12/2026 18:21, PC di Francesco |
| Byte | 425.548 (ritorno del rilascio 0.64.1; e sul server, in `data/SitePackages`, il pacchetto delle 14:16 ora italiana misura 425.548) | **425.548** |
| Voci nello zip | non lette | 149 |
| Primo livello | non letto | `host.json`, `node_modules`, `package-lock.json`, `package.json`, `src` |
| `@azure/functions` | non letto | 4.17.1 |
| SHA-256 | non letta | `e7b63211f08752be5e85df18c286ad454a58825f7e39cc88b9418cdcceef7bb4` |

`funzioni/` è identica fra `da4d3d8` (distribuito) e `c6d25e1` (unione su main): `git diff da4d3d8 c6d25e1 -- funzioni` è vuoto. Le impronte dei due zip non si possono confrontare: `Compress-Archive` scrive nello zip l'ora dei file, che cambia a ogni pacchetto. **Riscontro fatto:** stessa dimensione al byte. **Non fatto:** il confronto voce per voce (nome e CRC di ogni file) col pacchetto sul server, che chiede di scaricarlo.

**Testa del ramo per le funzioni:** `d9c295f` (il codice del compito A più i tre script; i commit dopo toccano solo questo documento). Zip `PacchettoFunzionid9c295f202612101822.zip`, **428.432 byte**, 149 voci, stesso primo livello, `@azure/functions` 4.17.1, SHA-256 `8edf957add4d7c7c19e712c3aa51c33dd26b837285eeae5a8caa177cc379c58e`. Rispetto alla 0.64.1 cambiano solo `src/sal.js` e `src/liste-sal.js`.

## 3. Distribuire e tornare indietro

Gli zip stanno fuori dal repository, in `..\pacchetti-funzioni\` accanto alla cartella del repository (sul PC di Francesco, in `source`), ognuno col suo `.json`.

**Preparare** (non tocca l'esercizio), dalla cartella del repository:

```
pwsh -NoProfile -File funzioni\strumenti\PacchettoFunzioni.ps1 -Commit <commit>
```

**Caricare** — solo col sì di Francesco:

```
pwsh -NoProfile -File funzioni\strumenti\CaricaFunzioni.ps1 -Zip ..\pacchetti-funzioni\<zip> -App <app>
```

Lo script controlla che l'impronta dello zip sia quella del suo `.json`, dice il commit e carica con lo stesso zipdeploy del PC 24/7, col token di Azure CLI. Non usa `az functionapp deployment source config-zip`: il risultato sarebbe lo stesso caricamento, ma CaricaFunzioni.ps1 è il passo del PC 24/7 riga per riga, ed è quello che è già stato visto funzionare.

**Ritorno indietro alla 0.64.1** — lo zip è già pronto (`PacchettoFunzionic6d25e1202612101820.zip`, 425.548 byte, SHA-256 sopra); solo col sì di Francesco:

```
pwsh -NoProfile -File funzioni\strumenti\CaricaFunzioni.ps1 -Zip ..\pacchetti-funzioni\PacchettoFunzionic6d25e1202612101820.zip -App <app>
```

Poi la prova del punto 5. Il ritorno indietro non tocca le liste: il compito A legge e basta.

## 4. Impostazioni dell'app di funzioni

**Nessuna impostazione cambiata** e nessuna da cambiare. I tre script non ne scrivono: PacchettoFunzioni non parla con Azure; CaricaFunzioni chiama solo zipdeploy; ProvaFunzioni legge la chiave della funzione e il codice di accesso, in memoria, senza scriverli.

Il compito A non chiede impostazioni nuove: la raccolta `EmissioniSal` sta sullo stesso sito di `SITO_URL`, il nome è scritto nel codice (`RACCOLTA_EMISSIONI` in `funzioni/src/liste-sal.js`) e la legge la stessa identità gestita, che ha già il permesso sul sito (Sites.Selected, scrittura, sullo stesso sito delle liste del SAL). Non c'è una gemella di prova della raccolta: con `SAL_LISTE` diverso da `esercizio` si legge la stessa raccolta, in sola lettura, e i Title inventati delle gemelle non si abbinano a nessun PDF.

**Non verificato:** che la raccolta erediti i permessi dal sito. Se avesse permessi propri, la lettura risponderebbe 403: `emessi` resta in piedi, con `posta.letta = false` nel registro della funzione («emessi posta: … 403»), e allora servirebbe dare all'identità gestita la lettura su quella raccolta (decisione di Francesco).

## 5. La prova dopo

**Serrature e risposte** (solo letture):

```
pwsh -NoProfile -File funzioni\strumenti\ProvaFunzioni.ps1 -App <app> -Gruppo <gruppo>
```

| Prova | Atteso |
|---|---|
| `segnalazioni-elenco` senza chiave della funzione | 401 |
| `segnalazioni-elenco` con la chiave, codice di accesso sbagliato | 401 (come la prova del PC 24/7) |
| `segnalazioni-elenco` con la chiave e il codice | 200 con l'interruttore «Solo dispositivi registrati» spento, 401 `solo_registrati` con l'interruttore acceso (come la prova del PC 24/7 dal 15/12/2026) |
| `sal`, codice sbagliato, azione `emessi` | 401 `token_non_valido` |
| `sal` col codice, senza firma | 400 `payload_incompleto` (campo `impronta`): la funzione del SAL è caricata e il codice passa |

Esce con 1 se una prova risponde diverso.

**Lettura vera del SAL (`emessi`).** Vuole la firma di un dispositivo registrato, quindi si fa dall'app, da chi supervisiona il SAL: sul PC di Francesco aprire l'app, SAL, «Emessi», con gli strumenti per sviluppatori del browser aperti sulla scheda Rete; la richiesta `sal` con `"azione":"emessi"` deve rispondere 200 e, se l'invio è attivo, portare `posta: { letta: true, … }` e in ogni SAL `invio.fonte`, `invio.storico`, `invio.inviato`. Numeri attesi sui dati del passaggio del SAL del 10/12 (9 mail, 14 PDF): i quattro SAL della revisione con la data della loro mail; ogni SAL emesso con `inviato` vero finché l'app non ha mandato il suo primo SAL. La 0.64.1 dell'app ignora i campi nuovi: si possono distribuire le funzioni prima dell'app.

## Il contratto nuovo di `emessi` (compito A)

Solo per chi supervisiona e con `invioAttivo` vero (altrimenti il blocco `invio` non c'è, come prima):

- in testa: `posta: { letta, incompleta }` — `letta` falso se la raccolta non si è letta (guasto); `incompleta` vero se la raccolta supera i 2.000 file o se in una richiesta servivano più di 40 `Mail.json` (gli altri alla richiesta dopo; i file letti restano in memoria). `posta` è `null` quando il blocco `invio` non c'è;
- in ogni SAL, dentro `invio`:
  - `inviatoIl`, `inviatoA`: se la lista li ha vuoti e la raccolta ha `[prefisso]_[Title].pdf`, dalla **prima** mail che porta quel SAL (`Inviata` in ISO UTC, `A` così com'è);
  - `fonte`: `'app'` (data scritta nella lista dall'invio dell'app), `'posta'` (trovato nella raccolta; con data vuota se il `Mail.json` manca o non si legge), `''` (nessuna delle due);
  - `storico`: vero se l'app non ci ha mai provato (`esito` vuoto) e il PDF è nato (`EmessoIl`, se manca la data del SAL; senza date: storico) prima del primo invio riuscito dell'app (il più vecchio `InviatoIl` con `EsitoInvio` = 'Inviato'); se l'app non ha mai mandato niente, tutti i SAL senza esito sono storici;
  - `inviato`: `esito === 'Inviato'` oppure `fonte === 'posta'` oppure `storico`. **Se è vero, l'app non propone «Invia al fornitore».** «Inviato, data non registrata» è `inviato` vero con `inviatoIl` vuoto.
- `esito` resta quello della lista: la posta non lo cambia.
- Con `posta.letta` falso `storico` si calcola lo stesso (dalla sola lista); un SAL nuovo mandato a mano dopo il primo invio dell'app risulta però non inviato finché la raccolta non torna leggibile.

Collaudi: `funzioni/collaudi/sal.test.js`, quattro prove «invii passati» con una raccolta finta di dati inventati (abbinato con data, prima di due mail, una mail con due PDF, PDF senza `Mail.json`, `Mail.json` rotto o sparito, SAL storico senza mail, SAL nuovo dopo il primo invio dell'app, nessun invio dell'app, primo tentativo dell'app andato male, guasto della raccolta). Tutta la suite delle funzioni: 250 su 250; con due guasti messi apposta (l'ultima mail al posto della prima; un SAL con esito dell'app trattato da storico) le prove nuove diventano rosse.
