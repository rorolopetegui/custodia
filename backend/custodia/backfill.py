"""Adapta los datos existentes al formulario de diciembre 2026: `python -m custodia.backfill` desde backend/.

Pensado para los datos ficticios del prototipo. Es idempotente: se puede correr más de una vez.

- Participantes: cada cadena queda con las siete tareas obligatorias. La preservación que falta se
  completa con el funcionario de custodia de la escena (es la misma persona); las demás, con
  funcionarios ficticios y su firma.
- Personas vinculadas: la víctima de las columnas viejas pasa a la lista y se suman indagados,
  testigos y denunciantes ficticios. Después se eliminan las columnas viejas.
- Continuidad: los traspasos a un laboratorio pasan a ser "recepción en laboratorio".
"""

import random

from sqlalchemy import Engine, inspect, select, text
from sqlalchemy.orm import Session, selectinload

from .config import Settings
from .db import crear_engine, inicializar
from .demo import GRADOS, NOMBRES, firma_ficticia, personas_ficticias
from .models import Cadena, Participante, PersonaVinculada, RolEscena, RolPersona, TipoTraspaso, Traspaso

LABORATORIOS = {
    "Laboratorio Biológico - Policía Científica": "Laboratorio Biológico",
    "Laboratorio Químico - Policía Científica": "Laboratorio Químico",
    "Laboratorio Biológico": "Laboratorio Biológico",
    "Sección Balística": "Laboratorio de Balística Forense",
    "Balística": "Laboratorio de Balística Forense",
}


def _victimas_viejas(engine: Engine) -> dict[int, tuple[str | None, str | None]]:
    columnas = {c["name"] for c in inspect(engine).get_columns("cadena")}
    if "victima_nombre" not in columnas:
        return {}
    with engine.connect() as conexion:
        filas = conexion.execute(
            text("SELECT id, victima_nombre, victima_ci FROM cadena WHERE victima_nombre IS NOT NULL")
        )
        return {id_: (nombre, ci) for id_, nombre, ci in filas}


def _borrar_columnas_viejas(engine: Engine) -> None:
    columnas = {c["name"] for c in inspect(engine).get_columns("cadena")}
    with engine.begin() as conexion:
        for columna in ("victima_nombre", "victima_ci"):
            if columna in columnas:
                conexion.execute(text(f"ALTER TABLE cadena DROP COLUMN {columna}"))


def completar_participantes(cadena: Cadena, rng: random.Random) -> int:
    """Agrega un funcionario por cada tarea que falta y ordena las filas por tarea."""
    roles = list(RolEscena)
    cargados = {p.rol for p in cadena.participantes}
    nuevos = [
        Participante(
            rol=rol,
            grado=cadena.custodio_grado,
            nombre=cadena.custodio_nombre,
            ci=cadena.custodio_ci,
            firma=cadena.custodio_firma,
        )
        if rol is RolEscena.PRESERVACION
        else Participante(
            rol=rol,
            grado=rng.choice(GRADOS),
            nombre=rng.choice(NOMBRES),
            ci=str(rng.randint(1_000_000, 6_999_999)),
            firma=firma_ficticia(rng.random()),
        )
        for rol in roles
        if rol not in cargados
    ]
    todos = sorted([*cadena.participantes, *nuevos], key=lambda p: roles.index(p.rol))
    for i, participante in enumerate(todos):
        participante.orden = i
    cadena.participantes = todos
    return len(nuevos)


def completar_personas(
    cadena: Cadena, victima: tuple[str | None, str | None] | None, rng: random.Random
) -> int:
    """Solo para cadenas sin personas: la víctima vieja (si había) más personas ficticias."""
    if cadena.personas:
        return 0
    personas = [(p.rol, p.nombre, p.ci) for p in personas_ficticias(rng)]
    if victima is not None:
        nombre, ci = victima
        personas = [(RolPersona.VICTIMA, nombre, ci), *(p for p in personas if p[0] != RolPersona.VICTIMA)]
    cadena.personas = [
        PersonaVinculada(orden=i, rol=rol, nombre=nombre, ci=ci or str(rng.randint(1_000_000, 6_999_999)))
        for i, (rol, nombre, ci) in enumerate(personas)
    ]
    return len(personas)


def marcar_laboratorios(traspaso: Traspaso) -> bool:
    laboratorio = LABORATORIOS.get(traspaso.recibe_dependencia)
    if laboratorio is None or traspaso.tipo is TipoTraspaso.LABORATORIO:
        return False
    traspaso.tipo = TipoTraspaso.LABORATORIO
    traspaso.laboratorio = laboratorio
    traspaso.recibe_dependencia = laboratorio
    return True


def backfill(engine: Engine) -> dict[str, int]:
    inicializar(engine)
    victimas = _victimas_viejas(engine)
    totales = {"participantes": 0, "personas": 0, "laboratorios": 0}
    with Session(engine) as session:
        cadenas = session.scalars(
            select(Cadena).options(
                selectinload(Cadena.participantes),
                selectinload(Cadena.personas),
                selectinload(Cadena.traspasos),
            )
        ).all()
        for cadena in cadenas:
            rng = random.Random(cadena.correlativo)
            totales["participantes"] += completar_participantes(cadena, rng)
            totales["personas"] += completar_personas(cadena, victimas.get(cadena.id), rng)
            totales["laboratorios"] += sum(marcar_laboratorios(t) for t in cadena.traspasos)
        session.commit()
    _borrar_columnas_viejas(engine)
    return totales


def main() -> None:
    totales = backfill(crear_engine(Settings.desde_entorno().database_url))
    print(
        f"Participantes agregados: {totales['participantes']} · "
        f"personas vinculadas: {totales['personas']} · "
        f"recepciones en laboratorio: {totales['laboratorios']}"
    )


if __name__ == "__main__":
    main()
