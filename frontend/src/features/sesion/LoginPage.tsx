import { LogIn } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { Alerta, Boton, Campo, Input } from '@/components/ui'
import { ApiError } from '@/lib/api'
import { useLogin } from '@/lib/consultas'

import { PantallaAcceso } from './PantallaAcceso'

export function LoginPage() {
  const [ci, setCi] = useState('')
  const [password, setPassword] = useState('')
  const login = useLogin()

  const ingresar = (e: FormEvent) => {
    e.preventDefault()
    login.mutate({ ci, password })
  }

  const errorCi =
    login.error instanceof ApiError
      ? login.error.errores.find((err) => err.campo === 'ci')?.mensaje
      : undefined

  return (
    <PantallaAcceso titulo="Ingresar" descripcion="Usá tu cédula y tu contraseña.">
      <form onSubmit={ingresar} className="space-y-4" noValidate>
        {login.isError && !errorCi && <Alerta tipo="error">{login.error.message}</Alerta>}
        <Campo
          etiqueta="Cédula de identidad"
          error={errorCi}
          ayuda="Sin puntos ni guion, o con ellos."
        >
          {(a) => (
            <Input
              {...a}
              value={ci}
              onChange={(e) => setCi(e.target.value)}
              inputMode="numeric"
              autoComplete="username"
              placeholder="1.234.567-8"
              autoFocus
              required
            />
          )}
        </Campo>
        <Campo etiqueta="Contraseña">
          {(a) => (
            <Input
              {...a}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          )}
        </Campo>
        <Boton
          type="submit"
          tamaño="lg"
          className="w-full"
          cargando={login.isPending}
          disabled={!ci || !password}
          icono={<LogIn className="size-4" aria-hidden />}
        >
          Ingresar
        </Boton>
      </form>
    </PantallaAcceso>
  )
}
