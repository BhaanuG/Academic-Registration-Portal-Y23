import { after } from 'next/server'
import { HttpError } from './db'
import { clientIp } from './client-ip'

const MINUTE = 60 * 1000

/**
 * Counts one request against `key` and refuses it above `max` per window.
 * Kept in the database because serverless instances do not share memory.
 * Returns the counter's id.
 */
export async function hit(db, { key, windowMs = MINUTE, max, hardMax, message }) {
  const window = Math.floor(Date.now() / windowMs)
  const _id = `${key}|${windowMs}|${window}`
  const { count } = await db.collection('rate_limits').findOneAndUpdate(
    { _id },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((window + 1) * windowMs) } },
    { upsert: true, returnDocument: 'after' },
  )
  if (hardMax && count > hardMax) throw Object.assign(new HttpError(429, message), { hard: true })
  if (count > max) throw new HttpError(429, message)
  return _id
}

// A network-wide limit refuses only wrong passwords: a whole campus shares one address, so honest
// typos or one attacker there must not lock every student out. Per-account limits still apply.
// Far above that, a hard ceiling still stops one address making the server hash passwords without end.
const soft = (counting) => counting.then((id) => ({ id }), (err) => { if (err.status !== 429 || err.hard) throw err; return { err } })

/** Every signed-in request. Per account, because a whole campus can share one address. */
export const limitAccount = (db, { role, username }) =>
  hit(db, { key: `api|${role}|${username}`, max: 300, message: 'Too many requests. Please wait a minute.' })

/**
 * Sign-in and password checks. Call the returned function once the password proved correct.
 * Counters that do not depend on each other are updated together: every trip to the database counts.
 * `device` is the id of a browser this account signed in on before (see knownDevice): its attempts are
 * counted apart, so someone else on the same network cannot use up the owner's attempts.
 */
export async function limitPasswordCheck(db, request, username, device) {
  const ip = clientIp(request)
  const busy = soft(hit(db, {
    key: `login|${ip}`,
    max: 1000,
    hardMax: 6000,
    message: 'The portal is busy on this network. Please wait a minute.',
  }))
  // Failures across all accounts: stops one address trying common passwords on everyone.
  const failureCount = soft(hit(db, {
    key: `fail|${ip}`,
    windowMs: 60 * MINUTE,
    max: 300,
    message: 'Too many failed attempts from this network. Try again in an hour.',
  }))
  // Per account and network address, so nobody can lock a student out from elsewhere. On the student's
  // own browser the count is per device instead, so nobody on the same network can lock them out either.
  const pair = device ? `fail|device|${device}|${username}` : `fail|${ip}|${username}`
  const shortCount = hit(db, {
    key: pair,
    windowMs: 5 * MINUTE,
    max: 10,
    message: 'Too many attempts. Try again in 5 minutes.',
  })
  const [network, failures, short] = await Promise.all([busy, failureCount, shortCount])
  const daily = await hit(db, {
    key: pair,
    windowMs: 24 * 60 * MINUTE,
    max: 50,
    message: 'Too many attempts today. Try again tomorrow or contact the administrator.',
  })
  const counters = db.collection('rate_limits')
  // Cleared after the answer is sent, so the student does not wait for it.
  const clear = () =>
    after(() =>
      Promise.all([
        failures.id && counters.updateOne({ _id: failures.id }, { $inc: { count: -1 } }),
        counters.deleteMany({ _id: { $in: [short, daily] } }),
      ]),
    )
  /** The error for a wrong password: the network-wide refusal if one applies, else `wrong`. */
  clear.refusal = (wrong) => network.err || failures.err || wrong
  return clear
}
