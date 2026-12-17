"""
CollaudoCodificaEsporta.py - collaudo dell'esportatore CodificaEsporta.py, senza database.

Dati inventati (nessuna voce vera). Con --master <cartella> rifa' anche la prova che decide sui
master veri letti da quella cartella: master -> tabelle -> esportazione = gli stessi byte.
I file si scrivono solo in una cartella temporanea nuova, che resta per l'ispezione.
Uscita 0 se tutti OK, 1 altrimenti.
"""
import argparse
import copy
import hashlib
import json
import os
import random
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True  # niente __pycache__ accanto agli script
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import CodificaEsporta as E  # noqa: E402

ok = 0
ko = 0


def prova(nome, cond, dettaglio=''):
    global ok, ko
    if cond:
        ok += 1
        print('OK  ' + nome)
    else:
        ko += 1
        print('KO  ' + nome + ((' - ' + dettaglio) if dettaglio else ''))


def master_inventato():
    """Due master piccoli, scritti come li scrivono le Fatture (impronte comprese)."""
    fasi = {
        'versione': '2099-01-01.1', 'impronta': '',
        'descrizione': 'Master di prova, voci inventate.',
        'fasi': [
            {'nome': 'Alfa', 'ambito': 'cantiere', 'inUso': True, 'attivita': [
                {'nome': 'Getto', 'inUso': True, 'origine': 'P1'},
                {'nome': 'scavo', 'inUso': True, 'origine': 'P1'},
                {'nome': 'Taglio è à', 'inUso': False, 'origine': 'P2'}]},
            {'nome': 'beta', 'ambito': 'cantiere', 'inUso': True, 'attivita': [
                {'nome': 'Getto', 'inUso': True, 'origine': 'P1'}]},
            {'nome': 'Gamma', 'ambito': 'urbanizzazione', 'inUso': True, 'attivita': [
                {'nome': 'Rete', 'inUso': True, 'origine': 'P3'}]},
            {'nome': 'Delta', 'ambito': 'generale', 'inUso': False, 'attivita': [
                {'nome': 'Varie', 'inUso': True, 'origine': 'P3'}]},
        ],
        'mappaElencoPrecedente': [{'da': 'X', 'regole': [{'se': 'a', 'allora': 'b'}], 'altrimenti': 'c',
                                   'revisione': 'r', 'nota': 'n'}],
    }
    b_f, imp_f = E.con_impronta(fasi, True)
    lav = {
        'versione': '2099-01-01.2', 'impronta': '', 'descrizione': 'Lavorazioni di prova.',
        'basatoSu': {'file': 'FasiAttivita.json', 'versione': fasi['versione'], 'impronta': imp_f},
        'lavorazioni': [
            {'codice': 'LAV00001', 'fasi': ['Alfa', 'beta'], 'attivita': 'Getto', 'nome': 'Getto di prova m³',
             'um': 'm³', 'tipo': 'Lavorazione', 'origine': 'P1', 'inUso': True},
            {'codice': 'LAV00002', 'fasi': ['Alfa'], 'attivita': 'scavo', 'nome': 'Scavo «a sezione»',
             'um': 'm²', 'tipo': 'Posa', 'origine': 'P1', 'inUso': False, 'sostituitaDa': 'LAV00003'},
            {'codice': 'LAV00003', 'fasi': ['Alfa'], 'attivita': 'scavo', 'nome': 'Scavo nuovo',
             'um': 'Kg', 'tipo': 'Fornitura', 'origine': 'P2', 'inUso': True},
            {'codice': 'LAV00004', 'fasi': ['Gamma'], 'attivita': 'Rete', 'nome': 'Rete "x"\tcon tab',
             'um': 'kg', 'tipo': 'Consumo', 'origine': 'P3', 'inUso': True},
        ],
    }
    b_l, _ = E.con_impronta(lav, False)
    return fasi, lav, b_f, b_l


def esegui_cli(args):
    p = subprocess.run([sys.executable, '-I', os.path.join(os.path.dirname(os.path.abspath(__file__)),
                        'CodificaEsporta.py')] + args, capture_output=True, text=True, encoding='utf-8')
    return p.returncode, p.stdout, p.stderr


def rosso(nome, tab, attesa):
    try:
        E.esporta(tab, TESTI)
        prova(nome, False, 'accettato')
    except E.DatiNonCoerenti as e:
        prova(nome, any(attesa in r for r in e.args[0]), '; '.join(e.args[0]))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--master', help='cartella dei master veri (solo lettura)')
    a = ap.parse_args()
    cartella = tempfile.mkdtemp(prefix='CollaudoCodificaEsporta')
    print('cartella di prova: ' + cartella)

    # A. al byte sui dati inventati
    fasi, lav, b_f, b_l = master_inventato()
    global TESTI
    tab, testi = E.tabelle_dal_master(json.loads(b_f.decode('utf-8')), json.loads(b_l.decode('utf-8')))
    TESTI = testi
    fb, r = E.esporta(tab, testi)
    prova('A1 FasiAttivita.json identico al byte', fb[E.FILE_FASI] == b_f)
    prova('A2 Lavorazioni.json identico al byte', fb[E.FILE_LAV] == b_l)
    prova('A3 a capo finale solo in FasiAttivita.json', b_f.endswith(b'\n') and not b_l.endswith(b'\n'))
    prova('A4 conteggi 4/6/4/5', (r['fasi'], r['attivita'], r['lavorazioni'], r['legami']) == (4, 6, 4, 5), str(r))
    prova('A5 basatoSu porta l\'impronta del FasiAttivita esportato',
          json.loads(fb[E.FILE_LAV])['basatoSu']['impronta'] == r['improntaFasi'])

    # B. l'ordine d'ingresso non conta
    t2 = copy.deepcopy(tab)
    rnd = random.Random(7)
    for k in ('fasi', 'attivita', 'lavorazioni'):
        rnd.shuffle(t2[k])
    for x in t2['lavorazioni']:
        x['fasi'].reverse()
    fb2, _ = E.esporta(t2, testi)
    prova('B1 righe rimescolate: stessi byte', fb2 == fb)
    t3 = copy.deepcopy(tab)
    t3['lavorazioni'][0]['codice'] = 'LAV00001 '  # char(8) col padding come lo legge il database
    t4 = copy.deepcopy(tab)
    t4['lavorazioni'][2]['fasi'] = 'Alfa'  # lista di uno resa stringa da ConvertTo-Json
    prova('B2 spazi in coda al codice e fasi come stringa: stessi byte',
          E.esporta(t3, testi)[0] == fb and E.esporta(t4, testi)[0] == fb)

    # C. nelMaster = false resta fuori; sostituitaDa solo dove c'e'
    t5 = copy.deepcopy(tab)
    t5['fasi'].append({'nome': 'Fuori', 'ambito': 'cantiere', 'inUso': True, 'nelMaster': False})
    t5['attivita'].append({'fase': 'Alfa', 'nome': 'Fuori', 'inUso': True, 'nelMaster': False, 'origine': 'P'})
    t5['lavorazioni'].append({'codice': 'LAV00009', 'attivita': 'Fuori', 'nome': 'x', 'um': 'm', 'tipo': 'Posa',
                              'origine': 'P', 'inUso': True, 'nelMaster': False, 'sostituitaDa': None,
                              'fasi': ['Fuori']})
    prova('C1 righe con nelMaster false: fuori, stessi byte', E.esporta(t5, testi)[0] == fb)
    lv = json.loads(fb[E.FILE_LAV])['lavorazioni']
    prova('C2 sostituitaDa solo nella riga che ce l\'ha', [('sostituitaDa' in x) for x in lv] == [False, True, False, False])
    prova('C3 ordine delle chiavi di una lavorazione',
          list(lv[1].keys()) == ['codice', 'fasi', 'attivita', 'nome', 'um', 'tipo', 'origine', 'inUso', 'sostituitaDa'])
    fs = json.loads(fb[E.FILE_FASI])['fasi']
    prova('C4 fasi per ambito poi per nome', [f['nome'] for f in fs] == ['Alfa', 'beta', 'Gamma', 'Delta'])
    prova('C5 Kg e kg restano distinti', [x['um'] for x in lv][2:] == ['Kg', 'kg'])

    # D. rossi voluti
    def con(mod):
        t = copy.deepcopy(tab)
        mod(t)
        return t
    rosso('D1 fase ripetuta', con(lambda t: t['fasi'].append(dict(t['fasi'][0]))), 'fase ripetuta')
    rosso('D2 ambito non previsto', con(lambda t: t['fasi'][0].update(ambito='altro')), 'ambito non previsto')
    rosso('D3 attivita\' di una fase che non c\'e\'', con(lambda t: t['attivita'][0].update(fase='Zeta')), 'di una fase che non c')
    rosso('D4 attivita\' ripetuta', con(lambda t: t['attivita'].append(dict(t['attivita'][0]))), 'attivita\' ripetuta')
    rosso('D5 codice ripetuto', con(lambda t: t['lavorazioni'].append(copy.deepcopy(t['lavorazioni'][0]))), 'codice ripetuto')
    rosso('D6 lavorazione senza fasi', con(lambda t: t['lavorazioni'][0].update(fasi=[])), 'senza fasi')
    rosso('D7 coppia fuori dal master', con(lambda t: t['lavorazioni'][0].update(fasi=['Gamma'])), 'coppia non nel master')
    rosso('D8 tipo non previsto', con(lambda t: t['lavorazioni'][0].update(tipo='Altro')), 'tipo non previsto')
    rosso('D9 sostituitaDa verso un codice che non c\'e\'', con(lambda t: t['lavorazioni'][0].update(sostituitaDa='LAV09999')), 'sostituitaDa')
    rosso('D10 coppia di una fase in maiuscolo diverso', con(lambda t: t['lavorazioni'][0].update(fasi=['alfa'])), 'coppia non nel master')
    rosso('D11 fase ripetuta nella lavorazione', con(lambda t: t['lavorazioni'][0].update(fasi=['Alfa', 'Alfa'])), 'fase ripetuta nella')

    # E. riga di comando: scrittura, file uguale, file diverso, sostituzione con archivio
    pt = os.path.join(cartella, 'tabelle.json')
    ps = os.path.join(cartella, 'testi.json')
    with open(pt, 'w', encoding='utf-8-sig') as fh:  # il BOM si deve ignorare
        json.dump(tab, fh, ensure_ascii=False)
    with open(ps, 'w', encoding='utf-8') as fh:
        json.dump(testi, fh, ensure_ascii=False)
    out = os.path.join(cartella, 'uscita')
    c, so, se = esegui_cli(['--tabelle', pt, '--testi', ps, '--uscita', out])
    giusti = c == 0 and open(os.path.join(out, E.FILE_FASI), 'rb').read() == b_f and \
        open(os.path.join(out, E.FILE_LAV), 'rb').read() == b_l
    prova('E1 riga di comando: uscita 0 e file identici', giusti, se)
    riass = json.loads(so.strip().splitlines()[-1]) if c == 0 else {}
    prova('E2 riassunto con gli SHA-256 dei file', riass.get('sha256Fasi') == hashlib.sha256(b_f).hexdigest())
    c, so, _ = esegui_cli(['--tabelle', pt, '--testi', ps, '--uscita', out])
    prova('E3 rilancio: uscita 0, file uguali', c == 0 and '"uguale"' in so)
    t6 = copy.deepcopy(testi)
    t6['lavorazioni']['versione'] = '2099-01-01.3'
    ps6 = os.path.join(cartella, 'testi6.json')
    with open(ps6, 'w', encoding='utf-8') as fh:
        json.dump(t6, fh, ensure_ascii=False)
    c, _, _ = esegui_cli(['--tabelle', pt, '--testi', ps6, '--uscita', out])
    prova('E4 file diverso senza --sostituisci: uscita 3, file intatto',
          c == 3 and open(os.path.join(out, E.FILE_LAV), 'rb').read() == b_l)
    c, _, _ = esegui_cli(['--tabelle', pt, '--testi', ps6, '--uscita', out, '--sostituisci'])
    prova('E5 --sostituisci senza --archivio: uscita 2', c == 2)
    arch = os.path.join(cartella, 'archivio')
    c, _, _ = esegui_cli(['--tabelle', pt, '--testi', ps6, '--uscita', out, '--sostituisci', '--archivio', arch])
    prova('E6 --sostituisci: copia di prima in archivio, file nuovo scritto',
          c == 0 and open(os.path.join(arch, E.FILE_LAV), 'rb').read() == b_l and
          json.loads(open(os.path.join(out, E.FILE_LAV), 'rb').read())['versione'] == '2099-01-01.3')
    ptb = os.path.join(cartella, 'tabelle_rotte.json')
    with open(ptb, 'w', encoding='utf-8') as fh:
        json.dump(con(lambda t: t['lavorazioni'][0].update(fasi=[])), fh)
    c, _, se = esegui_cli(['--tabelle', ptb, '--testi', ps, '--uscita', os.path.join(cartella, 'u2')])
    prova('E7 dati non coerenti: uscita 1 e niente scritto', c == 1 and not os.path.exists(os.path.join(cartella, 'u2')), se)

    # F. sui master veri, solo lettura
    if a.master:
        bf = open(os.path.join(a.master, E.FILE_FASI), 'rb').read()
        bl = open(os.path.join(a.master, E.FILE_LAV), 'rb').read()
        tv, sv = E.tabelle_dal_master(json.loads(bf.decode('utf-8')), json.loads(bl.decode('utf-8')))
        fv, rv = E.esporta(tv, sv)
        prova('F1 master vero: FasiAttivita.json identico al byte', fv[E.FILE_FASI] == bf)
        prova('F2 master vero: Lavorazioni.json identico al byte', fv[E.FILE_LAV] == bl)
        print('    conteggi: fasi %(fasi)d, attivita %(attivita)d, lavorazioni %(lavorazioni)d, legami %(legami)d' % rv)
        print('    SHA-256: %s / %s' % (rv['sha256Fasi'], rv['sha256Lavorazioni']))

    print('\n%d OK, %d KO' % (ok, ko))
    return 0 if ko == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
