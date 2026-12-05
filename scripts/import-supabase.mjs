// Copies the real private details from Supabase into MongoDB students and gives every student who has
// no password yet their mobile number as first password (same rule as Y24).
//   node --env-file=.env scripts/import-supabase.mjs           (dry run: counts only)
//   node --env-file=.env scripts/import-supabase.mjs --write
// Never overwrites a password a student already has. Supabase's student_custom_passwords are not copied.
import pg from 'pg'
import { MongoClient } from 'mongodb'
import { issueFirstPassword } from '../src/lib/passwords.js'

const write = process.argv.includes('--write')
const FIELDS = ['mobile_number', 'aadhaar_number', 'apaar_number', 'parent_phone_number', 'counselor_name', 'counselor_mobile', 'counselor_email']

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
const { rows } = await pool.query(`SELECT student_id, ${FIELDS.join(', ')} FROM students`)
await pool.end()

const mongo = new MongoClient(process.env.MONGODB_URI)
await mongo.connect()
const students = mongo.db(process.env.MONGODB_DB || 'academic_registration').collection('students')
const known = new Set(await students.distinct('_id'))

let updated = 0, passwords = 0, random = 0, missing = 0
for (const row of rows) {
  const id = String(row.student_id)
  if (!known.has(id)) { missing++; continue }
  const set = Object.fromEntries(FIELDS.map((f) => [f, row[f]]))
  const { password, fields } = await issueFirstPassword(row.mobile_number)
  if (password !== String(row.mobile_number || '').replace(/\D/g, '').slice(-10)) random++
  if (!write) continue
  updated += (await students.updateOne({ _id: id }, { $set: set })).modifiedCount
  passwords += (await students.updateOne({ _id: id, passwordHash: { $exists: false } }, { $set: fields })).modifiedCount
}
console.log({ supabase: rows.length, mongo: known.size, notInMongo: missing, withoutValidNumber: random, write, updated, passwordsSet: passwords })
if (random) console.log('Students without a valid number got a random password nobody knows: reset them from the admin screen after fixing their number.')
await mongo.close()
