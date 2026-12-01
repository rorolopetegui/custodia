"""Contraseñas (scrypt) y tokens de sesión firmados (HMAC-SHA256). Solo biblioteca estándar."""

import hashlib
import hmac
import secrets
import time
from base64 import urlsafe_b64decode, urlsafe_b64encode
from functools import cache

PASSWORD_INICIAL = "cambiame123"
"""Contraseña con la que se crea (o resetea) un usuario. Se exige cambiarla al entrar."""

DURACION_SESION = 12 * 60 * 60  # segundos: un turno de trabajo

# Parámetros de scrypt recomendados por OWASP (n=2^17 es lo ideal, pero 2^14 mantiene
# el login rápido en una función serverless chica; ~16 MB de memoria por verificación).
_N, _R, _P, _LARGO = 2**14, 8, 1, 32


def _b64(datos: bytes) -> str:
    return urlsafe_b64encode(datos).rstrip(b"=").decode()


def _desde_b64(texto: str) -> bytes:
    return urlsafe_b64decode(texto + "=" * (-len(texto) % 4))


def _scrypt(password: str, sal: bytes, n: int, r: int, p: int) -> bytes:
    return hashlib.scrypt(password.encode(), salt=sal, n=n, r=r, p=p, dklen=_LARGO, maxmem=64 * 1024 * 1024)


def hashear_password(password: str) -> str:
    sal = secrets.token_bytes(16)
    return f"scrypt${_N}${_R}${_P}${_b64(sal)}${_b64(_scrypt(password, sal, _N, _R, _P))}"


def verificar_password(password: str, guardado: str) -> bool:
    try:
        algoritmo, n, r, p, sal, esperado = guardado.split("$")
        if algoritmo != "scrypt":
            return False
        calculado = _scrypt(password, _desde_b64(sal), int(n), int(r), int(p))
    except ValueError:
        return False
    return hmac.compare_digest(calculado, _desde_b64(esperado))


@cache
def _hash_de_relleno() -> str:
    return hashear_password(secrets.token_hex(16))


def gastar_tiempo_de_verificacion(password: str) -> None:
    """Para cédulas inexistentes: tarda lo mismo que una verificación real (no revela si existe)."""
    verificar_password(password, _hash_de_relleno())


def _firmar(contenido: str, secreto: str) -> str:
    return _b64(hmac.new(secreto.encode(), contenido.encode(), hashlib.sha256).digest())


def crear_token(usuario_id: int, version_sesion: int, secreto: str, duracion: int = DURACION_SESION) -> str:
    """Token `usuario.version.vencimiento.firma`. La versión permite invalidar sesiones viejas."""
    contenido = f"{usuario_id}.{version_sesion}.{int(time.time()) + duracion}"
    return f"{contenido}.{_firmar(contenido, secreto)}"


def leer_token(token: str, secreto: str) -> tuple[int, int] | None:
    """Devuelve (usuario_id, version_sesion) si la firma es válida y no venció."""
    contenido, _, firma = token.rpartition(".")
    if not contenido or not hmac.compare_digest(firma, _firmar(contenido, secreto)):
        return None
    try:
        usuario_id, version, vencimiento = (int(parte) for parte in contenido.split("."))
    except ValueError:
        return None
    if vencimiento < time.time():
        return None
    return usuario_id, version
