# Studio: aprire dall'app i PDF e gli Excel del SAL (0.65.1, punto 10)

Solo studio, nessun codice. Nomi di siti, raccolte, server e tenant sono segnaposto: `[SitoCantieri]`, `[RaccoltaEmissioni]`, `[ServerFile]\[Condivisione]`, `[tenant]`.

## 1. Come stanno le cose oggi

| Documento | Dove sta | Da dove lo prende l'app | Cosa si può fare oggi |
|---|---|---|---|
| SAL in PDF (con il certificato) | file server, unità `L:` | colonna `PercorsoPdf` di `SalEmessiSal` (funzione `sal`, campo `pdf`) | «Copia il percorso» e incollarlo in Esplora file |
| Copia del PDF mandato al fornitore | SharePoint, `[RaccoltaEmissioni]` su `[SitoCantieri]` (`[AAAAMMGGhhmmss]_[Title].pdf`) | la funzione ne legge solo i **nomi** (`emissioniPosta`), per sapere se e quando è partito | niente: il file non arriva all'app |
| Conteggio del fornitore (Excel) | file server, `L:` | `ConteggiSal`, campo `file` | «Apri» (`ms-excel:ofe|u|file://[ServerFile]/[Condivisione]/…`, solo da PC in rete) e «Copia il percorso» |
| Bozza del nostro SAL (Excel) | file server, `L:` | `ConteggiSal`, campo `bozza` | come il conteggio |

Fatti che pesano sulla scelta:
- **La funzione non vede `L:`.** Gira nel cloud con la sua identità gestita, che ha `Sites.Selected` solo su `[SitoCantieri]`. Un file che sta solo sul file server non si può servire con un link SharePoint: o lo si copia su SharePoint, o resta «Copia il percorso».
- **Da PC in ufficio** `ms-excel:…file://` funziona perché il PC raggiunge il file server. **Al telefono** no: niente `L:`, niente `file://`; Excel per telefono apre solo indirizzi `https://`.
- **C'è già un precedente sicuro:** la copia leggibile delle fatture (`funzioni/src/copia-fattura.js`, collaudi 53 e 54). La funzione legge il PDF da una raccolta fissa del suo sito, **dopo** il controllo di chi chiede (firma del dispositivo, persona, permessi), e lo passa alla pagina senza conservarlo (`Cache-Control: no-store`); l'app lo mostra in un indirizzo `blob:`, accanto alla scheda o a tutta pagina.

## 2. Le strade possibili

### A. Download attraverso la funzione (proxy firmato), come per le fatture
Nuova azione della funzione `sal` (per esempio `documento`, parametri `chiave` del SAL e `quale`: `pdf`, `conteggio`, `bozza`). La funzione ricava il file dalla riga della lista (mai dalla richiesta), controlla che stia nella raccolta prevista, controlla che la persona possa vedere quel SAL, lo legge con la sua identità e lo restituisce.
- **Pro:** nessun link che vive fuori dall'app; vale la firma del dispositivo, quindi chi è revocato non apre più niente; funziona al telefono e da PC allo stesso modo; nessun permesso SharePoint per le persone; schema già collaudato (fatture).
- **Contro:** il file deve stare su SharePoint (oggi solo la copia del PDF mandato); i file passano dalla funzione (tetto di peso, oggi 8 MB per le fatture; i conteggi Excel sono piccoli); l'Excel arriva come file da scaricare, non si modifica in linea: al telefono si apre in sola lettura nell'app che il telefono sceglie.

### B. `webUrl` della Graph (apertura in Office per il web)
La funzione restituisce l'indirizzo SharePoint del file; il browser lo apre con l'accesso Microsoft 365 della persona.
- **Pro:** gli Excel si aprono e si modificano in Excel per il web o nell'app Excel (`ms-excel:ofe|u|https://…`), da PC e da telefono; niente byte che passano dalla funzione.
- **Contro:** serve che ogni persona abbia un account del `[tenant]` **e** il permesso sul sito o sulla raccolta: chi lavora in cantiere oggi spesso non ce l'ha, e darglielo apre tutta la raccolta, non un SAL. Il permesso non segue più la firma del dispositivo dell'app. L'indirizzo rivela nomi di sito e raccolta a chi lo vede (accettabile solo se non passa dal repo).

### C. Link di condivisione con scadenza (`createLink`)
La funzione crea, a richiesta, un link al singolo file.
- **Link anonimo con scadenza breve:** chiunque abbia il link apre il file finché non scade. È un link permanente anonimo per tutta la sua durata: da escludere, anche con scadenza breve (si inoltra, resta nei log, nella cronologia del telefono).
- **Link «solo persone dell'organizzazione»:** stessi limiti di B (account e accesso del `[tenant]`), in più crea un permesso sul file a ogni richiesta e lascia permessi da pulire. Da verificare se la scadenza vale anche per questo tipo di link e se `Sites.Selected` con ruolo `write` basta per crearlo: non provato, e non si prova senza il sì di chi tiene il tenant.
- In generale: aggiunge permessi sui file che oggi non ci sono; poco più comodo di B, più rischioso.

### D. Restare a «Copia il percorso» (+ «Apri» Excel da PC)
- **Pro:** zero lavoro, zero rischio.
- **Contro:** al telefono nessun documento si apre; il PDF neanche da PC (il browser non apre `file://`).

## 3. Telefono e PC

| | PDF | Excel |
|---|---|---|
| PC in ufficio, oggi | copia percorso | «Apri» in Excel desktop (file server) |
| PC, con A | dentro l'app, come le fatture | scaricato e aperto in Excel desktop (copia, non l'originale) |
| Telefono, con A | dentro l'app o nel visore del telefono | sola lettura nell'app del telefono |
| PC e telefono, con B | Office/visore web, se la persona ha accesso al sito | Excel per il web o app Excel, modificabile, se ha accesso |

Per gli Excel conviene tenere distinti **guardare** (A basta) e **modificare l'originale** (solo da PC, «Apri» di oggi sul file server; o B, per chi ha già accesso al sito).

## 4. Sicurezza (repo pubblico)
- Nessun indirizzo di sito, raccolta, server o tenant nel codice: arrivano dalle impostazioni della funzione, come oggi `excel` per «Apri».
- Il file si sceglie **dalla riga della lista**, mai da un percorso mandato dall'app; la funzione accetta solo file dentro le raccolte previste (stesso controllo di `percorsoNellaRaccolta` delle fatture).
- Nessun link anonimo, nessun link che sopravvive alla sessione; `no-store` sulle risposte, niente copie in cache del browser o del service worker.
- Permessi: la funzione resta su `Sites.Selected` del solo `[SitoCantieri]`; nessun permesso nuovo alle persone.

## 5. Raccomandazione
1. **Subito possibile (0.66 o dopo):** strada **A** per il **PDF del SAL mandato al fornitore**, che è già su SharePoint in `[RaccoltaEmissioni]`: «Apri il PDF» nei «Documenti del SAL», dentro l'app, da PC e da telefono, col controllo di chi lo può vedere. «Copia il percorso» resta accanto.
2. **Per i PDF non ancora mandati e per gli Excel:** serve una decisione sul dove stanno i file. Se il giro SAL deposita anche PDF e conteggi in una raccolta di `[SitoCantieri]` (copia, non spostamento), la stessa azione A li serve in lettura; altrimenti restano su `L:` e su «Copia il percorso».
3. **Modificare gli Excel** resta da PC: «Apri» di oggi sul file server. B solo se un giorno i file vivono su SharePoint e chi li modifica ha già accesso al sito.
4. **No** ai link di condivisione anonimi (C), anche con scadenza.

## 6. Domande aperte (per Francesco e per chi tiene il giro SAL)
- I PDF del SAL e i conteggi possono avere una copia su SharePoint, scritta dal giro? In quale raccolta?
- Chi deve aprire i documenti dal telefono: solo chi supervisiona, o anche chi lavora il SAL?
- Il tetto di peso dei file serviti (8 MB come per le fatture) basta per i PDF del SAL?
