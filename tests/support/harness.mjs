// Runs the real route handlers in-process against a throwaway MongoDB database.
// The database is named portal_test_<random>, filled by each test file with invented data
// and dropped by `finish()`. `academic_registration` is never opened.
import { AsyncLocalStorage } from 'node:async_hooks'
import crypto from 'node:crypto'
import { MongoClient } from 'mongodb'
import './register.mjs'

if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set. Run: node --env-file=.env --test tests/')

export const dbName = `portal_test_${crypto.randomBytes(5).toString('hex')}`
process.env.MONGODB_DB = dbName
process.env.SESSION_SECRET = `test-secret-${crypto.randomBytes(24).toString('hex')}`
globalThis.__portalJar = new AsyncLocalStorage()

const mongo = new MongoClient(process.env.MONGODB_URI)
await mongo.connect()
export const db = mongo.db(dbName)

const API = new URL('../../src/app/(frontend)/portal-api/', import.meta.url)
const authRoute = await import(new URL('auth/route.js', API).href)
const resourceRoute = await import(new URL('[resource]/route.js', API).href)
export const { hashPassword } = await import('../../src/lib/passwords.js')

/** Every response body sent so far, for checks that nothing sensitive ever leaves the API. */
export const responses = []
let nextIp = 1
/** A browser: its own cookie jar and network address. Returns `api(method, path, body)` -> { status, ...json }. */
export function client({ ip = `10.77.${Math.floor(nextIp / 250)}.${(nextIp++ % 250) + 1}`, headers = {} } = {}) {
  const jar = new Map()
  const api = async (method, path, body) => {
    const [resource, query = ''] = path.split('?')
    const module = resource === 'auth' ? authRoute : resourceRoute
    const request = new Request(`http://portal.test/portal-api/${resource}${query && `?${query}`}`, {
      method,
      headers: { 'x-forwarded-for': ip, host: 'portal.test', ...headers },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    })
    const response = await globalThis.__portalJar.run(jar, () => module[method](request, { params: Promise.resolve({ resource }) }))
    responses.push({ resource, method, status: response.status, text: JSON.stringify(response.body) })
    return { status: response.status, ...response.body }
  }
  api.jar = jar
  api.ip = ip
  return api
}

export async function signIn(username, password, options) {
  const api = client(options)
  const res = await api('POST', 'auth', { username, password })
  if (res.status !== 200) throw new Error(`sign-in failed for a test account (${res.status})`)
  api.bootstrap = res
  return api
}

/** Drops the throwaway database and closes every connection. Safe to call twice. */
let finished
export function finish() {
  return (finished ||= (async () => {
    try {
      await db.dropDatabase()
    } finally {
      await mongo.close()
      await (await globalThis.__klefMongo?.catch(() => null))?.close()
    }
  })())
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => finish().finally(() => process.exit(1)))
