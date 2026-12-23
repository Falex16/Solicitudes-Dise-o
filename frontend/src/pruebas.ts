import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest'
import { reiniciar } from './mocks/datos'
import { handlers } from './mocks/handlers'

export const servidor = setupServer(...handlers)

beforeAll(() => servidor.listen({ onUnhandledRequest: 'error' }))
beforeEach(reiniciar)
afterEach(() => servidor.resetHandlers())
afterAll(() => servidor.close())
