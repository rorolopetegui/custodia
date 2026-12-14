# Cadena de Custodia Digital

Prototipo funcional (MVP) que digitaliza el **Registro de Cadena de Custodia de Evidencias Físicas** de Policía Científica (Ministerio del Interior, Uruguay). Proyecto de fin de carrera.

> **Prototipo académico.** Usar solo datos ficticios.

## Qué hace

- **Registro de escena** llenable en tablet, PC o celular: datos del hecho, personas vinculadas (víctima, indagado, testigo del evento, denunciante), participantes de las siete tareas obligatorias con firma manuscrita, evidencias, observaciones y funcionario de custodia (el mismo participante que hizo la preservación).
- **Nº de Referencia** autogenerado, único a nivel país: letra del departamento + 8 dígitos de un correlativo nacional (`B00000042`).
- **Cierre del registro** con validaciones (Nº SGSP obligatorio, al menos una evidencia, firmas).
- **Modificaciones al registro cerrado:** se puede corregir el registro de escena de una cadena cerrada, siempre con un motivo. Queda registrado quién lo hizo, cuándo, qué cambió (antes y después) y por qué, y aparece en el registro de eventos. La última modificación vigente se puede revertir (también queda registrado).
- **Continuidad:** cada traspaso es entre funcionarios o una recepción en laboratorio, y registra quién entrega, quién recibe, las dos firmas y si la evidencia se aceptó o se rechazó (con motivo). En la recepción en laboratorio se elige el destino de la lista del formulario oficial de Policía Científica (o se especifica a mano en «Otros») y se indican los indicios derivados (cantidad, descripción y estudio solicitado). Los traspasos solo se agregan; nunca se editan ni se borran.
- **PDF imprimible** (A4) con el diseño del formulario oficial, el logo del Ministerio y de Científica, el Nº de Referencia arriba a la derecha, sus hojas de continuidad y una hoja de derivación por cada recepción en laboratorio.
- **Ingreso con cédula y contraseña.** Los usuarios nuevos entran con `cambiame123` y tienen que cambiarla en el primer ingreso.
- **Dos tipos de usuario:** oficial (registra cadenas y traspasos) y administrador (además ve el panel y gestiona usuarios: alta, edición, baja lógica y reseteo de contraseña).
- **Datos de prueba:** desde Administración se puede vaciar el sistema o cargar 8 casos de ejemplo (`backend/custodia/datos_prueba.json`).
- **Panel de administración:** indicadores, actividad diaria, cadenas por departamento y registro de eventos (auditoría, con el usuario que hizo cada acción).

## Arquitectura

```
┌──────────────────────────┐        ┌──────────────────────────────┐        ┌──────────────┐
│ Frontend (Vercel, CDN)   │  /api  │ API Python (Vercel Function) │  SQL   │ Postgres     │
│ React + TS + Tailwind    │ ─────▶ │ FastAPI + SQLAlchemy 2       │ ─────▶ │ (Neon, free) │
│ jsPDF (PDF en navegador) │        │ Pydantic 2 (validación)      │        │              │
└──────────────────────────┘        └──────────────────────────────┘        └──────────────┘
```

| Carpeta | Contenido |
|---|---|
| `frontend/` | SPA en React 19 + TypeScript, Vite, Tailwind CSS 4, TanStack Query, React Hook Form, `signature_pad`, jsPDF |
| `backend/custodia/` | API FastAPI: modelos, esquemas, reglas de negocio, routers, datos de demo |
| `backend/tests/` | Tests de la API (pytest), corren contra SQLite o Postgres |
| `api/index.py` | Punto de entrada de la función Python en Vercel |
| `vercel.json` | Build del frontend, rewrites (`/api/*` → función Python, resto → SPA) y cabeceras de seguridad |

### Decisiones de diseño

- **Correlativo nacional atómico:** una fila contador que se incrementa con `UPDATE … RETURNING` dentro de la misma transacción que crea la cadena. Postgres bloquea la fila hasta el commit, así que no hay números repetidos, y si la transacción falla no quedan huecos. Probado con 100 altas concurrentes.
- **Inmutabilidad con trazabilidad:** una cadena cerrada no se edita como borrador (409). Los cambios van por `modificaciones`, que guarda el registro anterior completo para poder revertir y exige que el registro siga cumpliendo lo necesario para estar cerrado. Solo se revierte la última modificación vigente, así nunca se pisan cambios posteriores. Los traspasos no tienen endpoints de edición ni de borrado.
- **Auditoría:** cada acción (alta, guardado, cierre, modificación, reversión, traspaso aceptado o rechazado) inserta una fila en `evento` con el usuario que la hizo. El panel de administración lee de ahí.
- **Sesiones:** contraseñas con scrypt (biblioteca estándar de Python). La sesión es un token firmado con HMAC (`SECRET_KEY`) en una cookie `httpOnly`, `SameSite=Lax` y `Secure` en Vercel; dura 12 horas. Cambiar o resetear la contraseña, desactivar al usuario o salir invalida los tokens anteriores.
- **Errores uniformes y en español:** `{"detail": "...", "errores": [{"campo": "nro_sgsp", "mensaje": "..."}]}`. El frontend marca cada campo con su error.
- **Fechas:** se guardan en UTC y se muestran en hora de Uruguay (`America/Montevideo`).
- **Firmas:** PNG en base64, validadas por tipo y tamaño en el servidor.
- **Serverless:** sin pool de conexiones propio (`NullPool`) y con `prepare_threshold=None`, compatible con el pooler de Neon.

## Desarrollo local

Requisitos: Python 3.12+, Node 22+ y [uv](https://docs.astral.sh/uv/) (opcional, también funciona con `pip`).

```bash
# 1. Backend
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements-dev.txt
cd backend
../.venv/bin/uvicorn asgi:app --reload --port 8000
# Sin DATABASE_URL usa SQLite en backend/custodia.db. Documentación interactiva: http://localhost:8000/api/docs

# 2. Primer administrador y datos de demostración (en otra terminal, desde backend/)
../.venv/bin/python -m custodia.crear_admin --ci 12345678 --nombre Ana --apellido Pérez
../.venv/bin/python -m custodia.demo   # opcional

# 3. Frontend (en otra terminal)
cd frontend
npm install
npm run dev   # http://localhost:5173 (redirige /api al backend)
```

### Calidad

```bash
cd backend && ../.venv/bin/ruff check . && ../.venv/bin/ruff format --check . && ../.venv/bin/pytest
cd frontend && npm run lint && npm run build
```

Para correr los tests contra Postgres:

```bash
docker run -d --rm --name custodia-pg -e POSTGRES_PASSWORD=test -p 54329:5432 postgres:17-alpine
cd backend && TEST_DATABASE_URL=postgres://postgres:test@localhost:54329/postgres ../.venv/bin/pytest
```

La integración continua (`.github/workflows/ci.yml`) corre lint, formato, tests (SQLite y Postgres) y el build del frontend en cada push.

## Despliegue gratuito (Vercel + Neon)

1. Subir el repositorio a GitHub e importarlo en [Vercel](https://vercel.com/new). La configuración ya está en `vercel.json` (no hay que tocar las opciones de build).
2. En el proyecto de Vercel: **Storage → Create Database → Neon (Postgres)**. Esto crea la variable `DATABASE_URL` automáticamente.
3. En **Settings → Environment Variables**, agregar `SECRET_KEY` con un valor largo y aleatorio (por ejemplo `openssl rand -hex 32`). Firma las sesiones: sin ella la API no arranca en Vercel.
4. Volver a desplegar. Las tablas y los departamentos se crean solos en el primer arranque.
5. Crear el primer administrador apuntando a la base de Neon, desde `backend/`: `DATABASE_URL=<url de Neon> ../.venv/bin/python -m custodia.crear_admin --ci <cédula> --nombre <nombre> --apellido <apellido>`. Los demás usuarios se crean desde la app.
6. Si la base tiene datos de antes de diciembre de 2026, adaptarlos una vez: `DATABASE_URL=<url de Neon> ../.venv/bin/python -m custodia.backfill` (idempotente; pensado para datos ficticios).
7. (Opcional) Cargar datos de demo apuntando a la base de Neon: `DATABASE_URL=<url de Neon> ../.venv/bin/python -m custodia.demo`, desde `backend/`.

## API

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/api/auth/login` | Ingreso con cédula y contraseña (abre la sesión) |
| `POST` | `/api/auth/logout` | Cierra la sesión |
| `GET` | `/api/auth/yo` | Usuario de la sesión |
| `POST` | `/api/auth/cambiar-password` | Cambio de contraseña (obligatorio en el primer ingreso) |
| `GET` | `/api/departamentos` | Departamentos y sus letras |
| `GET` | `/api/cadenas?q=&estado=&departamento_id=&limit=&offset=` | Listado paginado con búsqueda |
| `POST` | `/api/cadenas` | Crea un borrador y asigna el Nº de Referencia |
| `GET` | `/api/cadenas/{nro_referencia}` | Detalle completo |
| `PUT` | `/api/cadenas/{nro_referencia}` | Guarda el borrador (solo en estado borrador) |
| `POST` | `/api/cadenas/{nro_referencia}/cerrar` | Cierra el registro de escena (valida lo obligatorio) |
| `POST` | `/api/cadenas/{nro_referencia}/traspasos` | Registra un traspaso (solo con la cadena cerrada); en laboratorio, con los indicios derivados |
| `POST` | `/api/cadenas/{nro_referencia}/modificaciones` | Modifica el registro de escena de una cadena cerrada (con motivo) |
| `POST` | `/api/cadenas/{nro_referencia}/modificaciones/{id}/revertir` | Revierte la última modificación vigente |
| `GET` | `/api/admin/resumen` | Métricas (admin) |
| `GET` | `/api/admin/eventos?tipo=&departamento_id=&nro_referencia=` | Registro de eventos (admin) |
| `GET` `POST` | `/api/admin/usuarios` | Listado y alta de usuarios (admin) |
| `PUT` | `/api/admin/usuarios/{id}` | Edición, cambio de tipo y baja lógica (admin) |
| `POST` | `/api/admin/usuarios/{id}/resetear-password` | Vuelve a la contraseña inicial (admin) |
| `POST` | `/api/admin/datos-prueba/borrar` | Borra cadenas y eventos, reinicia el Nº de Referencia; mantiene usuarios (admin) |
| `POST` | `/api/admin/datos-prueba/cargar` | Carga los casos de `backend/custodia/datos_prueba.json` con el sistema vacío (admin) |

## Limitaciones conocidas (fuera del MVP)

- El ingreso no tiene límite de intentos ni recuperación de contraseña por email (la resetea un administrador).
- Todos los usuarios ven las cadenas de todos los departamentos (decisión del MVP).
- Sin modo offline: en la escena hace falta conexión.
- El criterio para dar una cadena por "finalizada" queda para más adelante.
- No hay migraciones de esquema (Alembic): las tablas se crean al arrancar. Antes de un uso real habría que incorporarlas.
