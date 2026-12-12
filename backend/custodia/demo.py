"""Carga datos ficticios de demostración: `python -m custodia.demo` desde backend/.

Usa la misma DATABASE_URL que la API. Crea cadenas en varios departamentos, con borradores,
registros cerrados y traspasos (aceptados y rechazados), repartidos en las últimas semanas.
"""

import math
import random
import struct
import zlib
from base64 import b64encode
from datetime import datetime, time, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import ZONA_HORARIA, Settings
from .db import crear_engine, inicializar
from .models import Cadena, Departamento, Evento, RolEscena, TipoTraspaso
from .schemas import (
    CadenaBorrador,
    EvidenciaEntrada,
    IndicioDerivadoEntrada,
    ParticipanteEntrada,
    PersonaEntrada,
    TraspasoEntrada,
)
from .services import cerrar_cadena, crear_cadena, guardar_borrador, registrar_traspaso


def firma_ficticia(semilla: int, ancho: int = 360, alto: int = 120) -> str:
    """Dibuja un trazo tipo firma y lo devuelve como PNG en data URL (sin dependencias)."""
    rng = random.Random(semilla)
    pixeles = bytearray(ancho * alto * 4)  # RGBA transparente
    fases = [rng.uniform(0, math.tau) for _ in range(3)]
    frecuencias = [rng.uniform(0.02, 0.06), rng.uniform(0.07, 0.12), rng.uniform(0.15, 0.25)]
    for x in range(20, ancho - 20):
        y = alto / 2 + sum(
            amp * math.sin(f * x + fase) for amp, f, fase in zip((22, 10, 4), frecuencias, fases, strict=True)
        )
        for dy in (-1, 0, 1):
            for dx in (0, 1):
                px, py = x + dx, int(y) + dy
                if 0 <= px < ancho and 0 <= py < alto:
                    i = (py * ancho + px) * 4
                    pixeles[i : i + 4] = bytes((15, 42, 74, 255))

    filas = b"".join(b"\x00" + bytes(pixeles[y * ancho * 4 : (y + 1) * ancho * 4]) for y in range(alto))

    def bloque(tipo: bytes, datos: bytes) -> bytes:
        return struct.pack(">I", len(datos)) + tipo + datos + struct.pack(">I", zlib.crc32(tipo + datos))

    png = (
        b"\x89PNG\r\n\x1a\n"
        + bloque(b"IHDR", struct.pack(">IIBBBBB", ancho, alto, 8, 6, 0, 0, 0))
        + bloque(b"IDAT", zlib.compress(filas, 9))
        + bloque(b"IEND", b"")
    )
    return "data:image/png;base64," + b64encode(png).decode()


NOMBRES = [
    "Ana Pérez", "Luis Gómez", "Marta Silva", "Jorge Rodríguez", "Lucía Fernández", "Diego Martínez",
    "Carolina Sosa", "Pablo Núñez", "Valentina Díaz", "Martín Cabrera", "Sofía Olivera", "Andrés Suárez",
]  # fmt: skip
GRADOS = ["Agente", "Cabo", "Sargento", "Oficial Ayudante", "Oficial Principal", "Subcomisario"]
EVIDENCIAS = [
    "Arma blanca tipo cuchillo, mango de madera, hoja de 15 cm con manchas pardo rojizas",
    "Teléfono celular marca genérica, pantalla astillada, carcasa negra",
    "Vaina servida calibre 9 mm, latón, base con inscripciones legibles",
    "Prenda de vestir (campera) color azul con desgarro en manga izquierda",
    "Hisopo con muestra de sustancia pardo rojiza levantada del piso del living",
    "Huella dactilar latente levantada con polvo negro de picaporte de puerta principal",
    "Billetera de cuero marrón con documentación a nombre ficticio",
    "Fragmentos de vidrio transparente recolectados junto a la ventana",
]
LABORATORIOS_DEMO = {
    "Laboratorio Biológico": "Búsqueda de material biológico y perfil genético (ADN)",
    "Departamento de Balística Forense": "Pericia balística: identificación de arma y cotejo",
}
CALLES = ["Av. Roosevelt", "Calle 20", "Av. Italia", "Rambla Costanera", "Av. Artigas", "Calle Sarandí"]


PERSONAS = [
    "Juan Pereira", "María Benítez", "Roberto Acosta", "Laura Castro", "Gonzalo Méndez", "Paula Ríos",
    "Federico Ramos", "Natalia Vega", "Sebastián Torres", "Florencia Medina",
]  # fmt: skip


def personas_ficticias(rng: random.Random) -> list[PersonaEntrada]:
    """Víctima casi siempre; indagado, testigo y denunciante según el caso."""
    probabilidades = {"victima": 0.8, "indagado": 0.5, "testigo": 0.6, "denunciante": 0.7}
    roles = [rol for rol, prob in probabilidades.items() if rng.random() < prob]
    return [
        PersonaEntrada(rol=rol, nombre=rng.choice(PERSONAS), ci=str(rng.randint(1_000_000, 6_999_999)))
        for rol in roles
    ]


def _persona(rng: random.Random) -> tuple[str, str, str]:
    return rng.choice(GRADOS), rng.choice(NOMBRES), str(rng.randint(1_000_000, 6_999_999))


def _backdatar(session: Session, cadena: Cadena, momento: datetime) -> None:
    """Corre las fechas de la cadena y de sus eventos para que el panel muestre historia."""
    ahora = datetime.now(ZONA_HORARIA)
    cadena.creado_en = momento
    for i, evento in enumerate(session.scalars(select(Evento).where(Evento.cadena_id == cadena.id))):
        evento.ocurrido_en = min(momento + timedelta(hours=i * 3), ahora)


def cargar(session: Session, cantidad: int = 18) -> None:
    rng = random.Random(2026)
    departamentos = {d.nombre: d for d in session.scalars(select(Departamento))}
    elegidos = (
        ["Maldonado"] * 6 + ["Montevideo"] * 5 + ["Canelones"] * 3 + ["Rocha", "Colonia", "Salto", "Rivera"]
    )
    hoy = datetime.now(ZONA_HORARIA)

    for n in range(cantidad):
        departamento = departamentos[elegidos[n % len(elegidos)]]
        cadena = crear_cadena(session, departamento)
        momento = hoy - timedelta(days=rng.randint(0, 27), hours=rng.randint(0, 12))
        grado, nombre, ci = _persona(rng)

        participantes = []
        for rol in RolEscena:
            # Quien hizo la preservación es el funcionario de custodia de la escena.
            g, nom, c = (grado, nombre, ci) if rol is RolEscena.PRESERVACION else _persona(rng)
            participantes.append(
                ParticipanteEntrada(rol=rol, grado=g, nombre=nom, ci=c, firma=firma_ficticia(rng.random()))
            )
        datos = CadenaBorrador(
            nro_caso=f"{momento.year}-{rng.randint(1000, 9999)}",
            nro_sgsp=None if n % 6 == 5 else str(rng.randint(10_000_000, 99_999_999)),
            fecha=momento.date(),
            hora=time(momento.hour, momento.minute),
            unidad_solicitante=rng.choice(["URPM", "Seccional 1ª", "Seccional 10ª", "DIPN"]),
            direccion=f"{rng.choice(CALLES)} {rng.randint(100, 3999)}, {departamento.nombre}",
            personas=personas_ficticias(rng),
            observaciones="Datos de demostración. Escena preservada con cinta perimetral.",
            custodio_aclaracion=nombre.split()[0][0] + ". " + nombre.split()[-1],
            participantes=participantes,
            evidencias=[
                EvidenciaEntrada(cantidad=rng.randint(1, 3), descripcion=d)
                for d in rng.sample(EVIDENCIAS, rng.randint(1, 4))
            ],
        )
        guardar_borrador(session, cadena, datos)

        if n % 6 != 5 and not cerrar_cadena(session, cadena):
            entrega = (grado, nombre, "Policía Científica " + departamento.nombre)
            for paso in range(rng.randint(0, 3)):
                g, nom, _ = _persona(rng)
                rechazado = paso == 1 and n % 3 == 1
                destino = rng.choice(["Depósito de Evidencias", "Fiscalía Letrada", *LABORATORIOS_DEMO])
                laboratorio = destino if destino in LABORATORIOS_DEMO else None
                registrar_traspaso(
                    session,
                    cadena,
                    TraspasoEntrada(
                        fecha=(momento + timedelta(days=paso + 1)).date(),
                        hora=time(rng.randint(8, 19), rng.choice([0, 15, 30, 45])),
                        entrega_grado=entrega[0],
                        entrega_nombre=entrega[1],
                        entrega_dependencia=entrega[2],
                        entrega_firma=firma_ficticia(rng.random()),
                        recibe_grado=g,
                        recibe_nombre=nom,
                        tipo=TipoTraspaso.LABORATORIO if laboratorio else TipoTraspaso.FUNCIONARIOS,
                        laboratorio=laboratorio,
                        recibe_dependencia=destino,
                        recibe_firma=firma_ficticia(rng.random()),
                        aceptado=not rechazado,
                        observaciones="Embalaje con precinto dañado" if rechazado else None,
                        indicios=[
                            IndicioDerivadoEntrada(
                                cantidad=e.cantidad,
                                descripcion=e.descripcion,
                                estudio=LABORATORIOS_DEMO[laboratorio],
                            )
                            for e in datos.evidencias
                            if laboratorio
                        ],
                    ),
                )
                if not rechazado:
                    entrega = (g, nom, "Depósito de Evidencias")
        session.flush()
        _backdatar(session, cadena, momento)
    session.commit()


def main() -> None:
    engine = crear_engine(Settings.desde_entorno().database_url)
    inicializar(engine)
    with Session(engine) as session:
        if session.scalar(select(Cadena.id).limit(1)) is not None:
            print("La base ya tiene cadenas: no se cargan datos de demostración.")
            return
        cargar(session)
    print("Datos de demostración cargados.")


if __name__ == "__main__":
    main()
