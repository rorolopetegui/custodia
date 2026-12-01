import { useParams } from 'react-router-dom'

import { Alerta, Cargando } from '@/components/ui'
import { CadenaCerrada } from '@/features/cadena/CadenaCerrada'
import { CadenaEditor } from '@/features/cadena/CadenaEditor'
import { ApiError } from '@/lib/api'
import { useCadena } from '@/lib/consultas'

import { NoEncontradoPage } from './NoEncontradoPage'

export function CadenaPage() {
  const ref = (useParams().ref ?? '').toUpperCase()
  const { data: cadena, isPending, isError, error } = useCadena(ref)

  if (isPending) return <Cargando texto="Cargando cadena…" />
  if (isError) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 422)) {
      return <NoEncontradoPage mensaje={`No existe la cadena ${ref}.`} />
    }
    return (
      <Alerta tipo="error" titulo="No se pudo cargar la cadena">
        {error.message}
      </Alerta>
    )
  }
  return cadena.estado === 'borrador' ? (
    <CadenaEditor key={cadena.nro_referencia} cadena={cadena} />
  ) : (
    <CadenaCerrada cadena={cadena} />
  )
}
