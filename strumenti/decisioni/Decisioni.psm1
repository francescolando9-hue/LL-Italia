#Requires -Version 7.0
<#
    Lista «Decisioni» del modulo Decisioni dell'app LL Italia (dalla 0.64.0; regola 15, punto 1 bis).

    Unica fonte, lato PowerShell, delle colonne della lista e della forma di una riga. La usano:
      - CreaListeDecisioni.ps1 (Francesco: crea Decisioni e DecisioniProva e dà il permesso alle funzioni);
      - i giri delle aree, per scrivere una decisione (New-CampiDecisione) e leggere le risposte (Get-RispostaDecisione).
    Lato funzioni la stessa definizione sta in funzioni/src/liste-decisioni.js: il collaudo delle funzioni
    (funzioni/collaudi/decisioni.test.js) confronta le due, e una differenza lo fa fallire.

    Qui nessuna chiamata a Graph. Chi scrive la riga nella lista usa il proprio accesso (quello del giro dell'area).

    Dalla 0.68.0 (passo P2 del piano dei dati) le decisioni possono stare nel database (tabella decisioni.Decisioni,
    file funzioni/strumenti/DecisioniDatabase.sql). Un'area scrive SOLO con le due procedure del database
    (decisioni.ScriviDecisione, decisioni.RitiraDecisione) e legge le risposte; il token si prende col certificato
    dell'identità che il database conosce (Get-TokenDatabase di funzioni/strumenti/GiriEsiti.psm1, non copiato qui).
    L'unico punto di questo modulo che arriva alla rete del database è Invoke-DatabaseDecisioni.
#>

Set-StrictMode -Version Latest

$script:Stati = @('Aperta', 'Risposta', 'Ritirata')
$script:OpzioniMin = 2
$script:OpzioniMax = 4

function New-Colonna {
    param([string] $Nome, [string] $Intestazione, [string] $Tipo, [string[]] $Scelte = @(), [switch] $Indice, [switch] $App)
    [pscustomobject]@{ Nome = $Nome; Intestazione = $Intestazione; Tipo = $Tipo; Scelte = $Scelte; Indice = [bool]$Indice; App = [bool]$App }
}

# Tipi: chiave (Title), testo (una riga), nota (più righe), numero, data (solo giorno), dataora, sino, scelta.
# -App = la scrive l'app (la risposta). Le altre le scrive l'area. Stesso ordine di liste-decisioni.js.
$script:Colonne = @(
    (New-Colonna Title        'Domanda'                  chiave)
    (New-Colonna Argomento    'Argomento'                testo)
    (New-Colonna Contesto     'Contesto'                 nota)
    (New-Colonna Opzioni      'Opzioni'                  nota)
    (New-Colonna Consigliata  'Consigliata'              numero)
    (New-Colonna Perche       'Perché la consigliata'    nota)
    (New-Colonna Area         'Area'                     testo -Indice)
    (New-Colonna ChiDecide    'Chi decide'               testo)
    (New-Colonna Scadenza     'Scadenza'                 data)
    (New-Colonna Sblocca      'Cosa sblocca'             nota)
    (New-Colonna Riservata    'Riservata'                sino)
    (New-Colonna Stato        'Stato'                    scelta -Scelte $script:Stati -Indice)
    (New-Colonna Risposta     'Risposta'                 testo -App)
    (New-Colonna Scelta       'Numero della scelta'      numero -App)
    (New-Colonna Nota         'Nota'                     nota -App)
    (New-Colonna RispostoDa   'Risposto da'              testo -App)
    (New-Colonna RispostoDaId 'Risposto da (id)'         testo -App)
    (New-Colonna RispostoIl   'Risposto il'              dataora -App)
    (New-Colonna ScrittaDa    'Scritta da'               testo)
    (New-Colonna IdEvento     'Id evento della risposta' testo -Indice -App)
)

function Get-ColonneDecisioni { return $script:Colonne }
function Get-NomiListeDecisioni { return [ordered]@{ Prova = 'DecisioniProva'; Esercizio = 'Decisioni' } }

function ConvertTo-ColonnaGraphDecisioni {
    <# La definizione di una colonna per POST sites/{id}/lists/{id}/columns (Graph). #>
    param([Parameter(Mandatory)] $Colonna)
    $d = [ordered]@{ name = $Colonna.Nome; displayName = $Colonna.Intestazione; indexed = [bool]$Colonna.Indice }
    switch ($Colonna.Tipo) {
        'testo'   { $d.text = @{ maxLength = 255 } }
        'nota'    { $d.text = @{ allowMultipleLines = $true; linesForEditing = 6; textType = 'plain' } }
        'numero'  { $d.number = @{ decimalPlaces = 'none' } }
        'data'    { $d.dateTime = @{ format = 'dateOnly'; displayAs = 'standard' } }
        'dataora' { $d.dateTime = @{ format = 'dateTime'; displayAs = 'standard' } }
        'sino'    { $d.boolean = @{}; $d.defaultValue = @{ value = '0' } }
        'scelta'  { $d.choice = @{ choices = @($Colonna.Scelte); displayAs = 'dropDownMenu'; allowTextEntry = $false } }
        default   { throw "tipo di colonna non previsto: $($Colonna.Tipo)" }
    }
    return $d
}

function ConvertTo-IdPersona {
    <# «Maurizio Lando» → «maurizio-lando», come idPersonaDa delle funzioni (funzioni/src/identita.js). #>
    param([AllowNull()] [string] $Testo)
    $t = ([string]$Testo).Normalize([Text.NormalizationForm]::FormD)
    $t = [regex]::Replace($t, '\p{Mn}', '').ToLowerInvariant()
    $t = [regex]::Replace($t, '[^a-z0-9]+', '-').Trim('-')
    if ($t.Length -gt 60) { $t = $t.Substring(0, 60) }
    return $t
}

function New-CampiDecisione {
    <#
        I campi di una decisione nuova, controllati, pronti per Graph (POST …/lists/{id}/items con @{ fields = … }).
        Si ferma con un errore se qualcosa non va: la riga non parte storta.

        -Domanda      in parole semplici, senza sigle (al massimo 255 caratteri)
        -Contesto     due righe per capire la domanda
        -Opzioni      da 2 a 4: ognuna una stringa «Testo» oppure «Testo | Se scegli questa: cosa succede»
        -Consigliata  il numero dell'opzione consigliata (1–4); -Perche il motivo
        -Area         l'area che aspetta la decisione (es. «SAL»)
        -ChiDecide    le persone del gestionale dell'app, col nome com'è lì («Francesco Lando») o col suo id
        -Scadenza     facoltativa, un giorno; -Sblocca cosa sblocca; -Riservata con importi o nomi di fornitori
        -ScrittaDa    chi la scrive (es. «SAL · Responsabile»)
    #>
    param(
        [Parameter(Mandatory)] [string] $Domanda,
        [Parameter(Mandatory)] [string] $Contesto,
        [Parameter(Mandatory)] [string[]] $Opzioni,
        [Parameter(Mandatory)] [ValidateRange(1, 4)] [int] $Consigliata,
        [Parameter(Mandatory)] [string] $Perche,
        [Parameter(Mandatory)] [string] $Area,
        [Parameter(Mandatory)] [string[]] $ChiDecide,
        [Nullable[datetime]] $Scadenza = $null,
        [string] $Sblocca = '',
        [switch] $Riservata,
        [string] $Argomento = '',
        [Parameter(Mandatory)] [string] $ScrittaDa
    )
    $d = $Domanda.Trim()
    if ($d -eq '' -or $d.Length -gt 255) { throw "la domanda deve avere da 1 a 255 caratteri (ne ha $($d.Length))" }
    if ($d -match '\b[A-Z]{1,3}\d{2,4}\b') { throw "nella domanda c'è un codice ($($Matches[0])): si scrive la cosa in parole, il codice va nel registro" }
    $op = @($Opzioni | ForEach-Object { ([string]$_).Trim() } | Where-Object { $_ -ne '' })
    if ($op.Count -lt $script:OpzioniMin -or $op.Count -gt $script:OpzioniMax) { throw "servono da $script:OpzioniMin a $script:OpzioniMax opzioni (ne sono arrivate $($op.Count))" }
    foreach ($o in $op) { if ($o -match "[\r\n]") { throw "un'opzione sta su una riga sola: «$o»" } }
    if ($Consigliata -gt $op.Count) { throw "la consigliata è la $Consigliata, ma le opzioni sono $($op.Count)" }
    $persone = @($ChiDecide | ForEach-Object { ([string]$_) -split '[,;]' } | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' })
    if ($persone.Count -eq 0) { throw 'manca chi decide' }
    foreach ($p in $persone) { if ((ConvertTo-IdPersona $p) -eq '') { throw "persona non valida: «$p»" } }
    if ($Area.Trim() -eq '') { throw "manca l'area" }
    $f = [ordered]@{
        Title       = $d
        Contesto    = $Contesto.Trim()
        Opzioni     = ($op -join "`n")
        Consigliata = $Consigliata
        Perche      = $Perche.Trim()
        Area        = $Area.Trim()
        ChiDecide   = ($persone -join '; ')
        Riservata   = [bool]$Riservata
        Stato       = 'Aperta'
        ScrittaDa   = $ScrittaDa.Trim()
    }
    if ($Argomento.Trim() -ne '') { $f.Argomento = $Argomento.Trim() }
    if ($Sblocca.Trim() -ne '') { $f.Sblocca = $Sblocca.Trim() }
    if ($null -ne $Scadenza) { $f.Scadenza = ([datetime]$Scadenza).ToString('yyyy-MM-dd') }
    return $f
}

function Get-RispostaDecisione {
    <#
        La risposta di una riga letta da Graph (fields): $null se non c'è ancora. Da copiare nel registro dell'area con
        data e ora (regola 15, punto 1 bis: «vale come la sua parola in chat»).
    #>
    param([Parameter(Mandatory)] $Campi)
    $leggi = { param($n) if ($Campi -is [System.Collections.IDictionary]) { if ($Campi.Contains($n)) { $Campi[$n] } } elseif ($Campi.PSObject.Properties[$n]) { $Campi.$n } }
    if ([string](& $leggi 'Stato') -ne 'Risposta') { return $null }
    return [pscustomobject]@{
        Domanda   = [string](& $leggi 'Title')
        Risposta  = [string](& $leggi 'Risposta')
        Scelta    = & $leggi 'Scelta'
        Nota      = [string](& $leggi 'Nota')
        Da        = [string](& $leggi 'RispostoDa')
        Il        = [string](& $leggi 'RispostoIl')
    }
}

# --- Il database (dalla 0.68.0) --------------------------------------------------------------------------------

# I parametri della procedura decisioni.ScriviDecisione, col tipo del database (stessi nomi del file SQL: il collaudo
# delle funzioni li confronta con la procedura, e una differenza lo fa fallire).
$script:ParametriScrivi = [ordered]@{
    Chiave = 'UniqueIdentifier'; Title = 'NVarChar'; Argomento = 'NVarChar'; Contesto = 'NVarChar'; Opzioni = 'NVarChar'
    Consigliata = 'TinyInt'; Perche = 'NVarChar'; Area = 'NVarChar'; ChiDecide = 'NVarChar'; Scadenza = 'Date'
    Sblocca = 'NVarChar'; Riservata = 'Bit'; ScrittaDa = 'NVarChar'
}

function ConvertTo-ParametriDecisioneDatabase {
    <#
        Dai campi di New-CampiDecisione ai parametri della procedura decisioni.ScriviDecisione: un elenco di
        oggetti { Nome; Tipo; Valore }, nell'ordine della procedura. -Chiave rende la scrittura rieseguibile:
        la stessa chiave rilanciata non fa una seconda riga. Funzione pura.
    #>
    param([Parameter(Mandatory)] [System.Collections.IDictionary] $Campi, [Parameter(Mandatory)] [guid] $Chiave)
    $fuori = foreach ($nome in $script:ParametriScrivi.Keys) {
        $valore = if ($nome -eq 'Chiave') { $Chiave } elseif ($Campi.Contains($nome)) { $Campi[$nome] } else { $null }
        if ($nome -eq 'Scadenza' -and $null -ne $valore) { $valore = [datetime]::ParseExact([string]$valore, 'yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture) }
        [pscustomobject]@{ Nome = $nome; Tipo = $script:ParametriScrivi[$nome]; Valore = $valore }
    }
    return @($fuori)
}

function Invoke-DatabaseDecisioni {
    <#
        UNICO punto del modulo che arriva alla rete del database: apre la connessione col token, esegue una delle
        due procedure delle aree o la lettura delle risposte, chiude. Limiti finiti e scritti: 15 s la connessione,
        30 s il comando (per SqlClient 0 vorrebbe dire senza limite). Restituisce le righe lette.
    #>
    param(
        [Parameter(Mandatory)] [string] $Server, [Parameter(Mandatory)] [string] $Database, [Parameter(Mandatory)] [string] $Token,
        [Parameter(Mandatory)] [ValidateSet('decisioni.ScriviDecisione', 'decisioni.RitiraDecisione', 'LeggiRisposte')] [string] $Cosa,
        [object[]] $Parametri = @()
    )
    $cs = "Server=tcp:$Server,1433;Database=$Database;Encrypt=True;TrustServerCertificate=False;Connection Timeout=15"
    $conn = New-Object System.Data.SqlClient.SqlConnection $cs
    $conn.AccessToken = $Token
    try {
        $conn.Open()
        $cmd = $conn.CreateCommand(); $cmd.CommandTimeout = 30
        if ($Cosa -eq 'LeggiRisposte') {
            $cmd.CommandText = "SELECT ID, Title, Area, Stato, Risposta, Scelta, Nota, RispostoDa, RispostoIl FROM decisioni.Decisioni WHERE Area = @Area AND Stato <> N'Aperta' ORDER BY ID DESC"
        }
        else { $cmd.CommandType = [System.Data.CommandType]::StoredProcedure; $cmd.CommandText = $Cosa }
        foreach ($p in $Parametri) {
            $par = $cmd.Parameters.Add("@$($p.Nome)", [System.Data.SqlDbType]$p.Tipo)
            $par.Value = if ($null -eq $p.Valore) { [DBNull]::Value } else { $p.Valore }
        }
        $tabella = New-Object System.Data.DataTable
        $lettore = $cmd.ExecuteReader(); $tabella.Load($lettore); $lettore.Close()
        return @($tabella.Rows | ForEach-Object { $riga = $_; $o = [ordered]@{}; foreach ($c in $tabella.Columns) { $o[$c.ColumnName] = if ($riga[$c] -is [DBNull]) { $null } else { $riga[$c] } }; [pscustomobject]$o })
    }
    finally { $conn.Dispose() }
}

function Add-DecisioneDatabase {
    <# Scrive una decisione aperta con la procedura del database; restituisce l'ID (lo stesso, se la chiave c'era già). #>
    param(
        [Parameter(Mandatory)] [string] $Server, [Parameter(Mandatory)] [string] $Database, [Parameter(Mandatory)] [string] $Token,
        [Parameter(Mandatory)] [System.Collections.IDictionary] $Campi, [Parameter(Mandatory)] [guid] $Chiave
    )
    $righe = @(Invoke-DatabaseDecisioni -Server $Server -Database $Database -Token $Token -Cosa 'decisioni.ScriviDecisione' `
            -Parametri (ConvertTo-ParametriDecisioneDatabase -Campi $Campi -Chiave $Chiave))
    if ($righe.Count -ne 1) { throw "la procedura di scrittura ha restituito $($righe.Count) righe invece di una" }
    return [int]$righe[0].ID
}

function Set-DecisioneRitirata {
    <# Ritira una decisione ancora aperta della propria area. Restituisce $true se l'ha ritirata, $false se non era aperta. #>
    param(
        [Parameter(Mandatory)] [string] $Server, [Parameter(Mandatory)] [string] $Database, [Parameter(Mandatory)] [string] $Token,
        [Parameter(Mandatory)] [int] $ID, [Parameter(Mandatory)] [string] $Area
    )
    $righe = @(Invoke-DatabaseDecisioni -Server $Server -Database $Database -Token $Token -Cosa 'decisioni.RitiraDecisione' -Parametri @(
            [pscustomobject]@{ Nome = 'ID'; Tipo = 'Int'; Valore = $ID }, [pscustomobject]@{ Nome = 'Area'; Tipo = 'NVarChar'; Valore = $Area.Trim() }))
    return ($righe.Count -eq 1 -and [int]$righe[0].Ritirate -eq 1)
}

function Get-RisposteDecisioniDatabase {
    <# Le decisioni chiuse dell'area (risposte e ritirate), dalle più recenti; le risposte si leggono con Get-RispostaDecisione. #>
    param(
        [Parameter(Mandatory)] [string] $Server, [Parameter(Mandatory)] [string] $Database, [Parameter(Mandatory)] [string] $Token,
        [Parameter(Mandatory)] [string] $Area
    )
    return @(Invoke-DatabaseDecisioni -Server $Server -Database $Database -Token $Token -Cosa 'LeggiRisposte' -Parametri @(
            [pscustomobject]@{ Nome = 'Area'; Tipo = 'NVarChar'; Valore = $Area.Trim() }))
}

$script:ChiaviAccesso = @('IdTenant', 'IdApplicazione', 'Server', 'Database')

function Read-AccessoDecisioniDatabase {
    <#
        Il file d'accesso al database delle Decisioni: un JSON con IdTenant, IdApplicazione, Server e Database, e
        nient'altro (nessun segreto: il segreto è la chiave privata del certificato, che non esce dal negozio).
        Il file vive sul server, col nome fisso; nel repository c'è solo la forma, con valori finti
        (DecisioniAccessoEsempio.json, accanto a questo modulo). Un caso, una frase.
    #>
    param([Parameter(Mandatory)] [string] $Percorso)
    if (-not (Test-Path -LiteralPath $Percorso -PathType Leaf)) { throw "file d'accesso del database non trovato: $Percorso" }
    try { $dati = Get-Content -LiteralPath $Percorso -Raw -Encoding utf8 | ConvertFrom-Json -AsHashtable }
    catch { throw "il file d'accesso del database non è un JSON valido ($($_.Exception.Message))" }
    if ($dati -isnot [System.Collections.IDictionary]) { throw "il file d'accesso del database deve essere un oggetto con $($script:ChiaviAccesso -join ', ')" }
    $inPiu = @($dati.Keys | Where-Object { $_ -cnotin $script:ChiaviAccesso } | Sort-Object)
    if ($inPiu.Count -gt 0) { throw "nel file d'accesso del database ci sono chiavi non previste: $($inPiu -join ', ') (porta solo $($script:ChiaviAccesso -join ', '), nessun segreto)" }
    $mancano = @($script:ChiaviAccesso | Where-Object { -not $dati.Contains($_) -or $dati[$_] -isnot [string] -or [string]::IsNullOrWhiteSpace($dati[$_]) })
    if ($mancano.Count -gt 0) { throw "nel file d'accesso del database mancano: $($mancano -join ', ')" }
    foreach ($k in 'IdTenant', 'IdApplicazione') {
        $g = [guid]::Empty
        if (-not [guid]::TryParse($dati[$k], [ref]$g)) { throw "nel file d'accesso del database $k non è un identificativo nella forma 00000000-0000-0000-0000-000000000000" }
    }
    return [pscustomobject]@{ IdTenant = $dati.IdTenant.Trim(); IdApplicazione = $dati.IdApplicazione.Trim(); Server = $dati.Server.Trim(); Database = $dati.Database.Trim() }
}

Export-ModuleMember -Function Get-ColonneDecisioni, Get-NomiListeDecisioni, ConvertTo-ColonnaGraphDecisioni, ConvertTo-IdPersona, New-CampiDecisione, Get-RispostaDecisione, `
    ConvertTo-ParametriDecisioneDatabase, Invoke-DatabaseDecisioni, Add-DecisioneDatabase, Set-DecisioneRitirata, Get-RisposteDecisioniDatabase, `
    Read-AccessoDecisioniDatabase
