"""Extrait des 12 TDR (texte) les rubriques propres a chaque guichet et les rubriques communes."""

import glob
import json
import re
import sys

SRC = sys.argv[1]
OUT = sys.argv[2]


def clean(s: str) -> str:
    s = re.sub(r"\s+", " ", s).strip()
    s = s.replace(" — ", ", ").replace("—", ", ").replace("–", "-")
    s = re.sub(r"\s+,", ",", s)
    s = re.sub(r"(\w)- (\w)", r"\1-\2", s)
    s = re.sub(r"(?<![A-Za-z])PME\b", "MPME", s)
    return s


def paragraphs(block: str) -> list[str]:
    return [clean(p) for p in re.split(r"\n\s*\n", block) if clean(p)]


def bullets(block: str) -> list[str]:
    items = re.split(r"\n\s*•\s*", "\n" + block)
    return [clean(i) for i in items if clean(i)]


def numbered(block: str) -> list[str]:
    items = re.split(r"\n\s*\d+\.\s+", "\n" + block)
    return [clean(i) for i in items[1:] if clean(i)]


def table(block: str, header_re: str) -> list[list[str]]:
    lines = block.split("\n")
    hi = next(i for i, line in enumerate(lines) if re.search(header_re, line))
    header = lines[hi]
    # positions des colonnes : debut de chaque libelle d'en-tete
    cols = [m.start() for m in re.finditer(r"\S+(?: \S+)*", header)]
    rows, cur = [], None
    for line in lines[hi + 1 :]:
        if not line.strip():
            if cur:
                rows.append(cur)
                cur = None
            continue
        cells = []
        for k, c in enumerate(cols):
            start = c - 2 if k else 0
            end = cols[k + 1] - 2 if k + 1 < len(cols) else len(line)
            cells.append(line[max(start, 0) : end] if len(line) > start else "")
        cur = cur or ["" for _ in cols]
        for k, v in enumerate(cells):
            cur[k] += " " + v
    if cur:
        rows.append(cur)
    out = []
    for r in rows:
        r = [clean(x) for x in r]
        if any(r):
            out.append(r)
    return out


data = {"source": "Termes de référence des 12 guichets (TDR-GCL-<SIGLE>-2026, version octobre 2026)", "guichets": {}}
common = None
for path in sorted(glob.glob(f"{SRC}/TDR-GCL-*-2026.txt")):
    raw = open(path, encoding="utf-8").read().replace("\f", "")
    raw = re.sub(r"(?m)^Page \d+ / \d+\s*$", "", raw)
    code = re.search(r"TDR-GCL-([A-Z]+)-2026", path).group(1)
    version = re.search(r"Version\s+(.+)", raw).group(1).strip()
    parts = re.split(r"(?m)^(\d{1,2})\. ([A-ZÉ][^\n]+)$", raw)
    s = {parts[i]: parts[i + 2] for i in range(1, len(parts), 3)}
    titles = {parts[i]: parts[i + 1].strip() for i in range(1, len(parts), 3)}
    pub = s["7"]
    ent = pub.split("Entreprises et institutions", 1)[1]
    sous = table(s["5"], r"Sous-guichet")
    six = s["6"]
    if "indicatives" in titles["6"]:
        intro, _, rest = six.partition("\n    1.")
        probs = numbered("\n    1." + rest)
        prob_intro = clean(intro)
    else:
        probs, prob_intro = [], clean(six)
    g = {
        "reference": f"TDR-GCL-{code}-2026",
        "version": version,
        "contexte": paragraphs(s["2"]),
        "objectifs": bullets(s["4"]),
        "sousGuichets": [{"nom": r[0], "objectif": r[1], "exemples": r[2]} for r in sous],
        "problematiquesIntro": prob_intro,
        "problematiquesIndicatives": probs,
        "entreprisesConcernees": clean(ent),
    }
    if code == "DSEC":
        disp = s["11"].split("Dispositions particulières du guichet DSEC", 1)[1]
        g["dispositionsParticulieres"] = paragraphs(disp)
    data["guichets"][f"GCL-{code}"] = g
    if common is None and code != "DSEC":
        nine = s["9"]
        laureats_block, _, gratuit = nine.partition("L'inscription")
        common = {
            "fonctionnement": [{"etape": r[0], "texte": r[1]} for r in table(s["8"], r"Étape")],
            "laureats": bullets(laureats_block),
            "gratuite": clean("L'inscription" + gratuit),
            "engagementsEntreprises": bullets(s["10"]),
            "calendrier": clean(s["12"]),
            "participer": [{"profil": r[0], "demarche": r[1]} for r in table(s["13"].split("Contact :")[0], r"Vous êtes")],
        }
data["commun"] = common
json.dump(data, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("ok", len(data["guichets"]))
