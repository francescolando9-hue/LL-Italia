#Requires -Version 7.0
<#
    Lo stato dei giri delle aree (app LL Italia dalla 0.64.0, consegna 0.64.0 parte B §1).

    UNICA fonte delle colonne della lista GiriEsiti (e della gemella GiriEsitiProva): le usano
    CreaListeGiriEsiti.ps1 per crearla e Add-GiroEsito per scriverci. La funzione `giri`
    dell'app (funzioni/src/liste-giri.js) copia i nomi che legge, e il suo collaudo li
    confronta con questo file.

    Ogni area, A FINE GIRO, scrive UNA riga con Add-GiroEsito, gia' collegata a Graph con la
    propria app (app-only, certificato): la sua app deve avere «write» sulla lista (lo da'
    CreaListeGiriEsiti.ps1, fase Permessi). Il giro si scrive in PAROLE, come lo legge Francesco, mai con un
    codice: «Controllo delle fatture della sera», non «CF-SERA».

    Esempio, in fondo al giro:

        Import-Module '<cartella>\GiriEsiti.psm1'
        Add-GiroEsito -IdSito $idSito -IdLista $idListaGiriEsiti -Area 'Fatture' `
            -Giro 'Controllo delle fatture della sera' -Inizio $inizio -Fine (Get-Date) `
            -Esito 'Con avvisi' -Riepilogo '12 fatture lette, 1 da guardare' `
            -DaFare 'Una fattura senza ordine: la guarda chi supervisiona' -CadenzaOre 24

    Un guasto della scrittura NON deve fermare il giro: Add-GiroEsito non lancia eccezioni,
    restituisce $false e scrive il motivo con Write-Warning.
#>
Set-StrictMode -Version Latest

$script:EsitiGiro = @('Ok', 'Con avvisi', 'Fermo')

function Get-NomiListeGiriEsiti {
    param([ValidateSet('Prova', 'Esercizio')][string] $Modalita)
    if ($Modalita -eq 'Prova') { return 'GiriEsitiProva' }
    return 'GiriEsiti'
}

function Get-DefinizioneGiriEsiti {
    <# Le colonne, nell'ordine. Title e' la corsa: «Area|Giro|AAAAMMGGHHMM», unica e indicizzata. #>
    return @(
        [pscustomobject]@{ Nome = 'Title'; Tipo = 'testo'; Intestazione = 'Corsa'; Indice = $true; Unica = $true }
        [pscustomobject]@{ Nome = 'Area'; Tipo = 'testo'; Indice = $true }
        [pscustomobject]@{ Nome = 'Giro'; Tipo = 'testo'; Indice = $false }
        [pscustomobject]@{ Nome = 'Inizio'; Tipo = 'dataora'; Indice = $true }
        [pscustomobject]@{ Nome = 'Fine'; Tipo = 'dataora'; Indice = $false }
        [pscustomobject]@{ Nome = 'Esito'; Tipo = 'scelta'; Scelte = @('Ok', 'Con avvisi', 'Fermo'); Indice = $false }
        [pscustomobject]@{ Nome = 'Riepilogo'; Tipo = 'nota'; Indice = $false }
        [pscustomobject]@{ Nome = 'DaFare'; Tipo = 'nota'; Indice = $false }
        [pscustomobject]@{ Nome = 'UltimoAggiornamento'; Tipo = 'dataora'; Indice = $false }
        [pscustomobject]@{ Nome = 'CadenzaOre'; Tipo = 'numero'; Indice = $false }
    )
}

function ConvertTo-ColonnaGiriGraph {
    <# La definizione di una colonna per Graph (POST sites/{id}/lists/{id}/columns). #>
    param($Campo)
    $c = [ordered]@{ name = $Campo.Nome; displayName = $Campo.Nome; indexed = [bool]$Campo.Indice }
    switch ($Campo.Tipo) {
        'testo'   { $c.text = @{ maxLength = 255 } }
        'nota'    { $c.text = @{ allowMultipleLines = $true; linesForEditing = 4; textType = 'plain' } }
        'dataora' { $c.dateTime = @{ format = 'dateTime'; displayAs = 'standard' } }
        'numero'  { $c.number = @{ decimalPlaces = 'automatic' } }
        'scelta'  { $c.choice = @{ choices = @($Campo.Scelte); displayAs = 'dropDownMenu'; allowTextEntry = $false } }
        default   { throw "tipo di colonna sconosciuto: $($Campo.Tipo)" }
    }
    return $c
}

function Add-GiroEsito {
    <#
        Scrive la riga di fine giro. La connessione a Graph c'e' gia' (Connect-MgGraph app-only
        del giro). Restituisce $true se la riga c'e' (scritta ora o gia' presente per la stessa
        corsa), $false se no; non lancia eccezioni.
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)] [string] $IdSito,
        [Parameter(Mandatory)] [string] $IdLista,
        [Parameter(Mandatory)] [string] $Area,
        [Parameter(Mandatory)] [string] $Giro,
        [Parameter(Mandatory)] [datetime] $Inizio,
        [datetime] $Fine = (Get-Date),
        [Parameter(Mandatory)] [ValidateSet('Ok', 'Con avvisi', 'Fermo')] [string] $Esito,
        [string] $Riepilogo = '',
        [string] $DaFare = '',
        [double] $CadenzaOre = 24
    )
    try {
        if ($Giro -cmatch '^[A-Z0-9_-]{2,12}$') { Write-Warning "Il giro va scritto in parole, non col codice: '$Giro'." }
        $corsa = '{0}|{1}|{2}' -f $Area, $Giro, $Inizio.ToString('yyyyMMddHHmm')
        if ($corsa.Length -gt 255) { $corsa = $corsa.Substring(0, 255) }
        $campi = [ordered]@{
            Title               = $corsa
            Area                = $Area
            Giro                = $Giro
            Inizio              = $Inizio.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
            Fine                = $Fine.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
            Esito               = $Esito
            Riepilogo           = $(if ($Riepilogo.Length -gt 1000) { $Riepilogo.Substring(0, 1000) } else { $Riepilogo })
            DaFare              = $(if ($DaFare.Length -gt 1000) { $DaFare.Substring(0, 1000) } else { $DaFare })
            UltimoAggiornamento = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
            CadenzaOre          = $CadenzaOre
        }
        $corpo = @{ fields = $campi } | ConvertTo-Json -Depth 5
        Invoke-MgGraphRequest -Method POST -Uri "https://graph.microsoft.com/v1.0/sites/$IdSito/lists/$IdLista/items" `
            -Body $corpo -ContentType 'application/json' -OutputType PSObject | Out-Null
        return $true
    }
    catch {
        # La stessa corsa scritta due volte: Title e' unica, la riga c'e' gia'.
        if ("$($_.Exception.Message) $($_.ErrorDetails)" -match 'unique|duplicat|univoc') { return $true }
        Write-Warning "Riga di fine giro non scritta in GiriEsiti: $($_.Exception.Message)"
        return $false
    }
}

Export-ModuleMember -Function Get-NomiListeGiriEsiti, Get-DefinizioneGiriEsiti, ConvertTo-ColonnaGiriGraph, Add-GiroEsito
