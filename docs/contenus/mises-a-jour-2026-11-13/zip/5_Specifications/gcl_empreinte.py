"""Empreintes de contrôle des classeurs GCL (algorithme de référence).
Structure : noms et ordre des feuilles + contenu de toutes les cellules verrouillées non vides.
Données   : contenu de toutes les cellules déverrouillées (cellules de saisie) non vides.
Feuilles exclues : 'Contrôle' et '_identite'. Hachage SHA-256, encodage UTF-8."""
import hashlib, unicodedata, datetime
EXCLUES = {'Contrôle', '_identite'}

import re
def _norm_formule(f):
    """Forme canonique d'une formule : sans guillemets simples autour des noms de feuilles,
    sans espaces et en majuscules hors des chaînes de caractères, sans préfixe _xlfn."""
    parts = re.split(r'("(?:[^"]|"")*")', f)
    out = []
    for i, p in enumerate(parts):
        if i % 2 == 1:
            out.append(p)
        else:
            p = re.sub(r"'((?:[^']|'')+)'!", lambda m: m.group(1).replace("''", "'") + '!', p)
            p = p.replace('_xlfn.', '')
            out.append(re.sub(r'\s+', '', p).upper())
    return ''.join(out)

def _norm(v):
    if isinstance(v, str) and v.startswith('='):
        return unicodedata.normalize('NFC', _norm_formule(v))
    if isinstance(v, bool):
        return 'TRUE' if v else 'FALSE'
    if isinstance(v, (int, float)):
        f = float(v)
        return str(int(f)) if f.is_integer() else format(f, '.15g')
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.isoformat()
    return unicodedata.normalize('NFC', str(v))

def empreintes(wb):
    s, d = hashlib.sha256(), hashlib.sha256()
    feuilles = [ws for ws in wb.worksheets if ws.title not in EXCLUES]
    s.update(('FEUILLES|' + '|'.join(ws.title for ws in feuilles) + '\n').encode())
    for ws in feuilles:
        for row in ws.iter_rows():
            for c in row:
                if c.value is None or (isinstance(c.value, str) and c.value == ''):
                    continue
                ligne = f'{ws.title}!{c.coordinate}={_norm(c.value)}\n'.encode()
                (s if c.protection.locked else d).update(ligne)
    return s.hexdigest(), d.hexdigest()

def cellules(wb):
    """Dictionnaire {(feuille, cellule): (verrouillée, valeur normalisée)} pour la comparaison cellule par cellule."""
    out = {}
    for ws in wb.worksheets:
        if ws.title in EXCLUES: continue
        for row in ws.iter_rows():
            for c in row:
                if c.value is None or c.value == '': continue
                out[(ws.title, c.coordinate)] = (c.protection.locked, _norm(c.value))
    return out
