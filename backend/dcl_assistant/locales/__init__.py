"""
Textes de l'assistant par langue. Français seul pour l'instant (section 1.3) ; l'ordre de mise en service
des autres langues reste « À décider » (section 8.6). Une langue ajoutée n'a pas à tout traduire : toute
clé absente retombe sur le français.
"""

from importlib import import_module

DEFAULT_LANGUAGE = "fr"
# Codes prévus (ISO 639) : lingala, swahili, kikongo, tshiluba. Un code n'est servi que si son module existe.
PLANNED_LANGUAGES = {"ln": "lingala", "sw": "swahili", "kg": "kikongo", "lua": "tshiluba"}


def available_languages() -> list[str]:
    out = [DEFAULT_LANGUAGE]
    for code in PLANNED_LANGUAGES:
        try:
            import_module(f"dcl_assistant.locales.{code}")
        except ModuleNotFoundError:
            continue
        out.append(code)
    return out


def texts(language: str | None = None) -> dict[str, str]:
    base = dict(import_module(f"dcl_assistant.locales.{DEFAULT_LANGUAGE}").TEXTS)
    if language and language != DEFAULT_LANGUAGE and language in available_languages():
        base.update(import_module(f"dcl_assistant.locales.{language}").TEXTS)
    return base


def t(key: str, language: str | None = None, **values) -> str:
    text = texts(language).get(key, key)
    return text.format(**values) if values else text
