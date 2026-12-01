import { KeyRound, LogOut } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { Alerta, Boton, Campo, Input } from '@/components/ui'
import { ApiError } from '@/lib/api'
import { useCambiarPassword, useLogout } from '@/lib/consultas'
import { PASSWORD_INICIAL } from '@/lib/formato'
import type { Usuario } from '@/lib/types'

import { PantallaAcceso } from './PantallaAcceso'

const LARGO_MINIMO = 8

export function CambiarPasswordPage({ usuario }: { usuario: Usuario }) {
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const [intentado, setIntentado] = useState(false)
  const cambiar = useCambiarPassword()
  const logout = useLogout()

  const errores = {
    nueva:
      nueva.length < LARGO_MINIMO
        ? `Mínimo ${LARGO_MINIMO} caracteres`
        : nueva === PASSWORD_INICIAL
          ? 'No puede ser la contraseña inicial'
          : undefined,
    repetida: repetida !== nueva ? 'Las contraseñas no coinciden' : undefined,
  }
  const delServidor = (campo: string) =>
    cambiar.error instanceof ApiError
      ? cambiar.error.errores.find((e) => e.campo === campo)?.mensaje
      : undefined
  const errorGeneral =
    cambiar.error instanceof ApiError && !cambiar.error.errores.some((e) => e.campo === 'actual')
      ? (cambiar.error.errores[0]?.mensaje ?? cambiar.error.message)
      : undefined

  const guardar = (e: FormEvent) => {
    e.preventDefault()
    setIntentado(true)
    if (errores.nueva || errores.repetida) return
    cambiar.mutate({ actual, nueva })
  }

  return (
    <PantallaAcceso
      titulo={`Hola, ${usuario.nombre}`}
      descripcion="Es tu primer ingreso (o te resetearon la contraseña). Elegí una contraseña propia para continuar."
    >
      <form onSubmit={guardar} className="space-y-4" noValidate>
        {errorGeneral && <Alerta tipo="error">{errorGeneral}</Alerta>}
        <Campo etiqueta="Contraseña actual" error={delServidor('actual')}>
          {(a) => (
            <Input
              {...a}
              type="password"
              value={actual}
              onChange={(e) => setActual(e.target.value)}
              autoComplete="current-password"
              autoFocus
            />
          )}
        </Campo>
        <Campo
          etiqueta="Nueva contraseña"
          error={intentado ? errores.nueva : undefined}
          ayuda={`Al menos ${LARGO_MINIMO} caracteres.`}
        >
          {(a) => (
            <Input
              {...a}
              type="password"
              value={nueva}
              onChange={(e) => setNueva(e.target.value)}
              autoComplete="new-password"
            />
          )}
        </Campo>
        <Campo etiqueta="Repetir nueva contraseña" error={intentado ? errores.repetida : undefined}>
          {(a) => (
            <Input
              {...a}
              type="password"
              value={repetida}
              onChange={(e) => setRepetida(e.target.value)}
              autoComplete="new-password"
            />
          )}
        </Campo>
        <Boton
          type="submit"
          tamaño="lg"
          className="w-full"
          cargando={cambiar.isPending}
          disabled={!actual || !nueva}
          icono={<KeyRound className="size-4" aria-hidden />}
        >
          Guardar y continuar
        </Boton>
        <Boton
          variante="fantasma"
          className="w-full"
          onClick={() => logout.mutate()}
          icono={<LogOut className="size-4" aria-hidden />}
        >
          Salir
        </Boton>
      </form>
    </PantallaAcceso>
  )
}
