"""Contexte de requete (GEN-09) propage aux journaux et au journal d'audit."""
from contextvars import ContextVar
from dataclasses import dataclass


@dataclass
class RequestContext:
    correlation_id: str
    ip_address: str | None
    user_agent: str | None
    user_id: str | None = None


_ctx: ContextVar[RequestContext | None] = ContextVar("request_context", default=None)


def set_context(ctx: RequestContext) -> object:
    return _ctx.set(ctx)


def reset_context(token: object) -> None:
    _ctx.reset(token)  # type: ignore[arg-type]


def get_context() -> RequestContext | None:
    return _ctx.get()


def get_correlation_id() -> str | None:
    ctx = _ctx.get()
    return ctx.correlation_id if ctx else None
