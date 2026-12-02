"""Schemas de reponse OpenAPI des routes /tco (documentation uniquement, jamais utilises pour rendre)."""

from rest_framework import serializers

from core.openapi import doc_serializer
from tco.models import Currency, DossierStatus, RateSource, ReviewDecision, TcoTab, TcoTool

TAG_TCO = "Calculateurs TCO"
TAG_TCO_ADMIN = "Calculateurs TCO - Administration"
PAY_VALUES = ["USD", "CDF_fixe", "CDF_indexe"]

BLOCKS_HELP = (
    "Blocs d'affichage communs au front et au PDF, dans l'ordre : `heading` {text} ; `verdict` {tone: ok|ko|neutral, text} ; "
    "`paragraph` {text, tone?} ; `formula` {text} (texte brut, indices Unicode) ; `kpis` {items: [{label, value (nombre ou null), unit, "
    "tone?}]} ; `table` {columns: [texte], rows: [[texte]]} ; `list` {items: [texte]} ; `stacked-bars` {title?, categories: [{key, label, "
    "color}], series: [{label, sublabel?, values: {cle: nombre}, total, note?, highlight?}]} ; `line-chart` {xLabel, yLabel, lines: "
    "[{label, points: [[x, y]], style: solid|dashed, color}], markers: [{x, label}], bands: [{from, to, label}]} ; `gauge` {label, value, "
    "threshold, segments: [{label, value, color}]} ; `note` {text}. Couleurs : navy, navy-2, copper, copper-2, copper-3, malachite, "
    "alert, violet, slate, blue. Aucun HTML."
)

ToolTab = doc_serializer("TcoToolTab", {"tab": serializers.ChoiceField(choices=TcoTab.values), "label": serializers.CharField()})
Tool = doc_serializer(
    "TcoToolAccess",
    {"tool": serializers.ChoiceField(choices=TcoTool.values), "label": serializers.CharField(), "tabs": ToolTab(many=True)},
    "Outil accessible a l'appelant et ses onglets.",
)

Finances = doc_serializer(
    "TcoFinances",
    {
        "r": serializers.FloatField(help_text="Taux d'actualisation, % par an (0 a 80)."),
        "g": serializers.FloatField(help_text="Inflation des couts importes (g_i), % par an (0 a 80)."),
        "gl": serializers.FloatField(
            help_text="Inflation des couts locaux (g_l), % par an (0 a 80) ; absente a la saisie, elle reprend `g`.", required=False
        ),
        "pay": serializers.ChoiceField(choices=PAY_VALUES, help_text="Paiement de l'offre locale."),
        "dep": serializers.FloatField(help_text="Depreciation attendue du CDF, % par an (0 a 200), utilisee si `pay` = CDF_fixe."),
    },
    "Parametres financiers communs a tous les onglets. Le taux de change n'intervient pas dans le calcul.",
)

Rate = doc_serializer(
    "TcoExchangeRate",
    {
        "id": serializers.UUIDField(),
        "date": serializers.DateField(),
        "rate": serializers.CharField(help_text='CDF pour 1 USD, decimal en chaine (ex. "2850.5").'),
        "source": serializers.ChoiceField(choices=RateSource.values),
        "sourceLabel": serializers.CharField(),
        "note": serializers.CharField(allow_blank=True),
        "createdAt": serializers.DateTimeField(),
    },
    "Taux de change BCC date.",
)
RateList = doc_serializer(
    "TcoExchangeRateList",
    {"latest": Rate(allow_null=True, help_text="Taux le plus recent, utilise par defaut."), "items": Rate(many=True)},
)

FormBundle = doc_serializer(
    "TcoForm",
    {
        "tool": serializers.ChoiceField(choices=TcoTool.values),
        "tab": serializers.ChoiceField(choices=TcoTab.values),
        "schema": serializers.JSONField(
            help_text=(
                "Schema du formulaire : {tool, tab, toolLabel, tabLabel, title, intro, warning?, sections: [{id, title, lead, kind: "
                "fields|matrix, path, fields | (columns, groups: [{title, fields}]), visibleWhen?}], presets: [{id, label, hint?, path, values, "
                "visibleWhen?}], variants: [{id, label}], financeFields: [Field]}. Field = {key, label, type: number|text|select, monetary, "
                "hint?, unit?, step?, min?, max?, options?: [{value, label}], range?: {lo, hi, source, note?}, placeholder?, visibleWhen?}. "
                'visibleWhen = {field: "settings.nat", equals: "serv"}.'
            )
        ),
        "blank": serializers.JSONField(help_text="Saisie vierge normalisee : {settings: {...}, <matrice>: [{...}]}."),
        "examples": serializers.JSONField(help_text="Exemples du prototype par variante : {default: ...} ou {bien: ..., serv: ...} (ETU)."),
        "financesDefault": Finances(),
        "paramsVersion": serializers.IntegerField(help_text="Version des parametres de reference actifs."),
    },
    "Tout ce qu'il faut au front generique pour afficher et pre-remplir un onglet.",
)

Calculation = doc_serializer(
    "TcoCalculation",
    {
        "results": serializers.JSONField(help_text="Valeurs numeriques detaillees (USD), propres a chaque onglet."),
        "rows": serializers.JSONField(help_text="Lignes de resultats [[libelle, valeur, unite]] (section RESULTATS du CSV)."),
        "report": serializers.JSONField(help_text=BLOCKS_HELP),
        "hypotheses": serializers.JSONField(help_text="Hypotheses normalisees, telles que saisies (devise de saisie)."),
        "finances": Finances(),
        "currency": serializers.ChoiceField(choices=Currency.values),
        "paramsVersion": serializers.IntegerField(),
        "exchangeRate": Rate(allow_null=True),
    },
    "Resultat d'un calcul (apercu sans enregistrement). Montants des resultats en USD.",
)

Signature = doc_serializer(
    "TcoSignature",
    {
        "versionNumber": serializers.IntegerField(),
        "signerName": serializers.CharField(),
        "signerOrganisation": serializers.CharField(allow_blank=True),
        "signedAt": serializers.DateTimeField(),
        "fingerprint": serializers.CharField(),
        "declaration": serializers.CharField(),
    },
)

VersionSummary = doc_serializer(
    "TcoVersionSummary",
    {
        "id": serializers.UUIDField(),
        "number": serializers.IntegerField(),
        "createdAt": serializers.DateTimeField(),
        "createdBy": serializers.UUIDField(),
        "authorName": serializers.CharField(),
        "authorOrganisation": serializers.CharField(allow_blank=True),
        "note": serializers.CharField(allow_blank=True),
        "currency": serializers.ChoiceField(choices=Currency.values),
        "exchangeRate": serializers.JSONField(allow_null=True, help_text="Instantane {id, rate, date, source} ou null."),
        "paramsVersion": serializers.IntegerField(),
        "fingerprint": serializers.CharField(),
        "changesCount": serializers.IntegerField(),
        "signature": Signature(allow_null=True),
    },
)

Version = doc_serializer(
    "TcoVersion",
    {
        **{name: field for name, field in VersionSummary._declared_fields.items()},
        "hypotheses": serializers.JSONField(),
        "finances": Finances(),
        "results": Calculation(help_text="results, rows et report tels que calcules a l'enregistrement."),
        "changes": serializers.JSONField(help_text="[{path, label, old, new}] par rapport a la version precedente."),
    },
    "Version complete et figee d'un dossier.",
)

Review = doc_serializer(
    "TcoReview",
    {
        "versionNumber": serializers.IntegerField(),
        "decision": serializers.ChoiceField(choices=ReviewDecision.values),
        "comment": serializers.CharField(allow_blank=True),
        "decidedByName": serializers.CharField(),
        "createdAt": serializers.DateTimeField(),
    },
)

DossierSummary = doc_serializer(
    "TcoDossierSummary",
    {
        "id": serializers.UUIDField(),
        "tool": serializers.ChoiceField(choices=TcoTool.values),
        "tab": serializers.ChoiceField(choices=TcoTab.values),
        "toolLabel": serializers.CharField(),
        "tabLabel": serializers.CharField(),
        "title": serializers.CharField(),
        "status": serializers.ChoiceField(choices=DossierStatus.values),
        "ownerId": serializers.UUIDField(),
        "ownerName": serializers.CharField(),
        "applicationId": serializers.UUIDField(allow_null=True),
        "latestVersionNumber": serializers.IntegerField(allow_null=True),
        "submittedAt": serializers.DateTimeField(allow_null=True),
        "createdAt": serializers.DateTimeField(),
        "updatedAt": serializers.DateTimeField(),
    },
)

DossierDetail = doc_serializer(
    "TcoDossier",
    {
        **{name: field for name, field in DossierSummary._declared_fields.items()},
        "versionsCount": serializers.IntegerField(),
        "latestVersion": Version(allow_null=True),
        "signatures": Signature(many=True),
        "reviews": Review(many=True),
        "canEdit": serializers.BooleanField(help_text="Le porteur peut enregistrer une version (brouillon ou correction demandee)."),
        "canSubmit": serializers.BooleanField(),
        "canComment": serializers.BooleanField(),
        "canDecide": serializers.BooleanField(help_text="Jury Special, dossier soumis."),
        "prefill": serializers.JSONField(
            allow_null=True,
            help_text="Saisie de depart pre-remplie avec les donnees du profil (porteur, dossier sans version) ; null sinon.",
        ),
        "canShare": serializers.BooleanField(help_text="Porteur d'un argumentaire MPME : partage possible avec un donneur d'ordre."),
        "shares": serializers.ListField(child=serializers.DictField(), help_text="Partages en cours (porteur uniquement)."),
        "sharedWithMe": serializers.BooleanField(help_text="Dossier partage avec l'appelant par son porteur."),
    },
)

Share = doc_serializer(
    "TcoShare",
    {
        "id": serializers.UUIDField(),
        "recipientId": serializers.UUIDField(),
        "recipientName": serializers.CharField(),
        "createdAt": serializers.DateTimeField(),
        "revokedAt": serializers.DateTimeField(allow_null=True),
    },
    "Partage d'un argumentaire avec un donneur d'ordre.",
)
Recipient = doc_serializer(
    "TcoShareRecipient", {"userId": serializers.UUIDField(), "name": serializers.CharField()}, "Donneur d'ordre destinataire possible."
)
Comparison = doc_serializer(
    "TcoComparison",
    {
        "a": serializers.DictField(help_text="Version A : {number, createdAt, authorName, note, paramsVersion, fingerprint}."),
        "b": serializers.DictField(help_text="Version B."),
        "hypotheses": serializers.ListField(child=serializers.DictField(), help_text="Hypotheses differentes : [{path, label, a, b}]."),
        "unchangedCount": serializers.IntegerField(),
        "results": serializers.ListField(child=serializers.DictField(), help_text="Resultats cles : [{label, unit, a, b, changed}]."),
    },
    "Comparaison de deux versions d'un dossier.",
)

HistoryEntry = doc_serializer(
    "TcoHistoryEntry",
    {
        "version": serializers.IntegerField(),
        "path": serializers.CharField(allow_null=True, help_text="Ex. `hypotheses.offers[1].prix`, `finances.r` ; null pour la creation."),
        "label": serializers.CharField(),
        "old": serializers.JSONField(allow_null=True),
        "new": serializers.JSONField(allow_null=True),
        "authorName": serializers.CharField(),
        "createdBy": serializers.UUIDField(),
        "at": serializers.DateTimeField(),
    },
)

Comment = doc_serializer(
    "TcoComment",
    {
        "id": serializers.UUIDField(),
        "versionNumber": serializers.IntegerField(allow_null=True),
        "authorId": serializers.UUIDField(),
        "authorName": serializers.CharField(),
        "authorRoleLabel": serializers.CharField(),
        "body": serializers.CharField(),
        "fieldPath": serializers.CharField(allow_null=True),
        "createdAt": serializers.DateTimeField(),
    },
)

PublicVerification = doc_serializer(
    "TcoPublicVerification",
    {
        "fingerprint": serializers.CharField(),
        "tool": serializers.ChoiceField(choices=TcoTool.values),
        "toolLabel": serializers.CharField(),
        "tab": serializers.ChoiceField(choices=TcoTab.values),
        "tabLabel": serializers.CharField(),
        "version": serializers.IntegerField(),
        "signed": serializers.BooleanField(),
        "signedAt": serializers.DateTimeField(allow_null=True),
        "signerName": serializers.CharField(allow_null=True),
        "status": serializers.ChoiceField(choices=DossierStatus.values),
    },
    "Elements publics d'une version, rien de plus (ni hypotheses ni resultats).",
)

ParameterSet = doc_serializer(
    "TcoParameterSet",
    {
        "id": serializers.UUIDField(),
        "version": serializers.IntegerField(),
        "values": serializers.JSONField(
            help_text=(
                "{factors: [{key: f1..f10, label, lo, hi, source, note}], localRisks: [{key: r1..r4, ...}], ivpThreshold, "
                "ivpBonusCoefficient, nonResidentWithholding, defaultUncertainty, defaultLearningRate, etuRiskDiscount: {lo, hi}}"
            )
        ),
        "note": serializers.CharField(allow_blank=True),
        "createdBy": serializers.UUIDField(allow_null=True),
        "createdByName": serializers.CharField(allow_null=True, help_text="Auteur de la publication (null pour la version d'amorcage)."),
        "createdAt": serializers.DateTimeField(),
        "isActive": serializers.BooleanField(),
    },
)
