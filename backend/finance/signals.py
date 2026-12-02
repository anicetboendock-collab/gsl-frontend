"""
Signaux publics du module financier (contrat avec les autres modules, ex. suivi des boursiers).

`payment_executed` est envoye une fois la transaction du paiement validee, avec :
    origin, origin_id, amount (Decimal), currency, paid_at (datetime), reference (str),
    payment_request_id (UUID de la depense / demande de paiement)
`payment_reversed` est envoye apres la contre-passation d'un paiement, avec les memes cles et `reason`.
"""

from django.dispatch import Signal

payment_executed = Signal()
payment_reversed = Signal()
