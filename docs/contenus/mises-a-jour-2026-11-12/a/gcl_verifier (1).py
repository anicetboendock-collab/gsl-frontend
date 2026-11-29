"""Vérification d'un classeur déposé par rapport à l'original conservé par la plateforme (référence)."""
import sys
from openpyxl import load_workbook
from gcl_empreinte import empreintes, cellules

def verifier(original, depose):
    wo, wd = load_workbook(original), load_workbook(depose)
    rapport = {'id_original': wo['_identite']['B1'].value if '_identite' in wo.sheetnames else None,
               'id_depose': wd['_identite']['B1'].value if '_identite' in wd.sheetnames else None}
    so, do_ = empreintes(wo); sd, dd = empreintes(wd)
    rapport['structure_conforme'] = (so == sd)
    rapport['donnees_identiques'] = (do_ == dd)
    co, cd = cellules(wo), cellules(wd)
    ecarts = []
    for k in sorted(set(co) | set(cd)):
        a, b = co.get(k), cd.get(k)
        if a == b: continue
        verrou = (a or b)[0]
        ecarts.append({'feuille': k[0], 'cellule': k[1], 'nature': 'STRUCTURE' if verrou else 'DONNEE',
                       'avant': a[1] if a else None, 'apres': b[1] if b else None})
    rapport['ecarts'] = ecarts
    return rapport

if __name__ == '__main__':
    r = verifier(sys.argv[1], sys.argv[2])
    print('Identifiant :', r['id_depose'], '| structure conforme :', r['structure_conforme'], '| données identiques :', r['donnees_identiques'])
    for e in r['ecarts']:
        print(f"{e['nature']:9} {e['feuille']}!{e['cellule']} : {e['avant']!r} -> {e['apres']!r}")
