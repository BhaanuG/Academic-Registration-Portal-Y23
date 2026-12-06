// API test. Runs the real route handlers (src/app/(frontend)/portal-api) against a throwaway MongoDB
// database that holds only invented data and is dropped afterwards (see tests/support/harness.mjs).
//
//   node --env-file=.env --test tests/
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import crypto from 'node:crypto'
import { client, db, finish, hashPassword, responses, signIn } from './support/harness.mjs'

const ADMIN = '9000000001'
const ADMIN_PASSWORD = 'Admin-Pass-2026!x'
const mobileOf = (n) => String(9100000000 + n)

// Reference data: 3 clusters, 3 sections, 4 buckets, 6 courses, 3 lecturers.
const course = (code, bucket, category, components, hours = [3, 0, 0, 0], active = 1) => ({
  code, name: `Course ${code}`, bucket_id: bucket, category_code: category, credits: 3,
  lecture_hours: hours[0], tutorial_hours: hours[1], practical_hours: hours[2], skill_hours: hours[3],
  components: JSON.stringify(components), description: `Invented ${code}`, prerequisite: null, is_active: active, is_crt: 0,
})
const allocation = (course_code, section_id, component, faculty_id) => {
  const id = `${course_code}|${section_id}|${component}|${faculty_id}`
  return { _id: id, id, course_code, section_id, sub_section: null, component, faculty_id, term_id: 'T' }
}
const row = (student_id, bucket_id, code, lec = 'NA', prac = 'NA', skill = 'NA', desc = null) => ({
  student_id, bucket_id, default_course_code: code, default_course_desc: desc, is_mandatory: 1, lec_section: lec, prac_section: prac, skill_section: skill,
})
const studentDoc = async (n, cluster = 'Cluster-1', extra = {}) => {
  const id = `23000000${String(n).padStart(2, '0')}`
  return {
    _id: id, id: `student-${id}`, student_id: id, name: `Test Student ${n}`, university_email: `${id}@kluniversity.in`,
    personal_email: `student${n}@example.com`, mobile_number: mobileOf(n), gender: 'Female', date_of_birth: '2005-01-02',
    aadhaar_number: `55550000${String(n).padStart(4, '0')}`, apaar_number: `77770000${String(n).padStart(4, '0')}`,
    residency_status: 'Hosteler', parent_name: 'Test Parent', parent_phone_number: '9200000000', program: 'CSE', specialization: '',
    student_type: 'CRT', placement_status: 'Placed', addon_status: 'None', cluster_id: cluster,
    counselor_name: 'Test Counselor', counselor_id: '9990', counselor_mobile: '9300000000', counselor_email: 'c@example.com',
    passwordHash: await hashPassword(mobileOf(n)), passwordCipher: null, ...extra,
  }
}
const sid = (n) => `23000000${String(n).padStart(2, '0')}`
// Students: 1 A (Cluster-1, one choice in C4), 2 B (two choices in C4), 3 C (Cluster-2), 4 UNVERIFIED, 5.. one per stateful test.
const [A, B, C, U] = [sid(1), sid(2), sid(3), sid(4)]
const FIRST_FREE = 5
const LAST = 24

before(async () => {
  await db.collection('clusters').insertMany([
    { _id: 'Cluster-1', id: 'Cluster-1', name: 'Cluster 1', section_range: 'S1 — S50' },
    { _id: 'Cluster-2', id: 'Cluster-2', name: 'Cluster 2', section_range: 'S51 — S100' },
    { _id: 'UNVERIFIED', id: 'UNVERIFIED', name: 'Unverified Cluster', section_range: 'Pending Confirmation' },
  ])
  await db.collection('sections').insertMany([['S-1', 1, 'Cluster-1'], ['S-2', 2, 'Cluster-1'], ['S-51', 51, 'Cluster-2']].map(([id, n, c]) => ({ _id: id, id, section_number: n, cluster_id: c })))
  await db.collection('buckets').insertMany([
    ['C0', 'PRI', 'Project', 0], ['C1', 'OE1', 'Open Elective 1', 1], ['C2', 'OE2', 'Open Elective 2', 2], ['C4', 'PE', 'Professional Elective', 4],
  ].map(([id, short_code, title, sort_order]) => ({ _id: id, id, short_code, title, sort_order, min_credits: 2, max_credits: 4, is_active: 1 })))
  await db.collection('courses').insertMany([
    course('TST0001', 'C0', 'CORE', ['L', 'P'], [1, 0, 2, 0]),
    course('OETA0001', 'C1', 'OE1', ['L']),
    course('OETA0002', 'C1', 'OE1', ['L']),
    course('OETB0001', 'C2', 'OE2', ['L']),
    course('TST0002', 'C4', 'CORE', ['L']),
    course('TST0003', 'C4', 'CORE', ['L']),
  ])
  await db.collection('faculty').insertMany(
    [['F90001', 'Dr Test One'], ['F90002', 'Dr Test Two'], ['F90003', 'Dr Test Three']].map(([id, name]) => ({
      _id: id, id, name, designation: 'Professor', department: 'Computer Science & Engineering', email: null, phone: null, is_active: 1,
    })),
  )
  await db.collection('faculty_allocations').insertMany([
    allocation('TST0001', 'S-1', 'L', 'F90001'), allocation('TST0001', 'S-1', 'P', 'F90002'), allocation('TST0001', 'S-2', 'L', 'F90003'),
    allocation('OETA0001', 'S-1', 'L', 'F90001'), allocation('OETA0002', 'S-1', 'L', 'F90002'),
    allocation('TST0002', 'S-1', 'L', 'F90003'), allocation('TST0003', 'S-1', 'L', 'F90001'),
  ])

  const students = [
    await studentDoc(1), await studentDoc(2), await studentDoc(3, 'Cluster-2'), await studentDoc(4, 'UNVERIFIED'),
    // An account that has no password set: nothing can sign in to it.
    { ...(await studentDoc(LAST + 1)), passwordHash: undefined },
  ]
  for (let n = FIRST_FREE; n <= LAST; n++) students.push(await studentDoc(n))
  await db.collection('students').insertMany(students)
  const assigned = []
  for (const s of students) {
    const id = s._id
    const prac = s.cluster_id === 'Cluster-2' ? 'S-51' : 'S-1'
    assigned.push(row(id, 'C0', 'TST0001', prac, prac), row(id, 'C1', 'OE1', 'S1-S35', 'NA', 'NA', 'Select A Course From OE1 Sheet'), row(id, 'C4', 'TST0002', 'S-1'))
    if (id === B) assigned.push(row(id, 'C4', 'TST0003', 'S-1'))
  }
  await db.collection('student_assigned_buckets').insertMany(assigned)
  await db.collection('admins').insertOne({ _id: ADMIN, name: 'Test Admin', email: 'admin@example.com', passwordHash: await hashPassword(ADMIN_PASSWORD), passwordCipher: null })
})

after(finish)

const adminClient = () => signIn(ADMIN, ADMIN_PASSWORD)
const studentClient = (n) => signIn(sid(n), mobileOf(n))
const NONE = { writer: null, seq: null }
let tabs = 0
/** Opens the portal in a fresh tab and returns a function that saves the way that tab would. */
async function openTab(api) {
  const { user, registration } = await api('GET', 'auth')
  const writer = `tab-${++tabs}`
  let seq = 0
  return (data, override) =>
    api('PUT', 'registration', { studentId: user.username, writer, seq: ++seq, base: registration.version, selections: {}, preferences: {}, ...data, ...override })
}
const noSecrets = (value) => assert.doesNotMatch(JSON.stringify(value), /passwordHash|passwordCipher/)

test('anonymous visitors get nothing', async () => {
  const api = client()
  assert.deepEqual((await api('GET', 'auth')).user, null)
  const reads = ['students', 'faculty', 'buckets', 'courses', 'admins', 'registrations', 'imports', 'dashboard-stats', 'catalogue', 'student-profile', 'student-subjects', 'student-eligible-buckets', `faculty?studentId=${A}`, `students?id=${A}`]
  for (const r of reads) assert.equal((await api('GET', r)).status, 401, `GET ${r}`)
  for (const r of ['students', 'faculty', 'buckets', 'courses', 'admins']) {
    assert.equal((await api('POST', r, {})).status, 401, `POST ${r}`)
    assert.equal((await api('PUT', `${r}?id=x`, {})).status, 401, `PUT ${r}`)
    if (r !== 'admins') assert.equal((await api('PATCH', r, { dryRun: true, records: [] })).status, 401, `PATCH ${r}`) // admins cannot be imported
    assert.equal((await api('DELETE', `${r}?id=x`)).status, 401, `DELETE ${r}`)
  }
  assert.equal((await api('PUT', 'registration', { studentId: A })).status, 401)
  assert.equal((await api('POST', 'reveal-student-credential', { studentId: A, field: 'aadhaar' })).status, 401)
  assert.equal((await api('PUT', 'auth', { currentPassword: 'x', newPassword: 'Another-Pass-2026!' })).status, 401)
  assert.equal((await api('PATCH', 'auth', { studentId: A })).status, 401)
  assert.equal((await api('DELETE', 'auth')).status, 200) // signing out needs no session
  assert.equal((await db.collection('students').countDocuments({ passwordHash: { $exists: true } })) > 0, true)
})

test('bad credentials, operator injection and forged cookies are refused', async () => {
  const api = client()
  const attempt = (username, password) => api('POST', 'auth', { username, password })
  assert.equal((await attempt(A, 'wrong-password-1')).status, 401)
  assert.equal((await attempt(A, '2005-01-02')).status, 401) // date of birth is not a password
  assert.equal((await attempt('2399999999', mobileOf(1))).status, 401) // unknown account
  assert.equal((await attempt(sid(LAST + 1), mobileOf(LAST + 1))).status, 401) // account without a password
  assert.equal((await attempt(sid(LAST + 1), 'x')).status, 401)
  assert.equal((await attempt(A, mobileOf(2))).status, 401) // someone else's mobile number
  assert.equal((await attempt({ $ne: null }, { $ne: null })).status, 400)
  assert.equal((await attempt(A, { $ne: '' })).status, 400)
  assert.equal((await attempt(A, ['a'])).status, 400)
  assert.equal((await attempt(A, '')).status, 400)
  assert.equal((await attempt('12345', mobileOf(1))).status, 400)
  assert.equal((await attempt(`${A}' || '1'=='1`, 'x')).status, 400)
  assert.equal((await attempt(A, 'x'.repeat(500))).status, 400)

  const forge = async (cookie) => {
    const b = client()
    b.jar.set('klef_portal_session', cookie)
    assert.deepEqual((await b('GET', 'auth')).user, null)
    assert.equal((await b('GET', 'students')).status, 401)
  }
  const claims = Buffer.from(JSON.stringify({ role: 'admin', username: ADMIN, iat: Date.now() })).toString('base64url')
  await forge(`${claims}.AAAA`)
  await forge(claims)
  await forge('')
  // Signed with some other secret.
  const sign = (secret, input) => crypto.createHmac('sha256', secret).update(input).digest('base64url')
  const body = Buffer.from(JSON.stringify({ role: 'admin', username: ADMIN, iat: Date.now(), credential: sign('other', 'x') })).toString('base64url')
  await forge(`${body}.${sign('other-secret-other-secret-other-secret', body)}`)
  // A student's genuine cookie with the role edited to admin no longer matches its signature.
  const student = await studentClient(5)
  const [real] = student.jar.get('klef_portal_session').split('.')
  const edited = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(real, 'base64url')), role: 'admin' })).toString('base64url')
  await forge(`${edited}.${student.jar.get('klef_portal_session').split('.')[1]}`)
})

test('sign-in: mobile number is the first password and the bootstrap is complete', async () => {
  const student = await studentClient(5)
  const boot = student.bootstrap
  assert.deepEqual(Object.keys(boot).sort(), ['allocations', 'buckets', 'faculty', 'ok', 'registration', 'status', 'student', 'user'].sort())
  assert.deepEqual(boot.user, { username: sid(5), name: 'Test Student 5', role: 'student' })
  assert.equal(boot.student.student_id, sid(5))
  assert.equal(boot.buckets.length, 4)
  assert.equal(boot.faculty.length, 3)
  assert.equal(boot.allocations.length, 7)
  assert.deepEqual(boot.registration, { selections: {}, preferences: {}, finalization: { status: 'EDITABLE', finalized_at: null, reopened_at: null }, lastRoute: null, version: NONE })
  noSecrets(boot)
  assert.equal((await student('GET', 'auth')).student.student_id, sid(5))

  const admin = await adminClient()
  assert.deepEqual(Object.keys(admin.bootstrap).sort(), ['ok', 'status', 'user'])
  assert.deepEqual(admin.bootstrap.user, { username: ADMIN, name: 'Test Admin', role: 'admin', email: 'admin@example.com' })
  assert.equal((await admin('DELETE', 'auth')).status, 200)
  assert.deepEqual((await admin('GET', 'auth')).user, null)
  assert.equal((await admin('GET', 'students')).status, 401)
})

test('students only ever read their own data', async () => {
  const a = await studentClient(1)
  const own = await a('GET', 'student-profile')
  assert.equal(own.status, 200)
  assert.equal(own.data.student_id, A)
  assert.equal(own.data.cluster_name, 'Cluster 1')
  assert.equal((await a('GET', `student-profile?studentId=${A}`)).status, 200)
  for (const r of ['student-profile', 'student-subjects', 'student-eligible-buckets', 'faculty']) {
    assert.equal((await a('GET', `${r}?studentId=${B}`)).status, 403, r)
  }
  assert.equal((await a('GET', `student-profile?studentId=${B}`)).text, undefined)
  // Everything that lists or edits records is for admins.
  for (const r of ['students', 'faculty', 'buckets', 'courses', 'admins', 'registrations', 'imports', 'dashboard-stats']) {
    assert.equal((await a('GET', r)).status, 403, `GET ${r}`)
  }
  assert.equal((await a('GET', `students?id=${A}`)).status, 403)
  assert.equal((await a('GET', `students?id=${B}`)).status, 403)
  for (const r of ['students', 'faculty', 'buckets', 'courses', 'admins']) {
    assert.equal((await a('POST', r, {})).status, 403, `POST ${r}`)
    assert.equal((await a('PUT', `${r}?id=x`, {})).status, 403)
    if (r !== 'admins') assert.equal((await a('PATCH', r, { dryRun: true, records: [] })).status, 403)
    assert.equal((await a('DELETE', `${r}?id=x`)).status, 403)
  }
  assert.equal((await a('PATCH', 'auth', { studentId: B })).status, 403)
  assert.equal((await a('PATCH', 'auth', { adminId: ADMIN })).status, 403)
  assert.equal((await a('GET', 'catalogue')).status, 200)
})

test('student pages read what the engine gives', async () => {
  const a = await studentClient(1)
  const { data, count } = await a('GET', 'student-subjects')
  assert.equal(count, 3)
  const bySubject = Object.fromEntries(data.map((s) => [s.bucket_id, s]))
  assert.equal(bySubject.C0.course_code, 'TST0001')
  assert.equal(bySubject.C0.status, 'STUDENT_FACULTY_MAPPING_VERIFIED')
  assert.deepEqual(bySubject.C0.faculty.map((f) => `${f.faculty_id}-${f.component}`).sort(), ['F90001-L', 'F90002-P'])
  assert.equal(bySubject.C1.is_elective, true)
  assert.equal(bySubject.C1.status, 'ELIGIBLE_TO_SELECT')
  assert.deepEqual(bySubject.C1.eligible_courses.map((c) => c.code), ['OETA0001', 'OETA0002'])
  assert.deepEqual(bySubject.C4.eligible_courses, [])
  assert.deepEqual((await a('GET', 'student-eligible-buckets')).data.map((b) => b.id), ['C0', 'C1', 'C4'])
  const directory = await a('GET', `faculty?studentId=${A}`)
  assert.ok(directory.count > 0 && directory.data.every((r) => r.empId && r.facultyName && r.courseCode))
  const unverified = await (await studentClient(4)).bootstrap
  assert.equal(unverified.student.cluster_id, 'UNVERIFIED')
  const pending = await (await signIn(U, mobileOf(4)))('GET', 'student-subjects')
  assert.ok(pending.data.every((s) => s.status === 'PENDING_INSTITUTIONAL_CONFIRMATION'))

  const admin = await adminClient()
  assert.equal((await admin('GET', `student-profile?studentId=${B}`)).data.student_id, B)
  assert.equal((await admin('GET', 'student-profile')).status, 400)
  assert.equal((await admin('GET', 'student-profile?studentId=2399999999')).status, 404)
  assert.equal((await admin('GET', `student-subjects?studentId=${B}`)).count, 4)
  assert.equal((await admin('GET', `student-eligible-buckets?studentId=${B}`)).status, 200)
  assert.equal((await admin('GET', `faculty?studentId=${B}`)).status, 200)
  assert.equal((await admin('GET', 'catalogue')).buckets.length, 4)
})

test('Aadhaar and APAAR are masked, and only the owner or an admin can reveal them', async () => {
  const a = await studentClient(1)
  const profile = (await a('GET', 'student-profile')).data
  assert.equal(profile.aadhaar_number, 'XXXX XXXX 0001')
  assert.equal(profile.apaar_number, 'XXXX XXXX 0001')
  assert.equal(a.bootstrap.student.aadhaar_number, 'XXXX XXXX 0001')
  const admin = await adminClient()
  const listed = (await admin('GET', 'students')).docs.find((s) => s.username === A)
  assert.equal(listed.aadhaarNumber, 'XXXX XXXX 0001')
  assert.equal(listed.aapaarNumber, 'XXXX XXXX 0001')

  const own = await a('POST', 'reveal-student-credential', { studentId: A, field: 'aadhaar' })
  assert.deepEqual([own.status, own.value, own.expiresInSeconds], [200, '555500000001', 5])
  assert.equal((await a('POST', 'reveal-student-credential', { studentId: A, field: 'apaar' })).value, '777700000001')
  assert.equal((await a('POST', 'reveal-student-credential', { studentId: A, field: 'mobile' })).value, mobileOf(1))
  assert.equal((await a('POST', 'reveal-student-credential', { studentId: B, field: 'aadhaar' })).status, 403)
  assert.equal((await a('POST', 'reveal-student-credential', { studentId: A, field: 'passwordHash' })).status, 400)
  assert.equal((await a('POST', 'reveal-student-credential', { studentId: A, field: { $ne: 1 } })).status, 400)
  assert.equal((await admin('POST', 'reveal-student-credential', { studentId: B, field: 'apaar' })).value, '777700000002')
  assert.equal((await admin('POST', 'reveal-student-credential', { studentId: '2399999999', field: 'apaar' })).status, 404)
})

test('dashboard counts', async () => {
  const admin = await adminClient()
  const { data } = await admin('GET', 'dashboard-stats')
  assert.equal(data.students, LAST + 1)
  assert.deepEqual([data.faculty, data.allocations, data.courses, data.buckets], [3, 7, 6, 4])
  assert.equal(data.assignedBuckets, (LAST + 1) * 3 + 1)
  assert.deepEqual(data.clusterDist.map((c) => c.cluster_id), ['Cluster-1', 'Cluster-2', 'UNVERIFIED'])
  assert.equal(data.discrepancies.unverifiedClusters, 1)
  assert.deepEqual(data.registrations, { started: 0, finalized: 0 })
  assert.deepEqual(data.crtDist, [{ category: 'CRT', count: LAST + 1 }])
  for (const key of ['placementDist', 'addonDist']) assert.ok(Array.isArray(data[key]))
})

test('a registration keeps only valid choices', async () => {
  const a = await studentClient(1)
  const save = await openTab(a)
  const { status, registration } = await save({
    selections: { C0: 'TST0001', C1: 'OETA0001', C4: 'TST0003', C9: 'TST0001', ZZ: 'x' }, // TST0003 is not on this student's list
    preferences: {
      'TST0001-L': ['F90001', 'F90001', 'F90003'], // duplicate dropped
      'TST0001-P': ['F90001'], // does not teach P
      'TST0001-L-L1-R1': 'F90001',
      'TST0001-L-L1-R2': 'F90001', // duplicate in one list
      'TST0001-L-L2-R1': 'F90002',
      'TST0001-L-L1-R3': 'F99999', // no such lecturer
      'OETA0001-L': ['F90001', 'bogus', ''],
      'TST0003-L': ['F90001'], // course not chosen or not eligible
      junk: 'x',
    },
    lastRoute: 'https://evil.example/',
  })
  assert.equal(status, 200)
  assert.deepEqual(registration.selections, { C0: 'TST0001', C1: 'OETA0001' })
  assert.deepEqual(registration.preferences, {
    'TST0001-L': ['F90001', '', 'F90003'],
    'TST0001-L-L1-R1': 'F90001',
    'TST0001-L-L2-R1': 'F90002',
    'OETA0001-L': ['F90001', '', ''],
  })
  assert.equal(registration.lastRoute, null)
  assert.deepEqual(registration.version, { writer: `tab-${tabs}`, seq: 1 })
  // Reloading shows exactly the same.
  assert.deepEqual((await a('GET', 'auth')).registration, registration)

  const route = await save({ selections: registration.selections, preferences: registration.preferences, lastRoute: `/4-2/${A}/Subject-Selection.php` })
  assert.equal(route.registration.lastRoute, `/4-2/${A}/Subject-Selection.php`)
  assert.equal((await save({ selections: { C4: 'NONE' }, lastRoute: '/4-2/2399999999/x' })).registration.lastRoute, null)
  // "No choice" is a choice; changing and removing choices works.
  const final = (await save({ selections: { C1: 'NONE', C0: 'TST0001' }, preferences: {} })).registration
  assert.deepEqual(final.selections, { C0: 'TST0001', C1: 'NONE' })
  assert.deepEqual(final.preferences, {})
})

test('a student sees only courses assigned to them, a student with two options may pick either', async () => {
  const [a, b] = [await studentClient(1), await studentClient(2)]
  const pick = { selections: { C4: 'TST0003' } }
  assert.deepEqual((await (await openTab(a))(pick)).registration.selections, {})
  assert.deepEqual((await (await openTab(b))(pick)).registration.selections, { C4: 'TST0003' })
  assert.deepEqual((await (await openTab(b))({ selections: { C4: 'TST0002' } })).registration.selections, { C4: 'TST0002' })
})

test('concurrent students never overwrite each other', async () => {
  const [a, b] = await Promise.all([studentClient(6), studentClient(7)])
  await Promise.all([(await openTab(a))({ selections: { C1: 'OETA0001' } }), (await openTab(b))({ selections: { C1: 'OETA0002' } })])
  const [meA, meB] = await Promise.all([a('GET', 'auth'), b('GET', 'auth')])
  assert.deepEqual([meA.user.username, meA.registration.selections], [sid(6), { C1: 'OETA0001' }])
  assert.deepEqual([meB.user.username, meB.registration.selections], [sid(7), { C1: 'OETA0002' }])
  assert.equal((await b('PUT', 'registration', { studentId: sid(6), writer: 'w', seq: 1, base: NONE, selections: {}, preferences: {} })).status, 403)
  assert.equal((await adminClientPut()).status, 403)
  async function adminClientPut() {
    return (await adminClient())('PUT', 'registration', { studentId: sid(6), writer: 'w', seq: 1, base: NONE, selections: {}, preferences: {} })
  }
})

test('a stale tab gets 409, bad versions get 400', async () => {
  const a = await studentClient(8)
  const first = await openTab(a)
  const second = await openTab(a) // a second tab opened before either saved
  assert.equal((await first({ selections: { C1: 'OETA0001' } })).status, 200)
  assert.equal((await first({ selections: { C1: 'OETA0002' } })).status, 200) // the same tab keeps saving
  const stale = await second({ selections: { C1: 'NONE' } })
  assert.equal(stale.status, 409)
  assert.deepEqual((await a('GET', 'auth')).registration.selections, { C1: 'OETA0002' })
  // A page reloaded after the other tab's save carries its version and may save.
  assert.equal((await (await openTab(a))({ selections: { C1: 'NONE' } })).status, 200)

  const save = (override) => a('PUT', 'registration', { studentId: sid(8), writer: 'w', seq: 1, base: NONE, selections: {}, preferences: {}, ...override })
  assert.equal((await save({ writer: undefined })).status, 400)
  assert.equal((await save({ writer: { $ne: 1 } })).status, 400)
  assert.equal((await save({ seq: 1.5 })).status, 400)
  assert.equal((await save({ seq: '1' })).status, 400)
  assert.equal((await save({ base: undefined })).status, 400)
  assert.equal((await save({ base: { writer: 'x' } })).status, 400)
  assert.equal((await save({ finalize: true, reopen: true })).status, 400)
  assert.equal((await save({ studentId: A })).status, 403)
})

test('cluster lock and unverified cluster refuse saves', async () => {
  const c = await studentClient(3)
  const save = await openTab(c)
  assert.equal((await save({ selections: { C1: 'OETA0001' }, clusterId: 'Cluster-1' })).status, 403)
  assert.equal((await save({ selections: { C1: 'OETA0001' }, clusterId: 'Cluster-2' })).status, 200)
  const u = await signIn(U, mobileOf(4))
  const refused = await (await openTab(u))({ selections: { C1: 'OETA0001' } })
  assert.equal(refused.status, 403)
  assert.match(refused.message, /pending verification/)
  assert.equal(await db.collection('registrations').countDocuments({ _id: U }), 0)
})

test('finalize blocks changes, reopen allows them', async () => {
  const a = await studentClient(9)
  const save = await openTab(a)
  const choices = { selections: { C0: 'TST0001', C1: 'OETA0001' }, preferences: { 'TST0001-L': ['F90001', '', ''] } }
  const done = await save({ ...choices, finalize: true })
  assert.equal(done.status, 200)
  assert.equal(done.registration.finalization.status, 'FINALIZED')
  assert.ok(done.registration.finalization.finalized_at)

  const blocked = await save({ selections: { C0: 'TST0001', C1: 'OETA0002' }, preferences: choices.preferences })
  assert.equal(blocked.status, 409)
  assert.equal(blocked.message, 'Your registration is finalized. Reopen it to make changes.')
  assert.equal((await save({ selections: {}, preferences: {} })).status, 409) // clearing is a change too
  // Moving between pages while finalized only stores the route.
  const moved = await save({ ...choices, lastRoute: `/4-2/${sid(9)}/Review.php` })
  assert.equal(moved.status, 200)
  assert.equal(moved.registration.finalization.status, 'FINALIZED')
  assert.equal(moved.registration.lastRoute, `/4-2/${sid(9)}/Review.php`)

  const reopened = await save({ reopen: true, selections: {}, preferences: {} }) // choices in a reopen request are ignored
  assert.equal(reopened.status, 200)
  assert.equal(reopened.registration.finalization.status, 'EDITABLE')
  assert.ok(reopened.registration.finalization.reopened_at)
  assert.deepEqual(reopened.registration.selections, choices.selections)
  const changed = await save({ selections: { C0: 'TST0001', C1: 'OETA0002' }, preferences: {} })
  assert.equal(changed.status, 200)
  assert.deepEqual(changed.registration.selections.C1, 'OETA0002')
  assert.equal((await adminClient().then((x) => x('GET', 'registrations'))).docs.find((d) => d._id === sid(9)).finalization.status, 'EDITABLE')
})

test('a course or lecturer an admin removed shows as pending', async () => {
  const e = await studentClient(10)
  const admin = await adminClient()
  const save = await openTab(e)
  const first = await save({
    selections: { C0: 'TST0001', C1: 'OETA0002', C4: 'TST0002' },
    preferences: { 'TST0001-L': ['F90003', 'F90001', ''], 'TST0001-L-L1-R1': 'F90003', 'OETA0002-L': ['F90002', '', ''] },
  })
  assert.deepEqual(first.registration.selections, { C0: 'TST0001', C1: 'OETA0002', C4: 'TST0002' })

  // Hidden (made inactive) by an admin: the choice already made stays.
  const course2 = (await admin('GET', 'courses')).docs.find((c) => c.courseCode === 'OETA0002')
  assert.equal((await admin('PUT', 'courses?id=OETA0002', { ...course2, active: false })).status, 200)
  const hidden = (await e('GET', 'auth')).registration
  assert.equal(hidden.selections.C1, 'OETA0002')
  assert.deepEqual(hidden.preferences['OETA0002-L'], ['F90002', '', ''])
  assert.deepEqual((await e('GET', 'catalogue')).buckets.find((b) => b.id === 'C1').subjects.map((s) => s.code), ['OETA0001'])
  // ...but nobody can newly choose it.
  assert.equal((await (await openTab(await studentClient(11)))({ selections: { C1: 'OETA0002' } })).registration.selections.C1, undefined)

  // The lecturer's allocations removed: the preference shows as not chosen.
  const rows = (await admin('GET', 'faculty')).docs.filter((r) => r.employeeId === 'F90003')
  assert.equal(rows.length, 2)
  for (const r of rows) assert.equal((await admin('DELETE', `faculty?id=${encodeURIComponent(r.id)}`)).status, 200)
  const pending = (await e('GET', 'auth')).registration
  assert.deepEqual(pending.preferences['TST0001-L'], ['', 'F90001', ''])
  assert.equal(pending.preferences['TST0001-L-L1-R1'], undefined)
  assert.equal(pending.selections.C0, 'TST0001')

  // The course deleted outright: the choice is gone from what the student sees.
  await db.collection('courses').deleteOne({ code: 'OETA0002' })
  const gone = (await e('GET', 'auth')).registration
  assert.equal(gone.selections.C1, undefined)
  assert.equal(gone.preferences['OETA0002-L'], undefined)
  assert.equal(gone.selections.C0, 'TST0001')
  // The stored document is untouched: it is only filtered on the way out.
  assert.equal((await db.collection('registrations').findOne({ _id: sid(10) })).selections.C1, 'OETA0002')
})

test('passwords: weak ones are refused, a change ends the other sessions', async () => {
  const a = await studentClient(12)
  const other = await studentClient(12) // the same student on another device
  const change = (newPassword, currentPassword = mobileOf(12)) => a('PUT', 'auth', { currentPassword, newPassword })
  for (const weak of ['short', 'password1', 'ALLUPPERCASE123!', 'alllowercase123!', 'NoNumbersHere!!', 'NoSpecial12345', mobileOf(12), '', { $ne: 1 }, 'x'.repeat(300)]) {
    assert.equal((await change(weak)).status, 400, JSON.stringify(weak).slice(0, 30))
  }
  assert.equal((await change('Fresh-Pass-2026!', 'not-my-password')).status, 400)
  assert.equal((await a('PUT', 'auth', { newPassword: 'Fresh-Pass-2026!' })).status, 400)
  assert.equal((await a('PUT', 'auth', { currentPassword: { $ne: 1 }, newPassword: 'Fresh-Pass-2026!' })).status, 400)
  assert.equal((await signIn(sid(12), mobileOf(12)))('GET', 'auth') instanceof Promise, true) // still the mobile number

  assert.equal((await change('Fresh-Pass-2026!')).status, 200)
  assert.equal((await a('GET', 'student-profile')).status, 200) // this session is re-issued
  assert.equal((await other('GET', 'student-profile')).status, 401) // every other one ends
  assert.deepEqual((await other('GET', 'auth')).user, null)
  assert.equal((await client()('POST', 'auth', { username: sid(12), password: mobileOf(12) })).status, 401)
  assert.equal((await signIn(sid(12), 'Fresh-Pass-2026!'))('GET', 'auth') instanceof Promise, true)
  assert.equal((await a('PUT', 'auth', { currentPassword: 'Fresh-Pass-2026!', newPassword: 'Fresh-Pass-2026!' })).status, 400) // same as current
  const stored = await db.collection('students').findOne({ _id: sid(12) })
  assert.ok(stored.passwordCipher)
  assert.doesNotMatch(JSON.stringify(stored), /Fresh-Pass-2026/) // stored hashed and encrypted, never as text
})

test('admin sees a chosen password (logged) and can reset it to the mobile number', async () => {
  const admin = await adminClient()
  const a = await studentClient(13)
  // Still on the mobile number: that is what the admin sees.
  assert.equal((await admin('GET', `students?id=${sid(13)}`)).password, mobileOf(13))
  assert.equal((await a('PUT', 'auth', { currentPassword: mobileOf(13), newPassword: 'Chosen-Pass-2026!' })).status, 200)
  const views = db.collection('password_views')
  const before = await views.countDocuments({ studentId: sid(13) })
  assert.equal((await admin('GET', `students?id=${sid(13)}`)).password, 'Chosen-Pass-2026!')
  assert.equal(await views.countDocuments({ studentId: sid(13) }), before + 1)
  const entry = await views.findOne({ studentId: sid(13) }, { sort: { at: -1 } })
  assert.deepEqual([entry.adminId, entry.adminName, entry.at instanceof Date], [ADMIN, 'Test Admin', true])
  assert.equal((await admin('GET', 'students?id=2399999999')).status, 404)
  assert.equal(await views.countDocuments({ studentId: '2399999999' }), 0)
  assert.equal((await a('GET', `students?id=${sid(13)}`)).status, 403)
  assert.equal(await views.countDocuments({ studentId: sid(13) }), before + 1) // a refused request is not a view

  const reset = await admin('PATCH', 'auth', { studentId: sid(13) })
  assert.equal(reset.status, 200)
  assert.equal(reset.firstPassword, mobileOf(13))
  assert.equal(reset.doc.username, sid(13))
  noSecrets(reset)
  assert.equal((await a('GET', 'student-profile')).status, 401) // the old session ends
  assert.equal((await client()('POST', 'auth', { username: sid(13), password: 'Chosen-Pass-2026!' })).status, 401)
  assert.equal((await signIn(sid(13), mobileOf(13))).bootstrap.user.username, sid(13))
  assert.equal((await db.collection('students').findOne({ _id: sid(13) })).passwordCipher, null)
  assert.equal((await admin('PATCH', 'auth', { studentId: '2399999999' })).status, 404)
  assert.equal((await admin('PATCH', 'auth', { studentId: 'abc' })).status, 400)
  assert.equal((await admin('PATCH', 'auth', {})).status, 400)
})

test('admin accounts', async () => {
  const admin = await adminClient()
  const created = await admin('POST', 'admins', { username: '9000000002', name: 'Second Admin', email: 'second@example.com' })
  assert.equal(created.status, 200)
  assert.match(created.firstPassword, /^[2-9A-Z]{10}$/)
  noSecrets(created)
  assert.equal(created.doc.username, '9000000002')
  const second = await signIn('9000000002', created.firstPassword)
  assert.equal(second.bootstrap.user.role, 'admin')
  assert.equal((await second('GET', 'students')).status, 200)
  assert.equal((await second('GET', `student-profile?studentId=${A}`)).status, 200)

  assert.equal((await admin('POST', 'admins', { username: '9000000002', name: 'Again' })).status, 409)
  assert.equal((await admin('POST', 'admins', { username: A, name: 'A student' })).status, 409) // an ID is an admin or a student
  assert.equal((await admin('POST', 'students', { username: '9000000002', name: 'x', cluster: 'Cluster 1', mobileNumber: '9876500000' })).status, 409)
  assert.equal((await admin('POST', 'admins', { username: '12', name: 'Short' })).status, 400)
  assert.equal((await admin('POST', 'admins', { username: '9000000003', name: '' })).status, 400)
  assert.equal((await admin('PUT', 'admins?id=9000000002', { username: '9000000002', name: 'Renamed Admin', email: 'x@example.com' })).doc.name, 'Renamed Admin')
  assert.equal((await admin('PUT', 'admins?id=9000000002', { username: '9000000009', name: 'Renamed Admin' })).status, 400)

  // Presence: the list marks the admin who asked as online.
  const list = (await admin('GET', 'admins')).docs
  assert.ok(Date.parse(list.find((a) => a.username === ADMIN).lastActiveAt) > Date.now() - 60_000)
  noSecrets(list)

  const reset = await admin('PATCH', 'auth', { adminId: '9000000002' })
  assert.match(reset.firstPassword, /^[2-9A-Z]{10}$/)
  assert.notEqual(reset.firstPassword, created.firstPassword)
  assert.equal((await second('GET', 'students')).status, 401) // their session ended
  assert.equal((await client()('POST', 'auth', { username: '9000000002', password: created.firstPassword })).status, 401)
  assert.equal((await signIn('9000000002', reset.firstPassword)).bootstrap.user.name, 'Renamed Admin')
  assert.equal((await admin('PATCH', 'auth', { adminId: ADMIN })).status, 400)
  assert.equal((await admin('PATCH', 'auth', { adminId: '9000000077' })).status, 404)

  // An admin changes their own password; others' sessions of that admin end.
  const again = await signIn('9000000002', reset.firstPassword)
  const ownChange = await again('PUT', 'auth', { currentPassword: reset.firstPassword, newPassword: 'Second-Admin-2026!' })
  assert.equal(ownChange.status, 200)
  assert.equal((await again('GET', 'students')).status, 200)

  assert.equal((await admin('DELETE', `admins?id=${ADMIN}`)).status, 400) // not yourself
  assert.equal((await admin('DELETE', 'admins?id=9000000002')).status, 200)
  assert.equal((await admin('DELETE', 'admins?id=9000000002')).status, 404)
  assert.equal((await again('GET', 'students')).status, 401)
})

test('students: create, edit, delete', async () => {
  const admin = await adminClient()
  const NEW = '2399999999'
  const form = { username: NEW, name: 'New Person', dateOfBirth: '2005-02-03', mobileNumber: '9876543210', cluster: 'Cluster 2', gender: 'Female', aadhaarNumber: '123412341234', aapaarNumber: '432143214321', counselor: { name: 'Counselor' } }
  const created = await admin('POST', 'students', form)
  assert.equal(created.status, 200)
  assert.equal(created.firstPassword, '9876543210')
  assert.equal(created.doc.aadhaarNumber, 'XXXX XXXX 1234')
  assert.equal(created.doc.universityEmail, `${NEW}@kluniversity.in`)
  assert.equal(created.doc.cluster, 'Cluster 2')
  noSecrets(created)
  assert.equal((await signIn(NEW, '9876543210')).bootstrap.student.cluster_id, 'Cluster-2')
  assert.equal((await admin('POST', 'students', form)).status, 409)
  for (const bad of [{ name: '' }, { username: '123' }, { cluster: 'Cluster 9' }, { dateOfBirth: '2005-13-45' }, { aadhaarNumber: 'abc' }]) {
    assert.equal((await admin('POST', 'students', { ...form, username: '2399999998', ...bad })).status, 400, JSON.stringify(bad))
  }
  assert.equal(await db.collection('students').countDocuments({ _id: '2399999998' }), 0)

  // Without a usable mobile number the first password is random.
  const noPhone = await admin('POST', 'students', { ...form, username: '2399999997', mobileNumber: '' })
  assert.match(noPhone.firstPassword, /^[2-9A-Z]{10}$/)
  assert.equal((await signIn('2399999997', noPhone.firstPassword)).bootstrap.user.role, 'student')

  // Editing: a masked number sent back leaves the stored one; a new mobile number is a new first password.
  const shown = created.doc
  const edited = await admin('PUT', `students?id=${NEW}`, { ...shown, mobileNumber: '9123456780', name: 'Renamed Person' })
  assert.equal(edited.status, 200)
  assert.equal(edited.firstPassword, '9123456780')
  assert.equal(edited.doc.name, 'Renamed Person')
  const stored = await db.collection('students').findOne({ _id: NEW })
  assert.deepEqual([stored.aadhaar_number, stored.apaar_number], ['123412341234', '432143214321'])
  assert.equal((await signIn(NEW, '9123456780')).bootstrap.user.name, 'Renamed Person')
  assert.equal((await admin('PUT', `students?id=${NEW}`, { ...shown, aadhaarNumber: '', mobileNumber: '9123456780' })).status, 200)
  assert.equal((await db.collection('students').findOne({ _id: NEW })).aadhaar_number, '123412341234')
  assert.equal((await admin('PUT', `students?id=${NEW}`, { ...shown, username: A })).status, 400) // an ID cannot change
  assert.equal((await admin('PUT', `students?id=${A}`, shown)).status, 400)
  assert.equal((await admin('PUT', 'students?id=2399999900', { ...shown, username: '2399999900' })).status, 404)
  // A student who chose their own password keeps it when the mobile number changes.
  const chooser = await signIn(NEW, '9123456780')
  assert.equal((await chooser('PUT', 'auth', { currentPassword: '9123456780', newPassword: 'Mine-Alone-2026!' })).status, 200)
  const keeps = await admin('PUT', `students?id=${NEW}`, { ...shown, mobileNumber: '9000011111' })
  assert.equal(keeps.firstPassword, undefined)
  assert.equal((await signIn(NEW, 'Mine-Alone-2026!')).bootstrap.user.username, NEW)

  // Deleting removes the registration and the assigned buckets too.
  await db.collection('registrations').insertOne({ _id: NEW, selections: {} })
  await db.collection('student_assigned_buckets').insertOne(row(NEW, 'C0', 'TST0001', 'S-1', 'S-1'))
  assert.equal((await admin('DELETE', `students?id=${NEW}`)).status, 200)
  assert.deepEqual(
    await Promise.all([
      db.collection('students').countDocuments({ _id: NEW }),
      db.collection('registrations').countDocuments({ _id: NEW }),
      db.collection('student_assigned_buckets').countDocuments({ student_id: NEW }),
    ]),
    [0, 0, 0],
  )
  assert.equal((await admin('DELETE', `students?id=${NEW}`)).status, 404)
  assert.equal((await client()('POST', 'auth', { username: NEW, password: 'Mine-Alone-2026!' })).status, 401)
  await admin('DELETE', 'students?id=2399999997')
})

test('faculty: one row per allocation', async () => {
  const admin = await adminClient()
  const f = { employeeId: 'F99001', facultyName: 'Dr New Lecturer', section: 'S - 2', component: ['L', 'T'], courseCode: 'TST0002' }
  const created = await admin('POST', 'faculty', f)
  assert.equal(created.status, 200)
  assert.equal(created.docs.length, 2)
  assert.deepEqual(created.docs.map((d) => [d.section, d.component[0], d.cluster]), [['S-2', 'L', 'Cluster-1'], ['S-2', 'T', 'Cluster-1']])
  assert.equal((await db.collection('faculty').findOne({ _id: 'F99001' })).name, 'Dr New Lecturer')
  assert.equal((await admin('POST', 'faculty', f)).status, 409)
  assert.equal((await admin('POST', 'faculty', { ...f, component: 'L,T' })).status, 409) // text form of the same components
  assert.equal((await admin('POST', 'faculty', { ...f, courseCode: 'NOPE' })).status, 400)
  assert.equal((await admin('POST', 'faculty', { ...f, section: 'S-77' })).status, 400)
  assert.equal((await admin('POST', 'faculty', { ...f, section: 'banana' })).status, 400)
  assert.equal((await admin('POST', 'faculty', { ...f, component: [] })).status, 400)
  assert.equal((await admin('POST', 'faculty', { ...f, employeeId: '' })).status, 400)
  assert.equal((await admin('POST', 'faculty', { ...f, employeeId: 'F99002', section: '1', component: 'P' })).docs[0].section, 'S-1')

  const listed = (await admin('GET', 'faculty')).docs
  // 7 seeded, minus F90003's two and the one on the deleted course, plus 3 new
  assert.equal(listed.length, 7 - 3 + 3)
  assert.ok(listed.every((r) => r.id && r.employeeId && r.courseName))
  noSecrets(listed)
  const [first] = created.docs
  const edited = await admin('PUT', `faculty?id=${encodeURIComponent(first.id)}`, { ...f, facultyName: 'Dr Renamed', component: ['P'], section: 'S-1' })
  assert.equal(edited.status, 200)
  assert.deepEqual([edited.doc.facultyName, edited.doc.component, edited.doc.section], ['Dr Renamed', ['P'], 'S-1'])
  assert.equal((await admin('PUT', 'faculty?id=nope', f)).status, 404)
  for (const d of [...created.docs, edited.doc]) await admin('DELETE', `faculty?id=${encodeURIComponent(d.id)}`)
  assert.equal((await admin('DELETE', `faculty?id=${encodeURIComponent(first.id)}`)).status, 404)
})

test('buckets and courses', async () => {
  const admin = await adminClient()
  assert.equal((await admin('GET', 'buckets')).docs.length, 4)
  const bucket = await admin('POST', 'buckets', { code: 'C99', shortName: 'TST', title: 'Test Bucket', sortOrder: 99, active: true })
  assert.equal(bucket.status, 200)
  assert.deepEqual([bucket.doc.id, bucket.doc.active, bucket.doc.courseCount], ['C99', true, 0])
  assert.equal((await admin('POST', 'buckets', { code: 'C99', shortName: 'TST', title: 'Again' })).status, 409)
  assert.equal((await admin('POST', 'buckets', { code: 'C98', shortName: '', title: 'x' })).status, 400)
  assert.equal((await admin('POST', 'buckets', { code: 'bad code!', shortName: 'x', title: 'x' })).status, 400)
  assert.equal((await admin('PUT', 'buckets?id=C99', { code: 'C99', shortName: 'TS2', title: 'Renamed', sortOrder: 98, active: false })).doc.active, false)
  assert.equal((await admin('PUT', 'buckets?id=C99', { code: 'C100', shortName: 'x', title: 'x' })).status, 400)

  const form = { bucket: 'C99', courseCode: 'TST9999', name: 'Test Course', credits: 3, lectureHours: 3, components: ['L'], active: true }
  const created = await admin('POST', 'courses', form)
  assert.equal(created.status, 200)
  assert.equal(created.doc.category, 'CORE')
  assert.equal((await admin('POST', 'courses', { ...form, bucket: 'C1', courseCode: 'OETA0009' })).doc.category, 'OE1')
  assert.equal((await admin('POST', 'courses', { ...form, bucket: 'C2', courseCode: 'OETB0009' })).doc.category, 'OE2')
  assert.equal((await admin('POST', 'courses', form)).status, 409)
  assert.equal((await admin('POST', 'courses', { ...form, courseCode: 'TST9998', bucket: 'NOPE' })).status, 400)
  assert.equal((await admin('POST', 'courses', { ...form, courseCode: 'TST9998', components: [] })).status, 400)
  assert.equal((await admin('POST', 'courses', { ...form, courseCode: 'TST9998', credits: -1 })).status, 400)
  assert.equal((await admin('POST', 'courses', { ...form, courseCode: 'TST9998', name: '' })).status, 400)
  assert.equal((await admin('DELETE', 'buckets?id=C99')).status, 409) // still holds a course
  const edited = await admin('PUT', 'courses?id=TST9999', { ...form, name: 'Test Course 2', credits: 4, components: ['L', 'P'], active: false })
  assert.deepEqual([edited.doc.name, edited.doc.credits, edited.doc.components, edited.doc.active], ['Test Course 2', 4, ['L', 'P'], false])
  assert.equal((await admin('PUT', 'courses?id=TST9999', { ...form, courseCode: 'TST0000' })).status, 400)
  assert.equal((await admin('PUT', 'courses?id=ZZZ', { ...form, courseCode: 'ZZZ' })).status, 404)
  const all = (await admin('GET', 'courses')).docs
  assert.ok(all.some((c) => c.courseCode === 'TST9999' && c.active === false)) // inactive courses are listed too
  assert.equal((await admin('DELETE', 'courses?id=TST0001')).status, 409) // used by allocations and students
  for (const code of ['TST9999', 'OETA0009', 'OETB0009']) assert.equal((await admin('DELETE', `courses?id=${code}`)).status, 200)
  assert.equal((await admin('DELETE', 'courses?id=TST9999')).status, 404)
  assert.equal((await admin('DELETE', 'buckets?id=C0')).status, 409) // students are assigned to it
  assert.equal((await admin('DELETE', 'buckets?id=C99')).status, 200)
  assert.equal((await admin('DELETE', 'buckets?id=C99')).status, 404)
  assert.equal((await admin('GET', 'nope')).status, 404)
})

test('bulk import: dry run reports every error and changes nothing', async () => {
  const admin = await adminClient()
  const dry = (resource, records, extra) => admin('PATCH', resource, { dryRun: true, records: records.map((record, i) => ({ row: i + 2, record })), ...extra })
  const rows = async (resource) => (await admin('GET', resource)).docs

  for (const resource of ['courses', 'buckets', 'faculty', 'students']) {
    const exported = await rows(resource)
    const r = await dry(resource, exported)
    assert.equal(r.status, 200, resource)
    assert.deepEqual([r.problems.length, r.created, r.updated, r.unchanged], [0, 0, 0, exported.length], `${resource}: a file made from the export changes nothing`)
  }

  const bad = await dry('courses', [
    { courseCode: 'ZZ1', bucket: 'NOPE', name: 'x', components: ['L'] },
    { courseCode: '' },
    { courseCode: 'ZZ2', bucket: 'C1', name: 'ok', components: ['L'], credits: 99 },
    { courseCode: 'zz3', bucket: 'C1', name: 'a', components: ['L'] },
    { courseCode: 'ZZ3', bucket: 'C1', name: 'dup', components: ['L'] },
  ])
  assert.deepEqual(bad.problems.map((p) => p.row), [2, 3, 4, 6])
  assert.match(bad.problems[3].message, /Duplicate/)
  assert.equal(bad.created, undefined)
  assert.equal(await db.collection('courses').countDocuments({ code: /^zz/i }), 0)

  const students = await dry('students', [
    { username: '2388888881', name: 'New One', cluster: 'Cluster 1' }, // new but no mobile number
    { username: ADMIN, name: 'Is Admin', cluster: 'Cluster 1', mobileNumber: '9876500000' },
    { username: '2388888883', name: '', cluster: 'Cluster 1', mobileNumber: '9876500001' },
    { username: '2388888884', name: 'Bad cluster', cluster: 'Nowhere', mobileNumber: '9876500002' },
  ])
  assert.deepEqual(students.problems.map((p) => p.row), [2, 3, 4, 5])
  assert.match(students.problems[0].message, /mobile number/)
  assert.match(students.problems[1].message, /administrator/)
  const faculty = await dry('faculty', [{ employeeId: 'F1', facultyName: 'x', section: 'S-1', component: ['L'], courseCode: 'NOPE' }, { employeeId: 'F1', facultyName: 'x', section: 'S-404', component: ['L'], courseCode: 'TST0001' }])
  assert.equal(faculty.problems.length, 2)

  // Merged over the stored row: a record may hold only what changes.
  const partial = await dry('courses', [{ courseCode: 'tst0002', name: 'Only the name changes' }, { courseCode: 'TST0003' }])
  assert.deepEqual([partial.problems.length, partial.updated, partial.unchanged, partial.created], [0, 1, 1, 0])
  const partialNew = await dry('students', [{ username: A, name: 'Renamed By Import' }, { username: '2388888890', name: 'Brand New', cluster: 'Cluster 1', mobileNumber: '9876500009' }, { username: A, mobileNumber: '9876500008' }])
  assert.match(partialNew.problems[0].message, /Duplicate/)
  assert.equal((await db.collection('students').findOne({ _id: A })).name, 'Test Student 1')

  // Replace mode counts what the file leaves out.
  const exportedCourses = await rows('courses')
  const replace = await dry('courses', exportedCourses.slice(0, 2), { replace: true })
  assert.equal(replace.removed, exportedCourses.length - 2)
  assert.equal(replace.removedSample.length, exportedCourses.length - 2)
  const noReplace = await dry('courses', exportedCourses.slice(0, 2))
  assert.equal(noReplace.removed, 0)
  const bucketsLeft = await dry('buckets', (await rows('buckets')).slice(0, 1), { replace: true })
  assert.equal(bucketsLeft.status, 400) // the others still hold courses
  assert.match(bucketsLeft.message, /still have courses/)

  assert.equal((await admin('PATCH', 'courses', { dryRun: true, records: [] })).status, 400)
  assert.equal((await admin('PATCH', 'courses', { dryRun: true })).status, 400)
  // A dry run never deletes, whatever else the request carries.
  const before = await db.collection('courses').countDocuments()
  assert.equal((await admin('PATCH', 'courses', { dryRun: true, keep: ['TST0001'], expected: before - 1 })).status, 400)
  assert.equal(await db.collection('courses').countDocuments(), before)
  assert.equal((await admin('PATCH', 'courses', { dryRun: true, records: Array.from({ length: 5001 }, (_, i) => ({ row: i, record: {} })) })).status, 400)
  assert.equal((await admin('PATCH', 'admins', { dryRun: true, records: [{ row: 2, record: {} }] })).status, 404)
  assert.equal((await admin('PATCH', 'courses', { records: [{ row: 2, record: exportedCourses[0] }] })).status, 400) // a save without import details
})

test('bulk import: save in chunks, replace, and the history', async () => {
  const admin = await adminClient()
  const log = { id: 'import-courses-1', file: 'courses.csv', total: 3 }
  const courses = (await admin('GET', 'courses')).docs
  const chunk = (records, extra) => admin('PATCH', 'courses', { records: records.map((record, i) => ({ row: i + 2, record })), log, ...extra })

  // Invalid row: nothing from that request is written.
  const refused = await chunk([{ ...courses[0], name: 'Should not be saved' }, { courseCode: 'ZZ9', bucket: 'NOPE', name: 'x', components: ['L'] }])
  assert.equal(refused.status, 400)
  assert.match(refused.message, /^Row 3:/)
  assert.equal((await db.collection('courses').findOne({ code: courses[0].courseCode })).name, courses[0].name)

  const first = await chunk([{ ...courses.find((c) => c.courseCode === 'TST0002'), name: 'Imported Rename' }])
  assert.deepEqual([first.status, first.created, first.updated, first.unchanged], [200, 0, 1, 0])
  const second = await chunk([{ courseCode: 'ZZ100', bucket: 'C1', name: 'Imported New', credits: 2, components: ['L'] }, courses.find((c) => c.courseCode === 'TST0003')])
  assert.deepEqual([second.created, second.updated, second.unchanged], [1, 0, 1])
  assert.deepEqual(second.ids.sort(), ['TST0003', 'ZZ100'])
  const created = await db.collection('courses').findOne({ code: 'ZZ100' })
  assert.deepEqual([created.category_code, created.is_active, created.components], ['OE1', 1, '["L"]'])

  // "Replace the whole list": everything not named in the file goes.
  const keep = ['TST0001', 'TST0002', 'TST0003', 'OETA0001', 'OETA0002', 'OETB0001', 'ZZ100']
  assert.equal((await admin('PATCH', 'courses', { keep: [], expected: 0, log })).status, 400)
  const stored = await db.collection('courses').countDocuments()
  assert.equal((await admin('PATCH', 'courses', { keep: ['TST0001'], expected: 1, log })).status, 409) // the count was not what the dry run said
  assert.equal(await db.collection('courses').countDocuments(), stored)
  await db.collection('courses').insertOne(course('ZZ200', 'C4', 'CORE', ['L']))
  const removed = await admin('PATCH', 'courses', { keep: keep.map((k) => k.toLowerCase()), expected: 1, log })
  assert.deepEqual([removed.status, removed.removed], [200, 1])
  assert.equal(await db.collection('courses').countDocuments({ code: 'ZZ200' }), 0)

  const history = (await admin('GET', 'imports')).docs
  assert.equal(history.length, 1)
  const [h] = history
  assert.deepEqual([h._id, h.adminId, h.adminName, h.resource, h.file, h.total], ['import-courses-1', ADMIN, 'Test Admin', 'courses', 'courses.csv', 3])
  assert.deepEqual([h.created, h.updated, h.unchanged, h.removed], [1, 1, 1, 1])
  assert.ok(Date.now() - new Date(h.at).getTime() < 5 * 60_000)
  // Put it back.
  await chunk([{ ...courses.find((c) => c.courseCode === 'TST0002') }])
  await admin('DELETE', 'courses?id=ZZ100')
})

test('rate limits: per-account requests and sign-in attempts', async () => {
  const counter = (key, windowMs, count) => {
    const w = Math.floor(Date.now() / windowMs)
    // This window and the next, so the test holds across a window boundary.
    return db.collection('rate_limits').insertMany([w, w + 1].map((window) => ({ _id: `${key}|${windowMs}|${window}`, count, expiresAt: new Date(Date.now() + 3 * windowMs) })))
  }
  // 300 requests a minute per account.
  const busy = await studentClient(14)
  await counter(`api|student|${sid(14)}`, 60_000, 298)
  const statuses = []
  for (let i = 0; i < 4; i++) statuses.push((await busy('GET', 'student-profile')).status)
  assert.deepEqual(statuses.slice(0, 2), [200, 200])
  assert.ok(statuses.includes(429), `requests over the limit are refused: ${statuses}`)
  assert.equal((await busy('GET', 'student-profile')).status, 429)
  assert.match((await busy('GET', 'student-profile')).message, /Too many requests/)
  assert.equal((await (await studentClient(15))('GET', 'student-profile')).status, 200) // others are unaffected

  // Ten wrong passwords for one account from one address, then it is blocked: even the right password.
  const ip = '10.99.0.1'
  const attacker = client({ ip })
  const results = []
  for (let i = 0; i < 12; i++) results.push((await attacker('POST', 'auth', { username: sid(16), password: `wrong-guess-${i}` })).status)
  assert.deepEqual(results, [...Array(10).fill(401), 429, 429])
  const blocked = await attacker('POST', 'auth', { username: sid(16), password: mobileOf(16) })
  assert.equal(blocked.status, 429)
  assert.match(blocked.message, /5 minutes/)
  // The student themselves, elsewhere, is not locked out.
  const owner = await signIn(sid(16), mobileOf(16))
  assert.equal(owner.bootstrap.user.username, sid(16))
  // Nor on the same network, from a browser they signed in on before: it has its own count.
  const sameNetwork = client({ ip })
  for (const [name, value] of owner.jar) if (name === 'klef_portal_device') sameNetwork.jar.set(name, value)
  assert.equal((await sameNetwork('POST', 'auth', { username: sid(16), password: mobileOf(16) })).status, 200)
  // That browser proof is bound to the account: it does not lift the limit for anyone else.
  const borrowed = client({ ip })
  borrowed.jar.set('klef_portal_device', owner.jar.get('klef_portal_device'))
  for (let i = 0; i < 11; i++) await borrowed('POST', 'auth', { username: sid(21), password: `wrong-guess-${i}` })
  assert.equal((await borrowed('POST', 'auth', { username: sid(21), password: mobileOf(21) })).status, 429)
  // A forged one is ignored.
  const forged = client({ ip })
  forged.jar.set('klef_portal_device', `${sid(16)}.${'A'.repeat(22)}.bad`)
  assert.equal((await forged('POST', 'auth', { username: sid(16), password: mobileOf(16) })).status, 429)
  // The same address can still try other accounts.
  assert.equal((await attacker('POST', 'auth', { username: sid(17), password: mobileOf(17) })).status, 200)
  assert.equal(await db.collection('rate_limits').countDocuments({ _id: { $regex: `^fail\\|${ip.replaceAll('.', '\\.')}\\|${sid(17)}\\|` } }), 0) // a correct password clears its counters

  // Failures across all accounts from one address.
  const shared = '10.99.0.2'
  await counter(`fail|${shared}`, 3_600_000, 300)
  // A whole campus shares one address: the right password still gets in, only wrong ones are refused.
  assert.equal((await client({ ip: shared })('POST', 'auth', { username: sid(18), password: mobileOf(18) })).status, 200)
  const refused = await client({ ip: shared })('POST', 'auth', { username: sid(18), password: 'wrong-guess' })
  assert.equal(refused.status, 429)
  assert.match(refused.message, /failed attempts from this network/)
  // Everything from one address in a minute.
  const crowded = '10.99.0.3'
  await counter(`login|${crowded}`, 60_000, 1000)
  assert.equal((await client({ ip: crowded })('POST', 'auth', { username: sid(19), password: mobileOf(19) })).status, 200)
  const busyNetwork = await client({ ip: crowded })('POST', 'auth', { username: sid(19), password: 'wrong-guess' })
  assert.equal(busyNetwork.status, 429)
  assert.match(busyNetwork.message, /busy on this network/)
  // Far beyond the busy limit, one address is refused outright, even with the right password.
  const flood = '10.99.0.4'
  await counter(`login|${flood}`, 60_000, 6000)
  const flooded = await client({ ip: flood })('POST', 'auth', { username: sid(19), password: mobileOf(19) })
  assert.equal(flooded.status, 429)
  assert.match(flooded.message, /busy on this network/)
  // Password changes are limited the same way.
  const changer = await studentClient(20)
  await counter(`fail|${changer.ip}|${sid(20)}`, 5 * 60_000, 10)
  assert.equal((await changer('PUT', 'auth', { currentPassword: 'wrong-one-1', newPassword: 'Another-Pass-2026!' })).status, 429)
})

test('bulk import of students and faculty, replacing the list', async () => {
  const admin = await adminClient()
  const log = { id: 'import-students-1', file: 'students.xlsx', total: 3 }
  const save = (resource, records, extra = {}) => admin('PATCH', resource, { records: records.map((record, i) => ({ row: i + 2, record })), log, ...extra })

  // Faculty rows are whole allocations; a new one creates the lecturer.
  const newRows = [{ employeeId: 'F77001', facultyName: 'Imported Lecturer', section: 'S-2', component: ['L'], courseCode: 'TST0003' }]
  const faculty = await save('faculty', newRows, { log: { id: 'import-faculty-1', file: 'faculty.csv', total: 1 } })
  assert.deepEqual([faculty.status, faculty.created, faculty.updated], [200, 1, 0])
  assert.equal((await db.collection('faculty').findOne({ _id: 'F77001' })).name, 'Imported Lecturer')
  const again = await save('faculty', newRows, { log: { id: 'import-faculty-1', file: 'faculty.csv', total: 1 } })
  assert.deepEqual([again.created, again.unchanged], [0, 1])
  const renamed = await save('faculty', [{ ...newRows[0], facultyName: 'Imported Renamed' }], { log: { id: 'import-faculty-2', file: 'faculty.csv', total: 1 } })
  assert.equal(renamed.updated, 1)
  assert.equal((await db.collection('faculty').findOne({ _id: 'F77001' })).name, 'Imported Renamed')

  // Students: replace the whole list. Everyone not in the file is removed, with their registrations.
  await db.collection('registrations').updateOne({ _id: B }, { $set: { selections: {} } }, { upsert: true })
  const exported = (await admin('GET', 'students')).docs
  const keepRow = exported.find((s) => s.username === A)
  const file = [keepRow, { username: '2388888801', name: 'Imported Student', cluster: 'Cluster 1', mobileNumber: '9876500123', aadhaarNumber: '999988887777' }]
  const dry = await admin('PATCH', 'students', { dryRun: true, replace: true, records: file.map((record, i) => ({ row: i + 2, record })) })
  assert.deepEqual([dry.problems.length, dry.created, dry.updated, dry.unchanged, dry.removed], [0, 1, 0, 1, exported.length - 1])
  assert.equal((await db.collection('students').countDocuments()), exported.length) // the dry run changed nothing
  const saved = await save('students', file)
  assert.deepEqual([saved.status, saved.created, saved.unchanged], [200, 1, 1])
  assert.equal((await signIn('2388888801', '9876500123')).bootstrap.user.name, 'Imported Student') // first password = mobile number
  assert.equal((await db.collection('students').findOne({ _id: '2388888801' })).aadhaar_number, '999988887777')
  const replaced = await admin('PATCH', 'students', { keep: saved.ids, expected: dry.removed, log })
  assert.deepEqual([replaced.status, replaced.removed], [200, exported.length - 1])
  assert.deepEqual((await db.collection('students').find().toArray()).map((s) => s._id).sort(), [A, '2388888801'])
  assert.equal(await db.collection('registrations').countDocuments({ _id: B }), 0)
  assert.equal(await db.collection('student_assigned_buckets').countDocuments({ student_id: B }), 0)
  assert.equal(await db.collection('student_assigned_buckets').countDocuments({ student_id: A }) > 0, true)
  assert.equal((await admin('PATCH', 'students', { keep: saved.ids, expected: 5, log })).status, 409)

  const history = (await admin('GET', 'imports')).docs.find((d) => d._id === 'import-students-1')
  assert.deepEqual([history.adminName, history.resource, history.file, history.total, history.created, history.unchanged, history.removed], ['Test Admin', 'students', 'students.xlsx', 3, 1, 1, exported.length - 1])
})

test('changes sent from another website are refused', async () => {
  await db.collection('students').insertOne(await studentDoc(99))
  const evil = client({ headers: { origin: 'https://evil.klef.me' } })
  assert.equal((await evil('POST', 'auth', { username: sid(99), password: mobileOf(99) })).status, 403)
  assert.equal((await client({ headers: { origin: 'null' } })('POST', 'auth', { username: sid(99), password: mobileOf(99) })).status, 403)
  const own = client({ headers: { origin: 'http://portal.test' } })
  assert.equal((await own('POST', 'auth', { username: sid(99), password: mobileOf(99) })).status, 200)
})

test('no response ever carries a hash, a cipher or a full national number', async () => {
  assert.ok(responses.length > 300, `scanned ${responses.length} responses`)
  const secrets = /passwordHash|passwordCipher|[0-9a-f]{32}:[0-9a-f]{64}/
  const fullNumbers = /\b(5555|7777)0000\d{4}\b/
  for (const r of responses) {
    assert.doesNotMatch(r.text, secrets, `${r.method} ${r.resource}`)
    if (r.resource !== 'reveal-student-credential') assert.doesNotMatch(r.text, fullNumbers, `${r.method} ${r.resource}`)
  }
  // Even the stored copy of a chosen password is never what an API returns.
  assert.ok(responses.every((r) => !r.text.includes('Chosen-Pass-2026!') || r.resource === 'students'))
})
