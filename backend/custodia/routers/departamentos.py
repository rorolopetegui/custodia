from fastapi import APIRouter
from sqlalchemy import select

from ..deps import SesionDep
from ..models import Departamento
from ..schemas import DepartamentoSalida

router = APIRouter(prefix="/api/departamentos", tags=["departamentos"])


@router.get("", response_model=list[DepartamentoSalida])
def listar_departamentos(session: SesionDep) -> list[Departamento]:
    return list(session.scalars(select(Departamento).order_by(Departamento.nombre)))
