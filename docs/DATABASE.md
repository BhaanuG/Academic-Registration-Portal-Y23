# Database

[← README](../README.md) · See also: [API](API.md) · [Deployment](DEPLOYMENT.md) · [Security](SECURITY.md)

MongoDB Atlas, database `academic_registration` by default (`MONGODB_DB` changes it). Collections are created when first used. When the server first connects (`src/lib/db.js`) it creates four indexes: `rate_limits.expiresAt` (removes old counters), and `student_assigned_buckets.student_id`, `clusters.id` and `faculty.id`, which make one student's page a single trip to the database.

Documents are built and checked in `src/lib/records.js`. Nothing outside the fields below can be written through the API. Stored students keep the snake_case column names of the original tables; the admin screens use camelCase names.

`passwordHash` and `passwordCipher` are never sent to a browser.

## Collections at a glance

| Collection | One document per | Written by the portal |
| --- | --- | --- |
| `students` | Student (`_id` = 10-digit ID) | Yes |
| `admins` | Administrator (`_id` = 10-digit ID) | Yes |
| `faculty` | Lecturer (`_id` = employee ID) | Yes |
| `buckets` | Course bucket (`_id` = bucket code, e.g. `C0`) | Yes |
| `courses` | Course (`code` = course code; `_id` assigned by MongoDB) | Yes |
| `faculty_allocations` | Lecturer, course, section and component | Yes |
| `registrations` | Student's choices (`_id` = 10-digit ID) | Yes |
| `exam_results` | Student's exam results and CGPA (`_id` = 10-digit ID) | Yes, by the exam results import |
| `sections` | Section (`id` = `S-1`) | **No**: read only |
| `clusters` | Cluster (`id` = `Cluster-1` or `Cluster-2`) | **No**: read only |
| `student_assigned_buckets` | Student, bucket and course assignment | **No**: read only |
| `imports`, `password_views`, `rate_limits` | Record of an event, or a counter | Yes |

The portal cannot create `sections`, `clusters` or `student_assigned_buckets`. See [Deployment](DEPLOYMENT.md#reference-data).

## `students`: `_id` is the 10-digit ID

| Field | Type | Notes |
| --- | --- | --- |
| `student_id` | text | The same 10 digits as `_id` |
| `name`, `gender`, `specialization`, `residency_status` | text | |
| `program`, `student_type`, `placement_status`, `addon_status` | text | `student_type` such as *CRT* or *NonCRT*; a new student is given defaults for these |
| `date_of_birth` | text | `YYYY-MM-DD` |
| `university_email` | text | Always `<ID>@kluniversity.in` |
| `personal_email`, `mobile_number`, `parent_name`, `parent_phone_number` | text | |
| `aadhaar_number`, `apaar_number` | text | Stored in full. Responses show only `XXXX XXXX 1234`. |
| `counselor_name`, `counselor_id`, `counselor_mobile`, `counselor_email` | text | |
| `cluster_id` | text | `Cluster-1`, `Cluster-2`, or `UNVERIFIED` (shown as *Pending institutional verification*) |
| `passwordHash` | text | `salt:hash` (scrypt). Used to sign in. |
| `passwordCipher` | text or `null` | Encrypted copy of a password the student chose, for administrators. `null` on a first password. |
| `created_at`, `updated_at` | text | |

A new student also gets fixed defaults (`newStudentDefaults` in `records.js`): for example `program` is `CSE`, `residency_status` is `Hosteler`, `student_type` is `CRT`, `placement_status` is `YTB Placed`, and `specialization` is blank until set.

## `admins`: `_id` is the 10-digit admin ID

`name`, `email`, `passwordHash`, `passwordCipher` (always `null`), `lastActiveAt` (updated each time the admin pages are open), `updatedAt`. There is no readable copy of an admin's password.

## `faculty`: `_id` is the employee ID

| Field | Type | Notes |
| --- | --- | --- |
| `id`, `name` | text | `name` is the lecturer's name |
| `designation`, `department` | text | A new lecturer starts as *Assistant Professor*, *Computer Science & Engineering* |
| `email`, `phone` | text or `null` | Not set by the portal |
| `is_active` | number | `1` to be listed for students, `0` to hide |
| `created_at` | text | |

## `faculty_allocations`: one row per lecturer, course, section and component

| Field | Type | Notes |
| --- | --- | --- |
| `_id`, `id` | text | `alloc-<course>-<section>-<component>-<lecturer>` |
| `faculty_id` | text | Employee ID |
| `course_code`, `section_id` | text | `section_id` such as `S-7` |
| `component` | text | `L`, `T`, `P` or `S` |
| `sub_section` | text or `null` | Always `null` in this version |
| `term_id` | text | `2026-27-EVEN` |
| `created_at`, `updated_at` | text | |

The application refuses a second row with the same course, section, component and lecturer (`409`).

## `courses`: `code` is the course code

| Field | Type | Notes |
| --- | --- | --- |
| `code`, `name` | text | |
| `bucket_id` | text | A bucket's `_id` |
| `category_code` | text | `OE1`, `OE2` or `CORE` (a new course defaults to `OE1` in `C1`, `OE2` in `C2`, otherwise `CORE`) |
| `credits` | number | |
| `lecture_hours`, `tutorial_hours`, `practical_hours`, `skill_hours` | number | |
| `components` | text | A JSON list such as `["L","T"]` |
| `description`, `prerequisite` | text or `null` | |
| `is_active` | number | `1` to be offered, `0` to hide |
| `is_crt` | number | Always `0` when written by the portal |
| `created_at` | text | |

Courses are looked up by `code`, not by `_id`.

## `buckets`: `_id` is the bucket code

| Field | Type | Notes |
| --- | --- | --- |
| `id`, `short_code`, `title` | text | For example `PCC-1` |
| `sort_order` | number | Display order |
| `min_credits`, `max_credits` | number | `0` for buckets made in the portal |
| `is_active` | number | `1` to be offered to students |
| `category_code` | text or `null` | |
| `created_at` | text | |

## `registrations`: `_id` is the student's ID

| Field | Notes |
| --- | --- |
| `selections` | Bucket code → course code or `NONE` |
| `preferences` | Lecturers and sub-preferences ([format](LOGIC.md#5-faculty-preferences)) |
| `finalization` | `{ status: 'EDITABLE' or 'FINALIZED', finalized_at, reopened_at }` |
| `lastRoute` | The last page the student was on |
| `writer`, `seq` | Version of the choices ([how](ARCHITECTURE.md#saving-choices)) |
| `updatedAt` | |

Deleted together with the student.

## `exam_results`: `_id` is the student's ID

Filled by **Bulk Data → Import Exam Results** from the university's merged results workbook (sheets *Merged Results* and *Summary*). The browser reads the workbook and the server checks every document again with `cleanExamResult` (`src/lib/exam-results.js`) before saving. The file itself is not stored.

| Field | Notes |
| --- | --- |
| `student_id`, `cgpa` | CGPA from the Summary sheet (or the results sheet) |
| `courses` | One entry per course and term: `year`, `semester`, `code`, `name`, `grade`, `cgpaGrade`, `semGrade`, `discrepancy`, `gradePoint`, `credits`, `promotion`, `status`, `source`, `valueAdded`. Sorted by year, then Odd, Even, Summer. |
| `courseCount`, `passedCount`, `notPassedCount`, `creditsEarned` | Worked out from `courses` on save, value-added (`xxCC…`) courses left out. "Not passed" is any status other than PASSED, for example FAILED/DT or PENDING. |
| `discrepancyCount`, `valueAddedCount`, `valueAddedPassed`, `termCount` | Also worked out on save |
| `sheetCounts` | The Summary sheet's own course counts, kept to compare with `courses` |
| `sourceFile`, `updated_at`, `updated_by` | File name, time and administrator of the import |

Imports are recorded in `imports` with `resource: 'exam-results'`. A student without a document shows "Results not loaded yet". Students are not deleted with their results, and the results of a deleted student are only removed by a *Replace* import.

## `sections`, `clusters`, `student_assigned_buckets`: read only

These are read by the eligibility engine, and nothing in the repository writes them.

| Collection | Fields the engine reads |
| --- | --- |
| `sections` | `id` (`S-7`), `section_number`, `cluster_id` |
| `clusters` | `id`, `name`, `section_range` (shown on the Cluster Selection page) |
| `student_assigned_buckets` | `student_id`, `bucket_id`, `default_course_code`, `default_course_desc`, `is_mandatory`, `lec_section`, `prac_section`, `skill_section` |

`student_assigned_buckets` is indexed on `student_id` by the server (see above) and by `scripts/fold-registrations.mjs`. `faculty_allocations` is indexed on `course_code` by the same script.

## Records of what happened

| Collection | One document per | Fields |
| --- | --- | --- |
| `imports` | Bulk import (one import ID is updated as its parts are saved) | `adminId`, `adminName`, `resource`, `file`, `total`, `rows`, `created`, `updated`, `unchanged`, `removed`, `at` |
| `password_views` | Administrator looking up a student's password | `studentId`, `adminId`, `adminName`, `at` |
| `rate_limits` | Counter | `count`, `expiresAt`. Removed automatically by an index on `expiresAt`. |

`password_views` has no page in the portal. Look in Atlas: **Browse Collections → password_views**. Reveals of Aadhaar, APAAR and contact numbers are not recorded there.

## Backups

Export from the Dashboard before every large change. For a complete copy:

```bash
mongodump --uri "$MONGODB_URI" --db academic_registration --out backup
```

A backup holds personal data. Keep it off shared drives and out of this repository.
