#Requires -Version 7.0
<#
    Lista «Decisioni» del modulo Decisioni dell'app LL Italia (dalla 0.64.0; regola 15, punto 1 bis).

    Unica fonte, lato PowerShell, delle colonne della lista e della forma di una riga. La usano:
      - CreaListeDecisioni.ps1 (Francesco: crea Decisioni e DecisioniProva e dà il permesso alle funzioni);
      - i giri delle aree, per scrivere una decisione (New-CampiDecisione) e leggere le risposte (Get-RispostaDecisione).
    Lato funzioni la stessa definizione sta in funzioni/src/liste-decisioni.js: il collaudo delle funzioni
    (funzioni/collaudi/decisioni.test.js) confronta le due, e una differenza lo fa fallire.

    Qui solo funzioni pure: nessuna chiamata a Graph. Chi scrive la riga usa il proprio accesso (quello del giro dell'area).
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

Export-ModuleMember -Function Get-ColonneDecisioni, Get-NomiListeDecisioni, ConvertTo-ColonnaGraphDecisioni, ConvertTo-IdPersona, New-CampiDecisione, Get-RispostaDecisione
