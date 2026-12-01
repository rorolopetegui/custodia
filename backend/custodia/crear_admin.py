"""Crea un usuario administrador. Uso: `python -m custodia.crear_admin --help`.

Usa la misma DATABASE_URL que la API. El usuario entra con la contraseña inicial y tiene que
cambiarla en el primer ingreso. Sirve para el primer admin; los demás se crean desde la app.
"""

import argparse

from pydantic import TypeAdapter, ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import Settings
from .db import crear_engine, inicializar
from .models import Departamento, TipoUsuario, Usuario
from .schemas import CiObligatoria
from .seguridad import PASSWORD_INICIAL, hashear_password


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--ci", required=True)
    parser.add_argument("--nombre", required=True)
    parser.add_argument("--apellido", required=True)
    parser.add_argument("--grado")
    parser.add_argument("--departamento", help="Nombre del departamento, ej. Maldonado")
    args = parser.parse_args()

    try:
        ci = TypeAdapter(CiObligatoria).validate_python(args.ci)
    except ValidationError:
        parser.error("La cédula debe tener entre 6 y 8 dígitos")

    engine = crear_engine(Settings.desde_entorno().database_url)
    inicializar(engine)
    with Session(engine) as session:
        if session.scalars(select(Usuario).where(Usuario.ci == ci)).first() is not None:
            parser.error(f"Ya existe un usuario con la cédula {ci}")
        departamento = None
        if args.departamento:
            departamento = session.scalars(
                select(Departamento).where(Departamento.nombre == args.departamento)
            ).first()
            if departamento is None:
                parser.error(f"No existe el departamento {args.departamento}")
        session.add(
            Usuario(
                ci=ci,
                password_hash=hashear_password(PASSWORD_INICIAL),
                tipo=TipoUsuario.ADMIN,
                nombre=args.nombre,
                apellido=args.apellido,
                grado=args.grado,
                departamento=departamento,
                debe_cambiar_password=True,
            )
        )
        session.commit()
    print(f"Administrador {ci} creado. Contraseña inicial: {PASSWORD_INICIAL} (se pide cambiarla al entrar).")


if __name__ == "__main__":
    main()
