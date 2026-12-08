# Logic

[← README](../README.md) · See also: [Design](DESIGN.md) · [Architecture](ARCHITECTURE.md) · [API](API.md) · [Database](DATABASE.md)

The rules the portal follows, and where each one lives. **Rules marked *server* are enforced by the API.** The others only guide the user on the page and can be bypassed, so they must never be relied on for protection.

## 1. Accounts and signing in

| Rule | Where |
| --- | --- |
| An ID is exactly 10 digits. The same field is used by students and admins. | *server* `auth/route.js` |
| The ID is looked up as an admin and as a student **at the same time**; an admin wins. An ID cannot be both (*server*: adding either checks the other). | `auth/route.js`, `[resource]/route.js` |
| The password is compared with the stored scrypt hash. An unknown ID is compared with a dummy hash, so both take as long. | *server* `src/lib/passwords.js` |
| A session lasts 8 hours. It stores a signature of the password hash, so when the password changes every older session stops working. | *server* `src/lib/portal-auth.js` |
| Signing in returns everything the portal needs, so one request opens it. | *server* `openPortal` in `auth/route.js` |
| Requests for the same account are checked against the stored hash every time, so a reset signs the student out on every device. | *server* `getAccount` |

### Limits

Counted in the `rate_limits` collection, because the servers share no memory. Counters that do not depend on each other are updated together.

```mermaid
flowchart TD
  A[Sign-in attempt] --> B[Count it for the network:<br/>1,000 a minute and 300 failures an hour]
  B --> Z{Over 6,000 this minute?}
  Z -- yes --> X
  Z -- no --> C{10 in 5 minutes, or 50 today,<br/>for this ID + network,<br/>or this ID + its own browser?}
  C -- yes --> X[429, whatever the password]
  C -- no --> F{Password correct?}
  F -- no --> Y{Network over a limit?}
  Y -- yes --> X
  Y -- no --> G[401, the failure stays counted]
  F -- yes --> H[Sign in, remember this browser for this ID,<br/>take this attempt back<br/>and clear this ID's 5-minute and daily counts]
```

Two kinds of limit apply:

- **Per ID and network** (10 in 5 minutes, 50 a day) refuse every attempt, right password or not. Nobody can be locked out from elsewhere, but someone on the same network can still guess slowly.
- **Per network** (1,000 a minute, 300 failures an hour) refuse only **wrong** passwords. A whole campus shares one address, so a busy network must not stop honest students from signing in.

A failure is counted *before* the password is checked, so firing many guesses at once cannot get around the limit. Every signed-in request also counts against the account: 300 a minute. Changing a password uses the same counters.

## 2. Passwords

### Strength (*server* and page)

`passwordRules` in `src/portal/utils/validation.js` is the single list. The page ticks the rules off while typing, and the server runs the same function (`weakPassword`).

1. At least 8 characters
2. A capital letter
3. A small letter
4. A number
5. A symbol (anything that is not a letter, number or space)

The new password must also differ from the current one.

### Where a password comes from

```mermaid
stateDiagram-v2
  [*] --> First: student added
  First --> Chosen: student changes it (optional)
  Chosen --> First: admin resets
  First --> First: mobile number changed, password follows it
  Chosen --> Chosen: mobile number changed, password stays
```

| Event | What is stored (*server*) |
| --- | --- |
| Student added, or reset by an admin | The first password: the **last 10 digits of the mobile number**, or a random 10 characters if there is no valid number. Random characters leave out 0, O, 1, I and L. `passwordCipher` is set to `null`. |
| Mobile number changed | If the student still has the first password, it becomes the new number. The check compares the **old** number with the stored hash. A password the student chose is not replaced. |
| Student changes the password | The hash, **and** a copy encrypted with AES-256-GCM so administrators can read it |
| Admin changes their own password | Only the hash |
| New admin, or an admin reset by another admin | A random password, shown once |

The first password is easy to hand out, and that is the trade-off: anyone who knows a student's mobile number can sign in until the student changes the password. See [Security](SECURITY.md#known-risks).

### Reading a student's password (admins only)

`readStudentPassword` in `src/lib/passwords.js`:

1. If there is an encrypted copy, decrypt it. The key is derived from `SESSION_SECRET` with HKDF. The copy only opens together with the student's ID and **current** hash, so a copy from another student, or from before a change, fails.
2. Otherwise, if the mobile number still opens the hash, that number is the password.
3. Otherwise `null` (the portal shows *Not available*).

Every request is written to `password_views` **before** the answer is sent.

## 3. Buckets and course choices

A student's buckets come from their assignment rows (`student_assigned_buckets`). Each row names a bucket and, for courses the option sheet or the institution has fixed, the course.

| Rule | Where |
| --- | --- |
| A student with no assignments is shown every active bucket. | `getApplicableBuckets` |
| A bucket is a **choice** when the student has more than one assigned row in it, or any assigned open elective. Otherwise its course is **prescribed**: there is nothing to pick. | `getStudentAcademicSubjects` |
| Bucket `C1` offers the `OE1` courses and bucket `C2` the `OE2` courses. Every active course of that category is offered. | `getEligibleCourses` |
| For students in CSE (or with no programme recorded), open-elective courses marked *(Not For CSE)* in the name or description are hidden. | `getEligibleCourses` |
| Any other choice bucket offers the courses assigned to the student. If none is assigned, every active course of the bucket is offered. | `getEligibleCourses` |
| One course per bucket, or `NONE` (*None of the above*). | Page; *server* `cleanRegistration` |
| A course that is switched off, or whose bucket is switched off, cannot be newly chosen. A student who already chose it keeps it until it is switched back on. | *server* `cleanRegistration` |
| The credit total adds up the chosen courses and is shown against 25. A total of exactly 25 is labelled *Requirement met*. **The maximum is not enforced**: the server does not check credits. | `SubjectSelection.jsx` |

## 4. Sections and the option sheet

### Section values

Each assignment row has a lecture, practical and skill section. A section is one of:

- a single section, such as `S-7`
- a range, such as `S1-S5` (the form the option sheet uses)
- `NA`, meaning not decided

### Option-sheet override

`getOptionSheetSectionRange` reads `src/lib/optionSheetRules.json`. When the student's specialization matches an entry (matched by name), the sheet's section range for that course **replaces the stored section**:

- `23IE4053A`: its practical section
- any other course with a lecture component: its lecture section

The sheet gives ranges for these codes: `23IE4053R`, `23IE4053A`, `23IE4055A`, `23IE4057A`, `OE1`, `OE2`, the specialization's own two elective codes, `23CY1001`, `22PH4101`, `22PH4102`, `23UC0008`, `23UC0009` and `23UC0026`. Three of them depend on the student:

| Course | Choice by |
| --- | --- |
| `23CY1001`, `22PH4101`, `22PH4102`, `23UC0009` | CRT (`student_type` contains *CRT* and not *Non*) or Non-CRT |
| `23UC0008` | CRT, Non-CRT, or *placed* when the placement status is exactly `PLACED` (any capitals). Other values, such as `YTB Placed`, do not count as placed. |

### Faculty for a section

Allocations are rows of course, section, component and lecturer (see [Database](DATABASE.md#faculty_allocations-one-row-per-lecturer-course-section-and-component)).

| Situation | Lecturers shown | Status |
| --- | --- | --- |
| The student's cluster is `UNVERIFIED` | none | `PENDING_INSTITUTIONAL_CONFIRMATION` |
| One section, and a lecturer teaches that component in it | Those lecturers, marked *confirmed* | `STUDENT_FACULTY_MAPPING_VERIFIED` |
| One section, but no lecturer teaches it in that component | none | `STUDENT_SECTION_ASSIGNED` |
| A range | Every lecturer in those sections, as options | `SECTION_OPTIONS_AVAILABLE`, or `ELIGIBLE_TO_SELECT` for a choice bucket |
| Nothing known | none | `PENDING_INSTITUTIONAL_CONFIRMATION` |

### Faculty directory

For each of the student's assigned courses, the directory lists the allocations in the prescribed sections. If there are none, it lists the allocations in the student's cluster (or `NA`). If still none, it lists every allocation for the course. An open elective lists the allocations of that bucket's courses for the student's cluster.

## 5. Faculty preferences

For each chosen course the student ranks lecturers in two steps.

1. **Primary component.** The first of these the course has: Lecture (`L`), then Tutorial (`T`), Practical (`P`), Skill (`S`). The student ranks **three** lecturers for it, in order: first, second and third.
2. **Sub-preferences.** Under each primary choice, the student ranks every other component's lecturers (up to 10 places each). Each primary choice has its own table.

Stored in `registrations.preferences`:

| Key | Value | Example |
| --- | --- | --- |
| `<course>-<component>` | Three lecturer IDs in order; `""` for an empty place | `"23XX0001-L": ["F1", "", "F3"]` |
| `<course>-<component>-L<n>-R<r>` | The lecturer ranked *r* for that component under the *n*-th primary choice (`n` = 1 to 3) | `"23XX0001-T-L1-R2": "F4"` |

The server (*server* `cleanRegistration`) keeps only what is valid:

- Known course codes in the student's buckets, and only components the course has.
- Lecturers who are **active** and teach that component somewhere in the catalogue. The check does not tie the lecturer to the course being chosen (see [known gaps](#known-gaps)).
- No lecturer twice in one rank list, and no lecturer twice in one sub-preference table.
- Anything else is dropped silently, so a removed course or lecturer never stops a student from saving the rest.

The page clears the sub-preferences under a primary choice when that choice changes.

## 6. Saving

```mermaid
sequenceDiagram
  participant P as Page
  participant S as Server
  Note over P: change → wait 0.5 s
  P->>S: choices + writer + seq + base
  alt stored version is base, or an earlier save by this writer
    S-->>P: what was stored (invalid choices removed)
  else another tab or device saved in between
    S-->>P: 409
    Note over P: nothing new on this page → reload quietly<br/>otherwise → "changed in another tab"
  end
```

| Rule | Where |
| --- | --- |
| Each open page has a random `writer` name and numbers its saves (`seq`). `base` is the version the page started from. | `registrationService.js` |
| Moving between pages stores only the page (`lastRoute`) and does not create a version, so it cannot make another tab out of date. `lastRoute` is kept only if it is within the student's own address. | *server* `saveRegistration` |
| An answer to an older save from the same page is ignored. | `registrationService.js` |
| A failed save shows *Your latest changes are not saved* and is retried after 5 seconds, unless the server refused it for good (a 4xx other than 429). | `registrationService.js` |
| A student whose cluster is `UNVERIFIED`, or whose cluster differs from the one the page asks for, cannot save. | *server* `saveRegistration` |
| Signing out with unsaved changes asks first. | `AuthContext.jsx` |

## 7. Finalizing

*My Preference* has **Finalize** and **Reopen** buttons.

| Action | Result (*server*) |
| --- | --- |
| Finalize | Saves the current choices and locks them. The status is `FINALIZED` with a time. |
| Change while finalized | Refused with `409`: *Your registration is finalized. Reopen it to make changes.* Moving between pages is still allowed. |
| Reopen | Unlocks the registration. The choices in the request are ignored, and the saved ones stay. |

The dashboard counts registrations started and finalized.

## 8. When the catalogue changes

On every **read** as well as every save, saved choices go through `cleanRegistration` with the current catalogue. A removed course or lecturer therefore disappears from the student's choices and shows as pending. Nothing is rewritten in the database until the student saves again. A finalized registration is not unlocked by a catalogue change.

## 9. Admin records

| Rule | Where |
| --- | --- |
| Only the fields in `parse` (`src/lib/records.js`) can be written. Text is trimmed and length-limited. | *server* |
| Student IDs, bucket codes, course codes and admin IDs cannot be changed once created (*server*: `400`). | *server* `PUT` |
| A course's bucket must exist. A faculty row's course and section must exist. | *server* |
| The same lecturer, course, section and component cannot be allocated twice (`409`). A form with several components makes one row per component. | *server* |
| A new student needs a 10-digit ID. The cluster must be *Cluster 1*, *Cluster 2* or *Pending institutional verification*. | *server* |
| Aadhaar and APAAR are stored in full, but every response shows only the last four digits. Sending the masked value back, or leaving the box empty, keeps the stored number. **The portal cannot clear these numbers.** | *server* `records.js` |
| A bucket that still has courses, or students assigned to it, cannot be deleted. It can be made unavailable instead. | *server* `DELETE` |
| A course used by an allocation or a student cannot be deleted. It can be made inactive instead. | *server* `DELETE` |
| Deleting a student deletes their choices and their assignments. | *server* `DELETE` |
| An admin cannot delete or reset the account they are signed in with, so there is always at least one admin. | *server* |
| Every admin page reports in once a minute while open. *Online now* means within the last 150 seconds. | `Admin.jsx`, `AdminPresence.jsx` |

## 10. Bulk import

```mermaid
flowchart LR
  F[xlsx, CSV, docx,<br/>PDF or text file] --> R[Read in the browser:<br/>tables, header row, columns]
  R --> C[Check the whole file<br/>on the server]
  C -- errors --> E[Every wrong row listed<br/>nothing saved]
  C -- ok --> Q{Admin confirms<br/>the counts}
  Q -- replace --> T{types REPLACE}
  Q -- yes --> W[Save 100 rows at a time]
  T -- yes --> W
  W --> D[Replace only: delete what<br/>the file left out]
  W --> H[Import history]
  D --> H
```

Four lists can be imported: **Students, Faculty, Courses, Buckets**. Sections, clusters and student assignments cannot be imported in the portal (see [Deployment](DEPLOYMENT.md#reference-data)).

| Rule | Where |
| --- | --- |
| The format is found from the file's first bytes, not its name: `.xlsx` (read-excel-file), `.docx` tables (mammoth), PDF (pdf.js, rows rebuilt from word positions), HTML tables, or delimited text (comma, semicolon, tab or `\|`; UTF-8, else Windows-1252). Old `.xls` and `.doc` are refused with "Save As" instructions. | `readTables.js` |
| The header row is the first row (of the first 25) whose titles best match the list's columns: the export's titles first, then common names such as *University ID* or *Regd No*. Tables with the same columns (one per page) are joined. Columns that match nothing are left out and named in the confirmation. | `bulkImport.js` |
| Empty cells and missing columns change nothing. | `bulkImport.js`, *server* |
| Dates become `YYYY-MM-DD` in the browser. For `nn/nn/yyyy`, each column is read as day-first unless a value over 12 in the first place shows it is month-first. Month names, two-digit years and Excel dates are read. Yes/No, True/False, Y/N, 1/0 and Active/Inactive become true and false. | `bulkImport.js` |
| The browser sends 100 rows at a time. The server accepts up to 5,000 rows in one request. | `bulkImport.js`, *server* |
| The whole file is checked first in one request. Every wrong row is listed with its reason, and nothing is saved while any row is wrong. | *server* dry run |
| Identity: Student ID; bucket code; course code (capitals ignored); faculty by course, section, component and lecturer. An ID already in the portal is updated, never duplicated. | *server* `identity` |
| The same identity twice in one file is an error naming both rows. | *server* |
| A new student needs a 10-digit mobile number, because it becomes the first password. | *server* |
| Students, buckets and courses are merged: a cell left out keeps the stored value. Faculty rows are whole allocations and are not merged. | *server* |
| Rows that would change nothing are counted as unchanged and not written. | *server* |
| **Replace the whole list** also deletes what the file leaves out. The admin must type `REPLACE`. Deletion happens only after every row is saved, and only if the number to delete is still the number the admin confirmed (otherwise `409`). Deleting a bucket that still has courses is refused. | `BulkDataPanel.jsx`, *server* |
| Replacing students also deletes their registrations and assignments. It cannot be undone, so export first. | *server* |
| Every import is recorded with the admin, time, file, and counts. | *server* `imports` |
| Exam results have their own import (**Import Exam Results**): one `exam_results` document per student, checked again on the server with `cleanExamResult`, 50 students per request. Two different results for one course and term stop the import. | `examImport.js`, `exam-results.js`, *server* |

## 11. Bulk export

| Rule | Where |
| --- | --- |
| Six files: **Registration Summary**, **Faculty Preferences**, **Students**, **Faculty**, **Courses**, **Buckets**. | `bulkExport.js` |
| Data is loaded fresh when the button is pressed. File names are `CSE2-<kind>-<date>.csv`. | `bulkExport.js` |
| Columns come from the admin form definitions, so export and import always match. | `adminConfig.js` |
| A cell starting with `=`, `@`, a tab or a carriage return, or a `+` or `-` not followed only by digits, gets a leading `'`, so Excel does not run it as a formula. Phone numbers such as `+91 98765 43210` are left alone. | `toCsv` |
| Lists are joined with commas; Yes/No for booleans. Files start with a UTF-8 mark so Excel shows names correctly. Lines end with CRLF. | `toCsv` |

## 12. Dashboard

| Figure | Meaning |
| --- | --- |
| Students, faculty, allocations | Counts of each record (every allocation row is one) |
| Courses, buckets | Active ones only |
| Assigned buckets | Assignment rows across all students |
| Clusters | Students per cluster; the unverified ones are counted separately |
| CRT / Non-CRT | From `student_type`: starts with *CRT*, starts with *NonCRT*, or other |
| Placement, add-on | Counts by the stored value |
| Needs attention | Clusters not verified; assignments with no lecture section (`NA`, blank or empty) |
| Registration | Finalized, started, and not started |
| CGPA | Students per CGPA band from `exam_results`, and the average |
| Exam results | Results loaded; with courses not cleared (any status other than PASSED, value-added courses left out); not loaded |

Every row opens the list of students it counts (`StudentListDialog.jsx`), built from `people` in the dashboard data, with search and a CSV download. The admin portal loads its lists and these figures in one request (`/admin-bootstrap`).

## 13. Messages and time

| Rule | Where |
| --- | --- |
| Success and error messages disappear after 7 seconds. | `useAutoClear.js` |
| Choices save 0.5 seconds after the last change; a failed save is retried after 5 seconds. | `registrationService.js` |
| Admin pages report in every 60 seconds; *online* means within 150 seconds. | `Admin.jsx`, `AdminPresence.jsx` |
| A revealed Aadhaar, APAAR, parent or counsellor number is meant to be hidden again after 5 seconds. Each reveal carries `expiresInSeconds: 5`. | *server* `reveal-student-credential` |

## Known gaps

- The page lists lecturers for the course, component and cluster, but the server accepts any active lecturer who teaches that component somewhere, for any course (section 5).
- The server does not check that the primary choice above a sub-preference is still set. The page clears them when a choice changes.
- The credit maximum (25) is shown but not enforced.
- *Placed* in the option sheet means exactly `PLACED`. The default placement status for new students is `YTB Placed`, which does not count (section 4). Check the values in the data.
- If a student who chose their own password had no valid mobile number, and a valid one is entered later, the password is replaced by the new mobile number. The rule above says a chosen password is never replaced; this case is not covered.
- Revealing Aadhaar, APAAR or a contact number is not recorded in `password_views` (only the chosen-password view is).
- When a lecturer has no allocation matching the course, component and cluster, the page shows section `S-1` for them.
- Finalized registrations are not reopened automatically when the catalogue changes.
- The student's first password can be guessed from a known mobile number until it is changed.
