"""
CodificaEsporta.py - scrive i due master della codifica (FasiAttivita.json e Lavorazioni.json)
dalle tabelle del database, quando l'originale di fasi, attivita' e lavorazioni e' il database.

Ingressi (file JSON, letti in UTF-8; il BOM se c'e' si ignora):
  --tabelle  le tabelle nella forma di Export-TabelleCodifica (Codifica.psm1), cioe' quella che
             CodificaConfronta.ps1 scrive con -Salva:
             {fasi:[{nome,ambito,inUso,nelMaster}],
              attivita:[{fase,nome,inUso,nelMaster,origine}],
              lavorazioni:[{codice,attivita,nome,um,tipo,origine,inUso,nelMaster,sostituitaDa,fasi:[...]}]}
  --testi    i testi che non stanno nelle righe (tabella codifica.Testi e codifica.Versioni):
             {fasiAttivita:{versione,descrizione,mappaElencoPrecedente},
              lavorazioni:{versione,descrizione,fileFasi}}

Uscita: i due file nella cartella --uscita. Il testo e' quello degli script delle Fatture:
json.dumps(d, ensure_ascii=False, indent=2), UTF-8 senza BOM, con un a capo finale solo in
FasiAttivita.json. L'impronta e' lo SHA-256 dello stesso testo con impronta = ''.
Lavorazioni.json porta in basatoSu file, versione e impronta del FasiAttivita.json appena fatto.

Ordine (lo stesso dei master scritti a mano, che il collaudo al byte controlla):
  fasi per ambito (cantiere, urbanizzazione, generale), poi per nome senza maiuscole;
  attivita' di una fase per nome senza maiuscole; lavorazioni per codice;
  fasi di una lavorazione per nome senza maiuscole. A parita' decide il confronto binario.
Si esportano solo le righe con nelMaster = true. sostituitaDa compare solo dove c'e'.

Non sovrascrive: se nella cartella d'uscita c'e' gia' un file con lo stesso nome e contenuto
diverso si ferma, a meno di --sostituisci con --archivio (la copia di prima va li', poi si scrive).

Uscite: 0 fatto; 1 dati non coerenti; 2 parametri o file; 3 un file c'e' gia' ed e' diverso.
Alla fine stampa una riga JSON col riassunto (righe, versioni, impronte, SHA-256 dei file).
"""
import argparse
import hashlib
import json
import os
import shutil
import sys

AMBITI = ('cantiere', 'urbanizzazione', 'generale')
TIPI = ('Lavorazione', 'Fornitura', 'Posa', 'Consumo')
FILE_FASI = 'FasiAttivita.json'
FILE_LAV = 'Lavorazioni.json'


class DatiNonCoerenti(Exception):
    pass


def testo(d):
    """Il testo dei master, come negli script delle Fatture."""
    return json.dumps(d, ensure_ascii=False, indent=2)


def con_impronta(d, a_capo):
    """Restituisce (byte del file, impronta) con l'impronta calcolata a impronta vuota."""
    d['impronta'] = ''
    imp = hashlib.sha256((testo(d) + ('\n' if a_capo else '')).encode('utf-8')).hexdigest()
    d['impronta'] = imp
    return (testo(d) + ('\n' if a_capo else '')).encode('utf-8'), imp


def chiave_nome(s):
    return (s.casefold(), s)


def lista(v):
    """fasi di una lavorazione: lista; ConvertTo-Json puo' rendere una lista di uno come stringa."""
    if v is None:
        return []
    if isinstance(v, str):
        return [v]
    return list(v)


def costruisci(tabelle, testi):
    """Dalle tabelle e dai testi ai due dizionari dei master (senza impronte). Controlla la coerenza."""
    err = []
    fasi = [f for f in tabelle.get('fasi', []) if f.get('nelMaster')]
    att = [a for a in tabelle.get('attivita', []) if a.get('nelMaster')]
    lav = [x for x in tabelle.get('lavorazioni', []) if x.get('nelMaster')]

    nomi_fasi = {}
    for f in fasi:
        if f['nome'] in nomi_fasi:
            err.append("fase ripetuta: '%s'" % f['nome'])
        if f.get('ambito') not in AMBITI:
            err.append("fase '%s': ambito non previsto '%s'" % (f['nome'], f.get('ambito')))
        nomi_fasi[f['nome']] = f
    att_di = {n: [] for n in nomi_fasi}
    coppie = set()
    for a in att:
        if a['fase'] not in nomi_fasi:
            err.append("attivita' '%s' di una fase che non c'e': '%s'" % (a['nome'], a['fase']))
            continue
        if (a['fase'], a['nome']) in coppie:
            err.append("attivita' ripetuta: '%s | %s'" % (a['fase'], a['nome']))
        coppie.add((a['fase'], a['nome']))
        att_di[a['fase']].append(a)

    codici = set()
    for x in lav:
        c = x['codice'].strip()
        if c in codici:
            err.append("codice ripetuto: %s" % c)
        codici.add(c)
    for x in lav:
        c = x['codice'].strip()
        fs = lista(x.get('fasi'))
        if not fs:
            err.append("%s senza fasi" % c)
        if len(set(fs)) != len(fs):
            err.append("%s: fase ripetuta nella lavorazione" % c)
        for f in fs:
            if (f, x['attivita']) not in coppie:
                err.append("%s: coppia non nel master '%s | %s'" % (c, f, x['attivita']))
        if x.get('tipo') not in TIPI:
            err.append("%s: tipo non previsto '%s'" % (c, x.get('tipo')))
        s = (x.get('sostituitaDa') or '').strip()
        if s and s not in codici:
            err.append("%s: sostituitaDa %s non c'e'" % (c, s))
    if err:
        raise DatiNonCoerenti(err)

    ord_amb = {a: i for i, a in enumerate(AMBITI)}
    fasi_ord = sorted(fasi, key=lambda f: (ord_amb[f['ambito']],) + chiave_nome(f['nome']))
    tf = testi['fasiAttivita']
    d_fasi = {
        'versione': tf['versione'],
        'impronta': '',
        'descrizione': tf['descrizione'],
        'fasi': [
            {
                'nome': f['nome'],
                'ambito': f['ambito'],
                'inUso': bool(f['inUso']),
                'attivita': [
                    {'nome': a['nome'], 'inUso': bool(a['inUso']), 'origine': a.get('origine')}
                    for a in sorted(att_di[f['nome']], key=lambda a: chiave_nome(a['nome']))
                ],
            }
            for f in fasi_ord
        ],
        'mappaElencoPrecedente': tf['mappaElencoPrecedente'],
    }

    righe = []
    for x in sorted(lav, key=lambda x: x['codice'].strip()):
        r = {
            'codice': x['codice'].strip(),
            'fasi': sorted(lista(x.get('fasi')), key=chiave_nome),
            'attivita': x['attivita'],
            'nome': x['nome'],
            'um': x['um'],
            'tipo': x['tipo'],
            'origine': x.get('origine'),
            'inUso': bool(x['inUso']),
        }
        s = (x.get('sostituitaDa') or '').strip()
        if s:
            r['sostituitaDa'] = s
        righe.append(r)
    tl = testi['lavorazioni']
    d_lav = {
        'versione': tl['versione'],
        'impronta': '',
        'descrizione': tl['descrizione'],
        'basatoSu': {'file': tl.get('fileFasi', FILE_FASI), 'versione': tf['versione'], 'impronta': ''},
        'lavorazioni': righe,
    }
    return d_fasi, d_lav


def esporta(tabelle, testi):
    """Restituisce {nome file: byte} e il riassunto."""
    d_fasi, d_lav = costruisci(tabelle, testi)
    b_fasi, imp_fasi = con_impronta(d_fasi, True)
    d_lav['basatoSu']['impronta'] = imp_fasi
    b_lav, imp_lav = con_impronta(d_lav, False)
    riassunto = {
        'fasi': len(d_fasi['fasi']),
        'attivita': sum(len(f['attivita']) for f in d_fasi['fasi']),
        'lavorazioni': len(d_lav['lavorazioni']),
        'legami': sum(len(x['fasi']) for x in d_lav['lavorazioni']),
        'versioneFasi': d_fasi['versione'], 'improntaFasi': imp_fasi,
        'versioneLavorazioni': d_lav['versione'], 'improntaLavorazioni': imp_lav,
        'sha256Fasi': hashlib.sha256(b_fasi).hexdigest(),
        'sha256Lavorazioni': hashlib.sha256(b_lav).hexdigest(),
    }
    return {FILE_FASI: b_fasi, FILE_LAV: b_lav}, riassunto


def tabelle_dal_master(d_fasi, d_lav):
    """Le tabelle come le lascia un carico dai file (stessa forma di Export-TabelleCodifica), e i testi.
    Serve al collaudo al byte: master -> tabelle -> esportazione deve ridare gli stessi byte."""
    tab = {'fasi': [], 'attivita': [], 'lavorazioni': []}
    for f in d_fasi['fasi']:
        tab['fasi'].append({'nome': f['nome'], 'ambito': f['ambito'], 'inUso': f['inUso'], 'nelMaster': True})
        for a in f['attivita']:
            tab['attivita'].append({'fase': f['nome'], 'nome': a['nome'], 'inUso': a['inUso'],
                                    'nelMaster': True, 'origine': a.get('origine')})
    for x in d_lav['lavorazioni']:
        tab['lavorazioni'].append({'codice': x['codice'], 'attivita': x['attivita'], 'nome': x['nome'],
                                   'um': x['um'], 'tipo': x['tipo'], 'origine': x.get('origine'),
                                   'inUso': x['inUso'], 'nelMaster': True,
                                   'sostituitaDa': x.get('sostituitaDa'), 'fasi': list(x['fasi'])})
    testi = {
        'fasiAttivita': {'versione': d_fasi['versione'], 'descrizione': d_fasi['descrizione'],
                         'mappaElencoPrecedente': d_fasi['mappaElencoPrecedente']},
        'lavorazioni': {'versione': d_lav['versione'], 'descrizione': d_lav['descrizione'],
                        'fileFasi': d_lav['basatoSu']['file']},
    }
    return tab, testi


def leggi_json(percorso):
    with open(percorso, 'rb') as fh:
        return json.loads(fh.read().decode('utf-8-sig'))


def scrivi(file_byte, uscita, sostituisci, archivio):
    """Scrive i file. Un file uguale resta com'e'; uno diverso ferma, o va in archivio con --sostituisci."""
    os.makedirs(uscita, exist_ok=True)
    esito = {}
    for nome, b in file_byte.items():
        p = os.path.join(uscita, nome)
        if os.path.exists(p):
            with open(p, 'rb') as fh:
                vecchi = fh.read()
            if vecchi == b:
                esito[nome] = 'uguale'
                continue
            if not sostituisci:
                return 3, {nome: 'esiste ed e\' diverso: niente scritto per questo file'}
            os.makedirs(archivio, exist_ok=True)
            dest = os.path.join(archivio, nome)
            if os.path.exists(dest):
                return 3, {nome: 'in archivio c\'e\' gia\' un file con questo nome: niente scritto'}
            shutil.copy2(p, dest)
            esito[nome] = 'sostituito, copia di prima in archivio'
        else:
            esito[nome] = 'nuovo'
        with open(p, 'wb') as fh:
            fh.write(b)
    return 0, esito


def main(argv=None):
    ap = argparse.ArgumentParser(description='Esporta i due master della codifica dalle tabelle.')
    ap.add_argument('--tabelle', required=True)
    ap.add_argument('--testi', required=True)
    ap.add_argument('--uscita', required=True)
    ap.add_argument('--sostituisci', action='store_true')
    ap.add_argument('--archivio')
    a = ap.parse_args(argv)
    if a.sostituisci and not a.archivio:
        print('--sostituisci vuole --archivio', file=sys.stderr)
        return 2
    try:
        tabelle = leggi_json(a.tabelle)
        testi = leggi_json(a.testi)
    except (OSError, ValueError) as e:
        print('file non leggibile: %s' % e, file=sys.stderr)
        return 2
    try:
        file_byte, riassunto = esporta(tabelle, testi)
    except DatiNonCoerenti as e:
        for r in e.args[0]:
            print('NON COERENTE: ' + r, file=sys.stderr)
        return 1
    except (KeyError, TypeError) as e:
        print('forma dei dati non prevista: %s' % e, file=sys.stderr)
        return 2
    codice, esito = scrivi(file_byte, a.uscita, a.sostituisci, a.archivio)
    riassunto['file'] = esito
    print(json.dumps(riassunto, ensure_ascii=False))
    return codice


if __name__ == '__main__':
    sys.exit(main())
