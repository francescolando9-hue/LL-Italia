#Requires -Version 7.0
<#
    Collaudo della copia iniziale delle segnalazioni e del ritorno indietro: SegnalazioniPassaggio.psm1
    e lo SQL veri, su un'istanza LocalDB di questo PC e una lista finta in memoria. Solo dati inventati,
    con la forma e i numeri della previsione (sezioni D e F). Crea il suo database, lo prova e lo toglie.

      pwsh -NoProfile -File funzioni\strumenti\CollaudoSegnalazioniPassaggio.ps1 [-Guasto 3|6|7] [-Sorgente <cartella>]

    -Guasto rompe apposta una copia del modulo: 3 = ora italiana trattata sempre come "meno un'ora";
    6 = l'impronta delle foto copiate non si confronta; 7 = un testo che sembra una data si legge come data.
    -Sorgente prende i quattro file da provare da un'altra cartella (la versione di prima, per vedere rosse le
    prove nuove). Un collaudo che non diventa rosso non prova niente.
#>
param([ValidateSet('', '3', '6', '7')][string] $Guasto = '', [string] $Sorgente = $PSScriptRoot)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$istanza = '(localdb)\SegnalazioniCollaudo'; $nomeDb = 'CollaudoPassaggio'
$lavoro = Join-Path ([System.IO.Path]::GetTempPath()) ('CollaudoPassaggio' + (Get-Date -Format 'yyyyMMddHHmmss'))
$null = New-Item -ItemType Directory -Path $lavoro

$testoModulo = [System.IO.File]::ReadAllText((Join-Path $Sorgente 'SegnalazioniPassaggio.psm1'))
$rotture = @{
    '3' = @('[System.TimeZoneInfo]::ConvertTimeToUtc($locale, $script:Fuso)', '[datetime]::SpecifyKind($locale.AddHours(-1), ''Utc'')')
    '6' = @('$x.Vera -ceq $a[''Impronta''] -and $x.Impronta -ceq $a[''Impronta'']', '$true')
    '7' = @('$righe = ConvertFrom-ElementoJson $documento.RootElement', '$righe = @([System.IO.File]::ReadAllText($percorso) | ConvertFrom-Json -AsHashtable)')
}
if ($Guasto) {
    if (-not $testoModulo.Contains($rotture[$Guasto][0])) { throw "guasto $Guasto non applicabile" }
    $testoModulo = $testoModulo.Replace($rotture[$Guasto][0], $rotture[$Guasto][1])
}
$modulo = Join-Path $lavoro 'SegnalazioniPassaggio.psm1'
[System.IO.File]::WriteAllText($modulo, $testoModulo)
Import-Module $modulo -Force
if (-not (Get-Command Confirm-CopiaSegnalazioni -ErrorAction Ignore)) {
    # La versione di prima non ha il segno di copia confermata: le sue prove devono uscire rosse, non fermare le altre.
    function Confirm-CopiaSegnalazioni { param($Cartella, $Conn, [switch] $Scrivi) [pscustomobject]@{ Riuscita = $false; Scritto = $false; Arresti = @('non esiste'); Avvisi = @() } }
    function Undo-ConfermaSegnalazioni { param($Conn, [switch] $Scrivi) [pscustomobject]@{ Riuscita = $false; Scritto = $false; Arresti = @('non esiste') } }
}
if (-not (Get-Command Confirm-RitornoSegnalazioni -ErrorAction Ignore)) {
    function Confirm-RitornoSegnalazioni { param($Cartella, $Conn, [switch] $Scrivi) [pscustomobject]@{ Riuscita = $false; Scritto = $false; Arresti = @('non esiste'); Avvisi = @() } }
}

$script:verdi = 0; $script:rossi = 0
function Test-Caso([string] $Nome, [bool] $Vero, [string] $Dettaglio = '') {
    if ($Vero) { $script:verdi++ } else { $script:rossi++ }
    Write-Host ('{0} {1}{2}' -f $(if ($Vero) { 'VERDE' } else { 'ROSSO' }), $Nome, $(if ($Dettaglio) { " - $Dettaglio" } else { '' }))
}
function Get-Codice([string] $Seme) {
    $h = [Convert]::ToHexString([System.Security.Cryptography.SHA256]::HashData([System.Text.Encoding]::UTF8.GetBytes($Seme))).ToLowerInvariant()
    '{0}-{1}-{2}-{3}-{4}' -f $h.Substring(0, 8), $h.Substring(8, 4), $h.Substring(12, 4), $h.Substring(16, 4), $h.Substring(20, 12)
}

# --- La lista finta: valori come li da' PnP (date in UTC, testi vuoti a $null) ---------------------
function New-ListaFinta {
    $l = @{ segnalazioni = [System.Collections.Generic.List[hashtable]]::new(); interventi = [System.Collections.Generic.List[hashtable]]::new()
        task = [System.Collections.Generic.List[hashtable]]::new(); allegati = @{}; scritture = 0; guastoDopo = -1; rovina = $false }
    $utc = { param([datetime] $Locale, [int] $Ore) [datetime]::SpecifyKind($Locale.AddHours(-$Ore), 'Utc') }
    # Le aperture, in ora italiana; il fuso (1 o 2) e' scritto a mano: non viene dalla funzione da provare.
    $aperture = @(
        @('2026-10-20 08:15:10', 2), @('2026-10-22 11:40:05', 2), @('2026-10-23 16:02:59', 2), @('2026-10-24 17:20:00', 2), @('2026-10-25 02:30:00', 1),
        @('2026-10-26 07:55:12', 1), @('2026-11-20 14:05:33', 1), @('2026-11-24 09:31:47', 1), @('2026-12-01 10:00:00', 1), @('2026-12-09 23:59:59', 1),
        @('2027-01-07 00:00:01', 1), @('2027-03-26 12:12:12', 1), @('2027-03-29 08:08:08', 2), @('2027-04-15 18:45:30', 2))
    $passi = [System.Collections.Generic.List[hashtable]]::new()
    for ($k = 1; $k -le 14; $k++) {
        $quando = [datetime]::ParseExact($aperture[$k - 1][0], 'yyyy-MM-dd HH:mm:ss', [cultureinfo]::InvariantCulture); $ore = $aperture[$k - 1][1]
        $passi.Add(@{ K = $k; Azione = 'apertura'; Quando = $quando; Ore = $ore; Codice = Get-Codice "apertura $k" })
        # Minuti dopo l'apertura, per non cambiare fuso; la 5 sta tutta nel giorno del cambio, dopo le tre.
        $scarto = if ($k -eq 5) { 60 } else { 5 }
        $altri = @('passaggio') + $(if ($k -le 6) { 'passaggio', 'chiusura' }) + $(if ($k -in 5, 6) { 'riapertura' })
        $j = 0
        foreach ($a in $altri) { $j++; $passi.Add(@{ K = $k; Azione = $a; Quando = $quando.AddMinutes($scarto + $j); Ore = $ore; Codice = Get-Codice "$a $k $j" }) }
    }
    $foto = 0
    while ($foto -lt 49) {
        $k = ($foto % 13) + 1; $foto++
        $apre = @($passi | Where-Object { $_.K -eq $k -and $_.Azione -eq 'apertura' })[0]
        $scarto = if ($k -eq 5) { 90 } else { 20 }
        $passi.Add(@{ K = $k; Azione = 'foto'; Quando = $apre.Quando.AddMinutes($scarto + $foto); Ore = $apre.Ore; Codice = Get-Codice "foto $foto"; Passo = $apre.Codice })
    }
    $n = 0
    foreach ($p in @($passi | Sort-Object { $_.Quando.AddHours(-$_.Ore) })) {
        $n++; $p.ID = $n
        $dentro = $p.Azione -eq 'passaggio' -and $p.K -eq 2 -and @($l.interventi | Where-Object { $_.IdSegnalazione -eq (Get-Codice 'segnalazione 2') -and $_.Azione -eq 'passaggio' }).Count -eq 0
        $l.interventi.Add(@{ ID = $n; IdSegnalazione = Get-Codice "segnalazione $($p.K)"; RigaSegnalazione = [double]$p.K; IdClient = $p.Codice; Azione = $p.Azione; Title = $p.Azione; Operatore = 'Persona Uno'
            PassaA = $(if ($p.Azione -eq 'passaggio') { 'Persona Due' } else { $null }); Testo = $(if ($p.Azione -eq 'foto') { $p.Passo } elseif ($p.Azione -eq 'chiusura') { $null } else { "testo inventato $n`ncon l'accento: perch$([char]0xE9)" })
            DataIntervento = $p.Quando.ToString('yyyyMMddHHmmss'); NumeroFoto = $(if ($p.Azione -eq 'foto') { 1.0 } elseif ($dentro) { 3.0 } else { $null })
            IdDispositivo = 'dispositivo-1'; VersioneApp = '0.75.0'; Created = (& $utc $p.Quando $p.Ore).AddSeconds(4) })
        if ($p.Azione -eq 'foto') { $l.allegati["$($p.K)|$($p.Codice).jpg"] = [byte[]](0xFF, 0xD8, 0xFF) + [System.Text.Encoding]::UTF8.GetBytes("foto $n") }
        if ($dentro) { foreach ($q in 1..3) { $l.allegati["2|$($p.Codice.Substring(0, 8))-$q.jpg"] = [byte[]](0xFF, 0xD8, 0xFF) + [System.Text.Encoding]::UTF8.GetBytes("dentro $q") } }
    }
    $l.allegati['3|FotoMessaAMano.jpg'] = [byte[]](0xFF, 0xD8, 0xFF, 1, 2, 3)
    $legami = @{ 1 = 2; 2 = 2; 3 = 1; 4 = 1; 5 = 1; 6 = 1; 7 = 1; 8 = 1; 9 = 1; 10 = 1; 13 = 1 }
    for ($k = 1; $k -le 14; $k++) {
        $id = Get-Codice "segnalazione $k"
        $sue = @($passi | Where-Object { $_.K -eq $k -and $_.Azione -ne 'foto' } | Sort-Object { $_.ID }); $prima = $sue[0]; $ultima = $sue[-1]
        $chiusa = $k -le 4
        $rif = @()
        if ($legami.ContainsKey($k)) { foreach ($q in 1..$legami[$k]) {
            $rif += 100 + $l.task.Count
            $l.task.Add(@{ ID = 100 + $l.task.Count; IdTask = ('Segnalazione{0}{1}-{2:00}' -f $id.Replace('-', '').Substring(0, 8), $prima.Quando.ToString('yyyyMMddHHmm'), $q) })
        } }
        $l.segnalazioni.Add(@{ ID = $k; IdSegnalazione = $id; IdClient = $ultima.Codice; Title = "Titolo $k"; Titolo = "Titolo $k"; Commessa = $(if ($k -eq 14) { 'ZZZ' } else { 'AAA' }); Ambito = 'Alloggio'; Piano = 'P1'
            Unita = '1A'; ParteComune = $null; Testo = "testo inventato $k"; ApertaDa = 'Persona Uno'; ApertaIl = $prima.Quando.ToString('yyyyMMddHHmmss'); Stato = $(if ($chiusa) { 'Chiusa' } else { 'Aperta' })
            ToccaA = $(if ($chiusa) { $null } else { 'Persona Due' }); UltimoIntervento = $ultima.Quando.ToString('yyyyMMddHHmmss'); UltimoOperatore = 'Persona Uno'; UltimaNota = $null
            ChiusaDa = $(if ($chiusa) { 'Persona Uno' } else { $null }); ChiusaIl = $(if ($chiusa) { $ultima.Quando.ToString('yyyyMMddHHmmss') } else { $null })
            NumeroFoto = [double]@($l.allegati.Keys | Where-Object { $_.StartsWith("$k|") -and $_ -notlike '*AMano*' }).Count
            DataPrevista = $(if ($k -eq 13) { [datetime]::new(2027, 4, 1, 22, 0, 0, [System.DateTimeKind]::Utc) } elseif ($k -eq 9) { [datetime]::new(2026, 12, 13, 23, 0, 0, [System.DateTimeKind]::Utc) } else { $null })
            StatoCodifica = 'Nuova'; Fase = $null; Attivita = $null; FotoArchiviate = $(if ($k % 2) { [double]@($l.allegati.Keys | Where-Object { $_.StartsWith("$k|") -and $_ -notlike '*AMano*' }).Count } else { $null }); CartellaFoto = $null
            TaskRif = $rif; Created = (& $utc $prima.Quando $prima.Ore).AddSeconds(3); Modified = (& $utc $ultima.Quando $ultima.Ore).AddMinutes(1); NotaRevisione = $null })
    }
    # Due testi che sono solo una data ISO: devono restare quel testo (M7).
    $l.segnalazioni[6].Testo = '2026-12-14T10:00:00'; $l.interventi[0].Testo = '2026-12-14T10:00:00'
    return $l
}
function Copy-ListaFinta($Lista) {
    # Una lista uguale e staccata: ci si fa succedere qualcosa senza toccare quella di partenza.
    $l = $Lista.Clone(); $l.allegati = $Lista.allegati.Clone(); $l.scritture = 0; $l.guastoDopo = -1
    foreach ($quale in 'segnalazioni', 'interventi') { $l[$quale] = [System.Collections.Generic.List[hashtable]]::new(); foreach ($r in $Lista[$quale]) { $l[$quale].Add($r.Clone()) } }
    return $l
}
# Il messaggio dell'errore, o '' se il comando riesce.
function Get-Messaggio([scriptblock] $Comando) { try { $null = & $Comando; return '' } catch { return $_.Exception.GetBaseException().Message } }
function New-AccessoFinto($Lista) {
    $scrivi = { param($a) if ($a.Lista.guastoDopo -eq 0) { throw 'guasto finto: la rete e'' caduta' }; $a.Lista.guastoDopo--; $a.Lista.scritture++ }
    return @{
        Lista = $Lista; Segna = $scrivi
        Campi = { param($a, [string] $Quale)
            $nomi = if ($Quale -eq 'segnalazioni') { @($a.Lista.segnalazioni[0].Keys) } elseif ($Quale -eq 'interventi') { @($a.Lista.interventi[0].Keys) } else { 'ID', 'IdTask' }
            foreach ($n in $nomi) { [pscustomobject]@{ Nome = $n; DelGruppo = $n -notin 'ID', 'Title', 'Created', 'Modified' } } }
        Leggi = { param($a, [string] $Quale, [string[]] $Nomi) foreach ($r in $a.Lista[$Quale].ToArray()) { $o = @{}; foreach ($n in $Nomi) { $o[$n] = $r[$n] }; $o } }
        Allegati = { param($a, [int] $Id) foreach ($k in @($a.Lista.allegati.Keys | Sort-Object)) { if ($k.StartsWith("$Id|")) { [pscustomobject]@{ Nome = $k.Split('|')[1]; Url = $k } } } }
        Scarica = { param($a, $Allegato, [string] $Percorso) [System.IO.File]::WriteAllBytes($Percorso, $a.Lista.allegati[$Allegato.Url]) }
        Aggiungi = { param($a, [string] $Quale, [hashtable] $Valori)
            & $a.Segna $a
            $id = 1 + ($a.Lista[$Quale] | ForEach-Object { $_.ID } | Measure-Object -Maximum).Maximum
            $r = @{}; foreach ($k in $a.Lista[$Quale][0].Keys) { $r[$k] = $null }
            $r.ID = [int]$id; $r.Created = [datetime]::UtcNow; if ($r.ContainsKey('Modified')) { $r.Modified = [datetime]::UtcNow }
            foreach ($k in $Valori.Keys) { if (-not $r.ContainsKey($k)) { throw "colonna sconosciuta $k" }; $r[$k] = & $a.Come $k $Valori[$k] }
            $a.Lista[$Quale].Add($r); $r.ID }
        Aggiorna = { param($a, [string] $Quale, [int] $Id, [hashtable] $Valori)
            & $a.Segna $a
            $r = @($a.Lista[$Quale] | Where-Object { $_.ID -eq $Id })[0]; $r.Modified = [datetime]::UtcNow
            foreach ($k in $Valori.Keys) { if (-not $r.ContainsKey($k)) { throw "colonna sconosciuta $k" }; $r[$k] = & $a.Come $k $Valori[$k] } }
        Allega = { param($a, [int] $Id, [string] $Nome, [string] $Percorso)
            & $a.Segna $a
            if ($a.Lista.allegati.ContainsKey("$Id|$Nome")) { throw 'allegato che c''e'' gia''' }; $a.Lista.allegati["$Id|$Nome"] = if ($a.Lista.rovina) { [byte[]](0, 0) } else { [System.IO.File]::ReadAllBytes($Percorso) } }
        # Come fa SharePoint: vuoto = niente; il giorno torna come mezzanotte italiana; l'a capo cambia segno.
        Come = { param($k, $v) if ('' -eq "$v") { return $null }
            if ($k -eq 'DataPrevista') { $g = $v.Date; return [datetime]::SpecifyKind($g.AddHours($(if ($g -ge [datetime]'2027-03-28') { -2 } else { -1 })), 'Utc') }
            if ($k -in 'Testo', 'UltimaNota') { return "$v" -replace "`r?`n", "`r`n" }
            return $v }
    }
}

# --- Il database -----------------------------------------------------------------------------------
$master = New-ConnessionePassaggio -Server $istanza -Database master
$togli = "IF DB_ID('$nomeDb') IS NOT NULL BEGIN ALTER DATABASE $nomeDb SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE $nomeDb; END"
$null = Invoke-ComandoPassaggio $master $null $togli
$null = Invoke-ComandoPassaggio $master $null "CREATE DATABASE $nomeDb"
$db = $null
try {
    $db = New-ConnessionePassaggio -Server $istanza -Database $nomeDb
    $null = Invoke-ComandoPassaggio $db $null "EXEC('CREATE SCHEMA gruppo'); CREATE TABLE gruppo.Commesse (Codice nvarchar(20) NOT NULL PRIMARY KEY, AltroNomeDi nvarchar(20) NULL); INSERT INTO gruppo.Commesse VALUES (N'AAA', NULL)"
    function Invoke-FileSql([string] $Percorso) {
        # Come lo script dei comandi SQL: un pezzo alla volta, diviso sulle righe GO. Restituisce le righe dell'ultimo.
        $ultime = @()
        foreach ($pezzo in [regex]::Split([System.IO.File]::ReadAllText($Percorso), '(?im)^\s*GO\s*$')) {
            if (@($pezzo -split "`n" | Where-Object { $_.Trim() -and -not $_.Trim().StartsWith('--') }).Count) { $ultime = @(Read-RighePassaggio $db $null $pezzo) }
        }
        return $ultime
    }
    # Il numero dell'errore SQL, 0 se il comando riesce, -1 per un errore d'altro genere.
    function Get-ErroreSql([scriptblock] $Comando) {
        try { $null = & $Comando; return 0 }
        catch { $x = $_.Exception.GetBaseException(); if ($x -is [System.Data.SqlClient.SqlException]) { return $x.Number }; return -1 }
    }
    $fileSql = Join-Path $Sorgente 'SegnalazioniDatabase.sql'; $daParte = Join-Path $Sorgente 'SegnalazioniMettiDaParte.sql'
    $null = Invoke-FileSql $fileSql
    function Get-Conta { @(foreach ($t in 'Segnalazioni', 'Interventi', 'Foto', 'Codifica') { @(Read-RighePassaggio $db $null "SELECT COUNT(*) AS N FROM segnalazioni.$t")[0].N }) -join ' ' }

    function Get-Segno { @(Read-RighePassaggio $db $null "SELECT ISNULL((SELECT TOP (1) Fatto FROM segnalazioni.CopiaIniziale ORDER BY ID DESC), N'nessuno') AS S")[0].S }
    # Il tempo che passa: si sposta indietro l'ora della copia tenuta dal database, invece di aspettare.
    function Invoke-Attesa([int] $Minuti) { $null = Invoke-ComandoPassaggio $db $null "UPDATE segnalazioni.CopiaIniziale SET Created = DATEADD(minute, -$Minuti, Created) WHERE Fatto = N'copiata'" }
    # La messa da parte in una transazione che si annulla sempre, con prima una riga in piu': il numero dell'errore.
    function Test-DaParte([string] $Prima) {
        $t = $db.BeginTransaction()
        try { if ($Prima) { $null = Invoke-ComandoPassaggio $db $t $Prima }; return Get-ErroreSql { Read-RighePassaggio $db $t ([System.IO.File]::ReadAllText($daParte)) } }
        finally { try { $t.Rollback() } catch { Write-Verbose 'gia'' annullata dal database' } }
    }

    $lista = New-ListaFinta; $accesso = New-AccessoFinto $lista
    $passi =$lista.interventi | Group-Object { $_.Azione } -AsHashTable -AsString
    Test-Caso 'i dati inventati hanno la forma prevista' ($lista.segnalazioni.Count -eq 14 -and $lista.interventi.Count -eq 91 -and $lista.allegati.Count -eq 53 -and $passi.apertura.Count -eq 14 -and
        $passi.passaggio.Count -eq 20 -and $passi.chiusura.Count -eq 6 -and $passi.riapertura.Count -eq 2 -and $passi.foto.Count -eq 49 -and $lista.task.Count -eq 13) "$($lista.segnalazioni.Count), $($lista.interventi.Count), $($lista.allegati.Count), $($lista.task.Count) legami"

    # H1: le colonne le dicono le regole delle funzioni, facendole girare; qui non si scrive un elenco a mano.
    $scritte = (& node (Join-Path $PSScriptRoot 'colonne-scritte.mjs')) | ConvertFrom-Json
    $senza = @($scritte.segnalazioni | Where-Object { -not $lista.segnalazioni[0].ContainsKey($_) }) + @($scritte.interventi | Where-Object { -not $lista.interventi[0].ContainsKey($_) })
    Test-Caso 'H1 la lista finta ha tutte le colonne che le funzioni scrivono' ($scritte.segnalazioni.Count -eq 22 -and $scritte.interventi.Count -eq 12 -and $senza.Count -eq 0) "$($scritte.segnalazioni.Count) e $($scritte.interventi.Count); mancano: $($senza -join ', ')"

    $r = Get-ErroreSql { Invoke-FileSql $daParte }
    Test-Caso 'I6 niente da mettere da parte su tabelle vuote: rifiutato' ($r -eq 58041) "$r"

    $cartella = Join-Path $lavoro 'lista'
    $esp = Export-ListaSegnalazioni -Accesso $accesso -Cartella $cartella
    Test-Caso 'esportazione: 14, 91, 53, 13 legami, 0 scritture sulla lista' ($esp.Segnalazioni -eq 14 -and $esp.Interventi -eq 91 -and $esp.Allegati -eq 53 -and $esp.Legami -eq 13 -and $lista.scritture -eq 0)
    Test-Caso 'H2 esportazione: 0 colonne non previste' ($esp.ColonneNonPreviste -eq '') $esp.ColonneNonPreviste

    # D1
    $r = Copy-CartellaNelDatabase -Cartella $cartella -Conn $db
    Test-Caso 'D1 prova a secco: i numeri, 0 righe scritte' ($r.Riuscita -and -not $r.Scritto -and $r.Numeri.Segnalazioni -eq 14 -and $r.Numeri.Interventi -eq 91 -and $r.Numeri.CodiciDistinti -eq 91 -and $r.Numeri.Nuove -eq 158 -and (Get-Conta) -eq '0 0 0 0') "$(($r.Numeri.GetEnumerator() | ForEach-Object { "$($_.Name) $($_.Value)" }) -join '; ')"

    Test-Caso 'D2 0 date illeggibili su 123, gia'' a secco' ($r.Numeri.Date -eq 123 -and $r.Numeri['DateIlleggibili'] -eq 0) "$($r.Numeri.Date) date, illeggibili: $($r.Numeri['DateIlleggibili'])"
    Test-Caso 'J1 schema codifica assente e niente da controllare: 1 avviso, si va avanti' ($r.Riuscita -and @($r.Avvisi | Where-Object { $_ -like '*manca lo schema codifica*' }).Count -eq 1) ($r.Avvisi -join '; ')

    # J: fase, attivita' e lavorazione gia' scritte nella lista.
    $conCodifica = {
        param([string] $Dove, [hashtable] $Valori)
        $l = New-ListaFinta
        foreach ($s in $l.segnalazioni) { $s.Lavorazione = $null; if ($Valori.ContainsKey($s.ID)) { $s.Fase, $s.Attivita, $s.Lavorazione = $Valori[$s.ID] } }
        $c = Join-Path $lavoro $Dove; $null = Export-ListaSegnalazioni -Accesso (New-AccessoFinto $l) -Cartella $c
        Copy-CartellaNelDatabase -Cartella $c -Conn $db
    }
    $r = & $conCodifica 'codifica1' @{ 2 = @('FaseUno', $null, $null); 7 = @($null, $null, 'LAV00001') }
    Test-Caso 'J2 schema assente e 2 righe da controllare: arresto, elencate tutte e due' (-not $r.Riuscita -and $r.Arresti.Count -eq 2 -and $r.Arresti[0] -like 'segnalazione 2 *' -and $r.Arresti[1] -like 'segnalazione 7 *' -and (Get-Conta) -eq '0 0 0 0') ($r.Arresti -join '; ')
    $null = Invoke-FileSql (Join-Path $PSScriptRoot 'CodificaDatabase.sql')
    $null = Invoke-ComandoPassaggio $db $null "INSERT INTO codifica.Fasi (Nome, Ambito, InUso, Ordine, VersioneMaster) VALUES (N'FaseUno', N'cantiere', 1, 1, N'1'), (N'FaseDue', N'cantiere', 1, 2, N'1');
        INSERT INTO codifica.Attivita (Fase, Nome, InUso, Ordine, VersioneMaster) VALUES (N'FaseUno', N'Alfa', 1, 1, N'1'), (N'FaseUno', N'Beta', 1, 2, N'1'), (N'FaseDue', N'Gamma', 1, 1, N'1'), (N'FaseDue', N'Alfa', 1, 2, N'1');
        INSERT INTO codifica.Lavorazioni (Codice, Attivita, Nome, UM, Tipo, InUso, VersioneMaster) VALUES ('LAV00001', N'Alfa', N'Una', N'mq', N'Posa', 1, N'1');
        INSERT INTO codifica.LavorazioniFasi (Codice, Fase, VersioneMaster) VALUES ('LAV00001', N'FaseUno', N'1')"
    $r = & $conCodifica 'codifica2' @{ 1 = @('FaseTre', $null, $null); 2 = @('FaseUno', 'Gamma', $null); 3 = @('FaseUno', 'Alfa', 'LAV99999'); 4 = @('FaseUno', 'Beta', 'LAV00001'); 5 = @('FaseDue', 'Alfa', 'LAV00001'); 6 = @('FaseUno', 'Alfa', 'LAV00001') }
    Test-Caso 'J3 schema presente: 5 righe sbagliate elencate una a una, quella giusta no' (-not $r.Riuscita -and $r.Arresti.Count -eq 5 -and @(1..5 | Where-Object { $r.Arresti[$_ - 1] -notlike "segnalazione $_ *" }).Count -eq 0 -and (Get-Conta) -eq '0 0 0 0') ($r.Arresti -join '; ')

    # D4: un difetto alla volta, su una lista per volta.
    $difetti = [ordered]@{
        'codice d''invio doppio'   = { param($l) $l.interventi[40].IdClient = $l.interventi[7].IdClient.ToUpperInvariant() }
        'codice d''invio vuoto'    = { param($l) $l.interventi[40].IdClient = $null }
        'data illeggibile'         = { param($l) $l.interventi[40].DataIntervento = '2026121' }
        'ora inesistente'          = { param($l) $l.interventi[40].DataIntervento = '20270328023000' }
        'allegato mancante'        = $null
        'allegato cambiato'        = $null
        'azione fuori elenco'      = { param($l) $l.interventi[40].Azione = 'modifica' }
        'segnalazione doppia'      = { param($l) $l.segnalazioni[3].IdSegnalazione = $l.segnalazioni[2].IdSegnalazione }
        'numero oltre 10000'       = { param($l) $l.segnalazioni[13].ID = 10001 }
    }
    $k = 0
    foreach ($nome in $difetti.Keys) {
        $k++; $l = New-ListaFinta; if ($difetti[$nome]) { & $difetti[$nome] $l }
        $c = Join-Path $lavoro "difetto$k"; $null = Export-ListaSegnalazioni -Accesso (New-AccessoFinto $l) -Cartella $c
        if ($nome -like 'allegato*') {
            $f = Join-Path $c 'Allegati.json'
            if ($nome -eq 'allegato mancante') { [System.IO.File]::WriteAllText($f, [System.IO.File]::ReadAllText($f).Replace('Allegato0005.jpg', 'Allegato9999.jpg')) }
            else { [System.IO.File]::AppendAllText((Join-Path $c 'Allegati' 'Allegato0005.jpg'), 'x') }
        }
        $r = Copy-CartellaNelDatabase -Cartella $c -Conn $db -Scrivi
        Test-Caso "D4 $($nome): arresto, 0 righe" (-not $r.Riuscita -and -not $r.Scritto -and $r.Arresti.Count -ge 1 -and (Get-Conta) -eq '0 0 0 0') "$($r.Arresti | Select-Object -First 1)"
        if ((Get-Conta) -ne '0 0 0 0') { throw "il difetto '$nome' e' entrato nel database: il resto non ha senso" }
    }
    $l = New-ListaFinta; $l.interventi[40].RigaSegnalazione = [double](1 + $l.interventi[40].RigaSegnalazione % 14)
    $c = Join-Path $lavoro 'altrariga'; $null = Export-ListaSegnalazioni -Accesso (New-AccessoFinto $l) -Cartella $c
    $r = Copy-CartellaNelDatabase -Cartella $c -Conn $db
    Test-Caso 'H3 riga di storia che punta a un''altra segnalazione: arresto, gia'' a secco' (-not $r.Riuscita -and $r.Arresti.Count -eq 1) "$($r.Arresti | Select-Object -First 1)"
    $l = New-ListaFinta; $l.interventi[40].RigaSegnalazione = $null
    $c = Join-Path $lavoro 'senzariga'; $null = Export-ListaSegnalazioni -Accesso (New-AccessoFinto $l) -Cartella $c
    $r = Copy-CartellaNelDatabase -Cartella $c -Conn $db
    Test-Caso 'H3 RigaSegnalazione vuota: un avviso, si va avanti' ($r.Riuscita -and @($r.Avvisi | Where-Object { $_ -like '1 righe di storia con RigaSegnalazione vuota*' }).Count -eq 1) ($r.Avvisi -join '; ')

    # M5: le colonne che la copia non conosce.
    $l = New-ListaFinta; foreach ($s in $l.segnalazioni) { $s['ColonnaNuova'] = 'pieno' }; foreach ($x in $l.interventi) { $x['AltraNuova'] = $(if ($x.ID -eq 5) { 'pieno' } else { $null }) }
    $c = Join-Path $lavoro 'colonnapiena'; $null = Export-ListaSegnalazioni -Accesso (New-AccessoFinto $l) -Cartella $c
    # Davvero solo se a secco si e' fermata: scritta, sporcherebbe tutto il resto del collaudo.
    $r = Copy-CartellaNelDatabase -Cartella $c -Conn $db; $r2 = if ($r.Riuscita) { $r } else { Copy-CartellaNelDatabase -Cartella $c -Conn $db -Scrivi }
    Test-Caso 'M5a colonna sconosciuta con dei valori, nelle segnalazioni e nella storia: arresto, 0 righe' (-not $r.Riuscita -and -not $r2.Riuscita -and "$($r.Arresti)" -like '*segnalazioni.ColonnaNuova (14 righe); interventi.AltraNuova (1 righe)*' -and (Get-Conta) -eq '0 0 0 0') "$($r.Arresti | Select-Object -First 1)"
    $l = New-ListaFinta; foreach ($s in $l.segnalazioni) { $s['ColonnaVuota'] = $null; $s['ContentType'] = 'Elemento' }
    $c = Join-Path $lavoro 'colonnavuota'; $null = Export-ListaSegnalazioni -Accesso (New-AccessoFinto $l) -Cartella $c
    $r = Copy-CartellaNelDatabase -Cartella $c -Conn $db; $sue = @($r.Avvisi | Where-Object { $_ -like '*la copia non conosce*' })
    Test-Caso 'M5b colonna sconosciuta vuota: un avviso; una colonna di servizio piena: niente' ($r.Riuscita -and $sue.Count -eq 1 -and $sue[0] -like '*vuote: segnalazioni.ColonnaVuota') ($sue -join '; ')

    # D5: una riga nata nel database prima della copia.
    $null = Invoke-ComandoPassaggio $db $null "INSERT INTO segnalazioni.Segnalazioni (IdSegnalazione, Commessa, ApertaIl, Stato) VALUES (N'nata-qui', N'AAA', SYSUTCDATETIME(), N'Aperta')"
    $r = Copy-CartellaNelDatabase -Cartella $cartella -Conn $db -Scrivi
    Test-Caso 'D5 righe nate nel database: arresto, niente toccato' (-not $r.Riuscita -and (Get-Conta) -eq '1 0 0 0') "$($r.Arresti | Select-Object -First 1)"
    $null = Invoke-ComandoPassaggio $db $null "DELETE FROM segnalazioni.Segnalazioni"

    # La foto guastata in viaggio: un trigger la cambia mentre entra. La copia se ne deve accorgere.
    $null = Invoke-ComandoPassaggio $db $null "CREATE TRIGGER segnalazioni.GuastoFinto ON segnalazioni.Foto AFTER INSERT AS UPDATE f SET Contenuto = 0x00 FROM segnalazioni.Foto f JOIN inserted i ON i.ID = f.ID WHERE f.RigaSegnalazione = 3"
    $r = Copy-CartellaNelDatabase -Cartella $cartella -Conn $db -Scrivi
    Test-Caso 'D2 foto cambiata in viaggio: la copia se ne accorge e non conferma niente' (-not $r.Riuscita -and (Get-Conta) -eq '0 0 0 0') "$($r.Arresti.Count) arresti"
    $null = Invoke-ComandoPassaggio $db $null 'DROP TRIGGER segnalazioni.GuastoFinto'
    if ((Get-Conta) -ne '0 0 0 0') { throw 'il guasto e'' entrato nel database: il resto del collaudo non ha senso' }

    # D2
    $primaDellaCopia = Join-Path $lavoro 'primadellacopia'; $null = Export-ListaSegnalazioni -Accesso $accesso -Cartella $primaDellaCopia
    $r = Copy-CartellaNelDatabase -Cartella $cartella -Conn $db -Scrivi
    $n = $r.Numeri
    Test-Caso 'D2 copia: 14, 91, 91 codici, 53 foto con la stessa impronta, 0 in Codifica' ($r.Riuscita -and $r.Scritto -and (Get-Conta) -eq '14 91 53 0' -and $n.CodiciDistinti -eq 91 -and $n.FotoStessaImpronta -eq 53) (Get-Conta)
    if (-not $r.Riuscita) { $r.Arresti | Select-Object -First 3 | ForEach-Object { Write-Host "    $_" }; throw 'copia non riuscita: il resto non ha senso' }
    Test-Caso 'D2 date uguali, 1 nell''ora doppia, 13 legami su 11, codici dei task 14 su 14' ($n.OraDoppia -eq 1 -and $n.Legami -eq 13 -and $n.SegnalazioniConLegami -eq 11 -and $n.CodiciTaskUguali -eq 14) "$($n.Date) date"
    # Le date, con un controllo che non passa dal modulo: le converte il database, e si confrontano coi testi della lista.
    $dateDb = @{}
    foreach ($x in @(Read-RighePassaggio $db $null "SELECT x.Chiave, FORMAT(x.D AT TIME ZONE 'UTC' AT TIME ZONE 'Central European Standard Time', 'yyyyMMddHHmmss') AS Cifre FROM (
        SELECT CONCAT('A', ID) AS Chiave, ApertaIl AS D FROM segnalazioni.Segnalazioni UNION ALL SELECT CONCAT('U', ID), UltimoIntervento FROM segnalazioni.Segnalazioni
        UNION ALL SELECT CONCAT('C', ID), ChiusaIl FROM segnalazioni.Segnalazioni WHERE ChiusaIl IS NOT NULL UNION ALL SELECT CONCAT('I', ID), DataIntervento FROM segnalazioni.Interventi) x")) { $dateDb[$x.Chiave] = $x.Cifre }
    $dateLista = @{}
    foreach ($s in $lista.segnalazioni) { $dateLista["A$($s.ID)"] = $s.ApertaIl; $dateLista["U$($s.ID)"] = $s.UltimoIntervento; if ($s.ChiusaIl) { $dateLista["C$($s.ID)"] = $s.ChiusaIl } }
    foreach ($x in $lista.interventi) { $dateLista["I$($x.ID)"] = $x.DataIntervento }
    $diverse = @($dateLista.Keys | Where-Object { $dateDb[$_] -cne $dateLista[$_] })
    Test-Caso 'D2 le date, una a una, convertite dal database: 123 uguali ai testi della lista' ($dateLista.Count -eq 123 -and $dateDb.Count -eq 123 -and $diverse.Count -eq 0 -and $n['DateUguali'] -eq 123) "$($dateLista.Count) nella lista, $($dateDb.Count) nel database, $($diverse.Count) diverse; il modulo ne conta $($n['DateUguali'])"
    $righeDb = @(Read-RighePassaggio $db $null 'SELECT ID, RigaSegnalazione FROM segnalazioni.Interventi'); $righeLista = @{}; foreach ($x in $lista.interventi) { $righeLista[$x.ID] = [int]$x.RigaSegnalazione }
    Test-Caso 'H1 RigaSegnalazione nel database e'' quella della lista, 91 su 91' (@($righeDb | Where-Object { $_.RigaSegnalazione -eq $righeLista[$_.ID] }).Count -eq 91)
    $ore = @(Read-RighePassaggio $db $null "SELECT ID, ApertaIl, DataPrevista, CommessaDaSistemare FROM segnalazioni.Segnalazioni")
    $utc = @{}; foreach ($o in $ore) { $utc[$o.ID] = $o.ApertaIl.ToString('yyyy-MM-dd HH:mm:ss', [cultureinfo]::InvariantCulture) }
    Test-Caso 'D2 gli istanti veri in UTC, estate e inverno' ($utc[1] -eq '2026-10-20 06:15:10' -and $utc[5] -eq '2026-10-25 01:30:00' -and $utc[9] -eq '2026-12-01 09:00:00' -and $utc[13] -eq '2027-03-29 06:08:08') "$($utc[1]); $($utc[5]); $($utc[9]); $($utc[13])"
    Test-Caso 'D2 data prevista: il giorno giusto; commessa fuori elenco segnata' (@($ore | Where-Object { $_.ID -eq 13 })[0].DataPrevista -eq [datetime]'2027-04-02' -and @($ore | Where-Object { $_.ID -eq 9 })[0].DataPrevista -eq [datetime]'2026-12-14' -and @($ore | Where-Object { $_.CommessaDaSistemare }).Count -eq 1)
    $senza = @(Read-RighePassaggio $db $null "SELECT f.NomeFile, i.Azione FROM segnalazioni.Foto f LEFT JOIN segnalazioni.Interventi i ON i.IdClient = f.IdPasso WHERE i.Azione IS NULL OR i.Azione = N'foto'")
    Test-Caso 'D2 ogni foto sa il suo passo; quella messa a mano no' ($senza.Count -eq 1 -and $senza[0].NomeFile -eq 'FotoMessaAMano.jpg') "$($senza.Count) senza passo"
    $testi = @(Read-RighePassaggio $db $null 'SELECT Testo FROM segnalazioni.Segnalazioni WHERE ID = 7 UNION ALL SELECT Testo FROM segnalazioni.Interventi WHERE ID = 1' | ForEach-Object { $_.Testo })
    Test-Caso 'M7a un testo che e'' solo una data ISO entra identico, nella segnalazione e nella storia' ($testi.Count -eq 2 -and $testi[0] -ceq '2026-12-14T10:00:00' -and $testi[1] -ceq '2026-12-14T10:00:00') ($testi -join '; ')
    $l = New-ListaFinta; $l.segnalazioni[3].Testo += [char]0x200B
    $c = Join-Path $lavoro 'invisibile'; $null = Export-ListaSegnalazioni -Accesso (New-AccessoFinto $l) -Cartella $c
    $r = Copy-CartellaNelDatabase -Cartella $c -Conn $db
    Test-Caso 'M7c un testo che cambia solo per un carattere invisibile: visto come diverso' ($r.Riuscita -and $r.Numeri.Cambiate -eq 1) "$($r.Numeri.Cambiate) cambiate"

    # D3
    $r = Copy-CartellaNelDatabase -Cartella $cartella -Conn $db -Scrivi
    Test-Caso 'D3 rilanciata uguale: 0 nuove, 0 cambiate' ($r.Riuscita -and $r.Numeri.Nuove -eq 0 -and $r.Numeri.Cambiate -eq 0 -and (Get-Conta) -eq '14 91 53 0')
    $l = New-ListaFinta; $l.segnalazioni[8].ToccaA = 'Persona Uno'
    $c = Join-Path $lavoro 'cambiata'; $null = Export-ListaSegnalazioni -Accesso (New-AccessoFinto $l) -Cartella $c
    $r = Copy-CartellaNelDatabase -Cartella $c -Conn $db -Scrivi
    $r2 = Copy-CartellaNelDatabase -Cartella $cartella -Conn $db -Scrivi
    Test-Caso 'D3 una segnalazione cambiata nella lista: 1 cambiata; e si torna indietro' ($r.Riuscita -and $r.Numeri.Cambiate -eq 1 -and $r2.Riuscita -and $r2.Numeri.Cambiate -eq 1)
    & pwsh -NoProfile -File (Join-Path $Sorgente 'SegnalazioniPassaggio.ps1') -Passo CopiaNelDatabase -Cartella $cartella -Server $istanza -Database $nomeDb | Out-Null
    $secco = $LASTEXITCODE
    & pwsh -NoProfile -File (Join-Path $Sorgente 'SegnalazioniPassaggio.ps1') -Passo CopiaNelDatabase -Cartella $cartella -Server $istanza -Database $nomeDb -Scrivi | Out-Null
    Test-Caso 'lo script: a secco esce con 0, scrivere senza -Conferma con 2' ($secco -eq 0 -and $LASTEXITCODE -eq 2) "$secco $LASTEXITCODE"

    # K: il segno di copia confermata. Prima della conferma nessuna procedura dell'app risponde.
    $ottoProcedure = [ordered]@{
        CercaIntervento = "@IdClient = N'x'"; CercaSegnalazione = "@IdSegnalazione = N'x'"; Elenco = "@Dal = '2026-01-01'"; Storia = "@IdSegnalazione = N'x'"; NomiFoto = '@ID = 1'; LeggiFoto = "@ID = 1, @NomeFile = N'x'"
        RegistraPasso = "@IdClient = N'x', @IdSegnalazione = N'x', @Azione = N'passaggio', @Operatore = N'x', @DataIntervento = '2027-04-16'"
        RegistraFoto = "@IdClient = N'x', @IdSegnalazione = N'x', @IdPasso = N'x', @Operatore = N'x', @DataIntervento = '2027-04-16', @NomeFile = N'x', @Contenuto = 0x01"
    }
    function Get-ErroriProcedure { @(foreach ($p in $ottoProcedure.Keys) { Get-ErroreSql { Read-RighePassaggio $db $null "EXEC segnalazioni.$p $($ottoProcedure[$p])" } }) -join ' ' }
    # Un'esportazione come la vogliono i passi: cominciata 3 minuti dopo l'ultima copia.
    function New-Esportazione([string] $Dove, $Da) { Invoke-Attesa 3; $c = Join-Path $lavoro $Dove; $null = Export-ListaSegnalazioni -Accesso $Da -Cartella $c; $c }
    $r = Get-ErroriProcedure
    Test-Caso 'K1 copia scritta e non confermata: nessuna delle 8 procedure risponde, Storia compresa' ($r -eq (@(58001) * 8 -join ' ')) $r

    # M1: la conferma vuole un'esportazione cominciata dopo la copia. $cartella e' quella della copia: un passo
    # arrivato dopo nella lista li' non si vede.
    $r = Confirm-CopiaSegnalazioni -Cartella $cartella -Conn $db -Scrivi
    Test-Caso 'M1a conferma con la stessa cartella della copia: rifiutata, segno non messo' (-not $r.Riuscita -and "$($r.Arresti)" -like '*usata per la copia*' -and (Get-Segno) -ne 'confermata') "$($r.Arresti | Select-Object -First 1); segno $(Get-Segno)"
    if ($r.Scritto) { $null = Undo-ConfermaSegnalazioni -Conn $db -Scrivi }
    $r = Confirm-CopiaSegnalazioni -Cartella $primaDellaCopia -Conn $db -Scrivi
    Test-Caso 'M1b conferma con un''altra esportazione cominciata prima della copia: rifiutata' (-not $r.Riuscita -and "$($r.Arresti)" -like '*deve cominciare almeno 2 minuti dopo*' -and (Get-Segno) -ne 'confermata') "$($r.Arresti | Select-Object -First 1)"
    if ($r.Scritto) { $null = Undo-ConfermaSegnalazioni -Conn $db -Scrivi }
    $prove = @(foreach ($m in 1, 2) { Invoke-Attesa $m; $c = Join-Path $lavoro "attesa$m"; $null = Export-ListaSegnalazioni -Accesso $accesso -Cartella $c; Confirm-CopiaSegnalazioni -Cartella $c -Conn $db })
    Test-Caso 'M1c esportazione cominciata 1 minuto dopo la copia: rifiutata, e dice da che ora; 3 minuti dopo: accettata' (-not $prove[0].Riuscita -and "$($prove[0].Arresti)" -match 'dopo le \d\d:\d\d:\d\d' -and $prove[1].Riuscita) "$($prove[0].Arresti | Select-Object -First 1)"
    # M6
    $l = New-ListaFinta; $l.allegati.Remove('3|FotoMessaAMano.jpg')
    $r = Confirm-CopiaSegnalazioni -Cartella (New-Esportazione 'fototolta' (New-AccessoFinto $l)) -Conn $db -Scrivi
    Test-Caso 'M6 allegato tolto dalla lista dopo la copia: non si conferma, e dice quale' (-not $r.Riuscita -and "$($r.Arresti)" -like '*1 foto del database non sono piu'' nella lista (prima: segnalazione 3, FotoMessaAMano.jpg)*' -and (Get-Segno) -ne 'confermata') "$($r.Arresti | Select-Object -First 1)"
    if ($r.Scritto) { $null = Undo-ConfermaSegnalazioni -Conn $db -Scrivi }
    # M4c: una copia da rifare da capo, prima di accendere. Niente e' nato nel database, e il riscontro del ritorno non serve.
    $r = Test-DaParte ''
    Test-Caso 'M4c messa da parte senza righe nate nel database: riesce, senza il riscontro del ritorno' ($r -eq 0 -and (Get-Conta) -eq '14 91 53 0') "errore $r"

    $l = New-ListaFinta; $l.interventi.Add($l.interventi[90].Clone()); $l.interventi[91].ID = 92; $l.interventi[91].IdClient = Get-Codice 'arrivata dopo'
    $r = Confirm-CopiaSegnalazioni -Cartella (New-Esportazione 'unainpiu' (New-AccessoFinto $l)) -Conn $db -Scrivi
    Test-Caso 'K3 una riga arrivata nella lista dopo la copia: non si conferma' (-not $r.Riuscita -and "$($r.Arresti | Select-Object -First 1)" -like '*1 righe in piu*' -and (Get-ErroriProcedure) -like '58001*') "$($r.Arresti | Select-Object -First 1)"
    $c = New-Esportazione 'vecchia' $accesso; $f = Join-Path $c 'Esportazione.json'
    $e = [System.IO.File]::ReadAllText($f) | ConvertFrom-Json -AsHashtable
    foreach ($x in @($e)) { $x['EsportataIl'] = [datetime]::UtcNow.AddMinutes(-61).ToString('yyyy-MM-dd HH:mm:ss', [cultureinfo]::InvariantCulture) }
    [System.IO.File]::WriteAllText($f, (ConvertTo-Json -InputObject @($e)))
    $r = Confirm-CopiaSegnalazioni -Cartella $c -Conn $db -Scrivi
    Test-Caso 'K3 un''esportazione di 61 minuti: non si conferma' (-not $r.Riuscita -and "$($r.Arresti | Select-Object -First 1)" -like '*61 minuti*' -and (Get-ErroriProcedure) -like '58001*') "$($r.Arresti | Select-Object -First 1)"
    $riesportata = New-Esportazione 'riesportata' $accesso
    $r = Confirm-CopiaSegnalazioni -Cartella $riesportata -Conn $db; $secco = (Get-ErroriProcedure) -like '58001*'
    $r2 = Confirm-CopiaSegnalazioni -Cartella $riesportata -Conn $db -Scrivi; $dopo = Get-ErroriProcedure
    Test-Caso 'K2 lista riesportata uguale: a secco niente, poi il segno, e le 8 procedure rispondono' ($r.Riuscita -and -not $r.Scritto -and $secco -and $r2.Riuscita -and $r2.Scritto -and $dopo -eq (@(0) * 8 -join ' ')) $dopo
    $r = Copy-CartellaNelDatabase -Cartella $riesportata -Conn $db -Scrivi
    $fermo = Get-ErroriProcedure
    $r2 = Copy-CartellaNelDatabase -Cartella (Join-Path $lavoro 'cambiata') -Conn $db -Scrivi
    Test-Caso 'K4 una copia che non cambia niente lascia il segno, una che riscrive lo toglie' ($r.Riuscita -and $fermo -like '0*' -and $r2.Riuscita -and (Get-ErroriProcedure) -like '58001*')
    $null = Copy-CartellaNelDatabase -Cartella $cartella -Conn $db -Scrivi
    $r = Confirm-CopiaSegnalazioni -Cartella (New-Esportazione 'riesportata2' $accesso) -Conn $db -Scrivi
    if (-not $r.Riuscita -and (Get-Command Confirm-CopiaSegnalazioni).Module) { throw "conferma non riuscita: $($r.Arresti -join '; ')" }

    # D6 e le righe nuove, con le procedure vere.
    $passo = {
        param([string] $Codice, [string] $Segnalazione, [string] $Azione, [string] $Quando, [string] $Commessa = 'AAA', [string] $Testo = 'nato qui')
        @(Read-RighePassaggio $db $null "EXEC segnalazioni.RegistraPasso @IdClient = @C, @IdSegnalazione = @S, @Azione = @A, @Operatore = N'Persona Uno', @PassaA = N'Persona Due', @Testo = @T, @DataIntervento = @Q, @DataPrevista = '2027-04-20', @Title = N't', @Titolo = N't', @Commessa = @M, @Ambito = N'Alloggio', @Piano = N'P1', @Unita = N'1A', @ParteComune = N''" @{ C = $Codice; S = $Segnalazione; A = $Azione; Q = [datetime]::Parse($Quando, [cultureinfo]::InvariantCulture); M = $Commessa; T = $Testo })[0]
    }
    $vecchio = @($lista.interventi | Where-Object { $_.Azione -eq 'chiusura' })[0]
    $r = & $passo $vecchio.IdClient $vecchio.IdSegnalazione 'chiusura' '2027-04-16 08:00:00'
    Test-Caso 'D6 un passo vecchio rimandato: gia_presente, 91 righe' ($r.Esito -eq 'gia_presente' -and (Get-Conta) -eq '14 91 53 0') $r.Esito

    # F1
    $codiciPrima = @{}; foreach ($x in $lista.interventi) { $codiciPrima[$x.ID] = $x.IdClient }
    $segnalazioniPrima = @{}; foreach ($x in $lista.segnalazioni) { $segnalazioniPrima[$x.ID] = $x.IdSegnalazione }
    $nuova = Get-Codice 'nuova'; $apre = Get-Codice 'apre nuova'
    $null = & $passo $apre $nuova 'apertura' '2027-04-16 08:00:00'
    foreach ($q in 1, 2) {
        $cod = Get-Codice "foto nuova $q"
        $null = Read-RighePassaggio $db $null "EXEC segnalazioni.RegistraFoto @IdClient = @C, @IdSegnalazione = @S, @IdPasso = @P, @Operatore = N'Persona Uno', @DataIntervento = '2027-04-16T08:01:00', @NomeFile = @N, @Contenuto = @B" @{ C = $cod; S = $nuova; P = $apre; N = "$cod.jpg"; B = [byte[]](0xFF, 0xD8, 0xFF, $q) }
    }
    $null = & $passo (Get-Codice 'passaggio dopo') (Get-Codice 'segnalazione 8') 'passaggio' '2027-04-16 09:00:00' -Testo '2027-04-16T09:00:00'
    $null = & $passo (Get-Codice 'chiusura dopo') (Get-Codice 'segnalazione 9') 'chiusura' '2027-04-16 10:00:00'
    $ritorno = Join-Path $lavoro 'ritorno'
    $esp = Export-DatabaseSegnalazioni -Conn $db -Cartella $ritorno
    Test-Caso 'F1 dal database escono 3 segnalazioni (1 nuova), 5 righe di storia, 2 foto' ($esp.Segnalazioni -eq 3 -and $esp.SegnalazioniNuove -eq 1 -and $esp.Interventi -eq 5 -and $esp.Allegati -eq 2) "$($esp.Segnalazioni) $($esp.SegnalazioniNuove) $($esp.Interventi) $($esp.Allegati)"
    $r = Restore-CartellaNellaLista -Accesso $accesso -Cartella $ritorno
    Test-Caso 'F1 prova a secco: dice cosa farebbe, 0 scritture' ($r.Riuscita -and -not $r.Scritto -and $lista.scritture -eq 0 -and $r.Numeri.RigheStoriaAggiunte -eq 5)
    # K6: la foto si rovina mentre entra nella lista. Il riscontro la deve vedere.
    $l = New-ListaFinta; $l.rovina = $true
    $r = Restore-CartellaNellaLista -Accesso (New-AccessoFinto $l) -Cartella $ritorno -Scrivi
    Test-Caso 'K6 foto rovinata mentre entra nella lista: riscontro rosso' (-not $r.Riuscita -and @($r.Arresti | Where-Object { $_ -like "allegato riletto con un'altra impronta*" }).Count -eq 2) "$($r.Arresti.Count) rossi"
    # La rete cade a meta': si rilancia, e finisce il lavoro senza doppioni.
    $lista.guastoDopo = 4; $caduto = $false
    try { $null = Restore-CartellaNellaLista -Accesso $accesso -Cartella $ritorno -Scrivi } catch { $caduto = $true }
    $lista.guastoDopo = -1
    $r = Restore-CartellaNellaLista -Accesso $accesso -Cartella $ritorno -Scrivi
    Test-Caso 'F1 caduto a meta'' e rilanciato: 15 segnalazioni, 96 righe di storia, 55 allegati' ($caduto -and $r.Riuscita -and $lista.segnalazioni.Count -eq 15 -and $lista.interventi.Count -eq 96 -and $lista.allegati.Count -eq 55) "$($lista.segnalazioni.Count) $($lista.interventi.Count) $($lista.allegati.Count); $($r.Arresti -join '; ')"
    $chiusa = $lista.segnalazioni[8]; $agg = $lista.segnalazioni[14]
    Test-Caso 'F1 i codici di prima, le ore in ora italiana, lo stato giusto' (@($lista.interventi | ForEach-Object { $_.IdClient } | Sort-Object -Unique).Count -eq 96 -and $agg.IdSegnalazione -eq $nuova -and $agg.ApertaIl -eq '20270416100000' -and $agg.NumeroFoto -eq 2 -and
        $chiusa.Stato -eq 'Chiusa' -and $chiusa.ChiusaIl -eq '20270416120000' -and $null -eq $chiusa.ToccaA -and $null -eq $chiusa.DataPrevista) "n. $($agg.ID), $($agg.ApertaIl), $($chiusa.ChiusaIl)"
    $nuovi = @(Get-Codice 'apre nuova'; Get-Codice 'foto nuova 1'; Get-Codice 'foto nuova 2'; Get-Codice 'passaggio dopo'; Get-Codice 'chiusura dopo')
    $vecchi = @($lista.interventi | Where-Object { $_.ID -le 91 -and $_.IdClient -ceq $codiciPrima[$_.ID] }).Count
    $aggiunti = @($lista.interventi | Where-Object { $_.ID -gt 91 } | ForEach-Object { $_.IdClient })
    $sVecchie = @($lista.segnalazioni | Where-Object { $_.ID -le 14 -and $_.IdSegnalazione -ceq $segnalazioniPrima[$_.ID] }).Count
    Test-Caso 'F1 i codici uno a uno: i 91 di prima al loro posto, i 5 nuovi, le 14 segnalazioni e la nuova' ($vecchi -eq 91 -and (@($aggiunti | Sort-Object) -join ' ') -ceq (@($nuovi | Sort-Object) -join ' ') -and $sVecchie -eq 14 -and $agg.IdSegnalazione -ceq $nuova) "$vecchi di prima, $($aggiunti.Count) nuovi, $sVecchie segnalazioni"
    $righe = @(foreach ($x in $nuovi) { @($lista.interventi | Where-Object { $_.IdClient -ceq $x })[0].RigaSegnalazione }) -join ' '
    Test-Caso 'H4 RigaSegnalazione delle righe riportate: il numero della lista, non quello del database' ($righe -eq '15 15 15 8 9') "'$righe'"
    $testi = @(@($lista.interventi | Where-Object { $_.IdClient -ceq (Get-Codice 'passaggio dopo') })[0].Testo; $lista.segnalazioni[7].UltimaNota)
    Test-Caso 'M7b un testo ISO nato nel database torna identico nella lista' ($testi[0] -ceq '2027-04-16T09:00:00' -and $testi[1] -ceq '2027-04-16T09:00:00') ($testi -join '; ')
    # F2
    $prima = $lista.scritture
    $r = Restore-CartellaNellaLista -Accesso $accesso -Cartella $ritorno -Scrivi
    Test-Caso 'F2 rilanciato: 0 scritture' ($r.Riuscita -and $lista.scritture -eq $prima)
    $chiave = "15|$(Get-Codice 'foto nuova 1').jpg"; $buona = $lista.allegati[$chiave]; $lista.allegati[$chiave] = [byte[]](9, 9)
    $r = Restore-CartellaNellaLista -Accesso $accesso -Cartella $ritorno -Scrivi
    Test-Caso 'K6 allegato gia'' nella lista con altri byte: arresto, 0 scritture' (-not $r.Riuscita -and -not $r.Scritto -and $lista.scritture -eq $prima -and "$($r.Arresti | Select-Object -First 1)" -like "*con un'altra impronta") "$($r.Arresti | Select-Object -First 1)"
    $lista.allegati[$chiave] = $buona

    # K5: lo script, prima di collegarsi.
    $cfg = Join-Path $lavoro 'configurazione.json'; [System.IO.File]::WriteAllText($cfg, '{"siteUrl":"https://esempio.invalid/sites/finto","clientId":"x","tenantId":"x","thumbprint":"x"}')
    $codici = @(foreach ($altro in @(), @('-Conferma', 'https://esempio.invalid/sites/altro')) {
        & pwsh -NoProfile -File (Join-Path $Sorgente 'SegnalazioniPassaggio.ps1') -Passo RiportaNellaLista -Cartella $ritorno -Configurazione $cfg -Scrivi @altro | Out-Null; $LASTEXITCODE }) -join ' '
    Test-Caso 'K5 RiportaNellaLista -Scrivi senza -Conferma, o con un altro sito: codice 2' ($codici -eq '2 2') $codici

    # M2b: la rete cade prima di ognuna delle 10 scritture, o dopo (scritto, ma la risposta si perde). Si rilancia.
    $esiti = @(foreach ($modo in 'prima', 'dopo') { foreach ($q in 0..9) {
        $l = New-ListaFinta; $a = New-AccessoFinto $l; $caduto = $false
        if ($modo -eq 'prima') { $l.guastoDopo = $q }
        else {
            $l.resta = $q
            foreach ($nome in 'Aggiungi', 'Aggiorna', 'Allega') { $a["Vero$nome"] = $a[$nome] }
            $a.Perde = { param($a) $a.Lista.resta--; if ($a.Lista.resta -eq -1) { throw 'risposta persa' } }
            $a.Aggiungi = { param($a, [string] $Quale, [hashtable] $Valori) $id = & $a.VeroAggiungi $a $Quale $Valori; & $a.Perde $a; $id }
            $a.Aggiorna = { param($a, [string] $Quale, [int] $Id, [hashtable] $Valori) & $a.VeroAggiorna $a $Quale $Id $Valori; & $a.Perde $a }
            $a.Allega = { param($a, [int] $Id, [string] $Nome, [string] $Percorso) & $a.VeroAllega $a $Id $Nome $Percorso; & $a.Perde $a }
        }
        try { $null = Restore-CartellaNellaLista -Accesso $a -Cartella $ritorno -Scrivi } catch { $caduto = $true }
        $l.guastoDopo = -1
        $r = Restore-CartellaNellaLista -Accesso $a -Cartella $ritorno -Scrivi
        [int]($caduto -and $r.Riuscita -and $l.segnalazioni.Count -eq 15 -and $l.interventi.Count -eq 96 -and $l.allegati.Count -eq 55)
    } })
    Test-Caso 'M2b ritorno caduto prima e dopo ognuna delle 10 scritture, e rilanciato: 20 su 20' (($esiti | Measure-Object -Sum).Sum -eq 20) ($esiti -join '')
    # M2d: la cartella sbagliata.
    $l = Copy-ListaFinta $lista
    $r = Get-Messaggio { Restore-CartellaNellaLista -Accesso (New-AccessoFinto $l) -Cartella $cartella -Scrivi }
    Test-Caso 'M2d RiportaNellaLista con una cartella di EsportaLista: fermato, 0 scritture' ($r -like 'cartella sbagliata: viene da EsportaLista*' -and $l.scritture -eq 0) $r

    # M3a: un passo entra nel database dopo EsportaDatabase.
    $null = & $passo (Get-Codice 'dopo esportazione') (Get-Codice 'segnalazione 10') 'chiusura' '2027-04-16 11:00:00'
    $r = Restore-CartellaNellaLista -Accesso $accesso -Cartella $ritorno -Scrivi
    $r2 = Confirm-RitornoSegnalazioni -Cartella (New-Esportazione 'dopo1' $accesso) -Conn $db -Scrivi
    Test-Caso 'M3a passo entrato dopo EsportaDatabase: ConfermaRitorno lo vede e lo nomina, segno non messo' ($r.Riuscita -and -not $r2.Riuscita -and "$($r2.Arresti)" -like '*manca nella lista il passo: chiusura del 20270416130000*segnalazione 10 della lista*' -and (Get-Segno) -eq 'confermata') "$($r2.Arresti | Select-Object -Skip 1 -First 3)"
    $ritorno2 = Join-Path $lavoro 'ritorno2'; $null = Export-DatabaseSegnalazioni -Conn $db -Cartella $ritorno2
    $r = Restore-CartellaNellaLista -Accesso $accesso -Cartella $ritorno2 -Scrivi
    if (-not $r.Riuscita) { throw "secondo ritorno non riuscito: $($r.Arresti -join '; ')" }

    # M2a: tornati su "lista", un telefono riapre la 9 e manda una foto sulla 8. Poi qualcuno rilancia R4.
    $tardi = Copy-ListaFinta $lista; $accessoTardi = New-AccessoFinto $tardi
    $x = $tardi.interventi[0].Clone(); $x.ID = 900; $x.IdSegnalazione = Get-Codice 'segnalazione 9'; $x.RigaSegnalazione = 9.0; $x.IdClient = Get-Codice 'riapre dopo'; $x.Azione = 'riapertura'; $x.DataIntervento = '20270417090000'; $tardi.interventi.Add($x)
    $s9 = $tardi.segnalazioni[8]; $s9.Stato = 'Aperta'; $s9.ToccaA = 'Persona Due'; $s9.ChiusaIl = $null; $s9.ChiusaDa = $null; $s9.IdClient = $x.IdClient; $s9.UltimoIntervento = '20270417090000'
    $x = $tardi.interventi[0].Clone(); $x.ID = 901; $x.IdSegnalazione = Get-Codice 'segnalazione 8'; $x.RigaSegnalazione = 8.0; $x.IdClient = Get-Codice 'foto dopo'; $x.Azione = 'foto'; $x.DataIntervento = '20270417090100'; $tardi.interventi.Add($x)
    $tardi.segnalazioni[7].NumeroFoto += 1; $tardi.allegati["8|$($x.IdClient).jpg"] = [byte[]](0xFF, 0xD8, 0xFF, 7)
    $r = Restore-CartellaNellaLista -Accesso $accessoTardi -Cartella $ritorno2; $r2 = Restore-CartellaNellaLista -Accesso $accessoTardi -Cartella $ritorno2 -Scrivi
    Test-Caso 'M2a R4 rilanciato dopo un passo del telefono: arresto, le 2 righe elencate, 0 scritture, la 9 resta aperta' (-not $r.Riuscita -and -not $r2.Riuscita -and $r2.Arresti.Count -eq 3 -and "$($r2.Arresti)" -like '*segnalazione 9 della lista: riapertura*segnalazione 8 della lista: foto*' -and $tardi.scritture -eq 0 -and $s9.Stato -eq 'Aperta') "$($r2.Arresti -join '; '); scritture $($tardi.scritture), la 9 $($s9.Stato)"
    # M2c: lo stesso, col passo del telefono a meta'.
    $l = Copy-ListaFinta $lista; $l.segnalazioni[8].IdClient = Get-Codice 'riapre dopo'; $l.segnalazioni[8].Stato = 'Aperta'; $l.segnalazioni[8].UltimoIntervento = '20270417090000'
    $r = Restore-CartellaNellaLista -Accesso (New-AccessoFinto $l) -Cartella $ritorno2 -Scrivi
    Test-Caso 'M2c passo del telefono a meta'', senza la riga di storia: arresto, 0 scritture' (-not $r.Riuscita -and $l.scritture -eq 0 -and "$($r.Arresti)" -like '*segnalazione 9 della lista: un passo del 20270417090000*') "$($r.Arresti -join '; '); scritture $($l.scritture)"

    # I: ripassare dopo un ritorno. Il passo di M3a e' il sesto nato nel database: 97 righe di storia.
    $terza = New-Esportazione 'dopoilritorno' $accesso
    $r = Copy-CartellaNelDatabase -Cartella $terza -Conn $db -Scrivi
    Test-Caso 'I1 ripassare senza mettere da parte: arresto' (-not $r.Riuscita -and (Get-Conta) -eq '15 97 55 0') "$($r.Arresti | Select-Object -First 1)"
    $r = Get-ErroreSql { Invoke-FileSql $daParte }
    Test-Caso 'I2 messa da parte con la copia ancora confermata: rifiutata, niente toccato' ($r -eq 58042 -and (Get-Conta) -eq '15 97 55 0') "$r"
    $r = Test-DaParte "INSERT INTO segnalazioni.CopiaIniziale (Fatto) VALUES (N'ritirata')"
    Test-Caso 'M4a messa da parte con righe nate nel database e nessun riscontro del ritorno: rifiutata' ($r -eq 58044 -and (Get-Conta) -eq '15 97 55 0') "errore $r"

    # M3c: un difetto alla volta nella lista, dopo un ritorno riuscito.
    $chiaveFoto = "15|$(Get-Codice 'foto nuova 1').jpg"
    $difetti = [ordered]@{
        'stato diverso'       = @({ param($l) $l.segnalazioni[8].Stato = 'Aperta' }, '*segnalazione 9 della lista: diversi Stato*')
        'passo che manca'     = @({ param($l) $null = $l.interventi.RemoveAll({ param($x) $x.IdClient -ceq (Get-Codice 'chiusura dopo') }) }, '*manca nella lista il passo: chiusura*segnalazione 9 della lista*')
        'foto che manca'      = @({ param($l) $l.allegati.Remove($chiaveFoto) }, '*manca nella lista la foto*segnalazione 15 della lista*')
        'foto con altri byte' = @({ param($l) $l.allegati[$chiaveFoto] = [byte[]](9, 9) }, '*un''altra impronta nella lista*segnalazione 15 della lista*')
    }
    $visti = @(foreach ($nome in $difetti.Keys) {
        $l = Copy-ListaFinta $lista; & $difetti[$nome][0] $l
        $r = Confirm-RitornoSegnalazioni -Cartella (New-Esportazione "ritorno $nome" (New-AccessoFinto $l)) -Conn $db -Scrivi
        if (-not $r.Riuscita -and $r.Arresti.Count -eq 2 -and "$($r.Arresti)" -like $difetti[$nome][1]) { $nome }
    })
    Test-Caso 'M3c stato diverso, passo che manca, foto che manca, foto con altri byte: 4 rossi su 4, segno non messo' ($visti.Count -eq 4 -and (Get-Segno) -eq 'confermata') ($visti -join ', ')
    $r = Get-Messaggio { Confirm-RitornoSegnalazioni -Cartella $ritorno2 -Conn $db -Scrivi }
    $codici = @(foreach ($altro in @(), @('-Scrivi'), @('-Scrivi', '-Conferma', $nomeDb)) {
        & pwsh -NoProfile -File (Join-Path $Sorgente 'SegnalazioniPassaggio.ps1') -Passo ConfermaRitorno -Cartella $ritorno2 -Server $istanza -Database $nomeDb @altro 2>&1 | Out-Null; $LASTEXITCODE }) -join ' '
    Test-Caso 'M3d ConfermaRitorno con una cartella di EsportaDatabase: fermato; lo script esce con 4, e con 2 senza -Conferma' ($r -like 'cartella sbagliata: viene da EsportaDatabase*' -and $codici -eq '4 2 4' -and (Get-Segno) -eq 'confermata') "$codici; $r"
    $r = Confirm-RitornoSegnalazioni -Cartella (New-Esportazione 'tardi' $accessoTardi) -Conn $db
    Test-Caso 'M4d riscontro fatto tardi, con la lista gia'' andata avanti sulla 9: verde, e un avviso la nomina' ($r.Riuscita -and $r.Avvisi.Count -eq 1 -and $r.Avvisi[0] -like 'segnalazione 9 della lista: e'' gia'' andata avanti*') "$($r.Arresti + $r.Avvisi -join '; ')"
    $r = Confirm-RitornoSegnalazioni -Cartella $terza -Conn $db; $secco = (Get-Segno) -eq 'confermata' -and (Get-ErroriProcedure) -like '0*'
    $r2 = Confirm-RitornoSegnalazioni -Cartella $terza -Conn $db -Scrivi
    Test-Caso 'M3b tutto nella lista: a secco niente, poi il segno, e il database non risponde piu'' all''app' ($r.Riuscita -and -not $r.Scritto -and $secco -and $r2.Riuscita -and $r2.Scritto -and (Get-Segno) -eq 'riportata' -and (Get-ErroriProcedure) -eq (@(58001) * 8 -join ' ') -and
        $r2.Numeri.SegnalazioniToccate -eq 4 -and $r2.Numeri.StessoStato -eq 4 -and $r2.Numeri.Passi -eq 6 -and $r2.Numeri.PassiNellaLista -eq 6 -and $r2.Numeri.Foto -eq 2 -and $r2.Numeri.FotoNellaLista -eq 2) "segno $(Get-Segno); $($r.Arresti + $r2.Arresti -join '; ')"
    $r = Test-DaParte "INSERT INTO segnalazioni.Foto (RigaSegnalazione, NomeFile, Contenuto, Impronta) VALUES (9, N'nata dopo il segno.jpg', 0x01, CONVERT(char(64), HASHBYTES('SHA2_256', 0x01), 2))"
    Test-Caso 'M4b una riga nata dopo il segno del ritorno: messa da parte rifiutata' ($r -eq 58044 -and (Get-Conta) -eq '15 97 55 0') "errore $r"
    # Sulla versione di prima il riscontro del ritorno non c'e': si va avanti come si faceva allora.
    if (-not $r2.Riuscita) { $null = Undo-ConfermaSegnalazioni -Conn $db -Scrivi }
    $r = Get-ErroreSql { Invoke-FileSql $daParte }
    $schema = @(Read-RighePassaggio $db $null "SELECT name FROM sys.schemas WHERE name LIKE N'segnalazioni[_]2%'"); $schema = if ($schema.Count -eq 1) { $schema[0].name } else { 'nessuno' }
    $conta2 = if ($schema -match '^segnalazioni_\d{12}$') { @(foreach ($t in 'Segnalazioni', 'Interventi', 'Foto', 'Codifica') { @(Read-RighePassaggio $db $null "SELECT COUNT(*) AS N FROM $schema.$t")[0].N }) -join ' ' } else { '' }
    $permessi = @(Read-RighePassaggio $db $null "SELECT COUNT(*) AS N FROM sys.database_permissions p JOIN sys.objects o ON o.object_id = p.major_id WHERE p.class = 1 AND o.schema_id = SCHEMA_ID(N'$schema')")[0].N
    $tocca = Get-ErroreSql { Invoke-ComandoPassaggio $db $null "UPDATE $schema.Interventi SET Testo = N'x'" }
    Test-Caso 'I3 messa da parte: tutte le righe nello schema con la data, 0 permessi, la storia ancora non si modifica' ($r -eq 0 -and $conta2 -eq '15 97 55 0' -and $permessi -eq 0 -and $tocca -eq 58030) "$schema, $conta2, permessi $permessi, UPDATE $tocca, errore $r"
    if ($r -eq 0) {
        $riscontro = @{}; foreach ($x in @(Invoke-FileSql $fileSql)) { $riscontro[$x.cosa] = $x.valore }
        $vuote = Get-Conta
        $r = Copy-CartellaNelDatabase -Cartella $terza -Conn $db -Scrivi
        $r2 = Confirm-CopiaSegnalazioni -Cartella (New-Esportazione 'ultima' $accesso) -Conn $db -Scrivi
        Test-Caso 'I4 tabelle nuove e seconda copia: 15, 97, 55; 5 tabelle, 15 permessi' ($vuote -eq '0 0 0 0' -and $riscontro.tabelle -eq '5' -and $riscontro.permessi -eq '15' -and $r.Riuscita -and (Get-Conta) -eq '15 97 55 0' -and $r2.Riuscita) "$(Get-Conta); $($r.Arresti + $r2.Arresti -join '; ')"
        $null = & $passo (Get-Codice 'apre seconda') (Get-Codice 'seconda') 'apertura' '2027-04-17 08:00:00'
        $x = @(Read-RighePassaggio $db $null 'SELECT (SELECT MAX(ID) FROM segnalazioni.Segnalazioni) AS S, (SELECT MAX(ID) FROM segnalazioni.Interventi) AS I')[0]
        # Nelle tabelle di prima il 10001 se l'e' preso la riga di D5, poi tolta: la segnalazione nuova di F1 era la 10002.
        $u = @(Read-RighePassaggio $db $null "SELECT (SELECT MAX(ID) FROM $schema.Segnalazioni) AS S, (SELECT MAX(ID) FROM $schema.Interventi) AS I")[0]
        Test-Caso 'I5 i numeri gia'' dati non si riusano: si riparte dal successivo' ($u.S -eq 10002 -and $u.I -eq 10006 -and $x.S -eq $u.S + 1 -and $x.I -eq $u.I + 1) "prima $($u.S) e $($u.I), adesso $($x.S) e $($x.I)"
        Test-Caso 'I3 le righe messe da parte sono ancora tutte li''' ((@(foreach ($t in 'Segnalazioni', 'Interventi', 'Foto', 'Codifica') { @(Read-RighePassaggio $db $null "SELECT COUNT(*) AS N FROM $schema.$t")[0].N }) -join ' ') -eq '15 97 55 0')
        $r = Undo-ConfermaSegnalazioni -Conn $db -Scrivi
        Test-Caso 'K4 RitiraConferma: il segno e'' tolto, le procedure non rispondono' ($r.Scritto -and (Get-ErroriProcedure) -eq (@(58001) * 8 -join ' '))
    }
}
catch { Test-Caso 'il collaudo arriva in fondo' $false "$($_.Exception.Message) (riga $($_.InvocationInfo.ScriptLineNumber))" }
finally {
    if ($db) { $db.Dispose() }
    $null = Invoke-ComandoPassaggio $master $null $togli
    $master.Dispose()
}
Write-Host "`n$($script:verdi) verdi, $($script:rossi) rossi$(if ($Guasto) { " (guasto $Guasto)" }). Cartella di lavoro: $lavoro"
exit [int]($script:rossi -gt 0)
