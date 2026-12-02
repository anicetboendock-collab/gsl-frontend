"""
Normalisation des informations fournies par le client (audit securite F7).

L'agent utilisateur et les en-tetes d'adresse sont entierement controles par le
client : ils sont nettoyes AVANT toute ecriture (journal d'audit, jetons de
session, notifications, journaux applicatifs) afin d'ecarter l'injection de
journal (CR/LF, caracteres de controle), les caracteres de mise en forme
Unicode (bidi, largeur nulle) et le balisage. L'echappement a l'affichage reste
de mise (React, `html.escape` des e-mails) : ce module ne le remplace pas.

- `normalize_user_agent` : ASCII imprimable seulement (RFC 9110), sans `<`, `>`,
  ni controle, espaces reduits, longueur bornee ; `None` si rien ne reste.
- `normalize_ip` : adresse IPv4/IPv6 valide (port eventuel retire) ou `None`.
- `describe_device` : resume « Systeme / Navigateur » sans version, pour les
  messages destines a l'utilisateur (minimisation : pas d'empreinte detaillee).
"""
import ipaddress
import re
import unicodedata

USER_AGENT_MAX_LENGTH = 255
UNKNOWN_DEVICE = "Appareil inconnu"

_SPACES = re.compile(r"\s+")
# Caracteres retires de l'agent utilisateur en plus des non imprimables : balisage.
_UA_FORBIDDEN = frozenset("<>")


def clean_text(value: str | None, max_length: int) -> str | None:
    """Retire controles (Cc), formats (Cf : bidi, largeur nulle) et separateurs de ligne ; espaces reduits."""
    if not value:
        return None
    kept = []
    for ch in str(value):
        if ch in "\t\r\n\v\f":
            kept.append(" ")
        elif unicodedata.category(ch) not in {"Cc", "Cf", "Cs", "Co", "Cn", "Zl", "Zp"}:
            kept.append(ch)
    text = _SPACES.sub(" ", "".join(kept)).strip()[:max_length].strip()
    return text or None


def normalize_user_agent(value: str | None, max_length: int = USER_AGENT_MAX_LENGTH) -> str | None:
    if not value:
        return None
    # Un agent utilisateur valide est en ASCII imprimable : tout le reste est retire.
    ascii_only = "".join(ch if (" " <= ch <= "~" and ch not in _UA_FORBIDDEN) else (" " if ch in "\t\r\n" else "") for ch in str(value))
    return clean_text(ascii_only, max_length)


def normalize_ip(value: str | None) -> str | None:
    if not value:
        return None
    raw = str(value).strip()
    if len(raw) > 64:
        return None
    candidates = [raw]
    if raw.startswith("[") and "]" in raw:  # [IPv6]:port
        candidates.append(raw[1 : raw.index("]")])
    elif raw.count(":") == 1:  # IPv4:port
        candidates.append(raw.split(":", 1)[0])
    for candidate in candidates:
        try:
            return str(ipaddress.ip_address(candidate))
        except ValueError:
            continue
    return None


# Ordre significatif : les motifs les plus specifiques d'abord (Edge et Opera se declarent aussi « Chrome »,
# Chrome se declare aussi « Safari », Android se declare aussi « Linux », iOS aussi « Mac OS X »).
_BROWSERS = (
    (re.compile(r"\bEdg(e|A|iOS)?/"), "Edge"),
    (re.compile(r"\b(OPR|Opera|OPiOS)/"), "Opera"),
    (re.compile(r"\bSamsungBrowser/"), "Samsung Internet"),
    (re.compile(r"\b(Firefox|FxiOS)/"), "Firefox"),
    (re.compile(r"\b(Chrome|CriOS|Chromium)/"), "Chrome"),
    (re.compile(r"\bVersion/[\d.]+.*\bSafari/"), "Safari"),
    (re.compile(r"\bMSIE |\bTrident/"), "Internet Explorer"),
    (re.compile(r"^curl/", re.I), "curl"),
)
_SYSTEMS = (
    (re.compile(r"\bWindows\b"), "Windows"),
    (re.compile(r"\bAndroid\b"), "Android"),
    (re.compile(r"\b(iPhone|iPad|iPod)\b"), "iOS"),
    (re.compile(r"\bCrOS\b"), "ChromeOS"),
    (re.compile(r"\b(Macintosh|Mac OS X)\b"), "macOS"),
    (re.compile(r"\bLinux\b"), "Linux"),
)


def describe_device(user_agent: str | None) -> str:
    """« Windows / Chrome », « iOS / Safari »… ; « Appareil inconnu » si rien n'est reconnu."""
    ua = normalize_user_agent(user_agent)
    if not ua:
        return UNKNOWN_DEVICE
    system = next((name for pattern, name in _SYSTEMS if pattern.search(ua)), None)
    browser = next((name for pattern, name in _BROWSERS if pattern.search(ua)), None)
    if system and browser:
        return f"{system} / {browser}"
    return system or browser or UNKNOWN_DEVICE
