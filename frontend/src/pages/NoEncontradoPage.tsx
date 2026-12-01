import { SearchX } from 'lucide-react'
import { Link } from 'react-router-dom'

import { Vacio } from '@/components/ui'

export function NoEncontradoPage({
  mensaje = 'La página que buscás no existe.',
}: {
  mensaje?: string
}) {
  return (
    <Vacio icono={<SearchX className="size-6" />} titulo="No encontrado">
      <p>{mensaje}</p>
      <Link to="/" className="mt-4 inline-block font-semibold text-brand-600 hover:text-brand-500">
        Volver al listado
      </Link>
    </Vacio>
  )
}
