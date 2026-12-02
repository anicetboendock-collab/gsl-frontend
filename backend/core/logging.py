import json
import logging

from core.request_context import get_context


class JsonFormatter(logging.Formatter):
    """Journaux structures en JSON (GEN-09), enrichis du contexte de requete."""

    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "level": record.levelname.lower(),
            "logger": record.name,
            "msg": record.getMessage(),
            "time": self.formatTime(record, "%Y-%m-%dT%H:%M:%S%z"),
        }
        ctx = get_context()
        if ctx:
            payload["correlationId"] = ctx.correlation_id
            if ctx.user_id:
                payload["userId"] = ctx.user_id
        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False)
