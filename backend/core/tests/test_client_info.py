"""Audit F7 : normalisation des valeurs controlees par le client (agent utilisateur, adresse IP)."""
import pytest

from core.client_info import UNKNOWN_DEVICE, describe_device, normalize_ip, normalize_user_agent
from core.middleware import RequestContextMiddleware
from core.request_context import get_context

CHROME_WIN = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
)


def test_user_agent_control_chars_and_crlf_injection_are_removed():
    ua = normalize_user_agent("Mozilla/5.0\r\nX-Injected: 1\x00\x1b[31m\x7f fin")
    assert ua == "Mozilla/5.0 X-Injected: 1[31m fin"
    assert not any(ord(c) < 32 or ord(c) == 127 for c in ua)


def test_user_agent_markup_and_unicode_format_chars_are_removed():
    ua = normalize_user_agent("<script>alert(1)</script>‮evil​ Firefox/1")
    assert "<" not in ua and ">" not in ua
    assert ua == "scriptalert(1)/scriptevilFirefox/1"
    assert all(" " <= c <= "~" for c in ua)


def test_user_agent_is_capped_and_blank_becomes_none():
    assert len(normalize_user_agent("A" * 5000)) == 255
    assert normalize_user_agent("\x00\r\n ​") is None
    assert normalize_user_agent(None) is None


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("41.243.1.2", "41.243.1.2"),
        (" 41.243.1.2 ", "41.243.1.2"),
        ("41.243.1.2:5050", "41.243.1.2"),
        ("2001:db8::1", "2001:db8::1"),
        ("[2001:db8::1]:443", "2001:db8::1"),
        ("999.1.1.1", None),
        ("<script>", None),
        ("1.2.3.4\r\nX: y", None),
        ("", None),
        (None, None),
    ],
)
def test_normalize_ip(raw, expected):
    assert normalize_ip(raw) == expected


@pytest.mark.parametrize(
    ("ua", "expected"),
    [
        (CHROME_WIN, "Windows / Chrome"),
        (CHROME_WIN + " Edg/130.0.0.0", "Windows / Edge"),
        ("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15", "macOS / Safari"),
        ("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile Safari/604.1", "iOS / Safari"),
        ("Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36", "Android / Chrome"),
        ("Mozilla/5.0 (X11; Linux x86_64; rv:131.0) Gecko/20100101 Firefox/131.0", "Linux / Firefox"),
        ("curl/8.4.0", "curl"),
        ("<script>alert(1)</script>", UNKNOWN_DEVICE),
        ("", UNKNOWN_DEVICE),
        (None, UNKNOWN_DEVICE),
    ],
)
def test_describe_device(ua, expected):
    assert describe_device(ua) == expected


def test_middleware_normalizes_context_at_source(rf):
    seen = {}

    def view(request):
        ctx = get_context()
        seen.update(ip=ctx.ip_address, ua=ctx.user_agent)
        from django.http import HttpResponse

        return HttpResponse("ok")

    request = rf.get("/", HTTP_USER_AGENT="Evil\r\nSet-Cookie: x=1 <img src=x onerror=alert(1)>", HTTP_X_FORWARDED_FOR="not-an-ip, 10.0.0.1")
    RequestContextMiddleware(view)(request)
    assert seen["ip"] is None
    assert "\r" not in seen["ua"] and "\n" not in seen["ua"] and "<" not in seen["ua"]
