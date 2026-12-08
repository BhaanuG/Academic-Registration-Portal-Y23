# API reference

[← README](../README.md) · See also: [Architecture](ARCHITECTURE.md) · [Database](DATABASE.md) · [Security](SECURITY.md) · [Logic](LOGIC.md)

The API serves the portal's own pages. It lives under `/portal-api`, takes and returns JSON, and identifies the user by the `klef_portal_session` cookie. Every answer is sent with `Cache-Control: no-store`.

Every answer has `ok`. A failed one has a `message` that can be shown to the user:

```json
{ "ok": false, "message": "The ID or password entered is incorrect." }
```

| Status | Meaning |
| --- | --- |
| `400` | The request is wrong; the message says how |
| `401` | Not signed in, or the session has ended |
| `403` | Signed in, but not allowed (another student's data, an unverified cluster, a cluster mismatch), or a change sent from another website |
| `404` | No such record or list |
| `409` | Already exists, changed by someone else meanwhile, or a finalized registration |
| `429` | Too many requests |
| `503` | The server or database has a problem (details are only in the server log) |

Students may only use their own ID. Administrators must name the student they mean (`?studentId=` or `?id=`). **Every endpoint needs a session**, apart from `GET /portal-api/auth` (which answers `{ user: null }`) and `POST /portal-api/auth`.

No response ever carries a password hash, an encrypted password, or a full Aadhaar or APAAR number.

## `/portal-api/auth`

| Method | Who | Body | Result |
| --- | --- | --- | --- |
| `GET` | Anyone | – | `{ user: null }`, or the same as signing in |
| `POST` | Anyone | `{ username, password }` | Signs in. Student: `user`, `student`, `buckets`, `faculty`, `allocations`, `registration`. Admin: `user` only. |
| `PUT` | Signed in | `{ currentPassword, newPassword }` | Changes your own password. Other sessions end. Returns `{}`. |
| `PATCH` | Admin | `{ studentId }` | Puts a student back on their first password (their mobile number): `{ doc, firstPassword }` |
| `PATCH` | Admin | `{ adminId }` | Gives another admin a new random password: `{ doc, firstPassword }` |
| `DELETE` | Anyone | – | Signs out |

`user` is `{ username, name, role }`, plus `email` for an administrator.

## Bootstrap

What a sign-in (or `GET /portal-api/auth` with a valid cookie) returns for a student:

| Field | Contents |
| --- | --- |
| `student` | The student's profile, as stored, with Aadhaar and APAAR masked |
| `buckets` | Every active bucket, with its active courses as `subjects` |
| `faculty` | Every active lecturer: `id`, `name`, `designation`, `department`, `subjects`, `components`, `allocation` |
| `allocations` | Every allocation: `course_code`, `section_id`, `section_number`, `component`, `faculty_id`, `faculty_name`, `cluster_id` |
| `registration` | The saved choices (see below) |

`GET /portal-api/catalogue` (any signed-in user) returns `{ buckets, faculty, allocations }` only.

## Registration

### `PUT /portal-api/registration` (students only)

```json
{
  "studentId": "2300000001",
  "writer": "random-name-of-this-page",
  "seq": 4,
  "base": { "writer": null, "seq": null },
  "selections": { "C1": "OE1CODE", "C2": "NONE" },
  "preferences": { "CODE-L": ["F1", "", "F3"], "CODE-T-L1-R1": "F4" },
  "lastRoute": "/4-2/2300000001/Name/Student/My-Preference.php",
  "clusterId": "Cluster-1"
}
```

- `selections`: bucket → course code or `NONE`. This is the **full** state, not a change.
- `preferences`: the full state. Keys are described in [Logic](LOGIC.md#5-faculty-preferences).
- `writer`, `seq` and `base` decide which version wins ([how](ARCHITECTURE.md#saving-choices)).
- `clusterId` is optional. If given and different from the student's cluster, the answer is `403`.
- `finalize: true` saves the choices and locks the registration. `reopen: true` unlocks it, and the choices in the body are ignored. Both together are `400`.

The answer is `{ registration }`:

```json
{
  "registration": {
    "selections": { "C1": "OE1CODE" },
    "preferences": { "CODE-L": ["F1", "", "F3"] },
    "finalization": { "status": "EDITABLE", "finalized_at": null, "reopened_at": null },
    "lastRoute": "/4-2/2300000001/Name/Student/My-Preference.php",
    "version": { "writer": "random-name-of-this-page", "seq": 4 }
  }
}
```

| Status | When |
| --- | --- |
| `400` | Missing or badly typed `writer`, `seq` or `base`; `finalize` and `reopen` together |
| `403` | Another student's ID; the cluster is `UNVERIFIED` (*Choices cannot be saved yet*); a `clusterId` that differs from the student's |
| `409` | `base` is not the stored version (another tab or device saved), or the registration is finalized and the choices differ |

A body that repeats the stored choices (for example, a page move) never creates a version and is allowed while finalized.

## Reveals

### `POST /portal-api/reveal-student-credential`

```json
{ "studentId": "2300000001", "field": "aadhaar" }
```

`field` is one of `aadhaar`, `apaar`, `parent_phone`, `counselor_mobile`, `mobile`. A student may reveal only their own (`403` otherwise); an administrator may reveal any student's.

```json
{ "field": "aadhaar", "value": "123412341234", "expiresInSeconds": 5 }
```

`value` is `—` when the field is empty. Reveals are not written to the password view log.

## Administrator lists

`<list>` is `students`, `faculty`, `buckets`, `courses` or `admins`. **Administrators only.**

| Method | Address | Result |
| --- | --- | --- |
| `GET` | `/<list>` | `{ docs }` |
| `POST` | `/<list>` | Adds one record: `{ doc }`, plus `firstPassword` for students and admins |
| `PUT` | `/<list>?id=…` | Changes a record: `{ doc }`, plus `firstPassword` when a new mobile number changes the first password. Faculty also returns `docs` (every row touched). |
| `DELETE` | `/<list>?id=…` | Deletes a record: `{}` |

Form fields are the admin form's (`src/portal/pages/admin/adminConfig.js`). Examples:

- **students**: `username`, `name`, `cluster` (`Cluster 1`, `Cluster 2`, or `Pending institutional verification`), `mobileNumber`, `aadhaarNumber`, `aapaarNumber`, and the other profile fields. A masked or empty Aadhaar or APAAR value keeps the stored number.
- **faculty**: `employeeId`, `facultyName`, `section` (`S-1`, `S1` or `1` are all accepted), `component` (for example `L,T`), `courseCode`. Several components make several rows.
- **buckets**: `code`, `shortName`, `title`, `sortOrder`, `active`.
- **courses**: `bucket`, `courseCode`, `name`, `credits`, hours, `components`, `description`, `prerequisite`, `active`, optional `category`.
- **admins**: `username`, `name`, `email`. A new admin's `firstPassword` is shown once.

Deleting removes what the record stands for. Some deletes are refused:

| Delete | Refused when | Status |
| --- | --- | --- |
| Bucket | It still has courses, or students are assigned to it | `409` |
| Course | It is used by an allocation or a student's assignment (make it inactive instead) | `409` |
| Admin | It is the account you are signed in with | `400` |

Deleting a student also deletes their registration and assignments.

### Other administrator reads

| Address | Result |
| --- | --- |
| `GET /registrations` | `{ docs }`: every student's registration |
| `GET /imports` | `{ docs }`: the newest 50 imports |
| `GET /dashboard-stats` | `{ data }`: see [Logic, section 12](LOGIC.md#12-dashboard). Also holds `examResults` (CGPA bands, average, students with courses not cleared) and `people`, one short row per student used by the dashboard's student lists. |
| `GET /admin-bootstrap` | `{ lists: { students, faculty, buckets, courses, admins }, stats }`: everything the admin portal needs when it opens, in one request |
| `GET /admins` | `{ docs }`. Also marks the caller as online. Open admin pages call it every minute. |
| `GET /students?id=…` | `{ password }`: the student's current password, or `null` if it cannot be shown. Each call is written to `password_views` first. |

## Student reads

All take `?studentId=` for administrators. A student may only name their own ID (`403` otherwise). Unknown students are `404`.

| Address | Result |
| --- | --- |
| `GET /student-profile` | `{ data }`: the stored profile with Aadhaar and APAAR masked |
| `GET /student-subjects` | `{ data, count }`: one entry per assignment, with the sections, the faculty found for them, the eligible courses for a choice, and a `status` |
| `GET /student-eligible-buckets` | `{ data, count }`: the student's buckets with their choices counted |
| `GET /faculty?studentId=…` | `{ data, count }`: the faculty directory rows for the student |
| `GET /student-results` | `{ data }`: the student's `exam_results` document, or `null` when none was imported |

## Bulk import: `PATCH /portal-api/<list>`

For `students`, `faculty`, `buckets` and `courses`, administrators only.

| Step | Body | Result |
| --- | --- | --- |
| 1. Check the whole file | `{ records: [{ row, record }], replace, dryRun: true }` | `{ problems: [{ row, id, message }] }`, or when there are no problems: `created`, `updated`, `unchanged`, `newNumbers`, `removed`, `removedSample` |
| 2. Save, in parts | `{ records, log: { id, file, total } }` | `created`, `updated`, `unchanged` and `ids` (the identities stored). A wrong row refuses the whole request with `Row N: …`. |
| 3. Replace only | `{ keep: [ids], expected, log }` | `{ removed }`. Refused with `409` if the number removed has changed since the check. |

A record holds only the fields to change, except faculty, which is always whole. `records` may hold up to 5,000 rows per request. The browser sends 100 at a time.

### Exam results: `PATCH /portal-api/exam-results`

Administrators only. The browser reads the workbook and sends one document per student.

| Step | Body | Result |
| --- | --- | --- |
| 1. Check | `{ ids, replace, dryRun: true }` | `total`, `created`, `updated`, `notStudents` (IDs not in `students`, with a sample), `removed`, `removedSample` |
| 2. Save, in parts | `{ results: [doc], log: { id, file, total } }` | Up to 100 documents per request (the browser sends 50). Each is checked with `cleanExamResult`; a wrong one refuses the request. |
| 3. Replace only | `{ keep: [ids], expected, log }` | `{ removed }`, refused with `409` if the number has changed since the check |

## Limits

| What | Limit |
| --- | --- |
| Requests per account | 300 a minute (`429`) |
| Sign-in and password checks per network | 1,000 a minute. Over the limit, only wrong passwords are refused. Over 6,000 a minute, every attempt is refused. |
| Failed sign-ins per network | 300 an hour. Over the limit, only wrong passwords are refused. |
| Failed sign-ins per ID and network | 10 in 5 minutes; 50 in 24 hours. These refuse every attempt. On a browser where that ID signed in before, the count is kept for that browser instead, so others on the same network cannot lock the owner out. |
| Import rows per request | 5,000 |

A "network" is one IPv4 address or one IPv6 /64. A forwarded address that is not a valid IP counts as one shared network. A correct password clears the 5-minute and daily failure counts for that ID and network (or browser), and gives back one failure to the network total. See [Logic, section 1](LOGIC.md#limits).

A write (`POST`, `PUT`, `PATCH`, `DELETE`) whose `Origin` header names another website is refused with `403` (*Requests from other websites are not allowed.*).
