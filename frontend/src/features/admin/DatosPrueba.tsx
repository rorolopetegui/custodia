import { DatabaseZap, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { Alerta, Boton } from '@/components/ui'
import { Dialogo } from '@/components/ui/Dialogo'
import { useBorrarDatos, useCargarDatos } from '@/lib/consultas'

type Accion = 'borrar' | 'cargar'

function Tarjeta({
  titulo,
  children,
  boton,
}: {
  titulo: string
  children: ReactNode
  boton: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <div className="flex-1">
        <h2 className="text-base font-semibold text-slate-900">{titulo}</h2>
        <p className="mt-1 text-sm text-slate-600">{children}</p>
      </div>
      <div>{boton}</div>
    </div>
  )
}

/** Herramientas del prototipo para demostraciones: vaciar el sistema o cargar casos de ejemplo. */
export function DatosPrueba() {
  const borrar = useBorrarDatos()
  const [avance, setAvance] = useState<{ cargadas: number; total: number } | null>(null)
  const cargar = useCargarDatos((cargadas, total) => setAvance({ cargadas, total }))
  const [confirmar, setConfirmar] = useState<Accion | null>(null)
  const [resultado, setResultado] = useState<string | null>(null)
  const ocupado = borrar.isPending || cargar.isPending
  const error = borrar.error ?? cargar.error

  const ejecutar = async () => {
    setResultado(null)
    setAvance(null)
    borrar.reset()
    cargar.reset()
    try {
      if (confirmar === 'borrar') {
        const { cadenas } = await borrar.mutateAsync()
        setResultado(`Se borraron ${cadenas} cadena(s). El sistema quedó vacío.`)
      } else {
        // El diálogo se cierra enseguida: el avance se ve en la tarjeta.
        setConfirmar(null)
        const { cadenas } = await cargar.mutateAsync()
        setResultado(`Se cargaron ${cadenas} cadenas de prueba.`)
      }
    } catch {
      // El error se muestra desde la mutación.
    } finally {
      setConfirmar(null)
      setAvance(null)
    }
  }

  return (
    <div className="space-y-6">
      <Alerta tipo="aviso" titulo="Solo para el prototipo">
        Estas acciones afectan a todos los usuarios. Los usuarios y sus contraseñas no se tocan.
      </Alerta>

      {resultado && <Alerta tipo="exito">{resultado}</Alerta>}
      {error && (
        <Alerta tipo="error" titulo="No se pudo completar la acción">
          {error.message}
        </Alerta>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Tarjeta
          titulo="Cargar datos de prueba"
          boton={
            <Boton
              icono={<DatabaseZap className="size-4" aria-hidden />}
              onClick={() => setConfirmar('cargar')}
              disabled={ocupado}
              cargando={cargar.isPending}
            >
              {cargar.isPending
                ? `Cargando ${avance?.cargadas ?? 0} de ${avance?.total ?? '…'}…`
                : 'Cargar datos de prueba'}
            </Boton>
          }
        >
          Carga 8 cadenas de ejemplo en varios departamentos, con borradores, registros cerrados,
          traspasos y recepciones en laboratorio. Las fechas se acomodan para que el caso más
          reciente sea de hoy. Solo se puede con el sistema vacío.
        </Tarjeta>
        <Tarjeta
          titulo="Borrar todos los datos"
          boton={
            <Boton
              variante="peligro"
              icono={<Trash2 className="size-4" aria-hidden />}
              onClick={() => setConfirmar('borrar')}
              disabled={ocupado}
            >
              Borrar todos los datos
            </Boton>
          }
        >
          Borra todas las cadenas, evidencias, traspasos y el registro de eventos, y el Nº de
          Referencia vuelve a empezar desde 1. Deja el sistema listo para usarlo desde cero.
        </Tarjeta>
      </div>

      <Dialogo
        abierto={confirmar === 'cargar'}
        titulo="¿Cargar los datos de prueba?"
        textoConfirmar="Sí, cargar"
        cargando={ocupado}
        onConfirmar={() => void ejecutar()}
        onCerrar={() => setConfirmar(null)}
      >
        <p>Se agregan 8 cadenas de ejemplo con sus eventos.</p>
      </Dialogo>
      <Dialogo
        abierto={confirmar === 'borrar'}
        titulo="¿Borrar todos los datos?"
        textoConfirmar="Sí, borrar todo"
        variante="peligro"
        cargando={ocupado}
        onConfirmar={() => void ejecutar()}
        onCerrar={() => setConfirmar(null)}
      >
        <p>
          Se borran <strong>todas las cadenas y el registro de eventos</strong>. No se puede
          deshacer.
        </p>
      </Dialogo>
    </div>
  )
}
