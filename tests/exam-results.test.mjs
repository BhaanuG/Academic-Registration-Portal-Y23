// The exam results reader (src/lib/exam-results.js) on a small made-up workbook shaped like the
// university's merged results file. No database is needed.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cgpaBand, cleanExamResult, InvalidResult, readExamWorkbook } from '../src/lib/exam-results.js'

const header = ['S.No', 'University ID', 'Academic Year', 'Semester', 'Course Code', 'Course Name', 'CGPA Grade', 'Sem Grade', 'Main Grade', 'Grade Discrepancy', 'Grade Point', 'Credits', 'Promotion', 'Status', 'Source', 'Remarks']
const row = (n, id, year, sem, code, name, grade, gp, credits, status, discrepancy = 'No') => [n, id, year, sem, code, name, grade, grade, grade, discrepancy, gp, credits, 'P', status, 'CGPA', '']

const workbook = () => [
  {
    name: 'Merged Results',
    rows: [
      ['Y23 merged exam results'],
      header,
      row(1, 2300030001, '2023-2024', 'Odd', '23MT1001', 'Calculus', 'A', 9, 4, 'PASSED'),
      row(2, 2300030001, '2023-2024', 'Even', '23CS1002', 'Data Structures', 'F', 0, 3, 'FAILED/DT', 'Yes'),
      row(3, 2300030001, '2023-2024', 'Odd', '23CC1101', 'Soft Skills', 'P', 0, 0, 'PASSED'),
      row(4, '2300030002', '2023-2024', 'Odd', '23MT1001', 'Calculus', 'O', 10, 4, 'PASSED'),
      row(4, '2300030002', '2023-2024', 'Odd', '23MT1001', 'Calculus', 'O', 10, 4, 'PASSED'), // exact copy: ignored
      [],
      ['', '', 'Total rows: 5'],
    ],
  },
  {
    name: 'Summary',
    rows: [
      ['University ID', 'CGPA', 'CGPA Courses Count', 'Sem Results Courses Count', 'Total Merged Unique Courses'],
      ['2300030001', 7.25, 3, 3, 3],
      ['2300030002', 9.5, 1, 1, 1],
    ],
  },
]

test('reads one document per student with totals worked out from the courses', () => {
  const out = readExamWorkbook(workbook(), { file: 'results.xlsx' })
  assert.deepEqual(out.problems, [])
  assert.equal(out.sheet, 'Merged Results')
  assert.equal(out.summarySheet, 'Summary')
  assert.deepEqual(out.ignoredColumns, ['S.No', 'Remarks'])
  assert.equal(out.results.length, 2)
  const [a, b] = out.results
  assert.equal(a._id, '2300030001')
  assert.equal(a.cgpa, 7.25)
  assert.equal(a.courseCount, 2)
  assert.equal(a.passedCount, 1)
  assert.equal(a.notPassedCount, 1)
  assert.equal(a.creditsEarned, 4)
  assert.equal(a.discrepancyCount, 1)
  assert.equal(a.valueAddedCount, 1)
  assert.deepEqual(a.sheetCounts, { cgpaCourses: 3, semCourses: 3, totalCourses: 3 })
  assert.deepEqual(a.courses.map((c) => c.code), ['23CC1101', '23MT1001', '23CS1002']) // Odd term first, then Even
  assert.equal(b.cgpa, 9.5)
  assert.equal(b.courseCount, 1)
})

test('flags two different results for the same course and term', () => {
  const book = workbook()
  book[0].rows[6] = row(5, '2300030002', '2023-2024', 'Odd', '23MT1001', 'Calculus', 'A', 9, 4, 'PASSED')
  const out = readExamWorkbook(book)
  assert.equal(out.problems.length, 1)
  assert.match(out.problems[0].message, /different result/)
})

test('refuses a workbook without the results columns', () => {
  assert.throws(() => readExamWorkbook([{ name: 'Sheet1', rows: [['Name', 'Phone'], ['A', '1']] }]), InvalidResult)
})

test('checks documents again on the server side', () => {
  assert.throws(() => cleanExamResult({ student_id: 'x', courses: [] }), InvalidResult)
  assert.throws(() => cleanExamResult({ student_id: '2300030001', cgpa: 12, courses: [] }), InvalidResult)
  const doc = cleanExamResult({ student_id: '2300030001', cgpa: '8.1', courses: [{ code: '23mt 1001', credits: '4', status: 'passed', gradePoint: 8 }], courseCount: 99 })
  assert.equal(doc.courseCount, 1) // sent totals are ignored
  assert.equal(doc.courses[0].code, '23MT1001')
  assert.equal(cgpaBand(doc.cgpa), '8 to 8.99')
})
