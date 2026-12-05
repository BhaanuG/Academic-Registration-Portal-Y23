// The eligibility engine (src/lib/academic.js) must give exactly the output the old SQLite engine gave
// for three students. tests/fixtures/engine-snapshot.json holds that output; the old data is gone, so
// tests/support/engine-seed.mjs rebuilds the smallest set of reference tables that reproduces it.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { after, before, test } from 'node:test'
import { db, finish } from './support/harness.mjs'
import { seedFromSnapshot } from './support/engine-seed.mjs'
import { getApplicableBuckets, getEligibleCourses, getStudentAcademicSubjects, getStudentFacultyDirectory, loadStudent, loadTables } from '../src/lib/academic.js'

const snapshot = JSON.parse(fs.readFileSync(new URL('./fixtures/engine-snapshot.json', import.meta.url), 'utf8'))
const plain = (value) => JSON.parse(JSON.stringify(value))

before(async () => {
  const seed = seedFromSnapshot(snapshot)
  for (const [name, docs] of Object.entries(seed)) if (docs.length) await db.collection(name).insertMany(docs)
})
after(finish)

for (const [studentId, expected] of Object.entries(snapshot)) {
  test(`engine output matches the snapshot for ${studentId}`, async () => {
    const t = await loadTables(db)
    const ctx = await loadStudent(db, studentId)
    const { profile } = expected
    assert.deepEqual(Object.fromEntries(Object.keys(profile).map((k) => [k, ctx.student[k]])), profile)
    assert.deepEqual(plain(getApplicableBuckets(t, ctx)), expected.applicableBuckets)
    for (const bucketId of Object.keys(expected.eligibleCourses)) {
      assert.deepEqual(plain(getEligibleCourses(t, ctx, bucketId)), expected.eligibleCourses[bucketId], `eligible courses in ${bucketId}`)
    }
    assert.deepEqual(plain(getStudentAcademicSubjects(t, ctx)), expected.academicSubjects)
    assert.deepEqual(plain(getStudentFacultyDirectory(t, ctx)), expected.facultyDirectory)
  })
}
