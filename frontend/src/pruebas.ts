import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest'
import { reiniciar } from './mocks/datos'
import { handlers } from './mocks/handlers'

export const servidor = setupServer(...handlers)

beforeAll(() => servidor.listen({ onUnhandledRequest: 'error' }))
beforeEach(reiniciar)
afterEach(() => servidor.resetHandlers())
afterAll(() => servidor.close())

/** Pide directo al servidor simulado, como el usuario indicado. */
export async function pedir(usuario: number, metodo: string, camino: string, cuerpo?: object) {
  const esFormulario = cuerpo instanceof FormData
  const r = await fetch('http://localhost/api' + camino, {
    method: metodo,
    headers: {
      Cookie: `JSESSIONID=sim-${usuario}; XSRF-TOKEN=t`,
      'X-XSRF-TOKEN': 't',
      ...(cuerpo && !esFormulario ? { 'Content-Type': 'application/json' } : {}),
    },
    body: esFormulario ? cuerpo : cuerpo && JSON.stringify(cuerpo),
  })
  const t = await r.text()
  return { estado: r.status, cuerpo: t ? JSON.parse(t) : undefined }
}

export function formulario(valores: Record<string, string | File | string[]>) {
  const fd = new FormData()
  for (const [k, v] of Object.entries(valores)) for (const x of Array.isArray(v) ? v : [v]) fd.append(k, x)
  return fd
}
export const pdf = () => new File(['x'], 'archivo.pdf')
