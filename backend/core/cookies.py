"""
Cookies de session : httpOnly, SameSite=Strict, Secure et prefixe `__Host-` en
production (le navigateur impose alors Path=/ sans Domain).
"""
from django.conf import settings


def set_session_cookies(response, access_token: str, refresh_token: str) -> None:
    common = {"httponly": True, "secure": settings.COOKIE_SECURE, "samesite": "Strict", "path": "/"}
    response.set_cookie(settings.ACCESS_TOKEN_COOKIE_NAME, access_token, max_age=settings.JWT_ACCESS_TTL_MINUTES * 60, **common)
    response.set_cookie(
        settings.REFRESH_TOKEN_COOKIE_NAME, refresh_token, max_age=settings.JWT_REFRESH_TTL_DAYS * 24 * 3600, **common
    )


def clear_session_cookies(response) -> None:
    for name in (settings.ACCESS_TOKEN_COOKIE_NAME, settings.REFRESH_TOKEN_COOKIE_NAME):
        response.set_cookie(name, "", max_age=0, httponly=True, secure=settings.COOKIE_SECURE, samesite="Strict", path="/")
