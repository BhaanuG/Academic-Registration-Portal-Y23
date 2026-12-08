// The eligibility engine and the catalogue the student pages read. Pure functions over the
// reference tables (`loadTables`, read once per request) and one student's assigned buckets
// (`loadStudent`): no database access happens after those two calls.
import optionSheetRules from './optionSheetRules.json' with { type: 'json' }
import { CGPA_BANDS, cgpaBand } from './exam-results.js'

export const componentNames = { L: 'Lecture', T: 'Tutorial', P: 'Practical', S: 'Skill' }

const strip = ({ _id, ...doc }) => doc
// A large batch brings a whole table in one trip; by default the driver stops after 101 documents.
export const ONE_TRIP = { batchSize: 100000 }
const all = async (db, name) => (await db.collection(name).find({}, ONE_TRIP).toArray()).map(strip)

/** The reference tables, with the lookups the engine needs. */
export async function loadTables(db) {
  const [courses, buckets, sections, faculty, allocations, clusters] = await Promise.all(
    ['courses', 'buckets', 'sections', 'faculty', 'faculty_allocations', 'clusters'].map((name) => all(db, name)),
  )
  const byCode = new Map()
  for (const c of courses) if (!byCode.has(c.code)) byCode.set(c.code, c)
  const bucketById = new Map(buckets.map((b) => [b.id, b]))
  const facultyById = new Map(faculty.map((f) => [f.id, f]))
  const sectionById = new Map(sections.map((s) => [s.id, s]))
  // Allocations joined to their lecturer and section (rows with either missing do not exist for the engine).
  const allocs = []
  for (const fa of allocations) {
    const f = facultyById.get(fa.faculty_id)
    const s = sectionById.get(fa.section_id)
    if (!f || !s) continue
    allocs.push({
      allocation_id: fa.id,
      course_code: fa.course_code,
      section_id: fa.section_id,
      sub_section: fa.sub_section,
      component: fa.component,
      faculty_id: f.id,
      faculty_name: f.name,
      designation: f.designation,
      department: f.department,
      section_number: s.section_number,
      cluster_id: s.cluster_id,
    })
  }
  // The order the unique index (course, section, component, sub-section, lecturer) gives ties.
  const key = (a) => [a.course_code, a.section_id, a.component, a.sub_section ?? '', a.faculty_id]
  allocs.sort((a, b) => {
    const [x, y] = [key(a), key(b)]
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1
    return 0
  })
  const allocsByCourse = new Map()
  for (const a of allocs) {
    if (!allocsByCourse.has(a.course_code)) allocsByCourse.set(a.course_code, [])
    allocsByCourse.get(a.course_code).push(a)
  }
  return { courses, buckets, sections, faculty, allocations, clusters, byCode, bucketById, facultyById, allocs, allocsByCourse }
}

/** A student with the assigned-bucket rows, or null. Never includes password fields. */
export async function loadStudent(db, studentId) {
  // One trip to the database: the student, their cluster, their counselor and their assigned buckets.
  const [doc] = await db
    .collection('students')
    .aggregate([
      { $match: { _id: String(studentId) } },
      { $lookup: { from: 'clusters', localField: 'cluster_id', foreignField: 'id', as: '_cluster' } },
      { $lookup: { from: 'faculty', localField: 'counselor_id', foreignField: 'id', as: '_counselor' } },
      { $lookup: { from: 'student_assigned_buckets', localField: '_id', foreignField: 'student_id', as: '_rows' } },
      { $project: { passwordHash: 0, passwordCipher: 0 } },
    ])
    .toArray()
  if (!doc) return null
  const { _id, _cluster, _counselor, _rows, ...student } = doc
  const cluster = _cluster[0]
  const counselor = student.counselor_id ? _counselor[0] : null
  student.cluster_name = cluster?.name ?? null
  student.cluster_range = cluster?.section_range ?? null
  // The counselor's designation and department come from the faculty list when the student row has none.
  student.counselor_designation = student.counselor_designation || counselor?.designation || null
  student.counselor_dept = counselor?.department ?? null
  return { student, rows: _rows.map(strip) }
}

const ltpsOf = (c) =>
  c.lecture_hours !== null && c.lecture_hours !== undefined
    ? [c.lecture_hours, c.tutorial_hours ?? 0, c.practical_hours ?? 0, c.skill_hours ?? 0]
    : [3, 0, 0, 0]

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

/** Every bucket the student has assigned, with the course choices counted. */
export function getApplicableBuckets(t, { rows }) {
  const seen = new Set()
  const assigned = []
  for (const r of rows) {
    const b = t.bucketById.get(r.bucket_id)
    if (!b) continue
    const row = {
      id: r.bucket_id,
      short_code: b.short_code,
      title: b.title,
      sort_order: b.sort_order,
      min_credits: b.min_credits,
      max_credits: b.max_credits,
      is_mandatory: r.is_mandatory,
    }
    const key = JSON.stringify(row)
    if (seen.has(key)) continue
    seen.add(key)
    assigned.push(row)
  }
  assigned.sort((a, b) => a.sort_order - b.sort_order)

  if (assigned.length) {
    return assigned.map((b) => {
      const choices = rows
        .filter((r) => r.bucket_id === b.id)
        .map((r) => ({ ...r, course_name: t.byCode.get(r.default_course_code)?.name ?? null }))
      return {
        ...b,
        default_course_code: choices.length === 1 ? choices[0].default_course_code : null,
        default_course_name: choices.length === 1 ? choices[0].course_name || choices[0].default_course_desc : `${choices.length} Options Available`,
        assignedChoicesCount: choices.length,
        lec_section: choices[0]?.lec_section || 'NA',
        prac_section: choices[0]?.prac_section || 'NA',
        skill_section: choices[0]?.skill_section || 'NA',
      }
    })
  }

  return t.buckets
    .filter((b) => b.is_active === 1)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((b) => ({ id: b.id, short_code: b.short_code, title: b.title, sort_order: b.sort_order, min_credits: b.min_credits, max_credits: b.max_credits, is_mandatory: 1 }))
}

const OE_FIELDS = ['code', 'name', 'bucket_id', 'category_code', 'credits', 'lecture_hours', 'tutorial_hours', 'practical_hours', 'skill_hours', 'components', 'description', 'prerequisite', 'is_crt']

/** The courses this student may pick in one bucket. */
export function getEligibleCourses(t, { student, rows }, bucketId) {
  const bucketRows = rows.filter((r) => r.bucket_id === bucketId)
  const assignedRow = bucketRows[0]

  // Open electives: any approved one outside the student's own department.
  if (bucketId === 'C1' || bucketId === 'C2') {
    const category = bucketId === 'C1' ? 'OE1' : 'OE2'
    const isCSE = student.program?.toUpperCase().includes('CSE') || !student.program
    return t.courses
      .filter((c) => c.bucket_id === bucketId && c.category_code === category && c.is_active === 1)
      .sort((a, b) => byText(a.code, b.code))
      .filter((c) => !(isCSE && (c.name?.includes('(Not For CSE)') || c.description?.includes('(Not For CSE)'))))
      .map((c) => {
        const slim = Object.fromEntries(OE_FIELDS.map((k) => [k, c[k]]))
        return {
          ...slim,
          components: JSON.parse(c.components || '["L"]'),
          ltps: ltpsOf(c),
          isPrescribed: false,
          assignedSections: {
            lec: assignedRow?.lec_section || 'S1-S35',
            prac: assignedRow?.prac_section || 'NA',
            skill: assignedRow?.skill_section || 'NA',
          },
        }
      })
  }

  const courses = []
  for (const row of bucketRows) {
    const code = row.default_course_code
    const c = code && code !== 'OE1' && code !== 'OE2' ? t.byCode.get(code) : null
    if (!c) continue
    courses.push({
      ...c,
      components: JSON.parse(c.components || '["L"]'),
      ltps: ltpsOf(c),
      isPrescribed: bucketRows.length === 1,
      assignedSections: { lec: row.lec_section || 'NA', prac: row.prac_section || 'NA', skill: row.skill_section || 'NA' },
    })
  }
  if (courses.length) return courses

  return t.courses
    .filter((c) => c.bucket_id === bucketId && c.is_active === 1)
    .map((c) => ({
      ...c,
      components: JSON.parse(c.components || '["L"]'),
      ltps: ltpsOf(c),
      isPrescribed: false,
      assignedSections: { lec: assignedRow?.lec_section || 'NA', prac: assignedRow?.prac_section || 'NA', skill: assignedRow?.skill_section || 'NA' },
    }))
}

/** Faculty allocations for a course, optionally narrowed to a section or cluster and a component. */
export function getFacultyAllocations(t, courseCode, sectionOrCluster, component) {
  let list = t.allocsByCourse.get(courseCode) || []
  if (sectionOrCluster && sectionOrCluster !== 'NA') {
    if (sectionOrCluster.startsWith('S-') || /^\d+$/.test(sectionOrCluster)) {
      const id = sectionOrCluster.startsWith('S-') ? sectionOrCluster : `S-${sectionOrCluster}`
      list = list.filter((a) => a.section_id === id)
    } else if (sectionOrCluster.startsWith('Cluster-')) {
      list = list.filter((a) => a.cluster_id === sectionOrCluster || a.cluster_id === 'NA')
    }
  }
  if (component) list = list.filter((a) => a.component === component)
  const sub = (a) => a.sub_section ?? ''
  return [...list].sort((a, b) => a.section_number - b.section_number || byText(sub(a), sub(b)))
}

/** "S-10", "S1-S5", "S31-S34", "10" -> list of section numbers. */
export function parseSectionRange(str) {
  if (!str || str === 'NA') return []
  const clean = str.replace(/S-?/g, '').trim()
  if (clean.includes('-')) {
    const parts = clean.split('-').map((p) => parseInt(p.trim(), 10))
    if (!isNaN(parts[0]) && !isNaN(parts[1])) {
      const nums = []
      for (let i = parts[0]; i <= parts[1]; i++) nums.push(i)
      return nums
    }
  }
  const num = parseInt(clean, 10)
  return !isNaN(num) ? [num] : []
}

/** The section range the official option sheet prescribes for this specialization and course. */
export function getOptionSheetSectionRange(specialization, courseCode, studentType, placementStatus) {
  if (!specialization) return null
  const specUpper = String(specialization).toUpperCase().trim()
  const rule = optionSheetRules.find((r) => specUpper.includes(r.spec) || r.spec.includes(specUpper))
  if (!rule) return null

  const isCRT = studentType && String(studentType).toUpperCase().includes('CRT') && !String(studentType).toUpperCase().includes('NON')
  const isPlaced = placementStatus && String(placementStatus).toUpperCase() === 'PLACED'

  switch (courseCode) {
    case '23IE4053R': return rule.pri_23IE4053R
    case '23IE4053A': return rule.pri_23IE4053A
    case '23IE4055A': return rule.pri_23IE4055A
    case '23IE4057A': return rule.pri_23IE4057A
    case 'OE1': return rule.oe1
    case 'OE2': return rule.oe2
    case rule.pe4_code: return rule.pe4_sec
    case rule.pe5_code: return rule.pe5_sec
    case '23CY1001': return isCRT ? rule.cy1001_crt : rule.cy1001_ncrt
    case '22PH4101': return isCRT ? rule.ph4101_crt : rule.ph4101_ncrt
    case '22PH4102': return isCRT ? rule.ph4102_crt : rule.ph4102_ncrt
    case '23UC0008': return isPlaced ? rule.uc0008_placed || rule.uc0008_crt : isCRT ? rule.uc0008_crt : rule.uc0008_ncrt
    case '23UC0009': return isCRT ? rule.uc0009_crt : rule.uc0009_ncrt
    case '23UC0026': return rule.uc0026
    default: return null
  }
}

const isRange = (s) => s && s !== 'NA' && s.replace(/S-?/g, '').includes('-')
const isSpecific = (s) => s && s !== 'NA' && !s.replace(/S-?/g, '').includes('-')

/** Confirmed faculty of one component in the sections a student is placed in. */
function confirmedFaculty(t, list, courseCode, sections, component) {
  for (const sNum of parseSectionRange(sections)) {
    for (const a of getFacultyAllocations(t, courseCode, `S-${sNum}`, component)) {
      if (!list.some((f) => f.faculty_id === a.faculty_id && f.component === component)) {
        list.push({
          faculty_id: a.faculty_id,
          faculty_name: a.faculty_name,
          component,
          section_id: a.section_id,
          designation: a.designation,
          allocation_type: 'CONFIRMED_ASSIGNMENT',
        })
      }
    }
  }
}

/** Every subject the student was assigned, with sections and faculty mappings. */
export function getStudentAcademicSubjects(t, ctx) {
  const { student, rows } = ctx
  const result = []

  for (const b of getApplicableBuckets(t, ctx)) {
    const assignedRows = rows.filter((r) => r.bucket_id === b.id)
    const isMultiChoice = assignedRows.length > 1 || assignedRows.some((r) => r.default_course_code === 'OE1' || r.default_course_code === 'OE2')
    const eligibleCourses = getEligibleCourses(t, ctx, b.id)

    for (const row of assignedRows) {
      const courseCode = row.default_course_code
      let courseName = row.default_course_desc
      let credits = 3
      let category = 'CORE'
      let components = ['L']
      let lecture_hours = null
      let tutorial_hours = null
      let practical_hours = null
      let skill_hours = null

      const c = courseCode && courseCode !== 'OE1' && courseCode !== 'OE2' ? t.byCode.get(courseCode) : null
      if (c) {
        courseName = c.name
        credits = c.credits
        category = c.category_code
        components = JSON.parse(c.components || '["L"]')
        lecture_hours = c.lecture_hours
        tutorial_hours = c.tutorial_hours
        practical_hours = c.practical_hours
        skill_hours = c.skill_hours
      }

      // The option sheet overrides the sections stored for the student.
      const prescribedRange = getOptionSheetSectionRange(student.specialization, courseCode, student.student_type, student.placement_status)
      const secMapping = {
        lecSection: row.lec_section || 'NA',
        pracSection: row.prac_section || 'NA',
        skillSection: row.skill_section || 'NA',
      }
      if (prescribedRange) {
        if (courseCode === '23IE4053A') secMapping.pracSection = prescribedRange
        else if (components.includes('L')) secMapping.lecSection = prescribedRange
      }

      const hasSpecificLec = isSpecific(secMapping.lecSection)
      const hasSpecificPrac = isSpecific(secMapping.pracSection)
      const hasSpecificSkill = isSpecific(secMapping.skillSection)
      const hasAnySpecific = hasSpecificLec || hasSpecificPrac || hasSpecificSkill
      const hasAnyRange = isRange(secMapping.lecSection) || isRange(secMapping.pracSection) || isRange(secMapping.skillSection)

      const facultyList = []
      if (hasSpecificLec) confirmedFaculty(t, facultyList, courseCode, secMapping.lecSection, 'L')
      if (hasSpecificPrac) confirmedFaculty(t, facultyList, courseCode, secMapping.pracSection, 'P')
      if (hasSpecificSkill) confirmedFaculty(t, facultyList, courseCode, secMapping.skillSection, 'S')

      // When the source is a range, every faculty of those sections is an alternative.
      const facultyOptionsList = []
      if (hasAnyRange) {
        const rangeStr = secMapping.lecSection !== 'NA' ? secMapping.lecSection : secMapping.pracSection !== 'NA' ? secMapping.pracSection : secMapping.skillSection
        for (const sNum of parseSectionRange(rangeStr)) {
          for (const a of getFacultyAllocations(t, courseCode, `S-${sNum}`)) {
            if (!facultyOptionsList.some((fo) => fo.faculty_id === a.faculty_id && fo.section_id === a.section_id && fo.component === a.component)) {
              facultyOptionsList.push({
                faculty_id: a.faculty_id,
                faculty_name: a.faculty_name,
                component: a.component,
                section_id: a.section_id,
                designation: a.designation,
                allocation_type: 'ELIGIBLE_SECTION_FACULTY_OPTION',
              })
            }
          }
        }
      }

      let mappingStatus
      let statusBadge
      if (student.cluster_id === 'UNVERIFIED') {
        mappingStatus = statusBadge = 'PENDING_INSTITUTIONAL_CONFIRMATION'
      } else if (hasAnySpecific && facultyList.length > 0) {
        mappingStatus = statusBadge = 'STUDENT_FACULTY_MAPPING_VERIFIED'
      } else if (hasAnySpecific) {
        mappingStatus = statusBadge = 'STUDENT_SECTION_ASSIGNED'
      } else if (hasAnyRange) {
        mappingStatus = 'SECTION_OPTIONS_AVAILABLE'
        statusBadge = isMultiChoice ? 'ELIGIBLE_TO_SELECT' : 'SECTION_OPTIONS_AVAILABLE'
      } else {
        mappingStatus = statusBadge = 'PENDING_INSTITUTIONAL_CONFIRMATION'
      }

      result.push({
        bucket_id: b.id,
        bucket_name: b.title,
        course_code: courseCode,
        course_name: courseName,
        credits,
        category,
        components,
        lecture_hours,
        tutorial_hours,
        practical_hours,
        skill_hours,
        ltps: lecture_hours !== null && lecture_hours !== undefined ? [lecture_hours, tutorial_hours ?? 0, practical_hours ?? 0, skill_hours ?? 0] : null,
        is_prescribed: !isMultiChoice,
        is_elective: isMultiChoice,
        available_options_count: isMultiChoice ? eligibleCourses.length : 1,
        eligible_courses: isMultiChoice ? eligibleCourses : [],
        sections: secMapping,
        optionSheetRange: prescribedRange || null,
        section_format: hasAnySpecific ? 'SPECIFIC' : hasAnyRange ? 'RANGE' : 'NA',
        faculty: facultyList.length > 0 ? facultyList : null,
        faculty_options: facultyOptionsList.length > 0 ? facultyOptionsList : null,
        faculty_display:
          facultyList.length > 0
            ? facultyList.map((f) => `${f.faculty_name} (${f.component} - ${f.section_id})`).join(', ')
            : hasAnySpecific
              ? 'Faculty allocation pending verification'
              : hasAnyRange
                ? 'Parallel section options available (Select preferred faculty)'
                : 'Section and faculty pending institutional confirmation',
        mapping_status: mappingStatus,
        status: statusBadge,
        provenance: 'Data One.xlsx',
      })
    }
  }
  return result
}

/** Faculty rows for the student's directory, ordered by bucket, section, component and name. */
export function getStudentFacultyDirectory(t, { student, rows: assigned }) {
  const subjects = [...assigned].sort((a, b) => byText(a.bucket_id, b.bucket_id))
  const out = []
  const seen = new Set()

  // Allocations joined to their course as well.
  const withCourse = (list) =>
    list.filter((a) => t.byCode.has(a.course_code)).map((a) => ({ ...a, course_name: t.byCode.get(a.course_code).name }))
  const add = (bucketId, a, courseName) => {
    const key = `${bucketId}-${a.course_code}-${a.section_number}-${a.component}-${a.faculty_id}`
    if (seen.has(key)) return
    seen.add(key)
    out.push({
      bucketNo: bucketId,
      courseCode: a.course_code,
      courseName,
      sectionNumber: a.section_number,
      section: a.section_id,
      component: a.component,
      empId: a.faculty_id,
      facultyName: a.faculty_name,
    })
  }

  for (const s of subjects) {
    const code = s.default_course_code
    if (code === 'OE1' || code === 'OE2') {
      for (const a of withCourse(t.allocs)) {
        if (t.byCode.get(a.course_code).bucket_id === s.bucket_id && (a.cluster_id === student.cluster_id || a.cluster_id === 'NA')) {
          add(s.bucket_id, a, a.course_name)
        }
      }
      continue
    }

    const rangeStr = getOptionSheetSectionRange(student.specialization, code, student.student_type, student.placement_status)
    const secIds = parseSectionRange(rangeStr).map((n) => `S-${n}`)
    const forCourse = withCourse(t.allocsByCourse.get(code) || [])
    const inCluster = () => forCourse.filter((a) => a.cluster_id === student.cluster_id || a.cluster_id === 'NA')

    let allocs
    if (secIds.length > 0) {
      const inSections = forCourse.filter((a) => secIds.includes(a.section_id))
      allocs = inSections.length > 0 ? inSections : student.cluster_id ? inCluster() : forCourse
    } else {
      allocs = student.cluster_id ? inCluster() : forCourse
    }
    if (allocs.length === 0) allocs = forCourse // nothing for this cluster or section: show them all
    const courseName = t.byCode.get(code)?.name ?? null
    for (const a of allocs) add(s.bucket_id, a, a.course_name || courseName || s.default_course_desc)
  }

  return out.sort(
    (a, b) =>
      a.bucketNo.localeCompare(b.bucketNo, undefined, { numeric: true }) ||
      a.sectionNumber - b.sectionNumber ||
      a.component.localeCompare(b.component) ||
      a.facultyName.localeCompare(b.facultyName),
  )
}

/** What the student pages read for every account: all buckets and courses, every lecturer and allocation. */
export function getCatalogue(t) {
  const buckets = t.buckets
    .filter((b) => b.is_active === 1)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((b) => ({
      id: b.id,
      short: b.short_code,
      title: b.title,
      subjects: t.courses
        .filter((c) => c.bucket_id === b.id && c.is_active === 1)
        .sort((x, y) => byText(x.code, y.code))
        .map((c) => ({
          code: c.code,
          name: c.name,
          credits: c.credits,
          ltps: [c.lecture_hours ?? 0, c.tutorial_hours ?? 0, c.practical_hours ?? 0, c.skill_hours ?? 0],
          components: JSON.parse(c.components || '["L"]'),
          category: c.category_code,
          description: c.description,
          prerequisite: c.prerequisite,
        })),
    }))

  const allocations = [...t.allocs]
    .sort((a, b) => byText(a.course_code, b.course_code) || a.section_number - b.section_number)
    .map(({ allocation_id, ...a }) => ({ id: allocation_id, ...a }))

  const taught = new Map()
  for (const a of allocations) {
    if (!taught.has(a.faculty_id)) taught.set(a.faculty_id, [])
    taught.get(a.faculty_id).push(a)
  }
  const faculty = t.faculty
    .filter((f) => f.is_active === 1)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((f) => {
      const list = taught.get(f.id) || []
      return {
        id: f.id,
        name: f.name,
        designation: f.designation,
        department: f.department,
        subjects: [...new Set(list.map((a) => a.course_code))],
        components: [...'LTPS'].filter((c) => list.some((a) => a.component === c)),
        allocation: [...new Set(list.map((a) => `${a.section_id} · ${componentNames[a.component] || a.component}`))].join(' / '),
      }
    })

  return { buckets, faculty, allocations }
}

/** Shape `cleanRegistration` checks a registration against: this student's choices and the lecturers that exist. */
export function getRegistrationCatalogue(t, ctx) {
  return {
    buckets: getApplicableBuckets(t, ctx).map((b) => {
      const bucketHidden = t.bucketById.get(b.id)?.is_active === 0
      const subjects = getEligibleCourses(t, ctx, b.id).map((c) => ({ code: c.code, components: c.components, hidden: c.is_active === 0 || bucketHidden }))
      // Open electives the admin switched off are not offered, but a choice already made stays until they are shown again.
      const category = b.id === 'C1' ? 'OE1' : b.id === 'C2' ? 'OE2' : null
      for (const c of category ? t.courses.filter((x) => x.bucket_id === b.id && x.category_code === category && x.is_active === 0) : []) {
        subjects.push({ code: c.code, components: JSON.parse(c.components || '["L"]'), hidden: true })
      }
      return { id: b.id, subjects }
    }),
    faculty: t.faculty
      .filter((f) => f.is_active === 1)
      .map((f) => ({ id: f.id, components: [...new Set(t.allocs.filter((a) => a.faculty_id === f.id).map((a) => a.component))] })),
  }
}

/** Counts and breakdowns for the admin dashboard. */
export async function getDashboardStats(db) {
  const count = (name, filter = {}) => db.collection(name).countDocuments(filter)
  const group = (field) => [{ $group: { _id: '$' + field, count: { $sum: 1 } } }]
  const rows = (field, list) => list.map(({ _id, count }) => ({ [field]: _id, count }))
  // Every student figure in one query and both registration figures in another: fewer connections, one trip.
  const [[s], faculty, allocations, courses, buckets, assignedBuckets, missingSections, [r], people] = await Promise.all([
    db
      .collection('students')
      .aggregate([
        {
          $facet: {
            total: [{ $count: 'n' }],
            unverified: [{ $match: { cluster_id: 'UNVERIFIED' } }, { $count: 'n' }],
            clusters: group('cluster_id'),
            types: group('student_type'),
            placement: group('placement_status'),
            addon: group('addon_status'),
          },
        },
      ])
      .toArray(),
    count('faculty'),
    count('faculty_allocations'),
    count('courses', { is_active: 1 }),
    count('buckets', { is_active: 1 }),
    count('student_assigned_buckets'),
    count('student_assigned_buckets', { $or: [{ lec_section: null }, { lec_section: 'NA' }, { lec_section: '' }] }),
    db
      .collection('registrations')
      .aggregate([{ $facet: { started: [{ $count: 'n' }], finalized: [{ $match: { 'finalization.status': 'FINALIZED' } }, { $count: 'n' }] } }])
      .toArray(),
    getDashboardPeople(db),
  ])
  const n = (list) => list[0]?.n ?? 0
  const students = n(s.total)
  const unverifiedClusters = n(s.unverified)
  const clusters = rows('cluster_id', s.clusters)
  const types = rows('student_type', s.types)
  const placement = rows('placement_status', s.placement)
  const addon = rows('addon_status', s.addon)
  const started = n(r.started)
  const finalized = n(r.finalized)
  const crt = {}
  for (const { student_type, count } of types) {
    const category = crtCategory(student_type)
    crt[category] = (crt[category] || 0) + count
  }
  const byCount = (a, b) => b.count - a.count
  return {
    students,
    faculty,
    allocations,
    courses,
    buckets,
    assignedBuckets,
    clusterDist: clusters.sort((a, b) => byText(String(a.cluster_id), String(b.cluster_id))),
    crtDist: Object.entries(crt).map(([category, count]) => ({ category, count })),
    placementDist: placement.sort(byCount),
    addonDist: addon.sort(byCount),
    discrepancies: { unverifiedClusters, missingSections },
    registrations: { started, finalized },
    examResults: examResultStats(people),
    people,
  }
}

const IS_MISSING_SECTION = { $or: [{ lec_section: null }, { lec_section: 'NA' }, { lec_section: '' }] }

/**
 * One short row per student with everything the dashboard counts them by, so that a tap on any figure can
 * list exactly the students behind it: the same fields the counts above are made from.
 */
export async function getDashboardPeople(db) {
  const [students, registrations, missing, results] = await Promise.all([
    db
      .collection('students')
      .find({}, { projection: { name: 1, cluster_id: 1, specialization: 1, student_type: 1, placement_status: 1, addon_status: 1 }, sort: { _id: 1 }, ...ONE_TRIP })
      .toArray(),
    db.collection('registrations').find({}, { projection: { 'finalization.status': 1 }, ...ONE_TRIP }).toArray(),
    db.collection('student_assigned_buckets').aggregate([{ $match: IS_MISSING_SECTION }, { $group: { _id: '$student_id', count: { $sum: 1 } } }]).toArray(),
    db.collection('exam_results').find({}, { projection: { cgpa: 1, notPassedCount: 1, creditsEarned: 1 }, ...ONE_TRIP }).toArray(),
  ])
  const registration = new Map(registrations.map((d) => [d._id, d.finalization?.status === 'FINALIZED' ? 'FINALIZED' : 'STARTED']))
  const missingById = new Map(missing.map((d) => [d._id, d.count]))
  const resultById = new Map(results.map((d) => [d._id, d]))
  return students.map((d) => {
    const result = resultById.get(d._id)
    return {
      id: d._id,
      name: d.name || '',
      cluster_id: d.cluster_id ?? null,
      specialization: d.specialization || '',
      student_type: d.student_type ?? null,
      placement_status: d.placement_status ?? null,
      addon_status: d.addon_status ?? null,
      registration: registration.get(d._id) || null,
      missingSections: missingById.get(d._id) || 0,
      results: Boolean(result),
      cgpa: typeof result?.cgpa === 'number' ? result.cgpa : null,
      notPassed: result?.notPassedCount || 0,
      credits: result?.creditsEarned ?? null,
    }
  })
}

/** CRT, NonCRT or Other, from the student type: the same rule for the counts and for the lists behind them. */
export const crtCategory = (studentType) => (/^crt/i.test(studentType || '') ? 'CRT' : /^noncrt/i.test(studentType || '') ? 'NonCRT' : 'Other')

function examResultStats(people) {
  const withResults = people.filter((p) => p.results)
  const graded = withResults.filter((p) => p.cgpa !== null)
  const bands = CGPA_BANDS.map(({ label }) => ({ label, count: graded.filter((p) => cgpaBand(p.cgpa) === label).length }))
  return {
    students: withResults.length,
    missing: people.length - withResults.length,
    averageCgpa: graded.length ? Math.round((graded.reduce((sum, p) => sum + p.cgpa, 0) / graded.length) * 100) / 100 : null,
    bands,
    notCleared: withResults.filter((p) => p.notPassed > 0).length,
  }
}
