/**
 * Exam results: one document per student in the `exam_results` collection, read from the
 * university's merged results workbook (sheets "Merged Results" and "Summary").
 *
 * Shared by the admin import (it reads the workbook in the browser), the API (which checks every
 * document again with cleanExamResult before saving) and tests/exam-results.test.mjs.
 * Nothing here talks to the database.
 */

export class InvalidResult extends Error {}

/** "Student ID (10 digits)" -> "student id 10 digits": compares column titles however they are typed. */
export const headerKey = (value) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const STUDENT_ID = ['university id', 'student id', 'id number', 'regd no', 'reg no', 'registration number', 'roll no', 'roll number', 'univ id', 'student number', 'id']

/** Column titles the results sheet may use, best first. */
export const RESULT_COLUMNS = {
  studentId: STUDENT_ID,
  cgpa: ['cgpa'],
  year: ['academic year', 'year'],
  semester: ['semester', 'sem', 'term'],
  code: ['course code', 'subject code', 'code'],
  name: ['course name', 'course title', 'subject name', 'course'],
  cgpaGrade: ['cgpa grade'],
  semGrade: ['sem grade', 'semester grade'],
  grade: ['main grade', 'grade', 'final grade'],
  discrepancy: ['grade discrepancy', 'discrepancy'],
  gradePoint: ['grade point', 'grade points', 'gp'],
  credits: ['credits', 'credit'],
  promotion: ['promotion'],
  status: ['status', 'result'],
  source: ['source'],
}

/** Column titles of the per-student summary sheet. */
const SUMMARY_COLUMNS = {
  studentId: STUDENT_ID,
  cgpa: ['cgpa'],
  cgpaCourses: ['cgpa courses count'],
  semCourses: ['sem results courses count'],
  totalCourses: ['total merged unique courses'],
}

const ID = /^[0-9A-Z]{5,20}$/
const MAX_COURSES = 400

/** A cell as text: Excel numbers lose a trailing ".0", dates become YYYY-MM-DD. */
export function cellText(value) {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10)
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  return String(value).replace(/\s+/g, ' ').trim()
}

export const studentIdOf = (value) =>
  cellText(value)
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/^(\d+)\.0+$/, '$1')

/** The columns of a header row: field -> column index. Each column is used once, by the first field that names it. */
export function mapHeader(cells, columns) {
  // Spaces are left out too: a title broken over two lines in a PDF ("Univers" / "ity ID") still matches.
  const keys = cells.map((cell) => headerKey(cell).replace(/ /g, ''))
  const used = new Set()
  const map = {}
  for (const [field, names] of Object.entries(columns)) {
    for (const name of names) {
      const i = keys.findIndex((k, index) => k && k === name.replace(/ /g, '') && !used.has(index))
      if (i >= 0) {
        map[field] = i
        used.add(i)
        break
      }
    }
  }
  return map
}

/** The header row among the first rows of a sheet: the one naming the most columns, with every required one. */
export function findHeader(rows, columns, required, scan = 20) {
  let best = null
  rows.slice(0, scan).forEach((cells, index) => {
    const map = mapHeader(cells || [], columns)
    const count = Object.keys(map).length
    if (required.every((f) => f in map) && (!best || count > best.count)) best = { index, map, count }
  })
  return best
}

const text = (value, max, label) => {
  const s = cellText(value)
  if (s.length > max) throw new InvalidResult(`${label} is too long (${s.length} characters).`)
  return s || null
}

function numberOrNull(value, min, max, label) {
  const s = cellText(value)
  if (!s || /^[-–—]+$/.test(s) || /^n\/?a$/i.test(s)) return null
  const n = Number(s)
  if (!Number.isFinite(n) || n < min || n > max) throw new InvalidResult(`${label} "${s}" is not a number from ${min} to ${max}.`)
  return n
}

const SEMESTER_RANK = (semester) => (/odd/i.test(semester) ? 1 : /even/i.test(semester) ? 2 : /summer/i.test(semester) ? 3 : 4)
const byCourseOrder = (a, b) =>
  (a.year || '').localeCompare(b.year || '') || SEMESTER_RANK(a.semester || '') - SEMESTER_RANK(b.semester || '') || a.code.localeCompare(b.code)

/** Value-added courses (codes such as 23CC1001) carry no credits and do not count toward the CGPA. */
export const isValueAdded = (code) => /^\d{2}CC/i.test(code || '')
const isPassed = (status) => /^pass/i.test(status || '')

/** One course row, checked and in its stored shape. */
export function normalizeCourse(raw) {
  if (!raw || typeof raw !== 'object') throw new InvalidResult('A course row is empty.')
  const code = text(raw.code, 20, 'Course code')?.toUpperCase().replace(/\s+/g, '')
  if (!code) throw new InvalidResult('A course has no course code.')
  const discrepancy = raw.discrepancy === true || /^(yes|y|true|1)$/i.test(cellText(raw.discrepancy))
  const course = {
    year: text(raw.year, 20, 'Academic year'),
    semester: text(raw.semester, 30, 'Semester'),
    code,
    name: text(raw.name, 200, 'Course name'),
    grade: text(raw.grade, 20, 'Grade') || text(raw.semGrade, 20, 'Sem grade') || text(raw.cgpaGrade, 20, 'CGPA grade'),
    cgpaGrade: text(raw.cgpaGrade, 20, 'CGPA grade'),
    semGrade: text(raw.semGrade, 20, 'Sem grade'),
    discrepancy,
    gradePoint: numberOrNull(raw.gradePoint, 0, 10, 'Grade point'),
    credits: numberOrNull(raw.credits, 0, 40, 'Credits'),
    promotion: text(raw.promotion, 10, 'Promotion'),
    status: text(raw.status, 30, 'Status')?.toUpperCase() ?? null,
    source: text(raw.source, 30, 'Source'),
    valueAdded: isValueAdded(code),
  }
  return course
}

/** The figures shown above the course list, always worked out from the courses themselves. */
export function summarize(courses) {
  const regular = courses.filter((c) => !c.valueAdded)
  const valueAdded = courses.filter((c) => c.valueAdded)
  const passed = regular.filter((c) => isPassed(c.status))
  const terms = new Set(courses.map((c) => `${c.year || ''}|${c.semester || ''}`))
  return {
    courseCount: regular.length,
    passedCount: passed.length,
    notPassedCount: regular.filter((c) => c.status && !isPassed(c.status)).length,
    creditsEarned: Math.round(passed.reduce((sum, c) => sum + (c.credits || 0), 0) * 100) / 100,
    discrepancyCount: courses.filter((c) => c.discrepancy).length,
    valueAddedCount: valueAdded.length,
    valueAddedPassed: valueAdded.filter((c) => isPassed(c.status) || /^(p|gp|mp)\b/i.test(c.grade || '')).length,
    termCount: courses.length ? terms.size : 0,
  }
}

/**
 * Checks a student's document (as the browser sends it) and returns it in its stored shape. The totals are
 * worked out again here, so a document can never disagree with its own courses.
 */
export function cleanExamResult(doc) {
  if (!doc || typeof doc !== 'object') throw new InvalidResult('A result is empty.')
  const studentId = studentIdOf(doc.student_id ?? doc._id)
  if (!ID.test(studentId)) throw new InvalidResult(`"${cellText(doc.student_id ?? doc._id).slice(0, 30)}" is not a student ID.`)
  if (!Array.isArray(doc.courses) || doc.courses.length > MAX_COURSES) throw new InvalidResult(`${studentId}: the course list is missing or too long.`)
  const seen = new Set()
  const courses = doc.courses.map((c) => {
    let course
    try {
      course = normalizeCourse(c)
    } catch (err) {
      throw new InvalidResult(`${studentId}: ${err.message}`)
    }
    const key = `${course.code}|${course.year}|${course.semester}`
    if (seen.has(key)) throw new InvalidResult(`${studentId}: ${course.code} is listed twice for ${course.semester || 'the same term'} ${course.year || ''}.`.trim())
    seen.add(key)
    return course
  })
  courses.sort(byCourseOrder)
  const count = (value, label) => {
    if (value === null || value === undefined || value === '') return null
    const n = Number(value)
    if (!Number.isInteger(n) || n < 0 || n > 1000) throw new InvalidResult(`${studentId}: ${label} is not a whole number.`)
    return n
  }
  let cgpa
  try {
    cgpa = numberOrNull(doc.cgpa, 0, 10, 'CGPA')
  } catch (err) {
    throw new InvalidResult(`${studentId}: ${err.message}`)
  }
  return {
    _id: studentId,
    student_id: studentId,
    cgpa,
    sheetCounts: {
      cgpaCourses: count(doc.sheetCounts?.cgpaCourses, 'CGPA courses count'),
      semCourses: count(doc.sheetCounts?.semCourses, 'Sem results courses count'),
      totalCourses: count(doc.sheetCounts?.totalCourses, 'Total merged unique courses'),
    },
    ...summarize(courses),
    courses,
    sourceFile: text(doc.sourceFile, 200, 'File name'),
  }
}

/**
 * A workbook (sheets of rows of cells) -> one document per student.
 * Returns { results, problems, sheet, summarySheet, rows, ignoredColumns }. Nothing should be saved while
 * `problems` holds anything: every row either goes in exactly as read, or the file is fixed first.
 */
export function readExamWorkbook(sheets, { file = '' } = {}) {
  const candidates = sheets
    .map((s) => ({ ...s, header: findHeader(s.rows, RESULT_COLUMNS, ['studentId', 'code']) }))
    .filter((s) => s.header && ['grade', 'gradePoint', 'status', 'semGrade', 'cgpaGrade'].some((f) => f in s.header.map))
    .sort((a, b) => Number(/merged/i.test(b.name)) - Number(/merged/i.test(a.name)) || b.rows.length - a.rows.length)
  const detail = candidates[0]
  if (!detail) {
    throw new InvalidResult('No sheet in this file has the columns University ID, Course Code and a grade (Main Grade, Grade Point or Status). Check that it is the exam results workbook.')
  }
  const summary = sheets
    .filter((s) => s !== detail)
    .map((s) => ({ ...s, header: findHeader(s.rows, SUMMARY_COLUMNS, ['studentId', 'cgpa']) }))
    .filter((s) => s.header && !('code' in mapHeader(s.rows[s.header.index], RESULT_COLUMNS)))
    .sort((a, b) => Number(/summary/i.test(b.name)) - Number(/summary/i.test(a.name)))[0]

  const problems = []
  const problem = (row, id, message) => problems.push({ row, id, message })
  const students = new Map()
  const student = (id) => {
    if (!students.has(id)) students.set(id, { student_id: id, cgpa: null, sheetCounts: {}, courses: [], keys: new Map() })
    return students.get(id)
  }

  const { index: headerRow, map } = detail.header
  const used = new Set(Object.values(map))
  const ignoredColumns = (detail.rows[headerRow] || []).map(cellText).filter((name, i) => name && !used.has(i))
  let rowCount = 0
  detail.rows.slice(headerRow + 1).forEach((cells, offset) => {
    const row = headerRow + offset + 2
    const get = (field) => (field in map ? cells?.[map[field]] : null)
    if (!cells || cells.every((c) => !cellText(c))) return
    const id = studentIdOf(get('studentId'))
    const codeText = cellText(get('code'))
    if (!id && !codeText) return // a note or total line under the table
    rowCount++
    if (!ID.test(id)) return problem(row, id.slice(0, 30), id ? `"${id}" is not a student ID.` : 'This row has a course but no student ID.')
    let course
    try {
      course = normalizeCourse(Object.fromEntries(Object.keys(RESULT_COLUMNS).map((f) => [f, get(f)])))
    } catch (err) {
      return problem(row, id, err.message)
    }
    const s = student(id)
    if ('cgpa' in map) {
      try {
        const cgpa = numberOrNull(get('cgpa'), 0, 10, 'CGPA')
        if (cgpa !== null && s.cgpa !== null && cgpa !== s.cgpa) return problem(row, id, `CGPA ${cgpa} differs from ${s.cgpa} on an earlier row of this student.`)
        if (cgpa !== null) s.cgpa = cgpa
      } catch (err) {
        return problem(row, id, err.message)
      }
    }
    const key = `${course.code}|${course.year}|${course.semester}`
    const earlier = s.keys.get(key)
    if (earlier) {
      // An exact copy of a row is harmless; two different results for one course and term are not.
      if (JSON.stringify(earlier.course) !== JSON.stringify(course)) problem(row, id, `${course.code} (${course.semester || ''} ${course.year || ''}) is also in row ${earlier.row} with a different result.`)
      return
    }
    s.keys.set(key, { row, course })
    s.courses.push(course)
  })

  if (summary) {
    const { index, map: sMap } = summary.header
    summary.rows.slice(index + 1).forEach((cells, offset) => {
      const row = index + offset + 2
      const id = studentIdOf(cells?.[sMap.studentId])
      if (!id) return
      if (!ID.test(id)) return problem(row, id.slice(0, 30), `Summary sheet: "${id}" is not a student ID.`)
      const s = student(id)
      try {
        const cgpa = numberOrNull(cells[sMap.cgpa], 0, 10, 'CGPA')
        if (cgpa !== null && s.cgpa !== null && cgpa !== s.cgpa) return problem(row, id, `Summary sheet: CGPA ${cgpa} differs from ${s.cgpa} in the results sheet.`)
        if (cgpa !== null) s.cgpa = cgpa
      } catch (err) {
        return problem(row, id, `Summary sheet: ${err.message}`)
      }
      for (const field of ['cgpaCourses', 'semCourses', 'totalCourses']) {
        if (field in sMap && cellText(cells[sMap[field]])) s.sheetCounts[field] = cellText(cells[sMap[field]])
      }
    })
  }

  const results = []
  for (const s of students.values()) {
    try {
      results.push(cleanExamResult({ ...s, sourceFile: file.slice(-200) }))
    } catch (err) {
      problem(null, s.student_id, err.message)
    }
  }
  results.sort((a, b) => a._id.localeCompare(b._id))
  return { results, problems, sheet: detail.name, summarySheet: summary?.name || null, rows: rowCount, ignoredColumns }
}

/** CGPA bands for the admin dashboard, highest first. */
export const CGPA_BANDS = [
  { label: '9 and above', min: 9, max: Infinity },
  { label: '8 to 8.99', min: 8, max: 9 },
  { label: '7 to 7.99', min: 7, max: 8 },
  { label: '6 to 6.99', min: 6, max: 7 },
  { label: 'Below 6', min: -Infinity, max: 6 },
]
export const cgpaBand = (cgpa) => (typeof cgpa === 'number' ? CGPA_BANDS.find((b) => cgpa >= b.min && cgpa < b.max)?.label : null)
