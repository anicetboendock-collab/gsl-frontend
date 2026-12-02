"""
Couche d'integration du logiciel comptable (Partie E §5).

La comptabilite de l'Incubateur est tenue dans la solution locale d'Achile : la plateforme ne la
recree pas. Elle s'y connecte au travers de cette interface, independante du mode d'echange qui sera
convenu avec Achile (API de preference, echange de fichiers automatise a defaut ; voir
docs/integration/note-integration-comptable-achile.md). Changer de mode = ajouter une implementation,
sans toucher au reste du module.

Contrat d'un connecteur :
- `pull(cursor)` : ecritures (avec les quatre axes analytiques), budgets et comptes modifies depuis
  le curseur ; renvoie le curseur suivant (synchronisation au moins quotidienne, idempotente) ;
- `push(operation)` : transmet une operation validee de la plateforme (engagement valide, paiement,
  recette) des sa validation (« immediatement si le logiciel le permet ») ;
- `fetch_totals(as_of)` : totaux par convention calcules PAR LE LOGICIEL, compares chaque jour aux
  totaux de la plateforme (rapport de concordance) ;
- `health()` : etat de la liaison.

Regle de source unique (« saisie une seule fois ») : une operation nee dans le circuit de la
plateforme est transmise au logiciel ; son echo dans le logiciel porte `platform_ref` et n'est
jamais compte une seconde fois. Une ecriture nee dans le logiciel (frais bancaires, paie...) est lue
et affichee sans etre ressaisie.
"""

import abc
import datetime
from dataclasses import dataclass, field
from decimal import Decimal


class ConnectorError(Exception):
    """Liaison indisponible ou reponse invalide : la synchronisation est marquee en echec, rien n'est perdu."""


@dataclass
class EntryDTO:
    """Ecriture comptable telle que transmise par le logiciel."""

    external_id: str
    entry_date: datetime.date
    account_code: str
    label: str
    direction: str  # ENCAISSEMENT | DECAISSEMENT | AUTRE
    amount: Decimal
    currency: str
    journal_code: str = ""
    counterpart_account_code: str = ""
    rate_value: Decimal | None = None
    source_code: str = ""
    project_code: str = ""
    budget_line_code: str = ""
    nature_code: str = ""
    piece_reference: str = ""
    status_label: str = ""
    platform_ref: str = ""
    raw: dict = field(default_factory=dict)


@dataclass
class BudgetDTO:
    source_code: str
    budget_line_code: str
    amount: Decimal
    currency: str


@dataclass
class AccountDTO:
    code: str
    name: str
    kind: str  # BANK | MOBILE_MONEY | CASH
    currency: str
    syscohada_account: str = ""
    institution: str = ""


@dataclass
class PullResult:
    entries: list[EntryDTO] = field(default_factory=list)
    budgets: list[BudgetDTO] = field(default_factory=list)
    accounts: list[AccountDTO] = field(default_factory=list)
    next_cursor: str = ""
    errors: list[str] = field(default_factory=list)
    # Echange de fichiers : fichiers lus (empreinte, nom, lignes, erreurs), jamais importes deux fois.
    files: list[dict] = field(default_factory=list)


@dataclass
class OperationDTO:
    """Operation validee de la plateforme, transmise au logiciel comptable."""

    object_type: str  # EXPENSE_COMMITMENT | EXPENSE_PAYMENT | RECEIPT
    object_id: str
    reference: str
    operation_date: datetime.date
    label: str
    amount: Decimal
    currency: str
    rate_value: Decimal
    amount_convention: Decimal
    direction: str
    source_code: str
    dispositif_code: str
    project_code: str
    budget_line_code: str
    nature_code: str
    account_code: str
    pieces: list[dict] = field(default_factory=list)

    def as_payload(self) -> dict:
        return {k: (str(v) if isinstance(v, Decimal | datetime.date) else v) for k, v in self.__dict__.items()}


@dataclass
class PushResult:
    status: str  # SENT | QUEUED | FAILED
    external_id: str = ""
    error: str = ""


@dataclass
class ConventionTotals:
    source_code: str
    currency: str
    received: Decimal
    disbursed: Decimal
    budget: Decimal | None = None


@dataclass
class Health:
    ok: bool
    message: str
    details: dict = field(default_factory=dict)


class AccountingConnector(abc.ABC):
    code: str = ""
    label: str = ""
    # Vrai : le connecteur peut recevoir une operation des sa validation (sinon : file d'attente quotidienne).
    supports_realtime_push: bool = False

    @abc.abstractmethod
    def pull(self, cursor: str) -> PullResult: ...

    @abc.abstractmethod
    def push(self, operation: OperationDTO) -> PushResult: ...

    @abc.abstractmethod
    def fetch_totals(self, as_of: datetime.date) -> list[ConventionTotals]: ...

    @abc.abstractmethod
    def health(self) -> Health: ...
