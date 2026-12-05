// Folds the three old per-row tables (student_subject_selections, student_faculty_preferences,
// student_preference_finalizations) into one `registrations` document per student, and creates
// the two indexes the portal relies on.
//
//   node --env-file=.env scripts/fold-registrations.mjs           dry run, writes nothing
//   node --env-file=.env scripts/fold-registrations.mjs --write
//
// Safe to run again: a registration that already exists is never overwritten.
import { MongoClient } from 'mongodb'

const write = process.argv.includes('--write')
const mongo = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
const parse = (value) => {
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}
const stamp = (value) => (value ? new Date(`${String(value).replace(' ', 'T')}Z`) : null)

try {
  const db = mongo.db(process.env.MONGODB_DB || 'academic_registration')
  const [students, selections, preferences, finalizations] = await Promise.all([
    db.collection('students').distinct('_id'),
    db.collection('student_subject_selections').find().toArray(),
    db.collection('student_faculty_preferences').find().toArray(),
    db.collection('student_preference_finalizations').find().toArray(),
  ])
  const known = new Set(students)
  const docs = new Map()
  const of = (studentId) => {
    if (!docs.has(studentId)) {
      docs.set(studentId, {
        _id: studentId,
        selections: {},
        preferences: {},
        finalization: { status: 'EDITABLE', finalized_at: null, reopened_at: null },
        lastRoute: null,
        writer: null,
        seq: null,
        updatedAt: new Date(0),
      })
    }
    return docs.get(studentId)
  }
  const touch = (doc, value) => {
    const at = stamp(value)
    if (at && at > doc.updatedAt) doc.updatedAt = at
  }
  for (const r of selections) {
    const doc = of(r.student_id)
    doc.selections[r.bucket_id] = r.course_code
    touch(doc, r.updated_at)
  }
  for (const r of preferences) {
    const doc = of(r.student_id)
    doc.preferences[r.preference_key] = parse(r.preference_value)
    touch(doc, r.updated_at)
  }
  for (const r of finalizations) {
    const doc = of(r.student_id)
    // "REOPENED" is the same as editable: the student can change things again.
    doc.finalization = { status: r.status === 'FINALIZED' ? 'FINALIZED' : 'EDITABLE', finalized_at: r.finalized_at, reopened_at: r.reopened_at }
    touch(doc, r.updated_at)
  }
  for (const doc of docs.values()) if (doc.updatedAt.getTime() === 0) doc.updatedAt = new Date()

  const orphans = [...docs.keys()].filter((id) => !known.has(id))
  const folded = [...docs.values()].filter((d) => known.has(d._id))
  const existing = new Set(await db.collection('registrations').distinct('_id', { _id: { $in: folded.map((d) => d._id) } }))
  const fresh = folded.filter((d) => !existing.has(d._id))
  console.log(`source: ${selections.length} selections, ${preferences.length} preferences, ${finalizations.length} finalizations`)
  console.log(`registrations: ${folded.length} students, ${existing.size} already folded, ${fresh.length} to add`)
  if (orphans.length) console.warn(`skipping ${orphans.length} with no student record`)

  if (!write) {
    console.log('Dry run. Add --write to fold and create the indexes.')
  } else {
    if (fresh.length) {
      await db.collection('registrations').bulkWrite(
        fresh.map(({ _id, ...fields }) => ({ updateOne: { filter: { _id }, update: { $setOnInsert: fields }, upsert: true } })),
      )
    }
    await db.collection('student_assigned_buckets').createIndex({ student_id: 1 })
    await db.collection('faculty_allocations').createIndex({ course_code: 1 })
    console.log(`registrations now ${await db.collection('registrations').countDocuments()}; indexes created.`)
  }
} finally {
  await mongo.close()
}
