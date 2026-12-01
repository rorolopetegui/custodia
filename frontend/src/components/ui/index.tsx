import { clsx } from 'clsx'
import { Loader2 } from 'lucide-react'
import {
  forwardRef,
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'

// ---------- Botón ----------

type Variante = 'primario' | 'secundario' | 'fantasma' | 'peligro' | 'exito'

const VARIANTES: Record<Variante, string> = {
  primario: 'bg-brand-800 text-white hover:bg-brand-700 shadow-sm',
  secundario:
    'bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 shadow-sm',
  fantasma: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  peligro: 'bg-red-600 text-white hover:bg-red-500 shadow-sm',
  exito: 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm',
}

interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante
  tamaño?: 'sm' | 'md' | 'lg'
  cargando?: boolean
  icono?: ReactNode
}

export function Boton({
  variante = 'primario',
  tamaño = 'md',
  cargando = false,
  icono,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}: BotonProps) {
  return (
    <button
      type={type}
      disabled={disabled || cargando}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-60',
        tamaño === 'sm' && 'h-8 px-3 text-xs',
        tamaño === 'md' && 'h-10 px-4 text-sm',
        tamaño === 'lg' && 'h-12 px-5 text-base',
        VARIANTES[variante],
        className,
      )}
      {...props}
    >
      {cargando ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icono}
      {children}
    </button>
  )
}

// ---------- Campos de formulario ----------

const claseControl = (error?: string) =>
  clsx(
    'block w-full rounded-lg border-0 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm ring-1 ring-inset',
    'placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:outline-none',
    'disabled:bg-slate-50 disabled:text-slate-500',
    error ? 'ring-red-400 focus:ring-red-500' : 'ring-slate-300 focus:ring-brand-500',
  )

interface CampoProps {
  etiqueta: string
  error?: string
  ayuda?: string
  obligatorio?: boolean
  className?: string
  children: (props: {
    id: string
    'aria-invalid'?: boolean
    'aria-describedby'?: string
  }) => ReactNode
}

/** Etiqueta + control + ayuda o error, con los atributos de accesibilidad conectados. */
export function Campo({ etiqueta, error, ayuda, obligatorio, className, children }: CampoProps) {
  const id = useId()
  const idDescripcion = `${id}-desc`
  return (
    <div className={clsx('min-w-0', className)}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
        {etiqueta}
        {obligatorio && (
          <span className="ml-0.5 text-red-500" title="Obligatorio para cerrar">
            *
          </span>
        )}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': error || ayuda ? idDescripcion : undefined,
      })}
      {(error || ayuda) && (
        <p
          id={idDescripcion}
          className={clsx('mt-1.5 text-xs', error ? 'text-red-600' : 'text-slate-500')}
        >
          {error ?? ayuda}
        </p>
      )}
    </div>
  )
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { error?: string }

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ error, className, ...props }, ref) => (
    <input ref={ref} className={clsx(claseControl(error), className)} {...props} />
  ),
)
Input.displayName = 'Input'

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { error?: string }

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ error, className, ...props }, ref) => (
    <select ref={ref} className={clsx(claseControl(error), 'pr-10', className)} {...props} />
  ),
)
Select.displayName = 'Select'

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { error?: string }

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ error, className, ...props }, ref) => (
    <textarea
      ref={ref}
      rows={3}
      className={clsx(claseControl(error), 'resize-y', className)}
      {...props}
    />
  ),
)
Textarea.displayName = 'Textarea'

// ---------- Contenedores ----------

interface SeccionProps {
  titulo: string
  descripcion?: string
  acciones?: ReactNode
  children: ReactNode
  className?: string
}

export function Seccion({ titulo, descripcion, acciones, children, className }: SeccionProps) {
  return (
    <section className={clsx('rounded-xl bg-white shadow-sm ring-1 ring-slate-200', className)}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{titulo}</h2>
          {descripcion && <p className="mt-0.5 text-sm text-slate-500">{descripcion}</p>}
        </div>
        {acciones}
      </header>
      <div className="p-5">{children}</div>
    </section>
  )
}

export function Insignia({
  color = 'gris',
  children,
}: {
  color?: 'gris' | 'azul' | 'verde' | 'ambar' | 'rojo'
  children: ReactNode
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        color === 'gris' && 'bg-slate-50 text-slate-700 ring-slate-200',
        color === 'azul' && 'bg-brand-50 text-brand-700 ring-brand-200',
        color === 'verde' && 'bg-emerald-50 text-emerald-700 ring-emerald-200',
        color === 'ambar' && 'bg-amber-50 text-amber-800 ring-amber-200',
        color === 'rojo' && 'bg-red-50 text-red-700 ring-red-200',
      )}
    >
      {children}
    </span>
  )
}

export function Alerta({
  tipo = 'info',
  titulo,
  children,
}: {
  tipo?: 'info' | 'error' | 'exito' | 'aviso'
  titulo?: string
  children?: ReactNode
}) {
  return (
    <div
      role={tipo === 'error' ? 'alert' : 'status'}
      className={clsx(
        'rounded-lg px-4 py-3 text-sm ring-1 ring-inset',
        tipo === 'info' && 'bg-brand-50 text-brand-800 ring-brand-200',
        tipo === 'error' && 'bg-red-50 text-red-800 ring-red-200',
        tipo === 'exito' && 'bg-emerald-50 text-emerald-800 ring-emerald-200',
        tipo === 'aviso' && 'bg-amber-50 text-amber-900 ring-amber-200',
      )}
    >
      {titulo && <p className="font-semibold">{titulo}</p>}
      {children && <div className={clsx(titulo && 'mt-1')}>{children}</div>}
    </div>
  )
}

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div
      className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"
      role="status"
    >
      <Loader2 className="size-5 animate-spin" aria-hidden />
      {texto}
    </div>
  )
}

export function Vacio({
  icono,
  titulo,
  children,
}: {
  icono: ReactNode
  titulo: string
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-3 rounded-full bg-slate-100 p-3 text-slate-500">{icono}</div>
      <p className="font-semibold text-slate-900">{titulo}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-slate-500">{children}</div>}
    </div>
  )
}

/** Dato de solo lectura: etiqueta arriba, valor abajo. */
export function Dato({
  etiqueta,
  children,
  mono,
}: {
  etiqueta: string
  children: ReactNode
  mono?: boolean
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">{etiqueta}</dt>
      <dd className={clsx('mt-1 text-sm break-words text-slate-900', mono && 'font-mono')}>
        {children || <span className="text-slate-400">—</span>}
      </dd>
    </div>
  )
}
