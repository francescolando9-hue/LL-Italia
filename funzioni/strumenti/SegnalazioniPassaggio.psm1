<#
    SegnalazioniPassaggio.psm1 - la copia iniziale delle segnalazioni dalla lista al database, e il
    ritorno indietro. Versione 202612290250. Solo ASCII. Lo usa SegnalazioniPassaggio.ps1.

    I lavori, divisi in due perche' la lista e il database si raggiungono da PC diversi:
      Export-ListaSegnalazioni      lista    -> cartella    (sola lettura sulla lista)
      Copy-CartellaNelDatabase      cartella -> database    (senza -Scrivi: prova a secco, 0 scritture)
      Export-DatabaseSegnalazioni   database -> cartella    (solo cio' che e' nato dopo la copia)
      Restore-CartellaNellaLista    cartella -> lista       (senza -Scrivi: prova a secco, 0 scritture)
      Confirm-CopiaSegnalazioni     cartella -> segno nel database: la lista riesportata e' uguale alla copia
      Undo-ConfermaSegnalazioni     toglie il segno: da li' il database non risponde piu' all'app

    Nella cartella: Segnalazioni.json, SegnalazioniInterventi.json, Task.json, Allegati.json,
    Esportazione.json e i file in Allegati\. Le date sono scritte in due modi soli: 14 cifre in ora
    italiana, come nella lista (ApertaIl, UltimoIntervento, ChiusaIl, DataIntervento); "AAAA-MM-GG
    HH:MM:SS" in UTC per Created e Modified. DataPrevista e' un giorno, "AAAA-MM-GG".

    La lista arriva come un hashtable di blocchi (New-AccessoListePnP): nel collaudo gli stessi blocchi
    lavorano su una lista finta in memoria.
#>
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$script:Fuso = [System.TimeZoneInfo]::FindSystemTimeZoneById('Europe/Rome')
$script:Fisso = [cultureinfo]::InvariantCulture

# Le colonne, col loro tipo: T testo, N numero, C 14 cifre in ora italiana, G giorno, U istante UTC.
$script:ColonneSegnalazioni = [ordered]@{
    ID = 'N'; IdSegnalazione = 'T'; IdClient = 'T'; Title = 'T'; Titolo = 'T'; Commessa = 'T'; Ambito = 'T'; Piano = 'T'
    Unita = 'T'; ParteComune = 'T'; Testo = 'T'; ApertaDa = 'T'; ApertaIl = 'C'; Stato = 'T'; ToccaA = 'T'
    UltimoIntervento = 'C'; UltimoOperatore = 'T'; UltimaNota = 'T'; ChiusaDa = 'T'; ChiusaIl = 'C'; NumeroFoto = 'N'
    DataPrevista = 'G'; StatoCodifica = 'T'; Fase = 'T'; Attivita = 'T'; Lavorazione = 'T'; ACaricoDi = 'T'
    NotaRevisione = 'T'; DoppioneDi = 'N'; FotoArchiviate = 'N'; CartellaFoto = 'T'; Created = 'U'; Modified = 'U'
}
$script:ColonneInterventi = [ordered]@{
    ID = 'N'; IdSegnalazione = 'T'; RigaSegnalazione = 'N'; IdClient = 'T'; Azione = 'T'; Title = 'T'; Operatore = 'T'; PassaA = 'T'; Testo = 'T'
    DataIntervento = 'C'; NumeroFoto = 'N'; IdDispositivo = 'T'; VersioneApp = 'T'; Created = 'U'
}
$script:ColonneProposte = @('FaseProposta', 'AttivitaProposta', 'LavorazioneProposta', 'ACaricoProposto', 'MotivazioneProposta', 'EsitoRevisione')
# Senza queste la lista non e' quella giusta; le altre possono mancare, e restano vuote.
$script:ObbligatorieSegnalazioni = @('ID', 'IdSegnalazione', 'IdClient', 'Commessa', 'Testo', 'ApertaDa', 'ApertaIl', 'Stato', 'ToccaA', 'UltimoIntervento', 'NumeroFoto', 'Modified')
$script:ObbligatorieInterventi = @('ID', 'IdSegnalazione', 'IdClient', 'Azione', 'Operatore', 'Testo', 'DataIntervento', 'Created')
$script:NumeriZero = @('NumeroFoto', 'FotoArchiviate')
$script:Azioni = @('apertura', 'passaggio', 'chiusura', 'riapertura', 'foto')
$script:PrimaRigaNuova = 10001
# Un'esportazione piu' vecchia non dice com'e' la lista adesso: non basta a confermare la copia.
$script:MinutiEsportazione = 60

# --- Le ore ---------------------------------------------------------------------------------------

function ConvertFrom-CifreItaliane {
    <# 14 cifre in ora italiana -> istante UTC. L'ora doppia di fine ottobre vale come ora solare (la
       seconda) e si segnala; un'ora che non esiste (fine marzo) o illeggibile e' un errore. #>
    param([string] $Cifre)
    $locale = [datetime]::MinValue
    if (-not [datetime]::TryParseExact($Cifre, 'yyyyMMddHHmmss', $script:Fisso, 'None', [ref]$locale)) {
        return [pscustomobject]@{ Istante = $null; Doppia = $false; Errore = 'illeggibile' }
    }
    if ($script:Fuso.IsInvalidTime($locale)) { return [pscustomobject]@{ Istante = $null; Doppia = $false; Errore = 'ora inesistente' } }
    return [pscustomobject]@{
        Istante = [System.TimeZoneInfo]::ConvertTimeToUtc($locale, $script:Fuso)
        Doppia  = $script:Fuso.IsAmbiguousTime($locale); Errore = ''
    }
}

function ConvertTo-CifreItaliane {
    param($Istante)
    if ($null -eq $Istante) { return '' }
    $utc = [datetime]::SpecifyKind([datetime]$Istante, 'Utc')
    return [System.TimeZoneInfo]::ConvertTimeFromUtc($utc, $script:Fuso).ToString('yyyyMMddHHmmss', $script:Fisso)
}

function ConvertTo-TestoUtc {
    param($Istante)
    if ($null -eq $Istante -or '' -eq "$Istante") { return '' }
    $d = [datetime]$Istante
    if ($d.Kind -eq 'Local') { $d = $d.ToUniversalTime() }
    return $d.ToString('yyyy-MM-dd HH:mm:ss', $script:Fisso)
}

function ConvertFrom-TestoUtc {
    param([string] $Testo)
    return [datetime]::ParseExact($Testo, 'yyyy-MM-dd HH:mm:ss', $script:Fisso, 'AssumeUniversal, AdjustToUniversal')
}

function ConvertTo-GiornoItaliano {
    <# Una colonna "solo data" di SharePoint torna come la mezzanotte del sito in UTC (le 22 o le 23
       del giorno prima): il giorno e' quello italiano di quell'istante. #>
    param($Istante)
    if ($null -eq $Istante -or '' -eq "$Istante") { return '' }
    $d = [datetime]$Istante
    if ($d.Kind -eq 'Local') { $d = $d.ToUniversalTime() }
    return [System.TimeZoneInfo]::ConvertTimeFromUtc([datetime]::SpecifyKind($d, 'Utc'), $script:Fuso).ToString('yyyy-MM-dd', $script:Fisso)
}

# --- Attrezzi -------------------------------------------------------------------------------------

function Get-Impronta { param([string] $Percorso) return (Get-FileHash -LiteralPath $Percorso -Algorithm SHA256).Hash }

function Get-Valore { param($Riga, [string] $Nome) if ($Riga.Contains($Nome) -and $null -ne $Riga[$Nome]) { return $Riga[$Nome] } return '' }

function Write-JsonPassaggio {
    param([string] $Cartella, [string] $Nome, [object[]] $Righe)
    $testo = if ($Righe.Count -eq 0) { '[]' } else { ConvertTo-Json -InputObject $Righe -Depth 5 }
    [System.IO.File]::WriteAllText((Join-Path $Cartella $Nome), $testo, [System.Text.UTF8Encoding]::new($false))
}

function Read-JsonPassaggio {
    param([string] $Cartella, [string] $Nome)
    $percorso = Join-Path $Cartella $Nome
    if (-not (Test-Path -LiteralPath $percorso)) { throw "manca $Nome nella cartella dell'esportazione" }
    return , @([System.IO.File]::ReadAllText($percorso) | ConvertFrom-Json -AsHashtable)
}

function New-CartellaPassaggio {
    param([string] $Cartella)
    if ((Test-Path -LiteralPath $Cartella) -and @(Get-ChildItem -LiteralPath $Cartella -Force).Count -gt 0) {
        throw "la cartella d'uscita deve essere nuova o vuota: $Cartella"
    }
    $null = New-Item -ItemType Directory -Path (Join-Path $Cartella 'Allegati') -Force
}

function ConvertTo-RigaPiana {
    <# Una riga della lista o del database nella forma della cartella: solo testi e numeri. #>
    param($Valori, $Colonne, [switch] $DalDatabase)
    $riga = [ordered]@{}
    foreach ($nome in $Colonne.Keys) {
        $v = Get-Valore $Valori $nome
        if ($v -is [DBNull]) { $v = '' }
        $riga[$nome] = switch ($Colonne[$nome]) {
            'N' { if ('' -eq "$v") { if ($nome -in $script:NumeriZero) { 0 } else { '' } } else { [int]$v } }
            'C' { if ($DalDatabase) { if ('' -eq "$v") { '' } else { ConvertTo-CifreItaliane $v } } else { "$v".Trim() } }
            'G' { if ($DalDatabase) { if ('' -eq "$v") { '' } else { ([datetime]$v).ToString('yyyy-MM-dd', $script:Fisso) } } else { ConvertTo-GiornoItaliano $v } }
            'U' { ConvertTo-TestoUtc $v }
            default { "$v" }
        }
    }
    return $riga
}

# --- La lista vera, con PnP -----------------------------------------------------------------------

function New-AccessoListePnP {
    param($Connessione, [string] $ListaSegnalazioni = 'Segnalazioni', [string] $ListaInterventi = 'SegnalazioniInterventi', [string] $ListaTask = 'Task')
    return @{
        Connessione = $Connessione
        Titoli = @{ segnalazioni = $ListaSegnalazioni; interventi = $ListaInterventi; task = $ListaTask }
        # Colonne della lista: nome interno e se e' del gruppo (non di sistema).
        Campi = {
            param($a, [string] $Quale)
            foreach ($c in @(Get-PnPField -List $a.Titoli[$Quale] -Connection $a.Connessione)) {
                [pscustomobject]@{ Nome = [string]$c.InternalName; DelGruppo = (-not $c.FromBaseType -and -not $c.Hidden -and -not $c.ReadOnlyField) }
            }
        }
        Leggi = {
            param($a, [string] $Quale, [string[]] $Nomi)
            foreach ($voce in @(Get-PnPListItem -List $a.Titoli[$Quale] -PageSize 500 -Connection $a.Connessione)) {
                $riga = @{}
                foreach ($n in $Nomi) {
                    $v = $voce.FieldValues[$n]
                    if ($v -is [Microsoft.SharePoint.Client.FieldLookupValue]) { $v = @($v.LookupId) }
                    elseif ($v -is [Microsoft.SharePoint.Client.FieldLookupValue[]]) { $v = @($v | ForEach-Object { $_.LookupId }) }
                    $riga[$n] = $v
                }
                $riga
            }
        }
        Allegati = {
            param($a, [int] $Id)
            $voce = Get-PnPListItem -List $a.Titoli.segnalazioni -Id $Id -Connection $a.Connessione
            $null = Get-PnPProperty -ClientObject $voce -Property AttachmentFiles -Connection $a.Connessione
            foreach ($f in @($voce.AttachmentFiles | ForEach-Object { $_ })) { [pscustomobject]@{ Nome = [string]$f.FileName; Url = [string]$f.ServerRelativeUrl } }
        }
        Scarica = {
            param($a, $Allegato, [string] $Percorso)
            $null = Get-PnPFile -Url $Allegato.Url -Path (Split-Path -Parent $Percorso) -FileName (Split-Path -Leaf $Percorso) -AsFile -Force -Connection $a.Connessione
        }
        Aggiungi = {
            param($a, [string] $Quale, [hashtable] $Valori)
            (Add-PnPListItem -List $a.Titoli[$Quale] -Values $Valori -Connection $a.Connessione).Id
        }
        Aggiorna = {
            param($a, [string] $Quale, [int] $Id, [hashtable] $Valori)
            $null = Set-PnPListItem -List $a.Titoli[$Quale] -Identity $Id -Values $Valori -UpdateType Update -Connection $a.Connessione
        }
        Allega = {
            param($a, [int] $Id, [string] $Nome, [string] $Percorso)
            $null = Add-PnPListItemAttachment -List $a.Titoli.segnalazioni -Identity $Id -Path $Percorso -NewFileName $Nome -Connection $a.Connessione
        }
    }
}

# --- 1. Dalla lista alla cartella -----------------------------------------------------------------

function Export-ListaSegnalazioni {
    param([hashtable] $Accesso, [string] $Cartella)
    $inizio = ConvertTo-TestoUtc ([datetime]::UtcNow)
    New-CartellaPassaggio $Cartella
    $campi = @{ segnalazioni = @(& $Accesso.Campi $Accesso 'segnalazioni'); interventi = @(& $Accesso.Campi $Accesso 'interventi') }
    foreach ($x in @(@('segnalazioni', $script:ObbligatorieSegnalazioni), @('interventi', $script:ObbligatorieInterventi))) {
        $mancano = @($x[1] | Where-Object { @($campi[$x[0]].Nome) -cnotcontains $_ })
        if ($mancano.Count) { throw "colonne assenti dalla lista $($x[0]): $($mancano -join ', ')" }
    }
    $noti = @{ segnalazioni = @($script:ColonneSegnalazioni.Keys) + $script:ColonneProposte + 'TaskRif'; interventi = @($script:ColonneInterventi.Keys) }
    $righe = @{}; $altre = [System.Collections.Generic.List[string]]::new()
    foreach ($quale in 'segnalazioni', 'interventi') {
        # Una colonna del gruppo che qui non si conosce si legge lo stesso: se e' piena, si dice.
        $sconosciute = @($campi[$quale] | Where-Object { $_.DelGruppo -and $noti[$quale] -cnotcontains $_.Nome } | ForEach-Object Nome)
        $daLeggere = @($noti[$quale] | Where-Object { @($campi[$quale].Nome) -ccontains $_ }) + $sconosciute
        $righe[$quale] = @(& $Accesso.Leggi $Accesso $quale $daLeggere | Sort-Object { [int]$_['ID'] })
        foreach ($c in $sconosciute) {
            $piene = @($righe[$quale] | Where-Object { '' -ne "$($_[$c])" }).Count
            if ($piene) { $altre.Add("$quale.$c ($piene righe)") }
        }
    }
    $segnalazioni = @(foreach ($r in $righe.segnalazioni) {
        $p = ConvertTo-RigaPiana $r $script:ColonneSegnalazioni
        foreach ($c in $script:ColonneProposte) { $p[$c] = "$(Get-Valore $r $c)" }
        $p['TaskRif'] = @(Get-Valore $r 'TaskRif' | Where-Object { '' -ne "$_" } | ForEach-Object { [int]$_ })
        $p
    })
    $interventi = @(foreach ($r in $righe.interventi) { ConvertTo-RigaPiana $r $script:ColonneInterventi })
    $idTask = @($segnalazioni | ForEach-Object { $_['TaskRif'] } | Sort-Object -Unique)
    $task = @()
    if ($idTask.Count) {
        $task = @(& $Accesso.Leggi $Accesso 'task' @('ID', 'IdTask') | Where-Object { $idTask -contains [int]$_['ID'] } |
            ForEach-Object { [ordered]@{ ID = [int]$_['ID']; IdTask = "$($_['IdTask'])" } })
    }
    $allegati = [System.Collections.Generic.List[object]]::new()
    foreach ($s in $segnalazioni) {
        foreach ($f in @(& $Accesso.Allegati $Accesso $s['ID'])) {
            $file = 'Allegato{0:0000}{1}' -f ($allegati.Count + 1), [System.IO.Path]::GetExtension($f.Nome)
            $percorso = Join-Path $Cartella 'Allegati' $file
            & $Accesso.Scarica $Accesso $f $percorso
            if (-not (Test-Path -LiteralPath $percorso)) { throw "allegato non scaricato: segnalazione $($s['ID']), $($f.Nome)" }
            $allegati.Add([ordered]@{ ID = $s['ID']; Nome = $f.Nome; File = $file; Byte = (Get-Item -LiteralPath $percorso).Length; Impronta = Get-Impronta $percorso })
        }
    }
    # A scritture ferme la storia non cresce mentre si legge: se cresce, l'interruttore non era su "fermo".
    $dopo = @(& $Accesso.Leggi $Accesso 'interventi' @('ID')).Count
    if ($dopo -ne $interventi.Count) { throw "la storia e' cambiata durante l'esportazione ($($interventi.Count) righe, poi $dopo): le scritture non sono ferme" }

    Write-JsonPassaggio $Cartella 'Segnalazioni.json' $segnalazioni
    Write-JsonPassaggio $Cartella 'SegnalazioniInterventi.json' $interventi
    Write-JsonPassaggio $Cartella 'Task.json' $task
    Write-JsonPassaggio $Cartella 'Allegati.json' $allegati.ToArray()
    $esito = [ordered]@{
        Segnalazioni = $segnalazioni.Count; Interventi = $interventi.Count; Allegati = $allegati.Count
        Legami = [int](@($segnalazioni | ForEach-Object { $_['TaskRif'].Count }) | Measure-Object -Sum).Sum
        UltimaRigaStoria = $(if ($interventi.Count) { "$($interventi[-1]['ID']) arrivata $($interventi[-1]['Created']) UTC" } else { '' })
        ColonneNonPreviste = ($altre -join '; '); EsportataIl = $inizio
    }
    Write-JsonPassaggio $Cartella 'Esportazione.json' @($esito)
    return [pscustomobject]$esito
}

# --- 2. Dalla cartella al database ----------------------------------------------------------------

function New-ConnessionePassaggio {
    param([string] $Server, [string] $Database, [string] $Token)
    $base = "Server=$Server;Database=$Database;Connect Timeout=60;Pooling=false"
    if ($Server -like '(localdb)\*') { $c = [System.Data.SqlClient.SqlConnection]::new("$base;Integrated Security=true") }
    else {
        if (-not $Token) { throw 'manca il token per il database' }
        $c = [System.Data.SqlClient.SqlConnection]::new("$base;Encrypt=True;TrustServerCertificate=False")
        $c.AccessToken = $Token
    }
    $c.Open()
    return $c
}

function New-ComandoPassaggio {
    param($Conn, $Tran, [string] $Sql, [hashtable] $Valori = @{})
    $cmd = $Conn.CreateCommand(); $cmd.CommandText = $Sql; $cmd.CommandTimeout = 120
    if ($Tran) { $cmd.Transaction = $Tran }
    foreach ($n in $Valori.Keys) {
        $v = $Valori[$n]
        $tipo = if ($v -is [byte[]]) { 'VarBinary' } elseif ($v -is [datetime]) { 'DateTime2' } elseif ($v -is [int]) { 'Int' } else { 'NVarChar' }
        $p = $cmd.Parameters.Add("@$n", [System.Data.SqlDbType]$tipo)
        if ($tipo -in 'VarBinary', 'NVarChar') { $p.Size = -1 }
        # Con un if-espressione un byte[] uscirebbe come elenco di numeri.
        if ($null -eq $v) { $p.Value = [DBNull]::Value } else { $p.Value = $v }
    }
    return $cmd
}

function Read-RighePassaggio {
    param($Conn, $Tran, [string] $Sql, [hashtable] $Valori = @{})
    $cmd = New-ComandoPassaggio $Conn $Tran $Sql $Valori
    $lettore = $cmd.ExecuteReader()
    try {
        while ($lettore.Read()) {
            $r = @{}
            for ($i = 0; $i -lt $lettore.FieldCount; $i++) { $r[$lettore.GetName($i)] = $null; if (-not $lettore.IsDBNull($i)) { $r[$lettore.GetName($i)] = $lettore.GetValue($i) } }
            $r
        }
    } finally { $lettore.Dispose(); $cmd.Dispose() }
}

function Invoke-ComandoPassaggio {
    param($Conn, $Tran, [string] $Sql, [hashtable] $Valori = @{})
    $cmd = New-ComandoPassaggio $Conn $Tran $Sql $Valori
    try { return $cmd.ExecuteNonQuery() } finally { $cmd.Dispose() }
}

function ConvertTo-ValoreSql {
    param([string] $Tipo, $Valore, [string] $Nome)
    if ('' -eq "$Valore") { return $null }
    switch ($Tipo) {
        'N' { return [int]$Valore }
        'C' { return (ConvertFrom-CifreItaliane $Valore).Istante }
        'G' { return [datetime]::ParseExact($Valore, 'yyyy-MM-dd', $script:Fisso) }
        'U' { return ConvertFrom-TestoUtc $Valore }
        default { return [string]$Valore }
    }
}

function Test-Esportazione {
    <# Tutto cio' che si puo' sapere prima di aprire il database: gli arresti e gli avvisi, coi numeri. #>
    param([string] $Cartella)
    $s = Read-JsonPassaggio $Cartella 'Segnalazioni.json'
    $i = Read-JsonPassaggio $Cartella 'SegnalazioniInterventi.json'
    $t = Read-JsonPassaggio $Cartella 'Task.json'
    $f = Read-JsonPassaggio $Cartella 'Allegati.json'
    $e = (Read-JsonPassaggio $Cartella 'Esportazione.json')[0]
    $arresti = [System.Collections.Generic.List[string]]::new()
    $avvisi = [System.Collections.Generic.List[string]]::new()
    if ($s.Count -eq 0) { $arresti.Add("nessuna segnalazione nell'esportazione") }
    foreach ($x in @(@('Segnalazioni', $s.Count), @('Interventi', $i.Count), @('Allegati', $f.Count))) {
        if ([int]$e[$x[0]] -ne $x[1]) { $arresti.Add("$($x[0]): $($x[1]) righe nel file, $($e[$x[0]]) contate all'esportazione") }
    }
    if ($e['ColonneNonPreviste']) { $avvisi.Add("colonne della lista che la copia non conosce, piene: $($e['ColonneNonPreviste'])") }

    # I codici: vuoti, doppi, troppo grandi. Il confronto e' quello del database: maiuscole uguali a minuscole.
    foreach ($x in @(@('segnalazione', 'IdSegnalazione', $s), @('intervento', 'IdClient', $i))) {
        $visti = @{}
        foreach ($r in $x[2]) {
            $codice = "$($r[$x[1]])".Trim()
            if ($codice -eq '') { $arresti.Add("$($x[0]) $($r['ID']): $($x[1]) vuoto"); continue }
            if ($visti.ContainsKey($codice)) { $arresti.Add("$($x[0]) $($r['ID']): $($x[1]) gia' usato dalla riga $($visti[$codice])") }
            else { $visti[$codice] = $r['ID'] }
            if ([int]$r['ID'] -ge $script:PrimaRigaNuova) { $arresti.Add("$($x[0]) $($r['ID']): numero oltre $($script:PrimaRigaNuova - 1), si scontrerebbe con le righe nuove") }
        }
    }
    # Le date.
    $doppie = 0; $date = 0; $illeggibili = 0
    foreach ($x in @(@('segnalazione', @('ApertaIl', 'UltimoIntervento', 'ChiusaIl'), 'ApertaIl', $s), @('intervento', @('DataIntervento'), 'DataIntervento', $i))) {
        foreach ($r in $x[3]) {
            foreach ($c in $x[1]) {
                if ($r[$c] -eq '') { if ($c -eq $x[2]) { $arresti.Add("$($x[0]) $($r['ID']): $c vuota") }; continue }
                $d = ConvertFrom-CifreItaliane $r[$c]; $date++
                if ($d.Errore) { $illeggibili++; $arresti.Add("$($x[0]) $($r['ID']): $c $($d.Errore) ($($r[$c]))") }
                elseif ($d.Doppia -and $x[0] -eq 'intervento') { $doppie++ }
            }
        }
    }
    if ($doppie) { $avvisi.Add("$doppie righe di storia nell'ora doppia di fine ottobre: valgono come ora solare") }
    foreach ($r in $s) { if ($r['Stato'] -cnotin 'Aperta', 'Chiusa') { $arresti.Add("segnalazione $($r['ID']): stato '$($r['Stato'])' fuori elenco") } }
    foreach ($r in $i) { if ($r['Azione'] -cnotin $script:Azioni) { $arresti.Add("intervento $($r['ID']): azione '$($r['Azione'])' fuori elenco") } }

    # I legami fra i pezzi.
    $perCodice = @{}; foreach ($r in $s) { $perCodice["$($r['IdSegnalazione'])"] = $r }
    # Il numero della segnalazione nella riga di storia deve dire la stessa cosa del codice.
    $senzaNumero = 0
    foreach ($r in $i) {
        $sua = $perCodice["$($r['IdSegnalazione'])"]
        if ($null -eq $sua) { continue }
        if ("$($r['RigaSegnalazione'])" -eq '') { $senzaNumero++ }
        elseif ([int]$r['RigaSegnalazione'] -ne [int]$sua['ID']) { $arresti.Add("intervento $($r['ID']): RigaSegnalazione $($r['RigaSegnalazione']), ma il suo codice e' della segnalazione $($sua['ID'])") }
    }
    if ($senzaNumero) { $avvisi.Add("$senzaNumero righe di storia con RigaSegnalazione vuota: nel database la si ricava dal codice") }
    $orfani = @($i | Where-Object { -not $perCodice.ContainsKey("$($_['IdSegnalazione'])") }).Count
    if ($orfani) { $avvisi.Add("$orfani righe di storia senza la loro segnalazione: si copiano lo stesso, senza RigaSegnalazione, e i loro codici restano usati") }
    $numeri = @($s | ForEach-Object { [int]$_['ID'] }); $nomi = @{}
    foreach ($a in $f) {
        $chiave = "$($a['ID'])|$($a['Nome'])"
        if ($nomi.ContainsKey($chiave)) { $arresti.Add("allegato doppio: $chiave") }; $nomi[$chiave] = 1
        if ($numeri -notcontains [int]$a['ID']) { $arresti.Add("allegato $($a['Nome']): segnalazione $($a['ID']) assente") }
        $percorso = Join-Path $Cartella 'Allegati' $a['File']
        if (-not (Test-Path -LiteralPath $percorso)) { $arresti.Add("allegato mancante: segnalazione $($a['ID']), $($a['Nome'])"); continue }
        if ((Get-Impronta $percorso) -cne $a['Impronta']) { $arresti.Add("allegato cambiato dopo l'esportazione: segnalazione $($a['ID']), $($a['Nome'])") }
        if ((Get-Item -LiteralPath $percorso).Length -eq 0) { $arresti.Add("allegato vuoto: segnalazione $($a['ID']), $($a['Nome'])") }
    }
    # Le foto e il loro passo: dalla riga "foto" con lo stesso codice, o dalle prime 8 cifre del passo.
    $senzaPasso = 0
    foreach ($a in $f) {
        $a['IdPasso'] = ''
        $seg = @($s | Where-Object { [int]$_['ID'] -eq [int]$a['ID'] })
        if (-not $seg.Count) { continue }
        $nome = [System.IO.Path]::GetFileNameWithoutExtension($a['Nome'])
        $sue = @($i | Where-Object { $_['IdSegnalazione'] -eq $seg[0]['IdSegnalazione'] })
        $rigaFoto = @($sue | Where-Object { $_['Azione'] -ceq 'foto' -and $_['IdClient'] -eq $nome })
        if ($rigaFoto.Count) { $a['IdPasso'] = "$($rigaFoto[0]['Testo'])".Trim() }
        elseif ($nome -match '^([A-Za-z0-9]{8})-\d+$') {
            $inizio = $Matches[1]
            $passi = @($sue | Where-Object { $_['Azione'] -cne 'foto' -and "$($_['IdClient'])".StartsWith($inizio, 'OrdinalIgnoreCase') })
            if ($passi.Count -eq 1) { $a['IdPasso'] = $passi[0]['IdClient'] }
        }
        if ($a['IdPasso'] -eq '') { $senzaPasso++ }
    }
    if ($senzaPasso) { $avvisi.Add("$senzaPasso allegati senza il loro passo (messi a mano, o invii rimasti a meta'): si copiano lo stesso") }

    # I legami coi task, e i codici che l'app ricaverebbe domani dalle date del database.
    $perTask = @{}; foreach ($r in $t) { $perTask[[int]$r['ID']] = "$($r['IdTask'])" }
    $legami = 0; $conLegami = 0; $codiciDiversi = 0
    foreach ($r in $s) {
        $suoi = @($r['TaskRif']); if ($suoi.Count) { $conLegami++ }
        foreach ($id in $suoi) {
            $legami++
            if (-not $perTask.ContainsKey([int]$id)) { $arresti.Add("segnalazione $($r['ID']): il task $id non c'e' nell'esportazione"); continue }
            $atteso = Get-CodiceTask $r['IdSegnalazione'] $r['ApertaIl']
            if (-not $perTask[[int]$id].StartsWith("$atteso-", 'Ordinal')) { $codiciDiversi++ }
        }
    }
    if ($codiciDiversi) { $avvisi.Add("$codiciDiversi task legati con un codice che non viene dalla segnalazione (scritti a mano?)") }
    return [pscustomobject]@{
        Segnalazioni = $s; Interventi = $i; Task = $t; Allegati = $f; Arresti = $arresti.ToArray(); Avvisi = $avvisi.ToArray()
        Date = $date; Illeggibili = $illeggibili; EsportataIl = "$($e['EsportataIl'])"; Doppie = $doppie; Legami = $legami; ConLegami = $conLegami; UltimaRiga = "$($e['UltimaRigaStoria'])"
    }
}

function Get-CodiceTask {
    <# Lo stesso di idTaskDi (funzioni/src/todo.js), senza il numero in fondo. #>
    param([string] $IdSegnalazione, [string] $ApertaIl)
    $otto = $IdSegnalazione -replace '[^A-Za-z0-9]', ''
    return 'Segnalazione{0}{1}' -f $otto.Substring(0, [Math]::Min(8, $otto.Length)), $ApertaIl.Substring(0, [Math]::Min(12, $ApertaIl.Length))
}

function Get-Differenze {
    # -SenzaACapo: SharePoint puo' cambiare il segno di a capo, e non e' una differenza.
    param($Attesa, $Trovata, [string[]] $Nomi, [switch] $SenzaACapo)
    if ($SenzaACapo) { return @($Nomi | Where-Object { ("$($Attesa[$_])" -replace '\r\n?', "`n") -cne ("$($Trovata[$_])" -replace '\r\n?', "`n") }) }
    return @($Nomi | Where-Object { "$($Attesa[$_])" -cne "$($Trovata[$_])" })
}

function Read-DatabasePassaggio {
    param($Conn, $Tran)
    $s = @{}; $i = @{}; $f = @{}; $nuove = 0
    foreach ($r in @(Read-RighePassaggio $Conn $Tran 'SELECT * FROM segnalazioni.Segnalazioni')) {
        $s[[int]$r['ID']] = ConvertTo-RigaPiana $r $script:ColonneSegnalazioni -DalDatabase
        if (-not $r['DaLista']) { $nuove++ }
    }
    foreach ($r in @(Read-RighePassaggio $Conn $Tran 'SELECT * FROM segnalazioni.Interventi')) {
        $i[[int]$r['ID']] = ConvertTo-RigaPiana $r $script:ColonneInterventi -DalDatabase
        if (-not $r['DaLista']) { $nuove++ }
    }
    # L'impronta si ricalcola dal contenuto: la colonna potrebbe dire altro.
    foreach ($r in @(Read-RighePassaggio $Conn $Tran "SELECT RigaSegnalazione, NomeFile, IdPasso, Impronta, DaLista, CONVERT(char(64), HASHBYTES('SHA2_256', Contenuto), 2) AS Vera FROM segnalazioni.Foto")) {
        $f["$($r['RigaSegnalazione'])|$($r['NomeFile'])"] = @{ IdPasso = "$($r['IdPasso'])"; Impronta = "$($r['Impronta'])"; Vera = "$($r['Vera'])" }
        if (-not $r['DaLista']) { $nuove++ }
    }
    $commesse = @(Read-RighePassaggio $Conn $Tran 'SELECT Codice FROM gruppo.Commesse WHERE AltroNomeDi IS NULL' | ForEach-Object { $_['Codice'] })
    $codifica = [int]@(Read-RighePassaggio $Conn $Tran 'SELECT COUNT(*) AS N FROM segnalazioni.Codifica')[0]['N']
    return [pscustomobject]@{ Segnalazioni = $s; Interventi = $i; Foto = $f; Nuove = $nuove; Commesse = $commesse; Codifica = $codifica }
}

function Test-CodificaSegnalazioni {
    <# Fase, attivita' e lavorazione gia' scritte nella lista devono esistere nella codifica del gruppo, e
       stare insieme. Una riga d'arresto per segnalazione. Senza lo schema ci si ferma solo se c'e' da controllare. #>
    param($Conn, $Tran, [object[]] $Segnalazioni)
    $scritte = @($Segnalazioni | Where-Object { "$($_['Fase'])$($_['Attivita'])$($_['Lavorazione'])" -ne '' })
    $dice = { param($r) "segnalazione $($r['ID']) (fase '$($r['Fase'])', attivita' '$($r['Attivita'])', lavorazione '$($r['Lavorazione'])')" }
    $c = @(Read-RighePassaggio $Conn $Tran "SELECT COUNT(*) AS N FROM (VALUES ('Fasi'), ('Attivita'), ('Lavorazioni'), ('LavorazioniFasi')) t (Nome) WHERE OBJECT_ID('codifica.' + t.Nome) IS NOT NULL")[0]['N']
    if ($c -ne 4) {
        return [pscustomobject]@{
            Avvisi = @("nel database manca lo schema codifica: fase, attivita' e lavorazione non si possono controllare ($($scritte.Count) segnalazioni da controllare)")
            Arresti = @(foreach ($r in $scritte) { "$(& $dice $r): non si puo' controllare, manca lo schema codifica" })
        }
    }
    $fasi = @{}; $attivita = @{}; $diFase = @{}; $lavorazioni = @{}; $lavorazioniFasi = @{}
    if ($scritte.Count) {
        foreach ($x in @(Read-RighePassaggio $Conn $Tran 'SELECT Nome FROM codifica.Fasi')) { $fasi[$x['Nome']] = 1 }
        foreach ($x in @(Read-RighePassaggio $Conn $Tran 'SELECT Fase, Nome FROM codifica.Attivita')) { $attivita[$x['Nome']] = 1; $diFase["$($x['Fase'])|$($x['Nome'])"] = 1 }
        foreach ($x in @(Read-RighePassaggio $Conn $Tran 'SELECT Codice, Attivita FROM codifica.Lavorazioni')) { $lavorazioni[$x['Codice']] = $x['Attivita'] }
        foreach ($x in @(Read-RighePassaggio $Conn $Tran 'SELECT Codice, Fase FROM codifica.LavorazioniFasi')) { $lavorazioniFasi["$($x['Codice'])|$($x['Fase'])"] = 1 }
    }
    $arresti = @(foreach ($r in $scritte) {
        $f = "$($r['Fase'])"; $a = "$($r['Attivita'])"; $l = "$($r['Lavorazione'])"
        $male = @(
            if ($f -ne '' -and -not $fasi.ContainsKey($f)) { 'la fase non esiste' }
            if ($a -ne '' -and -not $attivita.ContainsKey($a)) { "l'attivita' non esiste" }
            elseif ($a -ne '' -and $f -ne '' -and $fasi.ContainsKey($f) -and -not $diFase.ContainsKey("$f|$a")) { "l'attivita' non e' di quella fase" }
            if ($l -ne '' -and -not $lavorazioni.ContainsKey($l)) { 'la lavorazione non esiste' }
            elseif ($l -ne '') {
                if ($a -ne '' -and $lavorazioni[$l] -ne $a) { "la lavorazione e' di un'altra attivita'" }
                if ($f -ne '' -and $fasi.ContainsKey($f) -and -not $lavorazioniFasi.ContainsKey("$l|$f")) { "la lavorazione non e' di quella fase" }
            })
        if ($male.Count) { "$(& $dice $r): $($male -join ', ')" }
    })
    return [pscustomobject]@{ Avvisi = @(); Arresti = $arresti }
}

$script:SegnoAttuale = "ISNULL((SELECT TOP (1) Fatto FROM segnalazioni.CopiaIniziale ORDER BY ID DESC), N'non confermata')"

function Copy-CartellaNelDatabase {
    <# La copia iniziale. Una transazione sola: o tutto e uguale alla lista, o niente. Senza -Scrivi legge e basta. #>
    param([string] $Cartella, $Conn, [switch] $Scrivi)
    $e = Test-Esportazione $Cartella
    $n = [ordered]@{
        Segnalazioni = $e.Segnalazioni.Count; Interventi = $e.Interventi.Count
        CodiciDistinti = @($e.Interventi | ForEach-Object { "$($_['IdClient'])".ToUpperInvariant() } | Sort-Object -Unique).Count
        Foto = $e.Allegati.Count; Date = $e.Date; DateIlleggibili = $e.Illeggibili; OraDoppia = $e.Doppie; Legami = $e.Legami; SegnalazioniConLegami = $e.ConLegami; UltimaRigaStoria = $e.UltimaRiga
    }
    $esito = [ordered]@{ Riuscita = $false; Scritto = $false; Numeri = $n; Arresti = $e.Arresti; Avvisi = $e.Avvisi }
    if ($e.Arresti.Count) { return [pscustomobject]$esito }

    $tran = if ($Scrivi) { $Conn.BeginTransaction() } else { $null }
    try {
        # Nessun altro scrive finche' la copia non e' finita.
        if ($Scrivi) { $null = Invoke-ComandoPassaggio $Conn $tran 'DECLARE @n int = (SELECT COUNT(*) FROM segnalazioni.Segnalazioni WITH (TABLOCKX, HOLDLOCK)) + (SELECT COUNT(*) FROM segnalazioni.Interventi WITH (TABLOCKX, HOLDLOCK)) + (SELECT COUNT(*) FROM segnalazioni.Foto WITH (TABLOCKX, HOLDLOCK))' }
        $db = Read-DatabasePassaggio $Conn $tran
        $arresti = [System.Collections.Generic.List[string]]::new()
        if ($db.Nuove) { $arresti.Add("nel database ci sono $($db.Nuove) righe nate li' (segnalazioni, storia, foto): la copia le potrebbe coprire. Dopo un ritorno alla lista le tabelle si mettono da parte: SegnalazioniMettiDaParte.sql") }
        $codifica = Test-CodificaSegnalazioni $Conn $tran $e.Segnalazioni
        foreach ($a in $codifica.Arresti) { $arresti.Add($a) }
        $esito.Avvisi += $codifica.Avvisi

        # Il confronto riga per riga dice cosa manca e cosa e' cambiato.
        $nomiS = @($script:ColonneSegnalazioni.Keys); $nomiI = @($script:ColonneInterventi.Keys)
        $numeroDi = @{}; foreach ($r in $e.Segnalazioni) { $numeroDi["$($r['IdSegnalazione'])"] = [int]$r['ID'] }
        foreach ($r in $e.Interventi) { $r['RigaSegnalazione'] = "$($numeroDi["$($r['IdSegnalazione'])"])" }
        $sNuove = @($e.Segnalazioni | Where-Object { -not $db.Segnalazioni.ContainsKey([int]$_['ID']) })
        $sCambiate = @($e.Segnalazioni | Where-Object { $db.Segnalazioni.ContainsKey([int]$_['ID']) -and @(Get-Differenze $_ $db.Segnalazioni[[int]$_['ID']] $nomiS).Count })
        $iNuovi = @($e.Interventi | Where-Object { -not $db.Interventi.ContainsKey([int]$_['ID']) })
        $iCambiati = @($e.Interventi | Where-Object { $db.Interventi.ContainsKey([int]$_['ID']) -and @(Get-Differenze $_ $db.Interventi[[int]$_['ID']] $nomiI).Count })
        $fNuove = @($e.Allegati | Where-Object { -not $db.Foto.ContainsKey("$($_['ID'])|$($_['Nome'])") })
        $fCambiate = @($e.Allegati | Where-Object { $db.Foto.ContainsKey("$($_['ID'])|$($_['Nome'])") -and $db.Foto["$($_['ID'])|$($_['Nome'])"].Vera -cne $_['Impronta'] })
        if ($iCambiati.Count) { $arresti.Add("$($iCambiati.Count) righe di storia gia' copiate sono diverse nella lista (prima: $($iCambiati[0]['ID'])): la storia non si riscrive") }
        if ($fCambiate.Count) { $arresti.Add("$($fCambiate.Count) foto gia' copiate hanno un'altra impronta nella lista (prima: segnalazione $($fCambiate[0]['ID']))") }
        foreach ($x in @(@('segnalazioni', $db.Segnalazioni, $e.Segnalazioni), @('righe di storia', $db.Interventi, $e.Interventi))) {
            $ci = @($x[2] | ForEach-Object { [int]$_['ID'] })
            $sparite = @($x[1].Keys | Where-Object { $_ -lt $script:PrimaRigaNuova -and $ci -notcontains $_ })
            if ($sparite.Count) { $arresti.Add("$($sparite.Count) $($x[0]) del database non sono piu' nella lista (prima: $($sparite[0]))") }
        }
        $n['Nuove'] = $sNuove.Count + $iNuovi.Count + $fNuove.Count
        $n['Cambiate'] = $sCambiate.Count
        $n['CommesseDaSistemare'] = @($e.Segnalazioni | Where-Object { $db.Commesse -notcontains $_['Commessa'] }).Count
        if ($n['CommesseDaSistemare']) { $esito.Avvisi += "$($n['CommesseDaSistemare']) segnalazioni con una commessa fuori dall'elenco del gruppo: entrano, segnate da sistemare" }
        if ($arresti.Count -or -not $Scrivi) {
            if ($Scrivi) { $tran.Rollback() }
            $esito.Arresti = $arresti.ToArray(); $esito.Riuscita = $arresti.Count -eq 0
            return [pscustomobject]$esito
        }

        # Si scrive.
        $valoriDi = {
            param($Riga, $Colonne)
            $v = @{}
            foreach ($c in $Colonne.Keys) { $v[$c] = ConvertTo-ValoreSql $Colonne[$c] $Riga[$c] $c }
            $v
        }
        $colonneS = @($script:ColonneSegnalazioni.Keys)
        if ($sNuove.Count) {
            $null = Invoke-ComandoPassaggio $Conn $tran 'SET IDENTITY_INSERT segnalazioni.Segnalazioni ON'
            foreach ($r in $sNuove) {
                $v = & $valoriDi $r $script:ColonneSegnalazioni
                if ($null -eq $v['Commessa']) { $v['Commessa'] = '' }
                $v['DaSistemare'] = [int]($db.Commesse -notcontains $r['Commessa'])
                $null = Invoke-ComandoPassaggio $Conn $tran "INSERT INTO segnalazioni.Segnalazioni ($($colonneS -join ', '), CommessaDaSistemare, DaLista) VALUES (@$($colonneS -join ', @'), @DaSistemare, 1)" $v
            }
            $null = Invoke-ComandoPassaggio $Conn $tran 'SET IDENTITY_INSERT segnalazioni.Segnalazioni OFF'
        }
        foreach ($r in $sCambiate) {
            $v = & $valoriDi $r $script:ColonneSegnalazioni
            if ($null -eq $v['Commessa']) { $v['Commessa'] = '' }
            $v['DaSistemare'] = [int]($db.Commesse -notcontains $r['Commessa'])
            $assegna = @($colonneS | Where-Object { $_ -ne 'ID' } | ForEach-Object { "$_ = @$_" }) -join ', '
            $null = Invoke-ComandoPassaggio $Conn $tran "UPDATE segnalazioni.Segnalazioni SET $assegna, CommessaDaSistemare = @DaSistemare WHERE ID = @ID" $v
        }
        if ($iNuovi.Count) {
            $colonneI = @($script:ColonneInterventi.Keys)
            $null = Invoke-ComandoPassaggio $Conn $tran 'SET IDENTITY_INSERT segnalazioni.Interventi ON'
            foreach ($r in $iNuovi) {
                $v = & $valoriDi $r $script:ColonneInterventi
                $null = Invoke-ComandoPassaggio $Conn $tran "INSERT INTO segnalazioni.Interventi ($($colonneI -join ', '), DaLista) VALUES (@$($colonneI -join ', @'), 1)" $v
            }
            $null = Invoke-ComandoPassaggio $Conn $tran 'SET IDENTITY_INSERT segnalazioni.Interventi OFF'
        }
        foreach ($a in $fNuove) {
            $v = @{ Riga = [int]$a['ID']; Nome = $a['Nome']; Passo = $(if ($a['IdPasso'] -eq '') { $null } else { $a['IdPasso'] }); Contenuto = [System.IO.File]::ReadAllBytes((Join-Path $Cartella 'Allegati' $a['File'])) }
            $null = Invoke-ComandoPassaggio $Conn $tran "INSERT INTO segnalazioni.Foto (RigaSegnalazione, NomeFile, IdPasso, Contenuto, Impronta, DaLista) VALUES (@Riga, @Nome, @Passo, @Contenuto, CONVERT(char(64), HASHBYTES('SHA2_256', @Contenuto), 2), 1)" $v
        }
        foreach ($r in $e.Segnalazioni) {
            if (-not @($script:ColonneProposte | Where-Object { "$($r[$_])" -ne '' }).Count) { continue }
            $v = @{ Riga = [int]$r['ID'] }
            foreach ($c in $script:ColonneProposte) { $v[$c] = ConvertTo-ValoreSql 'T' $r[$c] $c }
            $null = Invoke-ComandoPassaggio $Conn $tran "INSERT INTO segnalazioni.Codifica (RigaSegnalazione, $($script:ColonneProposte -join ', ')) SELECT @Riga, @$($script:ColonneProposte -join ', @') WHERE NOT EXISTS (SELECT 1 FROM segnalazioni.Codifica WHERE RigaSegnalazione = @Riga)" $v
        }

        # Una copia che riscrive qualcosa toglie il segno: va riscontrata di nuovo con la lista (ConfermaCopia).
        if ($n.Nuove + $n.Cambiate) {
            $null = Invoke-ComandoPassaggio $Conn $tran "INSERT INTO segnalazioni.CopiaIniziale (Fatto, Motivo) SELECT N'ritirata', N'la copia ha riscritto delle righe' WHERE $($script:SegnoAttuale) = N'confermata'"
        }

        # Il riscontro, prima di confermare: si rilegge tutto e si confronta con la lista, campo per campo.
        $db = Read-DatabasePassaggio $Conn $tran
        $rossi = [System.Collections.Generic.List[string]]::new()
        if ($db.Segnalazioni.Count -ne $n.Segnalazioni) { $rossi.Add("segnalazioni nel database $($db.Segnalazioni.Count), nella lista $($n.Segnalazioni)") }
        if ($db.Interventi.Count -ne $n.Interventi) { $rossi.Add("righe di storia nel database $($db.Interventi.Count), nella lista $($n.Interventi)") }
        if ($db.Foto.Count -ne $n.Foto) { $rossi.Add("foto nel database $($db.Foto.Count), allegati nella lista $($n.Foto)") }
        $codici = 0; $dateUguali = 0
        $stesseDate = { param($Lista, $Database, [string[]] $Colonne) @($Colonne | Where-Object { "$($Lista[$_])" -ne '' -and "$($Lista[$_])" -ceq "$($Database[$_])" }).Count }
        foreach ($r in $e.Segnalazioni) {
            $dateUguali += & $stesseDate $r $db.Segnalazioni[[int]$r['ID']] @('ApertaIl', 'UltimoIntervento', 'ChiusaIl')
            $d = @(Get-Differenze $r $db.Segnalazioni[[int]$r['ID']] $nomiS)
            if ($d.Count) { $rossi.Add("segnalazione $($r['ID']): diversi $($d -join ', ')") }
            if ((Get-CodiceTask $r['IdSegnalazione'] $r['ApertaIl']) -ceq (Get-CodiceTask $db.Segnalazioni[[int]$r['ID']]['IdSegnalazione'] $db.Segnalazioni[[int]$r['ID']]['ApertaIl'])) { $codici++ }
        }
        foreach ($r in $e.Interventi) {
            $dateUguali += & $stesseDate $r $db.Interventi[[int]$r['ID']] @('DataIntervento')
            $d = @(Get-Differenze $r $db.Interventi[[int]$r['ID']] $nomiI)
            if ($d.Count) { $rossi.Add("riga di storia $($r['ID']): diversi $($d -join ', ')") }
        }
        $stesse = 0
        foreach ($a in $e.Allegati) {
            $x = $db.Foto["$($a['ID'])|$($a['Nome'])"]
            if ($x -and $x.Vera -ceq $a['Impronta'] -and $x.Impronta -ceq $a['Impronta']) { $stesse++ }
            else { $rossi.Add("foto con un'altra impronta: segnalazione $($a['ID']), $($a['Nome'])") }
        }
        if ($codici -ne $n.Segnalazioni) { $rossi.Add("codici dei task uguali $codici su $($n.Segnalazioni)") }
        if ($dateUguali -ne $e.Date) { $rossi.Add("date uguali $dateUguali su $($e.Date)") }
        $n['DateUguali'] = $dateUguali; $n['FotoStessaImpronta'] = $stesse; $n['CodiciTaskUguali'] = $codici; $n['RigheCodifica'] = $db.Codifica
        if ($rossi.Count) { $tran.Rollback(); $esito.Arresti = $rossi.ToArray(); return [pscustomobject]$esito }
        $tran.Commit()
        $esito.Riuscita = $true; $esito.Scritto = $true
        return [pscustomobject]$esito
    }
    catch {
        if ($tran -and $tran.Connection) { $tran.Rollback() }
        throw
    }
}

function Confirm-CopiaSegnalazioni {
    <# Mette il segno di copia confermata, senza il quale il database non risponde all'app. Vuole una
       lista riesportata DOPO la copia, a scritture ferme, e uguale al database riga per riga: se nel
       frattempo un invio e' arrivato nella lista, o la copia e' vecchia, qui si vede. #>
    param([string] $Cartella, $Conn, [switch] $Scrivi)
    $r = Copy-CartellaNelDatabase -Cartella $Cartella -Conn $Conn
    $arresti = [System.Collections.Generic.List[string]]::new(); foreach ($a in $r.Arresti) { $arresti.Add($a) }
    if ($r.Riuscita -and $r.Numeri['Nuove'] + $r.Numeri['Cambiate']) {
        $arresti.Add("la lista riesportata non e' uguale al database: $($r.Numeri['Nuove']) righe in piu', $($r.Numeri['Cambiate']) cambiate. Si rifanno la copia e poi un'altra esportazione")
    }
    $quando = "$((Read-JsonPassaggio $Cartella 'Esportazione.json')[0]['EsportataIl'])"
    $minuti = if ($quando) { [int]([datetime]::UtcNow - (ConvertFrom-TestoUtc $quando)).TotalMinutes } else { $null }
    if ($null -eq $minuti -or $minuti -gt $script:MinutiEsportazione -or $minuti -lt -5) {
        $arresti.Add("l'esportazione ha $(if ($null -eq $minuti) { 'un''ora sconosciuta' } else { "$minuti minuti" }): per confermare ne serve una degli ultimi $($script:MinutiEsportazione) minuti")
    }
    if (-not $arresti.Count -and $Scrivi) {
        $null = Invoke-ComandoPassaggio $Conn $null "INSERT INTO segnalazioni.CopiaIniziale (Fatto, Segnalazioni, Interventi, Foto, UltimaRigaStoria) VALUES (N'confermata', @S, @I, @F, @U)" @{
            S = [int]$r.Numeri.Segnalazioni; I = [int]$r.Numeri.Interventi; F = [int]$r.Numeri.Foto; U = "$($r.Numeri.UltimaRigaStoria)" }
    }
    return [pscustomobject]@{ Riuscita = $arresti.Count -eq 0; Scritto = [bool]($Scrivi -and -not $arresti.Count); Numeri = $r.Numeri; Arresti = $arresti.ToArray(); Avvisi = $r.Avvisi }
}

function Undo-ConfermaSegnalazioni {
    <# Tornati alla lista, il database e' vecchio: si toglie il segno, e all'app non risponde piu'. #>
    param($Conn, [switch] $Scrivi)
    $prima = @(Read-RighePassaggio $Conn $null "SELECT $($script:SegnoAttuale) AS S")[0]['S']
    $scritto = $false
    if ($Scrivi -and $prima -eq 'confermata') {
        $null = Invoke-ComandoPassaggio $Conn $null "INSERT INTO segnalazioni.CopiaIniziale (Fatto, Motivo) VALUES (N'ritirata', N'ritorno alla lista')"
        $scritto = $true
    }
    return [pscustomobject]@{ Riuscita = $true; Scritto = $scritto; Numeri = [ordered]@{ SegnoPrima = $prima; SegnoAdesso = $(if ($scritto) { 'ritirata' } else { $prima }) }; Arresti = @() }
}

# --- 3. Dal database alla cartella (ritorno indietro) ---------------------------------------------

function Export-DatabaseSegnalazioni {
    <# Solo le segnalazioni che dopo la copia hanno ricevuto qualcosa, con cio' che hanno ricevuto. Sola lettura. #>
    param($Conn, [string] $Cartella)
    New-CartellaPassaggio $Cartella
    # Toccate: una riga di storia o una foto nate nel database.
    $toccate = 'SELECT i.RigaSegnalazione FROM segnalazioni.Interventi i WHERE i.DaLista = 0 UNION SELECT f.RigaSegnalazione FROM segnalazioni.Foto f WHERE f.DaLista = 0'
    $segnalazioni = @(foreach ($r in @(Read-RighePassaggio $Conn $null "SELECT * FROM segnalazioni.Segnalazioni WHERE ID IN ($toccate) ORDER BY ID")) {
        $p = ConvertTo-RigaPiana $r $script:ColonneSegnalazioni -DalDatabase
        $p['DaLista'] = [int][bool]$r['DaLista']
        $p
    })
    $interventi = @(foreach ($r in @(Read-RighePassaggio $Conn $null 'SELECT * FROM segnalazioni.Interventi WHERE DaLista = 0 ORDER BY ID')) { ConvertTo-RigaPiana $r $script:ColonneInterventi -DalDatabase })
    $allegati = [System.Collections.Generic.List[object]]::new()
    foreach ($r in @(Read-RighePassaggio $Conn $null 'SELECT ID, RigaSegnalazione, NomeFile, Impronta FROM segnalazioni.Foto WHERE DaLista = 0 ORDER BY ID')) {
        $file = 'Allegato{0:0000}{1}' -f ($allegati.Count + 1), [System.IO.Path]::GetExtension($r['NomeFile'])
        $percorso = Join-Path $Cartella 'Allegati' $file
        [System.IO.File]::WriteAllBytes($percorso, [byte[]]@(Read-RighePassaggio $Conn $null 'SELECT Contenuto FROM segnalazioni.Foto WHERE ID = @ID' @{ ID = [int]$r['ID'] })[0]['Contenuto'])
        if ((Get-Impronta $percorso) -cne $r['Impronta']) { throw "foto con un'altra impronta: segnalazione $($r['RigaSegnalazione']), $($r['NomeFile'])" }
        $allegati.Add([ordered]@{ ID = [int]$r['RigaSegnalazione']; Nome = $r['NomeFile']; File = $file; Impronta = $r['Impronta'] })
    }
    Write-JsonPassaggio $Cartella 'Segnalazioni.json' $segnalazioni
    Write-JsonPassaggio $Cartella 'SegnalazioniInterventi.json' $interventi
    Write-JsonPassaggio $Cartella 'Allegati.json' $allegati.ToArray()
    $esito = [ordered]@{
        Segnalazioni = $segnalazioni.Count; SegnalazioniNuove = @($segnalazioni | Where-Object { -not $_['DaLista'] }).Count
        Interventi = $interventi.Count; Allegati = $allegati.Count
    }
    Write-JsonPassaggio $Cartella 'Esportazione.json' @($esito)
    return [pscustomobject]$esito
}

# --- 4. Dalla cartella alla lista (ritorno indietro) ----------------------------------------------

function ConvertTo-ValoreLista {
    # Il giorno a mezzogiorno UTC: con qualunque fuso del sito fra -11 e +11 resta lo stesso giorno.
    param([string] $Tipo, $Valore)
    if ($Tipo -eq 'G') { if ('' -eq "$Valore") { return $null } return [datetime]::SpecifyKind([datetime]::ParseExact($Valore, 'yyyy-MM-dd', $script:Fisso).AddHours(12), 'Utc') }
    if ($Tipo -eq 'N' -and '' -eq "$Valore") { return $null }
    return $Valore
}

function Get-ImprontaAllegato {
    # L'impronta di un allegato com'e' adesso nella lista: si rilegge in una cartella accanto all'esportazione.
    param([hashtable] $Accesso, $Allegato, [string] $Cartella)
    $riletti = Join-Path $Cartella 'Riletti'
    $null = New-Item -ItemType Directory -Path $riletti -Force
    $percorso = Join-Path $riletti "$([guid]::NewGuid().ToString('N')).bin"
    & $Accesso.Scarica $Accesso $Allegato $percorso
    if (-not (Test-Path -LiteralPath $percorso)) { return '' }
    return Get-Impronta $percorso
}

function Restore-CartellaNellaLista {
    <# Riporta nella lista le righe nate nel database: prima la segnalazione, poi le foto, per ultima la
       storia. La riga di storia e' il segno che il passo c'e' tutto: se il lavoro si interrompe, si
       rilancia e riprende da dove manca. Rilanciato a lavoro finito non scrive niente. RigaSegnalazione
       prende il numero della segnalazione NELLA LISTA: per una nata nel database non e' quello di partenza. #>
    param([hashtable] $Accesso, [string] $Cartella, [switch] $Scrivi)
    $s = Read-JsonPassaggio $Cartella 'Segnalazioni.json'
    $i = Read-JsonPassaggio $Cartella 'SegnalazioniInterventi.json'
    $f = Read-JsonPassaggio $Cartella 'Allegati.json'
    $e = (Read-JsonPassaggio $Cartella 'Esportazione.json')[0]
    $n = [ordered]@{ SegnalazioniAggiunte = 0; SegnalazioniAggiornate = 0; AllegatiAggiunti = 0; RigheStoriaAggiunte = 0 }
    $arresti = [System.Collections.Generic.List[string]]::new()
    foreach ($x in @(@('Segnalazioni', $s.Count), @('Interventi', $i.Count), @('Allegati', $f.Count))) {
        if ([int]$e[$x[0]] -ne $x[1]) { $arresti.Add("$($x[0]): $($x[1]) righe nel file, $($e[$x[0]]) contate all'esportazione") }
    }
    foreach ($a in $f) {
        $p = Join-Path $Cartella 'Allegati' $a['File']
        if (-not (Test-Path -LiteralPath $p) -or (Get-Impronta $p) -cne $a['Impronta']) { $arresti.Add("allegato mancante o cambiato: $($a['Nome'])") }
    }
    $colonne = [ordered]@{}
    $ci = @(& $Accesso.Campi $Accesso 'segnalazioni' | ForEach-Object Nome)
    foreach ($c in $script:ColonneSegnalazioni.Keys) { if ($c -notin 'ID', 'Created', 'Modified' -and $ci -ccontains $c) { $colonne[$c] = $script:ColonneSegnalazioni[$c] } }
    $colonneI = [ordered]@{}
    $ciI = @(& $Accesso.Campi $Accesso 'interventi' | ForEach-Object Nome)
    foreach ($c in $script:ColonneInterventi.Keys) { if ($c -notin 'ID', 'Created' -and $ciI -ccontains $c) { $colonneI[$c] = $script:ColonneInterventi[$c] } }

    $lista = @{}
    foreach ($r in @(& $Accesso.Leggi $Accesso 'segnalazioni' (@('ID') + @($colonne.Keys)))) { $lista["$($r['IdSegnalazione'])"] = $r }
    $storia = @{}
    foreach ($r in @(& $Accesso.Leggi $Accesso 'interventi' @('ID', 'IdClient'))) { $storia["$($r['IdClient'])"] = 1 }
    foreach ($r in $s) {
        $c = $lista["$($r['IdSegnalazione'])"]
        if ($r['DaLista'] -and ($null -eq $c -or [int]$c['ID'] -ne [int]$r['ID'])) { $arresti.Add("segnalazione $($r['ID']): nella lista non c'e' piu', o ha un altro numero") }
    }
    # Un allegato che c'e' gia' col suo nome deve essere proprio quello: rifarlo non si puo', e saltarlo perderebbe la foto.
    foreach ($r in $s) {
        $c = $lista["$($r['IdSegnalazione'])"]
        $sue = @($f | Where-Object { [int]$_['ID'] -eq [int]$r['ID'] })
        if ($null -eq $c -or -not $sue.Count) { continue }
        foreach ($p in @(& $Accesso.Allegati $Accesso ([int]$c['ID']))) {
            foreach ($a in @($sue | Where-Object { $_['Nome'] -eq $p.Nome })) {
                if ((Get-ImprontaAllegato $Accesso $p $Cartella) -cne $a['Impronta']) { $arresti.Add("segnalazione $($c['ID']) della lista: l'allegato $($p.Nome) c'e' gia', con un'altra impronta") }
            }
        }
    }
    $codiciSegnalazioni = @($s | ForEach-Object { "$($_['IdSegnalazione'])" })
    foreach ($r in $i) { if ($codiciSegnalazioni -notcontains "$($r['IdSegnalazione'])") { $arresti.Add("riga di storia $($r['ID']): la sua segnalazione non e' nell'esportazione") } }
    if ($arresti.Count) { return [pscustomobject]@{ Riuscita = $false; Scritto = $false; Numeri = $n; Arresti = $arresti.ToArray() } }
    $numeroNellaLista = @{}

    foreach ($r in $s) {
        $c = $lista["$($r['IdSegnalazione'])"]
        $valori = @{}
        if ($null -eq $c) {
            foreach ($k in $colonne.Keys) { $v = ConvertTo-ValoreLista $colonne[$k] $r[$k]; if ($null -ne $v -and '' -ne "$v") { $valori[$k] = $v } }
            $n.SegnalazioniAggiunte++
            $id = if ($Scrivi) { [int](& $Accesso.Aggiungi $Accesso 'segnalazioni' $valori) } else { 0 }
        }
        else {
            $id = [int]$c['ID']
            $com = ConvertTo-RigaPiana $c $colonne
            foreach ($k in Get-Differenze $r $com @($colonne.Keys) -SenzaACapo) { $valori[$k] = ConvertTo-ValoreLista $colonne[$k] $r[$k] }
            if ($valori.Count) { $n.SegnalazioniAggiornate++; if ($Scrivi) { & $Accesso.Aggiorna $Accesso 'segnalazioni' $id $valori } }
        }
        $numeroNellaLista["$($r['IdSegnalazione'])"] = $id
        $presenti = if ($id) { @(& $Accesso.Allegati $Accesso $id | ForEach-Object Nome) } else { @() }
        foreach ($a in @($f | Where-Object { [int]$_['ID'] -eq [int]$r['ID'] -and $presenti -notcontains $_['Nome'] })) {
            $n.AllegatiAggiunti++
            if ($Scrivi) { & $Accesso.Allega $Accesso $id $a['Nome'] (Join-Path $Cartella 'Allegati' $a['File']) }
        }
    }
    foreach ($r in $i) {
        if ($colonneI.Contains('RigaSegnalazione')) { $r['RigaSegnalazione'] = $numeroNellaLista["$($r['IdSegnalazione'])"] }
        if ($storia.ContainsKey("$($r['IdClient'])")) { continue }
        $valori = @{}
        foreach ($k in $colonneI.Keys) { $v = ConvertTo-ValoreLista $colonneI[$k] $r[$k]; if ($null -ne $v -and '' -ne "$v") { $valori[$k] = $v } }
        $n.RigheStoriaAggiunte++
        if ($Scrivi) { $null = & $Accesso.Aggiungi $Accesso 'interventi' $valori }
    }

    # Il riscontro: si rilegge la lista e si confronta.
    $rossi = [System.Collections.Generic.List[string]]::new()
    if ($Scrivi) {
        $lista = @{}; $storia = @{}
        foreach ($r in @(& $Accesso.Leggi $Accesso 'segnalazioni' (@('ID') + @($colonne.Keys)))) { $lista["$($r['IdSegnalazione'])"] = $r }
        $righeStoria = @{}
        foreach ($r in @(& $Accesso.Leggi $Accesso 'interventi' (@('ID') + @($colonneI.Keys)))) { $storia["$($r['IdClient'])"] = 1 + [int]$storia["$($r['IdClient'])"]; $righeStoria["$($r['IdClient'])"] = $r }
        foreach ($r in $s) {
            $c = $lista["$($r['IdSegnalazione'])"]
            if ($null -eq $c) { $rossi.Add("segnalazione $($r['ID']): non riletta"); continue }
            $d = @(Get-Differenze $r (ConvertTo-RigaPiana $c $colonne) @($colonne.Keys) -SenzaACapo)
            if ($d.Count) { $rossi.Add("segnalazione $($r['ID']): diversi $($d -join ', ')") }
            $suoi = @(& $Accesso.Allegati $Accesso ([int]$c['ID']))
            foreach ($a in @($f | Where-Object { [int]$_['ID'] -eq [int]$r['ID'] })) {
                $p = @($suoi | Where-Object { $_.Nome -eq $a['Nome'] })
                if (-not $p.Count) { $rossi.Add("allegato non riletto: $($a['Nome'])") }
                elseif ((Get-ImprontaAllegato $Accesso $p[0] $Cartella) -cne $a['Impronta']) { $rossi.Add("allegato riletto con un'altra impronta: segnalazione $($c['ID']) della lista, $($a['Nome'])") }
            }
        }
        foreach ($r in $i) {
            $volte = [int]$storia["$($r['IdClient'])"]
            if ($volte -ne 1) { $rossi.Add("riga di storia $($r['ID']): nella lista $volte volte"); continue }
            $d = @(Get-Differenze $r (ConvertTo-RigaPiana $righeStoria["$($r['IdClient'])"] $colonneI) @($colonneI.Keys) -SenzaACapo)
            if ($d.Count) { $rossi.Add("riga di storia $($r['ID']): diversi $($d -join ', ')") }
        }
    }
    return [pscustomobject]@{ Riuscita = $rossi.Count -eq 0; Scritto = [bool]$Scrivi; Numeri = $n; Arresti = $rossi.ToArray() }
}

Export-ModuleMember -Function ConvertFrom-CifreItaliane, ConvertTo-CifreItaliane, New-AccessoListePnP, New-ConnessionePassaggio,
    Read-RighePassaggio, Invoke-ComandoPassaggio, Get-Impronta, Get-CodiceTask,
    Export-ListaSegnalazioni, Copy-CartellaNelDatabase, Confirm-CopiaSegnalazioni, Undo-ConfermaSegnalazioni, Export-DatabaseSegnalazioni, Restore-CartellaNellaLista
