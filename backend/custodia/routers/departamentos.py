from fastapi import APIRouter, Depends
from sqlalchemy import select

from ..deps import SesionDep, usuario_actual
from ..models import Departamento
from ..schemas import DepartamentoSalida

router = APIRouter(
    prefix="/api/departamentos", tags=["departamentos"], dependencies=[Depends(usuario_actual)]
)


@router.get("", response_model=list[DepartamentoSalida])
def listar_departamentos(session: SesionDep) -> list[Departamento]:
    return list(session.scalars(select(Departamento).order_by(Departamento.nombre)))
