// Translation between the admin forms and the stored documents, and all
// validation of what clients send. Pure functions: no database, no framework.
//
// Stored documents keep the snake_case columns of the original tables; the admin screens
// use camelCase form fields. `parse` turns a form into the fields to store, `toAdminRow`
// the other way round.

export class InvalidRecord extends Error {}

const COMPONENTS = ['L', 'T', 'P', 'S']
const PENDING = 'Pending institutional verification'
const text = (value, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

function required(value, label) {
  const clean = text(value)
  if (!clean) throw new InvalidRecord(`${label} is required.`)
  return clean
}

function id(value, label, pattern = /^[A-Za-z0-9-]{1,20}$/, rule = 'may only have letters, numbers and hyphens (20 at most)') {
  const clean = required(value, label)
  if (!pattern.test(clean)) throw new InvalidRecord(`${label} "${clean.slice(0, 40)}" ${rule}.`)
  return clean
}

function number(value, label, max) {
  const n = Number(value ?? 0)
  if (!Number.isFinite(n) || n < 0 || n > max) throw new InvalidRecord(`${label} must be between 0 and ${max}.`)
  return n
}

function components(value) {
  const given = typeof value === 'string' ? value.split(/[\s,+/&]+/) : value
  const list = COMPONENTS.filter((c) => Array.isArray(given) && given.includes(c))
  if (!list.length) throw new InvalidRecord('Select at least one component (L, T, P or S).')
  return list
}

function dateOfBirth(value) {
  const clean = text(value)
  if (!clean) return null
  const date = new Date(`${clean}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== clean) {
    throw new InvalidRecord('Date of birth must be a valid YYYY-MM-DD date.')
  }
  return clean
}

/** "S - 1", "s1", "1" -> "S-1". */
function sectionId(value) {
  const match = /^S?\s*-?\s*(\d{1,3})$/i.exec(text(value))
  if (!match) throw new InvalidRecord('Section must look like S-1.')
  return `S-${Number(match[1])}`
}

const clusterIds = { 'Cluster 1': 'Cluster-1', 'Cluster 2': 'Cluster-2', [PENDING]: 'UNVERIFIED' }
export const clusterLabel = (clusterId) => (clusterId === 'UNVERIFIED' || !clusterId ? PENDING : clusterId.replace('-', ' '))

/** Aadhaar and APAAR are only ever sent as the last four digits; the full number needs `reveal-student-credential`. */
export const maskNumber = (value) => (value ? `XXXX XXXX ${String(value).slice(-4)}` : '')
const isMasked = (value) => /x/i.test(value)

/** Fields of a new student that the form does not ask for. */
export const newStudentDefaults = (studentId) => ({
  id: `student-${studentId}`,
  program: 'CSE',
  flexibility_track: 'CSE-2',
  addon_status_raw: 'Specialization',
  addon_status: 'Specialization',
  addon_verification: 'VERIFIED',
  gender: 'Male',
  residency_status: 'Hosteler',
  student_type: 'CRT',
  placement_status: 'YTB Placed',
  specialization: '',
})

/** Drops empty values: what a form leaves blank is not written. */
export const optional = (fields) => Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== '' && v !== null && v !== undefined))

/** Admin form -> fields to store. Only listed fields can ever be written. */
export const parse = {
  students: (body) => {
    const student_id = id(body.username, 'Student ID', /^\d{10}$/, 'must be exactly 10 digits')
    if (!Object.hasOwn(clusterIds, body.cluster)) throw new InvalidRecord('Cluster must be Cluster 1 or Cluster 2.')
    const counselor = body.counselor || {}
    const secret = (value, label) => {
      const clean = text(value, 40)
      if (clean && !isMasked(clean) && !/^[\d ]{4,20}$/.test(clean)) throw new InvalidRecord(`${label} may only have digits.`)
      return isMasked(clean) ? '' : clean // a masked number is the one we sent: it means "unchanged"
    }
    return {
      student_id,
      name: required(body.name, 'Student name'),
      university_email: `${student_id}@kluniversity.in`,
      cluster_id: clusterIds[body.cluster],
      ...optional({
        date_of_birth: dateOfBirth(body.dateOfBirth),
        aadhaar_number: secret(body.aadhaarNumber, 'Aadhaar number'),
        apaar_number: secret(body.aapaarNumber ?? body.apaarNumber, 'APAAR number'),
      }),
      personal_email: text(body.personalEmail),
      mobile_number: text(body.mobileNumber),
      gender: text(body.gender),
      residency_status: text(body.residencyStatus),
      parent_name: text(body.parentName),
      parent_phone_number: text(body.parentPhoneNumber),
      specialization: text(body.specialization),
      student_type: text(body.studentType),
      placement_status: text(body.placementStatus),
      addon_status: text(body.addonStatus),
      counselor_name: text(counselor.name),
      counselor_id: text(counselor.employeeId),
      counselor_mobile: text(counselor.mobileNumber),
      counselor_email: text(counselor.email),
    }
  },
  admins: (body) => ({
    _id: id(body.username, 'Admin ID', /^\d{10}$/, 'must be exactly 10 digits'),
    name: required(body.name, 'Name'),
    email: text(body.email),
  }),
  // One form row can name several components: each becomes one allocation row (see `expand`).
  faculty: (body) => ({
    faculty_id: id(body.employeeId, 'EMP ID'),
    faculty_name: required(body.facultyName, 'Faculty name'),
    section_id: sectionId(body.section),
    course_code: id(body.courseCode, 'Course code'),
    components: components(body.component),
    ...optional({ designation: text(body.designation), department: text(body.department) }),
  }),
  buckets: (body) => ({
    id: id(body.code, 'Bucket code'),
    short_code: required(body.shortName, 'Short name'),
    title: required(body.title, 'Bucket title'),
    sort_order: number(body.sortOrder, 'Display order', 1000),
    is_active: body.active === false || body.active === 'false' ? 0 : 1,
  }),
  courses: (body) => {
    const bucket_id = id(body.bucket, 'Course bucket')
    return {
      code: id(body.courseCode, 'Course code'),
      bucket_id,
      name: required(body.name, 'Course name'),
      credits: number(body.credits, 'Credits', 30),
      lecture_hours: number(body.lectureHours, 'Lecture hours', 40),
      tutorial_hours: number(body.tutorialHours, 'Tutorial hours', 40),
      practical_hours: number(body.practicalHours, 'Practical hours', 40),
      skill_hours: number(body.skillHours, 'Skill hours', 40),
      components: JSON.stringify(components(body.components)),
      description: text(body.description, 1000),
      prerequisite: text(body.prerequisite) || null,
      is_active: body.active === false || body.active === 'false' ? 0 : 1,
      ...optional({ category_code: text(body.category, 20) }),
    }
  },
}

/** The category a new course gets when the form names none: open electives need theirs. */
export const defaultCategory = (bucketId) => (bucketId === 'C1' ? 'OE1' : bucketId === 'C2' ? 'OE2' : 'CORE')

/** The stored rows one parsed form stands for. */
export const expand = (resource, fields) =>
  resource === 'faculty' ? fields.components.map((component) => ({ ...fields, component })) : [fields]

/** What tells two rows of a resource apart, compared case-insensitively. */
export const identity = {
  students: (f) => f.student_id,
  buckets: (f) => f.id,
  courses: (f) => f.code,
  admins: (f) => f._id,
  faculty: (f) => `${f.course_code}|${f.section_id}|${f.component}|${f.faculty_id}`,
}

const departments = [
  ['22PH', 'Physics'],
  ['23CY', 'Chemistry'],
  ['OECE', 'Civil Engineering'],
  ['OEEC', 'Electronics & Communication Engineering'],
  ['OEEE', 'Electrical & Electronics Engineering'],
  ['OEME', 'Mechanical Engineering'],
  ['OEBT', 'Biotechnology'],
  ['OEBB', 'Management & Commerce'],
  ['OECM', 'Management & Commerce'],
  ['OEAG', 'Agriculture'],
  ['OEAR', 'Architecture'],
  ['OEFT', 'Food Technology'],
  ['OEPY', 'Pharmacy'],
]
/** The department an allocation row shows: the course's own department for shared courses, else the lecturer's. */
export const departmentFor = (code, own) => {
  if (code === '23UC0008') return 'Law & Humanities'
  if (code === '23UC0009') return 'Environmental Sciences'
  return departments.find(([prefix]) => code.startsWith(prefix))?.[1] || own || 'Computer Science & Engineering'
}

/** Stored document -> the row shape the admin screens use. Never includes password fields. */
export const toAdminRow = {
  students: (s) => ({
    id: s._id ?? s.student_id,
    username: s.student_id ?? s._id,
    name: s.name,
    dateOfBirth: s.date_of_birth || '',
    universityEmail: s.university_email || '',
    personalEmail: s.personal_email || '',
    mobileNumber: s.mobile_number || '',
    gender: s.gender || '',
    aadhaarNumber: maskNumber(s.aadhaar_number),
    aapaarNumber: maskNumber(s.apaar_number),
    residencyStatus: s.residency_status || '',
    parentName: s.parent_name || '',
    parentPhoneNumber: s.parent_phone_number || '',
    cluster: clusterLabel(s.cluster_id),
    specialization: s.specialization || '',
    studentType: s.student_type || '',
    placementStatus: s.placement_status || '',
    addonStatus: s.addon_status || '',
    program: s.program || '',
    counselor: {
      name: s.counselor_name || '',
      employeeId: s.counselor_id || '',
      designation: 'Counselor',
      mobileNumber: s.counselor_mobile || '',
      email: s.counselor_email || '',
    },
    updatedAt: s.updated_at || s.created_at || null,
  }),
  admins: (a) => ({ id: a._id, username: a._id, name: a.name, email: a.email, lastActiveAt: a.lastActiveAt, updatedAt: a.updatedAt }),
  /** `row` is a joined allocation (see `academic.loadTables`); `courseNames` maps course code to name. */
  faculty: (row, courseNames = {}) => ({
    id: row.allocation_id,
    employeeId: row.faculty_id,
    facultyName: row.faculty_name,
    designation: row.designation,
    department: departmentFor(row.course_code, row.department),
    section: row.section_id,
    cluster: row.cluster_id,
    component: [row.component],
    courseCode: row.course_code,
    courseName: courseNames[row.course_code] || row.course_code,
    updatedAt: row.updated_at || row.created_at || null,
  }),
  buckets: (b, courseCount = 0) => ({
    id: b.id,
    code: b.id,
    shortName: b.short_code,
    title: b.title,
    sortOrder: b.sort_order,
    courseCount,
    minCredits: b.min_credits,
    maxCredits: b.max_credits,
    active: b.is_active === 1,
    updatedAt: b.updated_at || b.created_at || null,
  }),
  courses: (c) => ({
    id: c.code,
    courseCode: c.code,
    bucket: c.bucket_id,
    name: c.name,
    credits: c.credits,
    lectureHours: c.lecture_hours,
    tutorialHours: c.tutorial_hours,
    practicalHours: c.practical_hours,
    skillHours: c.skill_hours,
    components: JSON.parse(c.components || '["L"]'),
    category: c.category_code,
    description: c.description || '',
    prerequisite: c.prerequisite || '',
    active: c.is_active === 1,
    updatedAt: c.updated_at || c.created_at || null,
  }),
}

/** The student's own profile, as the student pages read it: stored columns, numbers masked, no password fields. */
export function toProfile({ _id, passwordHash, passwordCipher, ...student }) {
  return { ...student, aadhaar_number: maskNumber(student.aadhaar_number), apaar_number: maskNumber(student.apaar_number) }
}

/**
 * Keeps only entries that refer to what this student may choose. `catalogue` is
 * { buckets: [{ id, subjects: [{ code, components, hidden }] }], faculty: [{ id, components }] }
 * (see `academic.getRegistrationCatalogue`). Unknown entries are dropped rather than
 * rejected, so removing a course or lecturer mid-registration never blocks a student from
 * saving the rest. A hidden course cannot be newly chosen, but a choice already in `saved`
 * survives until the admin shows it again.
 *
 * Preferences: `CODE-C` is up to three lecturers in rank order for component C, and
 * `CODE-C-L<n>-R<r>` the r-th ranked lecturer of component C under the n-th choice.
 */
export function cleanRegistration(body, { buckets, faculty }, saved = {}) {
  const selections = {}
  const preferences = {}
  const teaches = new Map(faculty.map((f) => [f.id, new Set(f.components)]))
  const known = (lecturer, component) => typeof lecturer === 'string' && Boolean(teaches.get(lecturer)?.has(component))
  for (const bucket of buckets) {
    const choice = body?.selections?.[bucket.id]
    const subject = bucket.subjects.find((s) => s.code === choice)
    if (choice === 'NONE' || (subject && (!subject.hidden || saved.selections?.[bucket.id] === choice))) {
      selections[bucket.id] = choice
    }

    for (const subject of bucket.subjects) {
      const source = subject.hidden ? saved.preferences || {} : body?.preferences || {}
      for (const component of subject.components) {
        const key = `${subject.code}-${component}`
        const given = Array.isArray(source[key]) ? source[key] : []
        const ranks = [0, 1, 2].map((i) => (known(given[i], component) && given.indexOf(given[i]) === i ? given[i] : ''))
        if (ranks.some(Boolean)) preferences[key] = ranks
        for (let tier = 1; tier <= 3; tier++) {
          const used = new Set()
          for (let rank = 1; rank <= 10; rank++) {
            const subKey = `${key}-L${tier}-R${rank}`
            const lecturer = source[subKey]
            if (!known(lecturer, component) || used.has(lecturer)) continue
            used.add(lecturer)
            preferences[subKey] = lecturer
          }
        }
      }
    }
  }
  return { selections, preferences }
}

export const EDITABLE = { status: 'EDITABLE', finalized_at: null, reopened_at: null }

/** A stored registration as the client reads it: stale entries dropped (they show as pending), plus the state around it. */
export function registrationView(doc, catalogue) {
  return {
    ...cleanRegistration(doc, catalogue, doc || {}),
    finalization: doc?.finalization || EDITABLE,
    lastRoute: doc?.lastRoute || null,
    version: { writer: doc?.writer ?? null, seq: doc?.seq ?? null },
  }
}
