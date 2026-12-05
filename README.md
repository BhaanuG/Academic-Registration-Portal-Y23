<div align="center">

<a href="https://github.com/BhaanuG/Academic-Registration-Portal-Y23">
  <img src="public/assets/klef-logo.png" alt="KLEF University Logo" width="340" style="object-fit: contain;" />
</a>

# Academic Registration Portal (Y23 Batch)

### Course Registration and Faculty Preference Platform
**KLEF Deemed to be University (KL University)**  
*Department of Computer Science & Engineering*

<p align="center">
  <b>Built by <a href="mailto:Bhaanugali@gmail.com">Bhaanu G (Bhaanu Gali)</a></b><br/>
  <a href="mailto:Bhaanugali@gmail.com">Bhaanugali@gmail.com</a> &bull;
  <a href="mailto:2400030952@kluniversity.in">2400030952@kluniversity.in</a> &bull;
  <a href="https://github.com/BhaanuG/Academic-Registration-Portal-Y23">GitHub Repository</a>
</p>

---

<p align="center">
  <img src="https://img.shields.io/badge/Active%20Students-1%2C159-blue?style=flat-square" alt="Students" />
  <img src="https://img.shields.io/badge/Faculty%20Members-426-indigo?style=flat-square" alt="Faculty" />
  <img src="https://img.shields.io/badge/Available%20Courses-102-orange?style=flat-square" alt="Courses" />
  <img src="https://img.shields.io/badge/Next.js-16.4.6-black?style=flat-square&logo=next.js" alt="Next.js" />
  <img src="https://img.shields.io/badge/React-19.3.1-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/Tailwind-v4.0-38BDF8?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Database-SQLite%20%2B%20PostgreSQL-003B57?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite and PostgreSQL" />
</p>

</div>

---

## Table of Contents

**Project Introduction**
- [Project Overview](#project-overview)
- [Objectives and Scope](#objectives-and-scope)

**Platform Functionality**
- [Student Registration Workflow](#student-registration-workflow)
- [Core Capabilities](#core-capabilities)
- [Cohort Metrics and Specialization Breakdown](#cohort-metrics-and-specialization-breakdown)
- [Complete Page Address Map](#complete-page-address-map)

**Architecture and Data**
- [System Architecture](#system-architecture)
- [Database Design and PII Protection](#database-design-and-pii-protection)

**Technical Reference**
- [API Reference](#api-reference)
- [Authentication and Security](#authentication-and-security)
- [Technology Stack](#technology-stack)
- [Repository Structure](#repository-structure)

**Development and Maintenance**
- [Installation and Local Development](#installation-and-local-development)
- [Environment Variables](#environment-variables)
- [Testing, Formatting, and Build Verification](#testing-formatting-and-build-verification)
- [Error Handling and Validation](#error-handling-and-validation)
- [Known Limitations](#known-limitations)
- [Author and Developer](#author-and-developer)
- [Project Documentation and Guidelines](#project-documentation-and-guidelines)

---

## Project Overview

At KL University, over a thousand engineering students in the Y23 batch register each semester for core subjects, professional electives, open electives, and preferred faculty across lecture, practical, and skill components. Traditional university registration workflows often suffer from server bottlenecks during peak hours, lost form state when sessions expire, accidental cross-department section selections, and a lack of verifiable confirmation receipts.

The **Academic Registration Portal (Y23)** is a full-stack Next.js application built to address these operational issues with a deterministic, auto-saving registration workflow. It serves two primary user groups: **students** completing their semester course and faculty preference registration, and **administrators** managing student records, curriculum buckets, and faculty allocations.

At the core of the platform is a server-side eligibility engine (`src/lib/db/eligibilityEngine.js`) that maps each student's specialization to their assigned cohort cluster (`Cluster-1` for Sections `S1–S50`, `Cluster-2` for Sections `S51–S100`). Every course selection and faculty ranking is persisted immediately to a local SQLite database (`.data/academic_portal.sqlite`) via parameterized API handlers, while sensitive identity fields are stored in masked form locally and optionally retrieved from a private Supabase PostgreSQL pooler upon authenticated request.

This project is built as a standalone academic registration system for the Y23 CSE-2 cohort dataset and is not an official university-wide ERP replacement.

---

## Objectives and Scope

| Objective | Problem Addressed | Implemented Mechanism | Primary Modules | Known Limitations |
| :--- | :--- | :--- | :--- | :--- |
| **Immediate Auto-Save Persistence** | Lost selections on browser refresh or timeout | Immediate `POST` persistence on every selection change (no offline queue or automatic retry) | `SubjectSelection.jsx`, `FacultyPreferences.jsx`, `route.js` | Requires active network connection to `/portal-api/[resource]` |
| **Cohort Isolation** | Cross-department section clashes | Deterministic specialization-to-cluster mapping | `eligibilityEngine.js`, `optionSheetRules.json` | 1 student record is marked `UNVERIFIED` in the dataset |
| **Structured Ranking** | Chaotic first-come, first-served faculty races | 1st, 2nd, and 3rd rank preferences per course & section | `FacultyPreferences.jsx`, `PreferenceSelect.jsx` | Collects preferences; final seat allotment is external |
| **PII Minimization** | Exposure of Aadhaar, APAAR, and phone numbers | Masked values in SQLite; 7-second authenticated reveal | `MyProfile.jsx`, `supabaseClient.js`, `route.js` | Falls back to SQLite if `DATABASE_URL` is unset |
| **Admin Governance** | Manual spreadsheet edits for cohort corrections | Dedicated admin console with CRUD and password reset | `src/portal/pages/admin/*`, `queries.js` | Single-instance SQLite concurrency |

---

## Student Registration Workflow

```
[ Step 1: Login ] ──▶ [ Step 2: Overview ] ──▶ [ Step 3: Cluster Cohort ]
ID + DOB / Password      Progress & counselor       Assigned to S1-S50 or S51-S100
                                                               │
                                                               ▼
[ Step 6: Get Receipts ] ◀── [ Step 5: Faculty Rank ] ◀── [ Step 4: Pick Courses ]
Download PDF & PNG proof     Rank 1st, 2nd, 3rd choices     Pick subjects across buckets
```

### Registration Lifecycle Sequence

```mermaid
sequenceDiagram
    actor Student
    participant UI as React Portal (PortalShell)
    participant Auth as /portal-api/auth
    participant API as /portal-api/[resource]
    participant DB as SQLite / Supabase

    Student->>UI: Enter 10-digit ID + DOB or Password
    UI->>Auth: POST /portal-api/auth
    Auth->>DB: Verify student & custom password
    Auth-->>UI: Set HttpOnly klef_portal_session cookie
    UI->>API: GET /portal-api/my-profile & my-buckets
    API->>DB: Query student profile & eligible buckets
    API-->>UI: Render Academic Overview & Cluster
    Student->>UI: Select course in Bucket C0–C8
    UI->>API: POST /portal-api/student-selections
    API->>DB: Upsert student_subject_selections
    Student->>UI: Rank 1st, 2nd, 3rd faculty choices
    UI->>API: POST /portal-api/student-preferences
    API->>DB: Upsert student_faculty_preferences
    Student->>UI: Click Finalize & Download Receipt
    UI->>API: POST /portal-api/finalize-preferences
    API-->>UI: Render PDF / PNG receipt
```

### 1. Sign-In (`/KLEF/8-2/GBS.php`)
- **Interaction**: Students enter their 10-digit University Registration Number (for example, `2300030001`) and authenticate using their registered Date of Birth from the calendar picker (`DatePicker.jsx`), or their custom password if they have configured one.
- **Backend**: `POST /portal-api/auth` validates the 10-digit format (`/^\d{10}$/`), checks `student_custom_passwords` (Supabase or SQLite), and issues an HMAC-SHA256 signed `klef_portal_session` HttpOnly cookie valid for 8 hours.

### 2. Academic Overview (`Academic-Overview.php`)
- **Interaction**: Displays selected credits versus required semester credits, assigned faculty counselor details (name, employee ID, masked contact mobile, and email), and registration guidelines (`RegistrationGuidelinesModal.jsx`).
- **Backend**: `GET /portal-api/my-profile` and `GET /portal-api/academic-audit-summary` return the student's profile and current selection counts.

### 3. Cluster Confirmation (`Cluster-Selection.php`)
- **Interaction**: Displays the student's specialization and locked cohort cluster:
  - **Cluster 1 (Sections S1 to S50):** Cloud Architecture, Data Science, Software Engineering, DevOps, Cybersecurity, and related tracks.
  - **Cluster 2 (Sections S51 to S100):** Artificial Intelligence, Machine Learning, Robotics, Autonomous Systems, and related tracks.
- **Backend**: `eligibilityEngine.js` enforces cluster boundaries so students cannot select sections outside their cohort.

### 4. Course Selection (`Subject-Selection.php`)
- **Interaction**: Courses are organized into curricular buckets (`C0` Capstone Project, `C1–C2` Open Electives, `C3–C4` Professional Electives, `C5–C6` Practical Skills and Audit Courses). A live credit counter updates as subjects are selected.
- **Backend**: `POST /portal-api/student-selections` immediately persists each bucket selection to `student_subject_selections`.

### 5. Faculty Preference Ranking (`Faculty-Preferences.php`)
- **Interaction**: For each selected course, students rank **1st, 2nd, and 3rd choice professors** for lectures. Selecting a lecture professor in a specific section (e.g., `S-58`) resolves the linked laboratory and tutorial instructors for that section so sub-preferences (`A`, `B`, `C`) can be ranked consistently.
- **Backend**: `POST /portal-api/student-preferences` and `POST /portal-api/student-section-selections` persist rankings immediately.

### 6. Review and Receipt Generation (`My-Preference.php`)
- **Interaction**: Displays a consolidated summary of all chosen courses, sections, and faculty rankings, with options to finalize preferences and export proof:
  - **Download PDF Directory** (`FacultyDirectory.jsx`): Uses `jspdf` and `jspdf-autotable`.
  - **Download PNG Receipt** (`MyPreferences.jsx`): Uses `html-to-image`.

---

## Core Capabilities

- **Instant Auto-Save**: Every course and faculty selection triggers an immediate `POST` request to `/portal-api/[resource]`, eliminating lost progress on page reload.
- **Cluster Eligibility Enforcement**: `eligibilityEngine.js` and `optionSheetRules.json` restrict course and section visibility to the student's assigned cluster.
- **7-Second Authenticated PII Reveal**: On **My Profile** (`MyProfile.jsx`), Aadhaar, APAAR, Parent Contact, and Counselor Mobile numbers are displayed in masked form. Clicking the eye icon calls `POST /portal-api/reveal-student-credential`, displays the value for 7 seconds (`7000ms`), and automatically reverts to masked state without countdown badges.
- **Administrator Console**: Staff can search all 1,159 students, inspect 426 faculty allocations, create/update/delete student records, reset student passwords back to Date of Birth, and inspect audit logs.

---

## System Architecture

The application uses **Next.js 16 (App Router)** as the server and API host, while rendering the interactive portal as a client-side **React 19** application mounted at `src/app/(frontend)/[...slug]/page.jsx`.

**Why both Next.js App Router and React Router exist**: Next.js App Router handles server-side API routes (`/portal-api/*`), redirects (`/` and `/login` → `/KLEF/8-2/GBS.php`), and standalone production bundling. Inside the catch-all `[...slug]` page, **React Router (`react-router` v8.5.2)** resolves the legacy `.php`-style portal URLs (`/KLEF/8-2/{id}/{name}/Academic-Overview.php`, etc.) instantaneously on the client without full-page server round-trips.

```mermaid
flowchart LR
    Browser["Student / Admin Browser\n(React 19 + PortalShell)"] -->|HTTPS / Cookies| NextRouter["Next.js App Router\n(/[...slug] & /portal-api/*)"]
    NextRouter --> Auth["portal-auth.js\n(HMAC-SHA256 Session)"]
    NextRouter --> Engine["eligibilityEngine.js\n(Cohort & Bucket Rules)"]
    NextRouter --> Queries["queries.js\n(Parameterized SQL)"]
    Queries --> SQLite[("Local SQLite\n.data/academic_portal.sqlite")]
    Engine --> SQLite
    NextRouter --> SupaClient["supabaseClient.js\n(Optional Pooler)"]
    SupaClient -->|DATABASE_URL| Postgres[("Supabase PostgreSQL\nConfidential PII & Passwords")]
```

### Feature-to-Implementation Traceability

| Feature | Frontend UI | API Route | Business Logic / DB Operation | Result |
| :--- | :--- | :--- | :--- | :--- |
| **Student Auth** | `Login.jsx` | `POST /portal-api/auth` | `safeCompare` + `signSessionToken` | Sets 8-hour `klef_portal_session` cookie |
| **Cluster Assignment** | `ClusterSelection.jsx` | `GET /portal-api/my-profile` | `eligibilityEngine.getStudentProfile()` | Locks student to `Cluster-1` or `Cluster-2` |
| **Bucket Eligibility** | `SubjectSelection.jsx` | `GET /portal-api/my-buckets` | `eligibilityEngine.getApplicableBuckets()` | Returns assigned buckets `C0`–`C8` |
| **Course Selection** | `SubjectSelection.jsx` | `POST /portal-api/student-selections` | `academicDb.saveSubjectSelection()` | Upserts `student_subject_selections` |
| **Faculty Ranking** | `FacultyPreferences.jsx` | `POST /portal-api/student-preferences` | `academicDb.saveFacultyPreference()` | Upserts `student_faculty_preferences` |
| **Section Selection** | `FacultyPreferences.jsx` | `POST /portal-api/student-section-selections` | `academicDb.saveSectionSelection()` | Upserts `student_section_selections` |
| **Finalization** | `MyPreferences.jsx` | `POST /portal-api/finalize-preferences` | `student_preference_finalizations` | Locks or reopens student preferences |
| **PII Reveal** | `MyProfile.jsx` | `POST /portal-api/reveal-student-credential` | `supabaseClient.getStudentPrivateDetails()` | Returns unmasked PII for 7 seconds |
| **Admin Management** | `StudentsPage.jsx` | `POST /portal-api/student-update` | `academicDb.updateStudentByAdmin()` | Updates `students` + logs `audit_logs` |

### API Request Lifecycle

```mermaid
sequenceDiagram
    participant Client as Portal Client
    participant Route as /portal-api/[resource]/route.js
    participant Auth as getPortalUser()
    participant DB as SQLite / Supabase

    Client->>Route: GET or POST /portal-api/{resource}
    Route->>Auth: Verify klef_portal_session cookie
    Auth-->>Route: currentUser (role, studentId) or null
    Route->>Route: Enforce role & cross-student 403 checks
    Route->>DB: Execute parameterized query
    DB-->>Route: Return rows / mutation result
    Route-->>Client: JSON { ok: true, data } or { ok: false, message }
```

### Eligibility Engine (`eligibilityEngine.js` & `optionSheetRules.json`)
The server-side eligibility engine (`src/lib/db/eligibilityEngine.js`) enforces deterministic cohort boundaries:
1. **Student & Cluster Resolution**: `getStudentProfile(studentId)` joins `students` with `clusters` on `cluster_id`, returning `cluster_name` and `cluster_range` (`S1–S50` or `S51–S100`). Unverified records (`cluster_id = 'UNVERIFIED'`) are preserved in the roster without silently reassigning them.
2. **Bucket Assignment**: `getApplicableBuckets(studentId)` queries `student_assigned_buckets` joined with `buckets` (ordered by `sort_order`), returning each student's prescribed buckets (`C0`–`C8`) and mandatory flags.
3. **Course & Section Filtering**: `getEligibleCourses(studentId, bucketId)` and `getStudentFacultyDirectory(studentId)` filter `faculty_allocations` by the student's assigned `cluster_id` and section range, ensuring cross-cluster sections are never exposed.

### Administrator Console Capabilities
- **Dashboard Statistics** (`DashboardPage.jsx`, `GET /portal-api/dashboard-stats`): Aggregates total students, faculty, allocations, and selection counts.
- **Student Record Management** (`StudentsPage.jsx`, `GET /portal-api/students`, `POST /portal-api/student-create`, `student-update`, `student-delete`): Search, filter by cluster/residency, and edit student records.
- **Faculty & Allocation Inspection** (`FacultyPage.jsx`, `GET /portal-api/faculty?view=allocations`): Inspects all 426 faculty members and 682 section allocations.
- **Buckets & Course Catalog** (`BucketsPage.jsx`, `CoursesPage.jsx`): Displays and manages curricular buckets (`C0`–`C8`) and the 102-course catalog.
- **Password Reset** (`ResetPasswordPage.jsx`, `POST /portal-api/student-reset-password`): Resets a student's custom password back to their registered Date of Birth.
- **Audit Logs** (`GET /portal-api/audit-logs`): Queries `audit_logs` for administrative record changes.

---

## Database Design and PII Protection

### Dual-Database Architecture & Fallback Behavior
1. **Local SQLite (`node:sqlite` / `DatabaseSync`)**: Initialized at `.data/academic_portal.sqlite` from `src/lib/db/schema.sql` via `src/lib/db/client.js`. It stores curriculum tables (`academic_terms`, `buckets`, `courses`, `faculty`, `sections`, `faculty_allocations`), selection tables (`student_subject_selections`, `student_faculty_preferences`, `student_section_selections`), and **masked** student records (`XXXX XXXX 4977`, `XXX-XXX-XXX-986`, `+91 987XX XX210`).
2. **Optional Supabase PostgreSQL (`pg`)**: Configured via `DATABASE_URL` in `.env.local` and queried through `src/lib/db/supabaseClient.js`. When configured, `POST /portal-api/reveal-student-credential` queries Supabase for unmasked `aadhaar_number`, `apaar_number`, `mobile_number`, `parent_phone_number`, and `counselor_mobile`, as well as `student_custom_passwords`.
3. **Fallback Behavior**: If `DATABASE_URL` is not configured or Supabase is unreachable, `reveal-student-credential` falls back to `academicDb.getStudent(studentId)` in SQLite, which returns the **masked** value stored in SQLite.

### Curricular Buckets (`C0`–`C8`)

All 9 curricular buckets are defined in the `buckets` table (`src/lib/db/schema.sql`) and assigned per student via `student_assigned_buckets`:

| Bucket | Short Code | Actual Title | Credit Rules | Selection Rules |
| :--- | :--- | :--- | :--- | :--- |
| **`C0`** | `PRI` | Capstone Project-1 & Internships | Min `2`, Max `4` | Prescribed in `student_assigned_buckets` |
| **`C1`** | `OE1` | Open Elective 1 | Min `2`, Max `4` | Multi-choice / Open Elective selection |
| **`C2`** | `OE2` | Open Elective 2 | Min `2`, Max `4` | Multi-choice / Open Elective selection |
| **`C3`** | `PE5` | Professional Elective 5 | Min `2`, Max `4` | Prescribed / Elective per specialization |
| **`C4`** | `SCE` | Basic Science Elective | Min `2`, Max `4` | Prescribed science elective |
| **`C5`** | `AUC-1` | Audit Course 1 (Indian Constitution) | Min `2`, Max `4` | Mandatory audit course |
| **`C6`** | `AUC-2` | Audit Course 2 (Ecology & Environment / Human Values) | Min `2`, Max `4` | Mandatory audit course |
| **`C7`** | `PE4` | Professional Elective 4 | Min `2`, Max `4` | Prescribed / Elective per specialization |
| **`C8`** | `OE3` | Open Elective 3 (All Placed Students) | Min `2`, Max `4` | Assigned for placed students |

### Core SQLite Schema Tables (`src/lib/db/schema.sql`)

| Table | Primary Key | Key Foreign Keys & Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `academic_terms` | `id` | — | Academic year and semester metadata (`2026-27-EVEN`). |
| `specializations` | `code` | — | Master list of specialization tracks and departments. |
| `clusters` | `id` | — | Cohort definitions (`Cluster-1`: `S1–S50`, `Cluster-2`: `S51–S100`). |
| `course_categories` | `code` | — | Course classifications (`PRI`, `OE1`, `OE2`, `PE4`, `PE5`, `SCIENCE`, `AUDIT`, `AUC`). |
| `buckets` | `id` | — | Curricular buckets `C0` through `C8` with `min_credits` and `max_credits`. |
| `courses` | `code` | `bucket_id` → `buckets(id)` | 102 courses with L-T-P-S hours and `components` JSON. |
| `sections` | `id` | `cluster_id` | Section master (`S-1`, `S-52`, etc.) with `capacity`. |
| `faculty` | `id` | — | 426 faculty records with designation, department, email, phone. |
| `faculty_allocations` | `id` | `faculty_id`, `course_code`, `section_id`, `term_id`; `UNIQUE(course_code, section_id, component, sub_section, faculty_id)` | Maps faculty to course, section, and component (`L`, `T`, `P`, `S`). |
| `students` | `id` | `student_id UNIQUE`, `university_email UNIQUE`, `cluster_id` → `clusters(id)` | 1,159 student records with masked PII in SQLite. |
| `student_assigned_buckets` | `id` | `student_id`, `bucket_id`, `term_id` | Prescribed cohort matrix per student. |
| `student_subject_selections` | `id` | `student_id`, `bucket_id`, `course_code`; `UNIQUE(student_id, bucket_id, term_id)` | Persisted student course selections. |
| `student_faculty_preferences` | `id` | `student_id`; `UNIQUE(student_id, preference_key, term_id)` | Persisted 1st/2nd/3rd faculty preference rankings. |
| `student_section_selections` | `id` | `student_id`, `bucket_id`, `course_code`; `UNIQUE(student_id, course_code, component, term_id)` | Selected parallel section and component choices. |
| `student_preference_finalizations` | `id` | `student_id UNIQUE` | Tracks `FINALIZED`, `EDITABLE`, or `REOPENED` state. |
| `administrators` | `id` | `username UNIQUE` | Administrator accounts and credentials. |

Additional runtime tables (`student_custom_passwords` and `audit_logs`) are created and queried in `src/lib/db/queries.js`.

### Entity Relationship Diagram

```mermaid
erDiagram
    ACADEMIC_TERMS ||--o{ FACULTY_ALLOCATIONS : "schedules"
    BUCKETS ||--o{ COURSES : "organizes"
    COURSE_CATEGORIES ||--o{ COURSES : "classifies"
    SPECIALIZATIONS ||--o{ CLUSTERS : "aligns"
    SPECIALIZATIONS ||--o{ STUDENTS : "enrolls"
    CLUSTERS ||--o{ SECTIONS : "groups"
    CLUSTERS ||--o{ STUDENTS : "assigns"
    COURSES ||--o{ FACULTY_ALLOCATIONS : "delivers"
    COURSES ||--o{ STUDENT_SUBJECT_SELECTIONS : "selected_as"
    FACULTY ||--o{ FACULTY_ALLOCATIONS : "teaches"
    SECTIONS ||--o{ FACULTY_ALLOCATIONS : "bounds"
    SECTIONS ||--o{ STUDENT_FACULTY_PREFERENCES : "chooses"
    STUDENTS ||--o{ STUDENT_SUBJECT_SELECTIONS : "selects"
    STUDENTS ||--o{ STUDENT_FACULTY_PREFERENCES : "ranks"
```

### Database Schema Breakdown

| Primary Entity | Relational Link | Target Entity | Functional Purpose |
| :--- | :---: | :--- | :--- |
| **`ACADEMIC_TERMS`** | `schedules` | **`FACULTY_ALLOCATIONS`** | Ties teaching assignments to a specific academic term (e.g., `2026-27-EVEN`). |
| **`BUCKETS`** | `organizes` | **`COURSES`** | Groups courses into curricular buckets (`C0` Capstone to `C8` Placed Electives). |
| **`COURSE_CATEGORIES`** | `classifies` | **`COURSES`** | Categorizes course roles (Core, PE, OE, Audit, Project). |
| **`SPECIALIZATIONS`** | `aligns` | **`CLUSTERS`** | Maps technology specializations into `Cluster-1` (S1–S50) or `Cluster-2` (S51–S100). |
| **`SPECIALIZATIONS`** | `enrolls` | **`STUDENTS`** | Tracks each student's chosen academic discipline. |
| **`CLUSTERS`** | `groups` | **`SECTIONS`** | Divides cohort sections into Cluster 1 (S1–S50) and Cluster 2 (S51–S100). |
| **`CLUSTERS`** | `assigns` | **`STUDENTS`** | Restricts student course and faculty choices within their assigned cluster cohort. |
| **`COURSES`** | `delivers` | **`FACULTY_ALLOCATIONS`** | Connects catalog courses to active institutional teaching assignments. |
| **`COURSES`** | `selected_as` | **`STUDENT_SUBJECT_SELECTIONS`** | Stores the specific course chosen by a student within each academic bucket. |
| **`FACULTY`** | `teaches` | **`FACULTY_ALLOCATIONS`** | Links 426 faculty members to their delivery components (Lecture, Lab, Skill). |
| **`SECTIONS`** | `bounds` | **`FACULTY_ALLOCATIONS`** | Binds faculty teaching to specific classroom sections. |
| **`SECTIONS`** | `chooses` | **`STUDENT_FACULTY_PREFERENCES`** | Captures the section anchor selected by a student for their faculty preferences. |
| **`STUDENTS`** | `ranks` | **`STUDENT_FACULTY_PREFERENCES`** | Records student 1st, 2nd, and 3rd rank faculty preferences for each registered course. |

---

## Cohort Metrics and Specialization Breakdown

### Cohort Dataset Counts

| Metric | Total Count | Scope |
| :--- | :--- | :--- |
| **Total Enrolled Students** | **1,159 Students** | Complete Y23 cohort roster in SQLite (`646` Cluster-1, `512` Cluster-2, `1` `UNVERIFIED`). |
| **Total Teaching Faculty** | **426 Teachers** | Professors, associate professors, and lab mentors. |
| **Classroom Allocations** | **682 Allocations** | Teaching assignments across lectures, practicals, and tutorials. |
| **Total Courses Offered** | **102 Courses** | Core subjects and electives across buckets. |
| **Curricular Buckets** | **9 Buckets (C0 to C8)** | Structured course groups required for degree completion. |
| **Specialization Tracks** | **17 Disciplines** | Distributed across Cluster 1 and Cluster 2. |
| **Section Groups** | **2 Clusters** | `Cluster 1` (Sections S1–S50: 646 students) and `Cluster 2` (Sections S51–S100: 512 students). |

### Cluster 1 (Sections S1 through S50 — 646 Students)

| Specialization | Students | Cluster |
| :--- | :---: | :--- |
| Data Science and Big Data Analytics | 87 | Cluster 1 |
| Cyber Security and Blockchain Technology | 128 | Cluster 1 |
| Data Engineering for AI | 95 | Cluster 1 |
| Software Modelling and DevOps | 87 | Cluster 1 |
| Cloud Native Software Engineering | 62 | Cluster 1 |
| Cloud Infrastructure Design and Engineering | 57 | Cluster 1 |
| Distributed Ledger Analytics | 36 | Cluster 1 |
| Cloud and Edge Computing | 30 | Cluster 1 |
| Social and Digital Media Analytics | 26 | Cluster 1 |
| Blockchain Engineering for Web3 | 23 | Cluster 1 |
| Game Development and UX Design | 15 | Cluster 1 |

### Cluster 2 (Sections S51 through S100 — 512 Students)

| Specialization | Students | Cluster |
| :--- | :---: | :--- |
| AI for Computational Intelligence | 191 | Cluster 2 |
| AI Systems for Visual Intelligence | 171 | Cluster 2 |
| AI-Driven Language Technologies | 124 | Cluster 2 |
| AI-Driven Edge Architectures and Applications | 13 | Cluster 2 |
| AI and Autonomous Systems | 9 | Cluster 2 |
| Robotics and Automation | 4 | Cluster 2 |

---

## Complete Page Address Map

### Authentication
| View | Web Address | Purpose |
| :--- | :--- | :--- |
| **Sign-In** | `/KLEF/8-2/GBS.php` | Student login (ID + DOB or password) and admin login |
| **Reset Password** | `/reset-password.php` (`/reset-password`) | Password reset page |

### Student Portal
| View | Web Address | Purpose |
| :--- | :--- | :--- |
| **Dashboard** | `/KLEF/8-2/{id}/{name}/Academic-Overview.php` | Progress, credit summary, and counselor info |
| **Cluster** | `/KLEF/8-2/{id}/{name}/Cluster-Selection.php` | View specialization cohort (Cluster 1 or 2) |
| **Courses** | `/KLEF/8-2/{id}/{name}/Subject-Selection.php` | Select subjects across curricular buckets |
| **Faculty** | `/KLEF/8-2/{id}/{name}/Faculty-Preferences.php` | Rank 1st, 2nd, and 3rd choice professors |
| **Directory** | `/KLEF/8-2/{id}/{name}/Faculty-Directory.php` | Searchable staff directory with PDF download |
| **Summary** | `/KLEF/8-2/{id}/{name}/My-Preference.php` | Final review grid with PNG proof download |
| **Profile** | `/KLEF/8-2/{id}/{name}/My-Profile.php` | Personal info, masked PII reveal, and password management |

### Administrator Console
| View | Web Address | Purpose |
| :--- | :--- | :--- |
| **Admin** | `/KLEF/8-2/Admin/G-Bhaanu-Sai/Dashboard.php` | Overall registration stats and quick actions |
| **Students** | `/KLEF/8-2/Admin/G-Bhaanu-Sai/Students.php` | Search, create, edit, and reset passwords for 1,159 students |
| **Teachers** | `/KLEF/8-2/Admin/G-Bhaanu-Sai/Faculty.php` | Search and inspect 426 faculty assignments |
| **Buckets** | `/KLEF/8-2/Admin/G-Bhaanu-Sai/Buckets.php` | Configure academic bucket rules |
| **Catalog** | `/KLEF/8-2/Admin/G-Bhaanu-Sai/Courses.php` | View all 102 curriculum courses |
| **Reset Password** | `/KLEF/8-2/Admin/G-Bhaanu-Sai/ResetPassword.php` | Reset student passwords to Date of Birth |
| **Admin Profile** | `/KLEF/8-2/Admin/G-Bhaanu-Sai/Profile.php` | Administrator profile and password management |

### Developer Information
| View | Web Address | Purpose |
| :--- | :--- | :--- |
| **About Me** | `/KLEF/8-2/Developer/G-Bhaanu-Sai.php` | Developer portfolio and bio |

---

## API Reference

### Authentication (`/portal-api/auth`)
- **`GET /portal-api/auth`**: Returns `{ ok: true, user }` for the active `klef_portal_session` cookie, or `401` if unauthenticated.
- **`POST /portal-api/auth`**: Accepts `{ username, password }`. Validates 10-digit ID, verifies student DOB/custom password or admin credentials (`ADMIN_ID` / `ADMIN_PASSWORD`), and sets an 8-hour HttpOnly cookie.
- **`DELETE /portal-api/auth`**: Clears the active session cookie.

### Academic Catalog (`GET /portal-api/[resource]`)
| Endpoint | Query Parameters | Purpose |
| :--- | :--- | :--- |
| `GET /portal-api/clusters` | — | Returns all cluster definitions. |
| `GET /portal-api/specializations` | — | Returns all specialization tracks. |
| `GET /portal-api/buckets` | — | Returns curricular buckets (`C0`–`C8`). |
| `GET /portal-api/courses` | `bucketId`, `category`, `isCrt`, `search` | Returns filtered course catalog. |
| `GET /portal-api/course-details` | `code` (required) | Returns detailed metadata for a course. |
| `GET /portal-api/faculty` | `studentId`, `search`, `view=allocations` | Returns faculty list, student directory, or 682 allocations. |
| `GET /portal-api/allocations` | `courseCode` (required), `clusterId`, `component`, `sectionId` | Returns teaching allocations for a course. |

### Student Profile & Eligibility (`GET /portal-api/[resource]`)
| Endpoint | Auth / Isolation | Purpose |
| :--- | :--- | :--- |
| `GET /portal-api/student-profile`, `my-profile` | Student (self) / Admin (`403` on cross-student) | Returns student profile and cluster assignment. |
| `GET /portal-api/student-subjects`, `my-subjects` | Student (self) / Admin | Returns student's academic subjects. |
| `GET /portal-api/student-eligible-buckets`, `my-buckets` | Student (self) / Admin | Returns eligible curricular buckets. |
| `GET /portal-api/student-eligible-courses`, `my-electives` | Student (self) / Admin | Returns eligible courses for the student. |
| `GET /portal-api/my-faculty`, `my-sections`, `academic-audit-summary` | Student (self) / Admin | Returns eligible faculty, sections, and credit audit summary. |

### Course Selection & Faculty Preferences (`POST /portal-api/[resource]`)
- `POST /portal-api/student-selections` / `delete-subject-selection`
- `POST /portal-api/student-preferences` / `delete-faculty-preference`
- `POST /portal-api/student-section-selections`
- `POST /portal-api/finalize-preferences` / `reopen-preferences`

### PII Reveal & Password Management (`POST /portal-api/[resource]`)
- `POST /portal-api/reveal-student-credential`: Accepts `{ studentId, field }` (`aadhaar`, `apaar`, `parent_phone`, `counselor_mobile`, `mobile`). Enforces self-only access for students (`403` otherwise) and returns `{ ok: true, field, value }`.
- `POST /portal-api/student-password-status` / `student-set-password` / `student-reset-password`

### Administrator Operations (`/portal-api/[resource]`)
- `GET /portal-api/students`, `dashboard-stats`, `audit-logs` (returns `403` for student sessions).
- `POST /portal-api/student-create`, `student-update`, `student-delete`, `admin-change-password`.

---

## Authentication and Security

- **Signed Session Tokens (Server-Side, 8-Hour Expiration)**: `src/lib/portal-auth.js` signs session payloads with HMAC-SHA256 (`SESSION_SECRET`) and verifies signatures using `crypto.timingSafeEqual`. `POST /portal-api/auth` sets the `klef_portal_session` HttpOnly cookie with `maxAge: 28800` (8 hours) and `exp: Date.now() + 28800000`.
- **Cross-Student Isolation (Server-Side)**: Student sessions are bound to their authenticated `studentId`; requests for another student's profile, selections, or credentials return `403`.
- **Inactivity & Cross-Tab Enforcement (Client-Side)**: `PortalShell.jsx` enforces a 300-minute (5-hour) client-side student inactivity timeout (`isStudentTimedOut()`) and logs out duplicate student sessions across browser tabs via `klef-active-browser-student` in `localStorage`.
- **Parameterized SQL**: All SQLite queries in `src/lib/db/queries.js` and PostgreSQL queries in `src/lib/db/supabaseClient.js` use parameterized bindings.

---

## Technology Stack

| Technology | Version (`package.json`) | Purpose in Project |
| :--- | :--- | :--- |
| **Next.js** | `^16.4.6` | App Router, Turbopack dev/build, standalone server output, and `/portal-api/*` route handlers. |
| **React / React DOM** | `19.3.1` | Component rendering for student and admin portals. |
| **React Router** | `^8.5.2` | Client-side `.php` route matching in `src/portal/app/routes.jsx`. |
| **Tailwind CSS** | `^4.0.0` | Utility styling and responsive layout rules alongside modular CSS files. |
| **Node SQLite (`node:sqlite`)** | Built-in (`DatabaseSync`) | Fast local relational database for curriculum, allocations, and masked student records. |
| **PostgreSQL (`pg`)** | `^8.23.1` | Optional Supabase connection pooler for unmasked student PII and custom passwords. |
| **jsPDF & jspdf-autotable** | `^4.2.1` / `^5.0.9` | Client-side PDF generation for the Faculty Directory. |
| **html-to-image** | `1.11.13` | Client-side PNG receipt generation on My Preference. |
| **Lucide React** | `^0.468.0` | UI iconography across navigation, modals, and status badges. |
| **oxfmt** | `^0.73.0` | Code formatting via `npm run format`. |

---

## Repository Structure

```text
Academic-Registration-Portal-Y23/
├── public/
│   ├── assets/klef-logo.png          # Official KL University emblem
│   └── favicon.png                   # Browser tab icon
├── src/
│   ├── app/(frontend)/
│   │   ├── [...slug]/page.jsx        # Catch-all App Router entry point
│   │   ├── portal-api/               # Auth and unified [resource] API handlers
│   │   ├── styles/                   # Per-page and responsive CSS modules
│   │   ├── layout.jsx                # Root HTML layout
│   │   └── styles.css                # Global theme tokens and base styles
│   ├── lib/
│   │   ├── db/
│   │   │   ├── client.js             # SQLite initialization and seeding
│   │   │   ├── eligibilityEngine.js  # Cluster, bucket, and faculty matching logic
│   │   │   ├── optionSheetRules.json # Department section boundaries
│   │   │   ├── queries.js            # Parameterized SQLite queries
│   │   │   ├── schema.sql            # SQLite table and index definitions
│   │   │   └── supabaseClient.js     # Optional Supabase PostgreSQL pooler
│   │   └── portal-auth.js            # HMAC-SHA256 session signing and verification
│   └── portal/
│       ├── app/                      # App.jsx and routes.jsx
│       ├── components/               # Reusable layout, academic, and common UI
│       ├── pages/                    # Student pages and admin/ sub-pages
│       └── services/                 # Client API wrappers and roster helpers
├── docs/                             # Governance, accessibility, security, and license
├── next.config.mjs                   # Next.js configuration (standalone, redirects)
├── package.json                      # Dependencies and npm scripts
└── .env.example                      # Environment variable template
```

---

## Installation and Local Development

### Prerequisites
- **Node.js**: `v22.x` or `v24.x` LTS (required for built-in `node:sqlite`)
- **npm**: `v10.x` or higher
- **Git**: `v2.x` (with Git LFS if pulling `.data/academic_portal.sqlite`)

### Setup Steps

```bash
# 1. Clone the repository
git clone https://github.com/BhaanuG/Academic-Registration-Portal-Y23.git
cd Academic-Registration-Portal-Y23

# 2. Create your local environment file
cp .env.example .env.local

# 3. Install dependencies
npm install

# 4. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser (it automatically redirects to `/KLEF/8-2/GBS.php`).

---

## Environment Variables

| Variable | Purpose | Required | Example |
| :--- | :--- | :---: | :--- |
| `PORT` | Local HTTP server port | No | `3000` |
| `NEXT_PUBLIC_SITE_URL` | Public base URL for the portal | No | `http://localhost:3000` |
| `NODE_ENV` | Runtime environment mode | No | `development` |
| `ADMIN_ID` | Administrator login username | Yes (for Admin) | `8897337687` |
| `ADMIN_PASSWORD` | Administrator login password | Yes (for Admin) | `your_secure_admin_password_here` |
| `SESSION_SECRET` | HMAC-SHA256 key for signing session cookies | Recommended | `your_random_32_byte_secret` |
| `DATABASE_URL` | Supabase PostgreSQL pooler URI for confidential PII | No | `postgresql://postgres.your-project-ref:your-password@aws-0-region.pooler.supabase.com:5432/postgres` |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | No | `https://your-project-ref.supabase.co` |

---

## Testing, Formatting, and Build Verification

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Starts the Next.js development server. |
| `npm run build` | Compiles the production Next.js bundle (`next build` with `output: 'standalone'`). |
| `npm run start` | Runs the compiled production server. |
| `npm run format` | Formats source files using `oxfmt`. |

> **Note**: No automated unit or end-to-end test runner is currently configured in `package.json`. Production readiness is verified via `npm run build` and manual browser verification.

---

## Error Handling and Validation

- **Invalid Login Credentials**: `POST /portal-api/auth` validates that `username` matches `/^\d{10}$/` and returns `400` on malformed input or `401` on incorrect credentials.
- **Expired or Missing Sessions**: `verifySessionToken()` in `src/lib/portal-auth.js` checks HMAC-SHA256 signatures with `crypto.timingSafeEqual` and rejects expired `exp` timestamps.
- **Cross-Student & Admin Authorization**: `/portal-api/[resource]` returns `403` when a student session requests another student's profile, selections, or credentials, or accesses admin-only resources (`/portal-api/students`, `dashboard-stats`, `audit-logs`).
- **Database Connection Fallback**: If `DATABASE_URL` is missing or Supabase PostgreSQL times out, `src/lib/db/supabaseClient.js` logs a warning and returns `null`, allowing `/portal-api/reveal-student-credential` to fall back to masked SQLite data without crashing.

---

## Known Limitations

- **No Automated Test Suite**: `package.json` does not include a unit or E2E test script; regressions must be checked via `npm run build` and manual testing.
- **SQLite Concurrency**: Local persistence uses `node:sqlite` (`DatabaseSync`), which is suited for single-instance deployments rather than multi-region serverless writes.
- **TypeScript Build Errors Ignored**: `next.config.mjs` sets `typescript.ignoreBuildErrors: true`.

---

## Author and Developer

<table align="center">
  <tr>
    <td align="center">
      <a href="https://github.com/BhaanuG">
        <img src="https://github.com/BhaanuG.png" width="115px;" alt="Bhaanu Gali" style="border-radius: 50%; box-shadow: 0 4px 12px rgba(0,0,0,0.15);" /><br /><br />
        <b>Bhaanu G (Bhaanu Gali)</b>
      </a><br />
      Lead Developer & Systems Architect<br />
      <a href="mailto:Bhaanugali@gmail.com">Bhaanugali@gmail.com</a> &bull;
      <a href="mailto:2400030952@kluniversity.in">2400030952@kluniversity.in</a>
    </td>
  </tr>
</table>

<p align="center">
  Developed for and maintained under the academic governance of <b>Koneru Lakshmaiah Education Foundation (KLEF Deemed-to-be University)</b>.
</p>

---

## Project Documentation and Guidelines

- **[docs/LICENSE](docs/LICENSE)**: Legal terms under the MIT Open Source License.
- **[docs/CONTRIBUTING.md](docs/CONTRIBUTING.md)**: Rules and workflow for contributing to this repository.
- **[docs/CODE_OF_CONDUCT.md](docs/CODE_OF_CONDUCT.md)**: Community standards and reporting guidelines.
- **[docs/SECURITY.md](docs/SECURITY.md)**: How to privately report security concerns.
- **[docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md)**: Commitment to WCAG 2.1 AA accessibility standards.
