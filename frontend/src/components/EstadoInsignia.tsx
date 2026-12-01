import { CircleDashed, Lock } from 'lucide-react'

import { ESTADOS } from '@/lib/formato'
import type { EstadoCadena } from '@/lib/types'

import { Insignia } from './ui'

export function EstadoInsignia({ estado }: { estado: EstadoCadena }) {
  return estado === 'cerrada' ? (
    <Insignia color="verde">
      <Lock className="size-3" aria-hidden /> {ESTADOS.cerrada}
    </Insignia>
  ) : (
    <Insignia color="ambar">
      <CircleDashed className="size-3" aria-hidden /> {ESTADOS.borrador}
    </Insignia>
  )
}
