"""
Aide automatique à la rédaction (section 8.1) — EN ATTENTE DE DÉCISION.

« Une aide automatique peut reformuler les réponses du fidèle en phrases claires et corriger l'orthographe. Elle
n'invente jamais un chiffre, un client, une promesse de commande ou une expérience. […] Le fidèle voit et approuve
chaque reformulation avant qu'elle entre dans son plan. »

Aucun service de reformulation n'est configuré sur la plateforme : la fonction est désactivée par défaut
(`DCL_ASSISTANT_REWORDING_ENABLED = False`) et AUCUNE implémentation n'est fournie. Le parcours d'approbation
(proposition, acceptation ou refus par le fidèle, reformulation annulée si la réponse change) est en place ; le
service retenu se branche en fournissant une classe `RewordingBackend` (chemin dans
`DCL_ASSISTANT_REWORDING_BACKEND`).

Garde-fou appliqué quel que soit le service : une proposition qui introduit un nombre absent de la réponse du
fidèle est écartée (elle « n'invente jamais un chiffre »).
"""

from __future__ import annotations

import re

from django.conf import settings
from django.utils.module_loading import import_string

from core.errors import ConflictError

DISABLED_MESSAGE = "L’aide automatique à la rédaction n’est pas encore activée sur la plateforme."


class RewordingBackend:
    """Interface d'un service de reformulation. `reformulate` rend le texte reformulé, sans rien ajouter."""

    name = "interface"

    def reformulate(self, text: str, *, field: str, language: str) -> str:  # pragma: no cover - interface
        raise NotImplementedError


def enabled() -> bool:
    return bool(getattr(settings, "DCL_ASSISTANT_REWORDING_ENABLED", False)) and bool(getattr(settings, "DCL_ASSISTANT_REWORDING_BACKEND", ""))


def get_backend() -> RewordingBackend:
    if not enabled():
        raise ConflictError(DISABLED_MESSAGE)
    backend = import_string(settings.DCL_ASSISTANT_REWORDING_BACKEND)()
    if not isinstance(backend, RewordingBackend):
        raise ConflictError(DISABLED_MESSAGE)
    return backend


_NUMBER = re.compile(r"\d+(?:[.,]\d+)?")


def _numbers(text: str) -> set[str]:
    return {n.replace(",", ".") for n in _NUMBER.findall(text.replace(" ", "").replace(" ", ""))}


def invents_numbers(original: str, proposal: str) -> bool:
    return bool(_numbers(proposal) - _numbers(original))
