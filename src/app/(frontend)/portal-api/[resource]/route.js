import { isDeepStrictEqual } from 'node:util'
import { getDb, handler, HttpError } from '@/lib/db'
import {
  getCatalogue,
  getApplicableBuckets,
  getDashboardStats,
  getRegistrationCatalogue,
  getStudentAcademicSubjects,
  getStudentFacultyDirectory,
  loadStudent,
  loadTables,
  ONE_TRIP,
} from '@/lib/academic'
import { cleanExamResult, InvalidResult } from '@/lib/exam-results'
import { issueFirstPassword, passwordForNewNumber, readStudentPassword } from '@/lib/passwords'
import { requireAccount, signedSession } from '@/lib/portal-auth'
import {
  cleanRegistration,
  defaultCategory,
  departmentFor,
  EDITABLE,
  expand,
  identity,
  InvalidRecord,
  newStudentDefaults,
  optional,
  parse,
  registrationView,
  toAdminRow,
  toProfile,
} from '@/lib/records'

const RESOURCES = ['students', 'faculty', 'buckets', 'courses', 'admins']
const TERM = '2026-27-EVEN'
const SECRETS = { passwordHash: 0, passwordCipher: 0 }
const now = () => new Date().toISOString()
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

async function adminResource(params) {
  const { resource } = await params
  if (!RESOURCES.includes(resource)) throw new HttpError(404, 'Unknown resource.')
  await requireAccount('admin')
  return resource
}

/**
 * An admin-only read, started from the signed cookie while the account check runs: one trip to the
 * database, not two. The result is returned only once requireAccount('admin') has passed.
 */
async function adminRead(load) {
  const early = (await signedSession())?.role === 'admin' ? load() : null
  early?.catch(() => {}) // a failed check is reported instead
  await requireAccount('admin')
  return early || load()
}

/** A student asks for their own data; an admin names the student with ?studentId=. */
async function targetStudent(request) {
  const account = await requireAccount()
  const requested = new URL(request.url).searchParams.get('studentId')
  if (account.role === 'student') {
    if (requested && requested !== account._id) throw new HttpError(403, 'You can only open your own data.')
    return account._id
  }
  if (!requested) throw new HttpError(400, 'Student ID is required.')
  return requested
}

async function studentContext(db, studentId) {
  const ctx = await loadStudent(db, studentId)
  if (!ctx) throw new HttpError(404, 'Student record not found.')
  return ctx
}

/**
 * The student a page asks about, their data and (with `tables`) the reference tables, in one trip to the
 * database: loading starts from the signed cookie while the account check runs, and nothing is returned
 * unless that check passes. Without a signed cookie nothing is loaded early.
 */
async function studentPage(request, db, { tables = false } = {}) {
  const session = await signedSession()
  const guess = session && (session.role === 'student' ? session.username : new URL(request.url).searchParams.get('studentId'))
  const [studentId, t, early] = await Promise.all([
    targetStudent(request),
    tables ? loadTables(db) : null,
    guess ? loadStudent(db, guess).catch(() => null) : null,
  ])
  const ctx = guess === studentId && early ? early : await studentContext(db, studentId)
  return { studentId, t, ctx }
}

/** Admin-screen rows for a resource. */
async function listRows(db, resource) {
  if (resource === 'faculty') {
    const t = await loadTables(db)
    const names = Object.fromEntries(t.courses.map((c) => [c.code, c.name]))
    return t.allocs
      .filter((a) => t.byCode.has(a.course_code))
      .sort((a, b) => byText(a.course_code, b.course_code) || a.section_number - b.section_number)
      .map((a) => toAdminRow.faculty(a, names))
  }
  if (resource === 'students') {
    const docs = await db.collection('students').find({}, { projection: SECRETS, sort: { _id: 1 }, ...ONE_TRIP }).toArray()
    return docs.map(toAdminRow.students)
  }
  if (resource === 'buckets') {
    const [docs, counts] = await Promise.all([
      db.collection('buckets').find().sort({ sort_order: 1, _id: 1 }).toArray(),
      db.collection('courses').aggregate([{ $group: { _id: '$bucket_id', count: { $sum: 1 } } }]).toArray(),
    ])
    const count = Object.fromEntries(counts.map((c) => [c._id, c.count]))
    return docs.map((b) => toAdminRow.buckets(b, count[b.id] || 0))
  }
  if (resource === 'courses') {
    const [docs, buckets] = await Promise.all([db.collection('courses').find({}, ONE_TRIP).toArray(), db.collection('buckets').find().toArray()])
    const order = Object.fromEntries(buckets.map((b) => [b.id, b.sort_order]))
    return docs
      .sort((a, b) => (order[a.bucket_id] ?? 1e9) - (order[b.bucket_id] ?? 1e9) || byText(a.code, b.code))
      .map(toAdminRow.courses)
  }
  const docs = await db.collection('admins').find().sort({ _id: 1 }).toArray()
  return docs.map(toAdminRow.admins)
}

async function readFields(request, resource) {
  try {
    return parse[resource]((await request.json().catch(() => null)) || {})
  } catch (err) {
    throw err instanceof InvalidRecord ? new HttpError(400, err.message) : err
  }
}

/** Checks that everything a record refers to exists. */
async function checkReferences(db, resource, f) {
  if (resource === 'courses' && !(await db.collection('buckets').findOne({ id: f.bucket_id }))) {
    throw new HttpError(400, `Bucket ${f.bucket_id} does not exist.`)
  }
  if (resource === 'faculty') {
    if (!(await db.collection('courses').findOne({ code: f.course_code }))) throw new HttpError(400, `Unknown course code: ${f.course_code}.`)
    if (!(await db.collection('sections').findOne({ id: f.section_id }))) throw new HttpError(400, `Section ${f.section_id} does not exist.`)
  }
}

/** Creates the lecturer if new, or brings their name, designation and department up to date. */
async function saveLecturer(db, f) {
  const faculty = db.collection('faculty')
  const current = await faculty.findOne({ _id: f.faculty_id })
  // A department equal to the one the row shows anyway was not typed by the admin: it is not saved.
  const department = f.department !== departmentFor(f.course_code, current?.department) ? f.department : ''
  const fields = { name: f.faculty_name, ...optional({ designation: f.designation, department }) }
  if (!current) {
    await faculty.insertOne({
      _id: f.faculty_id,
      id: f.faculty_id,
      designation: 'Assistant Professor',
      department: 'Computer Science & Engineering',
      email: null,
      phone: null,
      is_active: 1,
      created_at: now(),
      ...fields,
    })
  } else if (Object.keys(fields).some((k) => current[k] !== fields[k])) {
    await faculty.updateOne({ _id: f.faculty_id }, { $set: fields })
  }
}

const allocationId = (f) => `alloc-${f.course_code}-${f.section_id}-${f.component}-${f.faculty_id}`

/** One allocation row, joined for the admin screens. */
async function facultyRow(db, f, id) {
  const [lecturer, section, course] = await Promise.all([
    db.collection('faculty').findOne({ _id: f.faculty_id }),
    db.collection('sections').findOne({ id: f.section_id }),
    db.collection('courses').findOne({ code: f.course_code }),
  ])
  return toAdminRow.faculty(
    {
      allocation_id: id,
      course_code: f.course_code,
      section_id: f.section_id,
      component: f.component,
      faculty_id: f.faculty_id,
      faculty_name: lecturer.name,
      designation: lecturer.designation,
      department: lecturer.department,
      cluster_id: section.cluster_id,
    },
    { [f.course_code]: course.name },
  )
}

export const GET = handler(async (request, { params }) => {
  const { resource } = await params
  const url = new URL(request.url)

  if (resource === 'registrations') {
    const db = await getDb()
    return { docs: await adminRead(() => db.collection('registrations').find({}, ONE_TRIP).sort({ _id: 1 }).toArray()) }
  }
  if (resource === 'imports') {
    const db = await getDb()
    return { docs: await adminRead(() => db.collection('imports').find().sort({ at: -1 }).limit(50).toArray()) }
  }
  if (resource === 'dashboard-stats') {
    const db = await getDb()
    return { data: await adminRead(() => getDashboardStats(db)) }
  }
  if (resource === 'admin-bootstrap') {
    // Everything the admin pages open with, in one request: each request is a separate server start and
    // database connection, so five lists and the dashboard as six requests took several times as long.
    const db = await getDb()
    const [lists, stats] = await adminRead(() =>
      Promise.all([Promise.all(RESOURCES.map((name) => listRows(db, name))), getDashboardStats(db)]),
    )
    return { lists: Object.fromEntries(RESOURCES.map((name, i) => [name, lists[i]])), stats }
  }
  if (resource === 'student-results') {
    // A student's own exam results; an admin names the student with ?studentId=.
    const [studentId, db] = await Promise.all([targetStudent(request), getDb()])
    return { data: await db.collection('exam_results').findOne({ _id: studentId }) }
  }
  if (resource === 'catalogue') {
    await requireAccount()
    return getCatalogue(await loadTables(await getDb()))
  }
  if (resource === 'admins') {
    // Open admin pages ask for this list every minute, which is also how we know who is online.
    const account = await requireAccount('admin')
    const admins = (await getDb()).collection('admins')
    const now = new Date()
    const [, docs] = await Promise.all([
      admins.updateOne({ _id: account._id }, { $set: { lastActiveAt: now } }),
      admins.find().sort({ _id: 1 }).toArray(),
    ])
    return { docs: docs.map((a) => toAdminRow.admins(a._id === account._id ? { ...a, lastActiveAt: now } : a)) }
  }

  // What one student sees. A student always gets their own; an admin names the student.
  if (resource === 'student-profile') {
    const { ctx } = await studentPage(request, await getDb())
    return { data: toProfile(ctx.student) }
  }
  if (resource === 'student-subjects' || resource === 'student-eligible-buckets') {
    const { t, ctx } = await studentPage(request, await getDb(), { tables: true })
    const data = resource === 'student-subjects' ? getStudentAcademicSubjects(t, ctx) : getApplicableBuckets(t, ctx)
    return { data, count: data.length }
  }
  if (resource === 'faculty' && url.searchParams.get('studentId')) {
    const { t, ctx } = await studentPage(request, await getDb(), { tables: true })
    const data = getStudentFacultyDirectory(t, ctx)
    return { data, count: data.length }
  }

  const studentId = resource === 'students' && url.searchParams.get('id')
  if (studentId) {
    const account = await requireAccount('admin')
    const db = await getDb()
    const student = await db.collection('students').findOne({ _id: studentId })
    if (!student) throw new HttpError(404, 'Student record not found.')
    // Who opened this password view, and when. Written first, so it cannot be skipped. A password that is
    // still the mobile number is also visible wherever admins see the number (list, export).
    await db.collection('password_views').insertOne({ studentId, adminId: account._id, adminName: account.name, at: new Date() })
    return { password: await readStudentPassword(student) }
  }
  if (!RESOURCES.includes(resource)) throw new HttpError(404, 'Unknown resource.')
  const db = await getDb()
  return { docs: await adminRead(() => listRows(db, resource)) }
})

const REVEAL = {
  aadhaar: 'aadhaar_number',
  apaar: 'apaar_number',
  parent_phone: 'parent_phone_number',
  counselor_mobile: 'counselor_mobile',
  mobile: 'mobile_number',
}

export const POST = handler(async (request, { params }) => {
  const { resource } = await params

  if (resource === 'reveal-student-credential') {
    const account = await requireAccount()
    const { studentId, field } = (await request.json().catch(() => null)) || {}
    if (typeof studentId !== 'string' || !Object.hasOwn(REVEAL, field)) throw new HttpError(400, 'studentId and a valid field are required.')
    if (account.role === 'student' && studentId !== account._id) throw new HttpError(403, 'You can only reveal your own details.')
    const student = await (await getDb()).collection('students').findOne({ _id: studentId })
    if (!student) throw new HttpError(404, 'Student record not found.')
    return { field, value: student[REVEAL[field]] || '—', expiresInSeconds: 5 }
  }

  await adminResource(params)
  const db = await getDb()
  const fields = await readFields(request, resource)
  await checkReferences(db, resource, fields)
  let firstPassword
  let docs

  if (resource === 'faculty') {
    const rows = expand(resource, fields)
    const ids = rows.map(allocationId)
    if (await db.collection('faculty_allocations').findOne({ id: { $in: ids } })) {
      throw new HttpError(409, 'That lecturer is already allocated to this course, section and component.')
    }
    await saveLecturer(db, fields)
    const stamp = now()
    await db.collection('faculty_allocations').insertMany(
      rows.map((r, i) => ({
        _id: ids[i],
        id: ids[i],
        faculty_id: r.faculty_id,
        course_code: r.course_code,
        section_id: r.section_id,
        sub_section: null,
        component: r.component,
        term_id: TERM,
        created_at: stamp,
        updated_at: stamp,
      })),
    )
    docs = await Promise.all(rows.map((r, i) => facultyRow(db, r, ids[i])))
    return { doc: docs[0], docs }
  }

  let record
  if (resource === 'students' || resource === 'admins') {
    const _id = resource === 'students' ? fields.student_id : fields._id
    // Both kinds of account sign in with the same form, so an ID can only be one of them.
    if (await db.collection(resource === 'students' ? 'admins' : 'students').findOne({ _id })) {
      throw new HttpError(409, `${_id} already exists.`)
    }
    const issued = await issueFirstPassword(fields.mobile_number) // admins have no number here: always random
    firstPassword = issued.password
    record =
      resource === 'students'
        ? { _id, ...newStudentDefaults(_id), ...optional(fields), created_at: now(), updated_at: now(), ...issued.fields }
        : { ...fields, ...issued.fields, updatedAt: new Date() }
  } else if (resource === 'buckets') {
    record = { _id: fields.id, ...fields, category_code: null, min_credits: 0, max_credits: 0, created_at: now() }
  } else {
    if (await db.collection('courses').findOne({ code: fields.code })) throw new HttpError(409, `${fields.code} already exists.`)
    record = { ...fields, category_code: fields.category_code || defaultCategory(fields.bucket_id), is_crt: 0, created_at: now() }
  }
  try {
    await db.collection(resource).insertOne(record)
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, `${fields.student_id || fields.id || fields.code || fields._id} already exists.`)
    throw err
  }
  return { doc: resource === 'buckets' ? toAdminRow.buckets(record) : toAdminRow[resource](record), firstPassword }
})

export const PUT = handler(async (request, { params }) => {
  const { resource } = await params
  if (resource === 'registration') return saveRegistration(request)

  await adminResource(params)
  const db = await getDb()
  const id = new URL(request.url).searchParams.get('id')
  const fields = await readFields(request, resource)
  await checkReferences(db, resource, fields)
  const notFound = new HttpError(404, 'Record not found. It may have been deleted.')
  const locked = new HttpError(400, 'IDs and codes cannot be changed. Create a new record instead.')

  if (resource === 'faculty') {
    const alloc = await db.collection('faculty_allocations').findOne({ id })
    if (!alloc) throw notFound
    const [first, ...more] = expand(resource, fields)
    const clash = await db.collection('faculty_allocations').findOne({ id: { $ne: id }, course_code: first.course_code, section_id: first.section_id, component: first.component, faculty_id: first.faculty_id, sub_section: null })
    if (clash) throw new HttpError(409, 'That lecturer is already allocated to this course, section and component.')
    await saveLecturer(db, fields)
    await db.collection('faculty_allocations').updateOne(
      { id },
      { $set: { faculty_id: first.faculty_id, course_code: first.course_code, section_id: first.section_id, component: first.component, updated_at: now() } },
    )
    const rows = [[first, id]]
    for (const r of more) {
      const extra = allocationId(r)
      const stamp = now()
      await db.collection('faculty_allocations').updateOne(
        { id: extra },
        { $setOnInsert: { _id: extra, id: extra, faculty_id: r.faculty_id, course_code: r.course_code, section_id: r.section_id, sub_section: null, component: r.component, term_id: TERM, created_at: stamp, updated_at: stamp } },
        { upsert: true },
      )
      rows.push([r, extra])
    }
    const docs = await Promise.all(rows.map(([r, rowId]) => facultyRow(db, r, rowId)))
    return { doc: docs[0], docs }
  }

  const key = { students: fields.student_id, buckets: fields.id, courses: fields.code, admins: fields._id }[resource]
  if (key !== id) throw locked
  const filter = resource === 'courses' ? { code: id } : { _id: id }
  const { _id, ...set } = fields
  const stamp = resource === 'admins' ? { updatedAt: new Date() } : { updated_at: now() }
  const before = await db.collection(resource).findOneAndUpdate(filter, { $set: { ...set, ...stamp } }, { returnDocument: 'before' })
  if (!before) throw notFound
  const after = { ...before, ...set, ...stamp }
  let firstPassword
  const renewed = resource === 'students' && (await passwordForNewNumber(before, fields.mobile_number))
  if (renewed) {
    const { matchedCount } = await db.collection('students').updateOne(renewed.update.filter, renewed.update.update)
    if (matchedCount) firstPassword = renewed.password
  }
  return { doc: toAdminRow[resource](after), firstPassword }
})

/** The stored rows of an importable resource: `key` tells them apart, `ref` is what deleting them takes. */
async function storedRows(db, resource) {
  if (resource === 'faculty') {
    const t = await loadTables(db)
    const names = Object.fromEntries(t.courses.map((c) => [c.code, c.name]))
    return t.allocs.map((a) => ({ key: identity.faculty(a), ref: a.allocation_id, doc: a, row: toAdminRow.faculty(a, names) }))
  }
  const docs = await db.collection(resource).find({}, { projection: SECRETS, ...ONE_TRIP }).toArray()
  return docs.map((doc) => ({ key: identity[resource](doc), ref: doc._id, doc, row: toAdminRow[resource](doc) }))
}

const REF_FIELD = { students: '_id', buckets: '_id', courses: '_id', faculty: 'id' }
const IMPORT_ID = { students: 'username', buckets: 'code', courses: 'courseCode' }
const isText = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max
const sameValue = (a, b) => isDeepStrictEqual(a ?? '', b ?? '')

/**
 * Bulk import, in up to three kinds of request for one file:
 *   { records, replace, dryRun: true }  checks the whole file and reports what would happen
 *   { records, log }                    saves a part of it: a known ID is overwritten, a new one added
 *   { keep, expected, log }             "replace the whole list": deletes every record not in `keep`
 * A record holds only the fields to set; the others keep their stored value (faculty rows are
 * always whole: one allocation per course, section, component and lecturer).
 */
export const PATCH = handler(async (request, { params }) => {
  const { resource } = await params
  if (resource === 'exam-results') return importExamResults(request)
  if (!Object.hasOwn(REF_FIELD, resource)) throw new HttpError(404, 'Unknown resource.')
  const account = await requireAccount('admin')
  const body = (await request.json().catch(() => null)) || {}
  const { log, dryRun } = body
  // A dry run only reads: it never deletes, so "replace the whole list" always needs the import details.
  if (dryRun && body.keep) throw new HttpError(400, 'A dry run cannot delete records.')
  if (!dryRun && !(isText(log?.id, 64) && isText(log.file, 200) && Number.isSafeInteger(log.total))) {
    throw new HttpError(400, 'The import details are missing.')
  }
  const db = await getDb()
  const saveLog = (counts) =>
    db.collection('imports').updateOne(
      { _id: log.id, adminId: account._id },
      { $setOnInsert: { adminName: account.name, resource, file: log.file, total: log.total, at: new Date() }, $inc: counts },
      { upsert: true },
    )

  /** Records that are not in the file, or an error if they cannot go. */
  const findExtra = async (stored, keys) => {
    const extra = stored.filter((s) => !keys.has(s.key.toLowerCase()))
    if (resource === 'buckets') {
      const used = await db.collection('courses').distinct('bucket_id', { bucket_id: { $in: extra.map((s) => s.ref) } })
      if (used.length) throw new HttpError(400, `These buckets are not in the file but still have courses: ${used.join(', ')}. Move or delete those courses first.`)
    }
    return extra
  }

  if (body.keep) {
    if (!Array.isArray(body.keep) || !body.keep.length || !body.keep.every((v) => isText(v, 80))) throw new HttpError(400, 'Nothing to keep.')
    const extra = await findExtra(await storedRows(db, resource), new Set(body.keep.map((k) => k.toLowerCase())))
    if (extra.length !== body.expected) throw new HttpError(409, 'The list changed while importing, so nothing was deleted. Import the file again.')
    const refs = extra.map((s) => s.ref)
    await db.collection(resource === 'faculty' ? 'faculty_allocations' : resource).deleteMany({ [REF_FIELD[resource]]: { $in: refs } })
    if (resource === 'students') {
      await Promise.all(['registrations', 'student_assigned_buckets'].map((name) => db.collection(name).deleteMany({ [name === 'registrations' ? '_id' : 'student_id']: { $in: refs } })))
    }
    await saveLog({ removed: extra.length })
    return { removed: extra.length }
  }

  const { records } = body
  if (!Array.isArray(records) || !records.length || records.length > 5000) {
    throw new HttpError(400, 'Import between 1 and 5000 rows at a time.')
  }
  const [stored, adminIds, bucketIds, courseCodes, sectionIds, lecturers] = await Promise.all([
    storedRows(db, resource),
    db.collection('admins').distinct('_id'),
    db.collection('buckets').distinct('id'),
    db.collection('courses').distinct('code'),
    db.collection('sections').distinct('id'),
    db.collection('faculty').find().toArray(),
  ])
  const lecturerById = new Map(lecturers.map((f) => [f.id, f]))
  // "24cs101" and "24CS101" are the same record, so they never become two.
  const existing = new Map(stored.map((s) => [s.key.toLowerCase(), s]))
  const firstRow = new Map()
  const problems = []
  const changes = []
  const idField = IMPORT_ID[resource]
  for (const { row, record: given } of records.map((r) => r || {})) {
    const givenId = typeof given?.[idField] === 'string' ? given[idField].trim() : given?.employeeId?.toString().slice(0, 40) || ''
    try {
      let units
      let before
      if (resource === 'faculty') {
        units = expand(resource, parse.faculty(given))
      } else {
        before = existing.get(givenId.toLowerCase())
        const merged = { ...before?.row, ...given, [idField]: before?.key ?? givenId, counselor: { ...before?.row.counselor, ...given?.counselor } }
        units = [parse[resource](merged)]
      }
      for (const fields of units) {
        const key = identity[resource](fields).toLowerCase()
        if (firstRow.has(key)) throw new InvalidRecord(`Duplicate: ${identity[resource](fields)} is already in row ${firstRow.get(key)}. Keep only one of them.`)
        firstRow.set(key, row)
        const doc = before || existing.get(key)
        if (resource === 'courses' && !bucketIds.includes(fields.bucket_id)) throw new InvalidRecord(`Bucket ${fields.bucket_id} does not exist.`)
        if (resource === 'faculty') {
          if (!courseCodes.includes(fields.course_code)) throw new InvalidRecord(`Unknown course code: ${fields.course_code}.`)
          if (!sectionIds.includes(fields.section_id)) throw new InvalidRecord(`Section ${fields.section_id} does not exist.`)
        }
        if (resource === 'students' && !doc) {
          if (adminIds.includes(fields.student_id)) throw new InvalidRecord(`${fields.student_id} is an administrator.`)
          // It becomes the first password; without it nobody would know the password.
          if ((fields.mobile_number || '').replace(/\D/g, '').length < 10) throw new InvalidRecord('A new student needs a 10-digit mobile number.')
        }
        let changed = !doc
        if (doc && resource === 'faculty') {
          const lecturer = lecturerById.get(fields.faculty_id)
          const shown = { faculty_name: lecturer?.name, designation: lecturer?.designation, department: departmentFor(fields.course_code, lecturer?.department) }
          changed = !lecturer || Object.keys(shown).some((k) => fields[k] !== undefined && fields[k] !== shown[k])
        } else if (doc) {
          changed = Object.keys(fields).some((k) => !sameValue(fields[k], doc.doc[k]))
        }
        if (changed) changes.push({ fields, doc })
      }
    } catch (err) {
      if (!(err instanceof InvalidRecord)) throw err
      problems.push({ row: Number(row) || null, id: String(givenId).slice(0, 40), message: err.message })
    }
  }
  if (problems.length && dryRun) return { problems }
  if (problems.length) throw new HttpError(400, `Row ${problems[0].row}: ${problems[0].message}`)

  const created = changes.filter((c) => !c.doc).length
  const counts = { created, updated: changes.length - created, unchanged: firstRow.size - changes.length }
  if (dryRun) {
    const extra = body.replace ? await findExtra(stored, new Set(firstRow.keys())) : []
    const newNumbers = changes.filter((c) => resource === 'students' && c.doc && (c.doc.doc.mobile_number || '') !== c.fields.mobile_number).length
    return { problems, ...counts, newNumbers, removed: extra.length, removedSample: extra.slice(0, 5).map((s) => s.key) }
  }

  const stamp = now()
  const collection = db.collection(resource === 'faculty' ? 'faculty_allocations' : resource)
  const operations = await Promise.all(
    changes.map(async ({ fields, doc }) => {
      if (resource === 'faculty') {
        await saveLecturer(db, fields)
        if (doc) return []
        const id = allocationId(fields)
        return [
          {
            updateOne: {
              filter: { id },
              update: { $setOnInsert: { _id: id, id, faculty_id: fields.faculty_id, course_code: fields.course_code, section_id: fields.section_id, sub_section: null, component: fields.component, term_id: TERM, created_at: stamp, updated_at: stamp } },
              upsert: true,
            },
          },
        ]
      }
      if (doc) {
        const renewed = resource === 'students' && (await passwordForNewNumber(doc.doc, fields.mobile_number))
        return [
          { updateOne: { filter: { _id: doc.ref }, update: { $set: { ...fields, updated_at: stamp } } } },
          ...(renewed ? [{ updateOne: renewed.update }] : []),
        ]
      }
      if (resource === 'students') {
        const issued = await issueFirstPassword(fields.mobile_number)
        return [{ insertOne: { document: { _id: fields.student_id, ...newStudentDefaults(fields.student_id), ...optional(fields), created_at: stamp, updated_at: stamp, ...issued.fields } } }]
      }
      if (resource === 'buckets') return [{ insertOne: { document: { _id: fields.id, ...fields, category_code: null, min_credits: 0, max_credits: 0, created_at: stamp } } }]
      return [{ insertOne: { document: { ...fields, category_code: fields.category_code || defaultCategory(fields.bucket_id), is_crt: 0, created_at: stamp } } }]
    }),
  )
  if (operations.flat().length) await collection.bulkWrite(operations.flat(), { ordered: false })
  await saveLog({ ...counts, rows: records.length })
  // The identities as stored, for the `keep` request that may follow.
  const ids = [...firstRow.keys()].map((key) => existing.get(key)?.key ?? changes.find((c) => identity[resource](c.fields).toLowerCase() === key).fields)
  return { ...counts, ids: ids.map((k) => (typeof k === 'string' ? k : identity[resource](k))) }
})

/**
 * Exam results import, one document per student (see src/lib/exam-results.js), in three kinds of request:
 *   { ids, replace, dryRun: true }  what would happen: new, updated, not portal students, and with `replace`
 *                                   the stored results that are not in the file
 *   { results, log }                saves up to 100 students: each document replaces the stored one
 *   { keep, expected, log }         "replace the whole list": deletes the results of students not in `keep`
 * The browser reads the workbook; every document is checked again here before it is saved.
 */
async function importExamResults(request) {
  const account = await requireAccount('admin')
  const body = (await request.json().catch(() => null)) || {}
  const { log } = body
  const db = await getDb()
  const results = db.collection('exam_results')
  const isId = (v) => typeof v === 'string' && /^[0-9A-Z]{5,20}$/.test(v)

  if (body.dryRun) {
    const { ids } = body
    if (!Array.isArray(ids) || !ids.length || ids.length > 20000 || !ids.every(isId)) throw new HttpError(400, 'The file has no student IDs to import.')
    if (new Set(ids).size !== ids.length) throw new HttpError(400, 'A student is listed twice.')
    const [stored, students] = await Promise.all([results.distinct('_id'), db.collection('students').distinct('_id', { _id: { $in: ids } })])
    const have = new Set(stored)
    const known = new Set(students)
    const inFile = new Set(ids)
    const notStudents = ids.filter((id) => !known.has(id))
    const extra = body.replace ? stored.filter((id) => !inFile.has(id)) : []
    return {
      total: ids.length,
      created: ids.filter((id) => !have.has(id)).length,
      updated: ids.filter((id) => have.has(id)).length,
      notStudents: notStudents.length,
      notStudentsSample: notStudents.slice(0, 5),
      removed: extra.length,
      removedSample: extra.slice(0, 5),
    }
  }

  if (!(isText(log?.id, 64) && isText(log.file, 200) && Number.isSafeInteger(log.total))) throw new HttpError(400, 'The import details are missing.')
  const saveLog = (counts) =>
    db.collection('imports').updateOne(
      { _id: log.id, adminId: account._id },
      { $setOnInsert: { adminName: account.name, resource: 'exam-results', file: log.file, total: log.total, at: new Date() }, $inc: counts },
      { upsert: true },
    )

  if (body.keep) {
    if (!Array.isArray(body.keep) || !body.keep.length || !body.keep.every(isId)) throw new HttpError(400, 'Nothing to keep.')
    const filter = { _id: { $nin: body.keep } }
    if ((await results.countDocuments(filter)) !== body.expected) throw new HttpError(409, 'The results changed while importing, so nothing was deleted. Import the file again.')
    const { deletedCount } = await results.deleteMany(filter)
    await saveLog({ removed: deletedCount })
    return { removed: deletedCount }
  }

  if (!Array.isArray(body.results) || !body.results.length || body.results.length > 100) throw new HttpError(400, 'Import between 1 and 100 students at a time.')
  let docs
  try {
    docs = body.results.map(cleanExamResult)
  } catch (err) {
    throw err instanceof InvalidResult ? new HttpError(400, err.message) : err
  }
  if (new Set(docs.map((d) => d._id)).size !== docs.length) throw new HttpError(400, 'A student is listed twice.')
  const stamp = now()
  const before = new Set(await results.distinct('_id', { _id: { $in: docs.map((d) => d._id) } }))
  await results.bulkWrite(
    docs.map((doc) => ({ replaceOne: { filter: { _id: doc._id }, replacement: { ...doc, updated_at: stamp, updated_by: account._id }, upsert: true } })),
    { ordered: false },
  )
  const created = docs.filter((d) => !before.has(d._id)).length
  await saveLog({ created, updated: docs.length - created, rows: docs.length, courses: docs.reduce((sum, d) => sum + d.courses.length, 0) })
  return { created, updated: docs.length - created, ids: docs.map((d) => d._id) }
}

export const DELETE = handler(async (request, { params }) => {
  const resource = await adminResource(params)
  const id = new URL(request.url).searchParams.get('id') || ''
  const db = await getDb()
  const notFound = new HttpError(404, 'Record not found. It may have been deleted.')
  let deletedCount
  if (resource === 'admins') {
    // Also means the last admin can never be removed.
    if ((await requireAccount('admin'))._id === id) throw new HttpError(400, 'You cannot delete the account you are signed in with.')
    ;({ deletedCount } = await db.collection('admins').deleteOne({ _id: id }))
  } else if (resource === 'faculty') {
    ;({ deletedCount } = await db.collection('faculty_allocations').deleteOne({ id }))
  } else if (resource === 'buckets') {
    if (await db.collection('courses').findOne({ bucket_id: id })) throw new HttpError(409, 'Move or delete the courses in this bucket first.')
    if (await db.collection('student_assigned_buckets').findOne({ bucket_id: id })) {
      throw new HttpError(409, 'Students are assigned to this bucket. Make it unavailable instead of deleting it.')
    }
    ;({ deletedCount } = await db.collection('buckets').deleteOne({ _id: id }))
  } else if (resource === 'courses') {
    if ((await db.collection('faculty_allocations').findOne({ course_code: id })) || (await db.collection('student_assigned_buckets').findOne({ default_course_code: id }))) {
      throw new HttpError(409, 'This course is in use by allocations or students. Make it inactive instead of deleting it.')
    }
    ;({ deletedCount } = await db.collection('courses').deleteOne({ code: id }))
  } else {
    ;({ deletedCount } = await db.collection('students').deleteOne({ _id: id }))
    if (deletedCount) await Promise.all([db.collection('registrations').deleteOne({ _id: id }), db.collection('student_assigned_buckets').deleteMany({ student_id: id })])
  }
  if (!deletedCount) throw notFound
  return {}
})

/**
 * A student saves their own registration; nobody else's document is touched. `finalize: true`
 * saves it and locks it, `reopen: true` unlocks it (the choices in the request are then ignored).
 */
async function saveRegistration(request) {
  const account = await requireAccount('student')
  const body = await request.json().catch(() => null)
  // A tab left open by another student would otherwise save into this account.
  if (body?.studentId !== account._id) {
    throw new HttpError(403, 'You are signed in as a different student. Please sign in again.')
  }
  // Types are checked because these values go into the query below.
  const { writer, seq, base } = body
  const isWriter = (v) => typeof v === 'string' && v.length > 0 && v.length <= 64
  const isVersion = (v) => isWriter(v?.writer) && Number.isSafeInteger(v.seq)
  const neverSaved = base?.writer === null && base.seq === null
  if (!isVersion({ writer, seq }) || !(neverSaved || isVersion(base))) {
    throw new HttpError(400, 'Please reload the page and try again.')
  }
  if (body.finalize === true && body.reopen === true) throw new HttpError(400, 'Please reload the page and try again.')

  const db = await getDb()
  const registrations = db.collection('registrations')
  const [t, ctx, saved] = await Promise.all([loadTables(db), studentContext(db, account._id), registrations.findOne({ _id: account._id })])
  const { cluster_id } = ctx.student
  // The cluster is fixed by the institution; a student cannot register against another.
  if (typeof body.clusterId === 'string' && cluster_id && body.clusterId !== cluster_id) {
    throw new HttpError(403, `Your account is locked to ${cluster_id}. Choosing for another cluster is not allowed.`)
  }
  if (!cluster_id || cluster_id === 'UNVERIFIED') {
    throw new HttpError(403, 'Your cluster is still pending verification by the Academic Cell. Choices cannot be saved yet.')
  }

  const catalogue = getRegistrationCatalogue(t, ctx)
  const registration = cleanRegistration(body, catalogue, saved || {})
  const route = typeof body.lastRoute === 'string' ? body.lastRoute.slice(0, 300) : ''
  const lastRoute = route.startsWith(`/4-2/${account._id}/`) ? route : null

  const savedChoices = { selections: saved?.selections || {}, preferences: saved?.preferences || {} }
  const finalization = saved?.finalization || EDITABLE
  const locked = finalization.status === 'FINALIZED'
  const unchanged = JSON.stringify(registration) === JSON.stringify(savedChoices)
  if (locked && !body.reopen && !unchanged) {
    throw new HttpError(409, 'Your registration is finalized. Reopen it to make changes.')
  }

  let next = finalization
  let choices = registration
  if (body.reopen === true) {
    if (!locked) return { registration: registrationView(saved, catalogue) }
    next = { ...finalization, status: 'EDITABLE', reopened_at: now() }
    choices = savedChoices
  } else if (body.finalize === true && !locked) {
    next = { ...finalization, status: 'FINALIZED', finalized_at: now() }
  }

  // Moving between pages saves only the route. It must not create a new version, or a page
  // opened a moment earlier would look out of date.
  if (next === finalization && JSON.stringify(choices) === JSON.stringify(savedChoices)) {
    await registrations.updateOne(
      { _id: account._id },
      { $set: { lastRoute }, $setOnInsert: { ...choices, finalization, writer: null, seq: null, updatedAt: new Date() } },
      { upsert: true },
    )
    return { registration: registrationView({ ...saved, ...choices, finalization, lastRoute }, catalogue) }
  }

  // Replace only the version this page loaded, or an earlier save by this same page.
  // Otherwise the upsert collides with the existing _id, which means another tab or
  // device saved in between. The retry covers two first saves racing each other.
  for (const lastTry of [false, true]) {
    try {
      await registrations.updateOne(
        {
          _id: account._id,
          $or: [{ writer: base.writer, seq: base.seq }, { writer, seq: { $lte: seq } }],
        },
        { $set: { ...choices, finalization: next, lastRoute, writer, seq, updatedAt: new Date() } },
        { upsert: true },
      )
      return { registration: registrationView({ ...choices, finalization: next, lastRoute, writer, seq }, catalogue) }
    } catch (err) {
      if (err.code !== 11000) throw err
      if (lastTry) {
        throw new HttpError(409, 'Your registration was changed in another tab or device. Reload this page to continue from there.')
      }
    }
  }
}
