import { MongoClient } from 'mongodb'
import { NextResponse } from 'next/server'

// Cached on globalThis so dev hot reloads and warm serverless invocations share one pool.
export async function getDb() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set')
  if (!globalThis.__klefMongo) {
    const client = new MongoClient(process.env.MONGODB_URI, {
      maxPoolSize: 20,
      serverSelectionTimeoutMS: 8000,
    })
    globalThis.__klefMongo = client
      .connect()
      .then(async () => {
        const db = client.db(process.env.MONGODB_DB || 'academic_registration')
        // Created once per server start; indexes that already exist cost nothing.
        await Promise.all([
          // Drops expired rate-limit counters.
          db.collection('rate_limits').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
          // Lookups for one student's page, so they do not read the whole collection.
          db.collection('student_assigned_buckets').createIndex({ student_id: 1 }),
          db.collection('clusters').createIndex({ id: 1 }),
          db.collection('faculty').createIndex({ id: 1 }),
        ])
        return client
      })
      .catch((err) => {
        globalThis.__klefMongo = null // let the next request retry
        throw err
      })
  }
  const client = await globalThis.__klefMongo
  return client.db(process.env.MONGODB_DB || 'academic_registration')
}

/** An error whose message is safe to show to the user. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/** Wraps a route handler: HttpError -> JSON error, anything else -> logged 503. */
export function handler(fn) {
  return async (...args) => {
    try {
      // Changes only from this site's own pages. SameSite=Lax cookies still ride along from sibling
      // *.klef.me sites, so a browser-sent Origin from anywhere else is refused.
      const [request] = args
      const origin = request?.headers?.get('origin')
      if (origin && !['GET', 'HEAD'].includes(request.method) && (!URL.canParse(origin) || new URL(origin).host !== request.headers.get('host'))) {
        throw new HttpError(403, 'Requests from other websites are not allowed.')
      }
      return NextResponse.json(
        { ok: true, ...(await fn(...args)) },
        { headers: { 'Cache-Control': 'no-store' } },
      )
    } catch (err) {
      const known = err instanceof HttpError
      if (!known) console.error('[portal-api]', err)
      return NextResponse.json(
        {
          ok: false,
          message: known ? err.message : 'The portal is temporarily unavailable. Please try again.',
        },
        { status: known ? err.status : 503, headers: { 'Cache-Control': 'no-store' } },
      )
    }
  }
}
