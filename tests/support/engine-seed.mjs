// The old SQLite data the engine snapshot was taken from no longer exists, so the reference
// tables are rebuilt from the snapshot itself: the smallest data that makes the engine
// produce the same output for the snapshot's students. Nothing here is a real student: names
// and numbers are invented.
const sectionCluster = (n) => (n <= 50 ? 'Cluster-1' : n <= 100 ? 'Cluster-2' : 'NA')

export function seedFromSnapshot(snapshot) {
  const clusters = new Map()
  const buckets = new Map()
  const courses = new Map()
  const students = []
  const assigned = []
  const lecturers = new Map()
  const sections = new Map()
  const allocations = new Map()
  const addSection = (id) => {
    const number = Number(id.replace(/\D/g, ''))
    if (!sections.has(id)) sections.set(id, { _id: id, id, section_number: number, cluster_id: sectionCluster(number) })
  }
  const addCourse = (code, fields) => {
    courses.set(code, { ...(courses.get(code) || { code, name: code, credits: 3, is_active: 1, is_crt: 0 }), ...fields })
  }
  const addLecturer = (id, name, extra = {}) => {
    lecturers.set(id, { ...(lecturers.get(id) || { _id: id, id, is_active: 1, designation: null, department: null }), name, ...extra })
  }
  const addAllocation = (course_code, section_id, component, faculty_id, sub_section = null) => {
    addSection(section_id)
    const id = `${course_code}|${section_id}|${component}|${sub_section ?? ''}|${faculty_id}`
    allocations.set(id, { _id: id, id, course_code, section_id, sub_section, component, faculty_id })
  }

  // A bucket nobody was given a course in lists every course of the bucket in stored order, so the
  // student with the longest lists goes first to put the courses in that order.
  const size = (snap) => Object.values(snap.eligibleCourses).reduce((n, list) => n + list.length, 0)
  for (const [studentId, snap] of Object.entries(snapshot).sort(([, a], [, b]) => size(b) - size(a))) {
    const { profile } = snap
    clusters.set(profile.cluster_id, { _id: profile.cluster_id, id: profile.cluster_id, name: profile.cluster_name, section_range: profile.cluster_range })
    students.push({
      _id: studentId,
      student_id: studentId,
      name: `Fixture Student ${studentId.slice(-4)}`,
      program: profile.program,
      specialization: profile.specialization,
      student_type: profile.student_type,
      placement_status: profile.placement_status,
      cluster_id: profile.cluster_id,
    })

    for (const b of snap.applicableBuckets) {
      buckets.set(b.id, { _id: b.id, id: b.id, short_code: b.short_code, title: b.title, sort_order: b.sort_order, min_credits: b.min_credits, max_credits: b.max_credits, is_active: 1 })
      const choices = snap.eligibleCourses[b.id] || []
      const oe = b.default_course_code === 'OE1' || b.default_course_code === 'OE2'
      const codes = b.assignedChoicesCount === 1 ? [b.default_course_code] : choices.map((c) => c.code)
      codes.forEach((code, i) => {
        const sections = b.assignedChoicesCount === 1 ? b : { lec_section: choices[i].assignedSections.lec, prac_section: choices[i].assignedSections.prac, skill_section: choices[i].assignedSections.skill }
        assigned.push({
          student_id: studentId,
          bucket_id: b.id,
          default_course_code: code,
          default_course_desc: oe || code === '' ? b.default_course_name : null,
          is_mandatory: b.is_mandatory,
          lec_section: sections.lec_section,
          prac_section: sections.prac_section,
          skill_section: sections.skill_section,
        })
      })
      for (const c of choices) {
        const { ltps, isPrescribed, assignedSections, components, ...stored } = c
        addCourse(c.code, { ...stored, components: JSON.stringify(components) })
      }
    }

    for (const s of snap.academicSubjects) {
      if (s.course_code && s.course_code !== 'OE1' && s.course_code !== 'OE2') {
        addCourse(s.course_code, { bucket_id: s.bucket_id, name: s.course_name, credits: s.credits, category_code: s.category, components: JSON.stringify(s.components), lecture_hours: s.lecture_hours, tutorial_hours: s.tutorial_hours, practical_hours: s.practical_hours, skill_hours: s.skill_hours })
      }
      for (const f of [...(s.faculty || []), ...(s.faculty_options || [])]) {
        addLecturer(f.faculty_id, f.faculty_name, { designation: f.designation })
        addAllocation(s.course_code, f.section_id, f.component, f.faculty_id)
      }
    }

    for (const row of snap.facultyDirectory) {
      const oeBucket = row.bucketNo === 'C1' || row.bucketNo === 'C2'
      if (!courses.has(row.courseCode)) {
        // Only its name and allocations matter here: a course outside an open elective bucket stays out of every bucket's list.
        addCourse(row.courseCode, oeBucket
          ? { bucket_id: row.bucketNo, name: row.courseName, category_code: `OE${row.bucketNo.slice(1)}`, components: '["L"]' }
          : { bucket_id: 'NONE', name: row.courseName, category_code: 'CORE', components: '["L"]', is_active: 0 })
      }
      addLecturer(row.empId, row.facultyName)
      addAllocation(row.courseCode, row.section, row.component, row.empId)
    }
  }
  return {
    clusters: [...clusters.values()],
    buckets: [...buckets.values()],
    courses: [...courses.values()],
    sections: [...sections.values()],
    faculty: [...lecturers.values()],
    faculty_allocations: [...allocations.values()],
    students,
    student_assigned_buckets: assigned,
  }
}
