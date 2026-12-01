import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'

import { Layout } from '@/components/Layout'
import { Cargando } from '@/components/ui'
import { RequiereSesion } from '@/features/sesion/RequiereSesion'
import { ApiError, configurarAlPerderSesion } from '@/lib/api'
import { CadenaPage } from '@/pages/CadenaPage'
import { CadenasPage } from '@/pages/CadenasPage'
import { NoEncontradoPage } from '@/pages/NoEncontradoPage'

import './index.css'

// El panel de administración (gráficos incluidos) se descarga solo cuando se abre.
// oxlint-disable-next-line react/only-export-components -- archivo de entrada, sin fast refresh
const AdminPage = lazy(() => import('@/pages/AdminPage').then((m) => ({ default: m.AdminPage })))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: false,
      // No reintenta errores del cliente (404, 401, 422): solo fallas de red o del servidor.
      retry: (intentos, error) =>
        intentos < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
})

// Si la sesión vence o se cierra en otro lado, se descarta lo cacheado y vuelve el ingreso.
configurarAlPerderSesion(() => {
  queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'yo' })
  queryClient.setQueryData(['yo'], null)
})

const router = createBrowserRouter([
  {
    element: (
      <RequiereSesion>
        <Layout />
      </RequiereSesion>
    ),
    children: [
      { path: '/', element: <CadenasPage /> },
      { path: '/cadenas/:ref', element: <CadenaPage /> },
      {
        path: '/admin',
        element: (
          <Suspense fallback={<Cargando />}>
            <AdminPage />
          </Suspense>
        ),
      },
      { path: '*', element: <NoEncontradoPage /> },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
