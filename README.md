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
  <code>Student ID / Reg No: 2400030952</code> &bull;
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

- [Project Overview](#project-overview)
- [Objectives and Scope](#objectives-and-scope)
- [Student Registration Workflow](#student-registration-workflow)
- [Core Capabilities](#core-capabilities)
- [System Architecture](#system-architecture)
- [Database Design and PII Protection](#database-design-and-pii-protection)
- [Cohort Metrics and Specialization Breakdown](#cohort-metrics-and-specialization-breakdown)
- [Complete Page Address Map](#complete-page-address-map)
- [API Reference](#api-reference)
- [Authentication and Security](#authentication-and-security)
- [Technology Stack](#technology-stack)
- [Repository Structure](#repository-structure)
- [Installation and Local Development](#installation-and-local-development)
- [Environment Variables](#environment-variables)
- [Testing, Formatting, and Build Verification](#testing-formatting-and-build-verification)
- [Known Limitations](#known-limitations)
- [Author and Developer](#author-and-developer)
- [Project Documentation and Guidelines](#project-documentation-and-guidelines)

---

## Project Overview

At KL University, over a thousand engineering students in the Y23 batch register each semester for core subjects, electives, and preferred faculty across lectures, practicals, and skill components. Traditional university registration portals frequently suffer from session timeouts, lost form state, accidental cross-department section selections, and lack of verifiable confirmation.

The **Academic Registration Portal (Y23)** is a full-stack Next.js web application built to replace that workflow with a deterministic, auto-saving registration platform. It guides students step-by-step through cohort verification, bucketed course selection, and ranked faculty preferences while enforcing institutional cluster boundaries (`Cluster 1` and `Cluster 2`) at both the UI and database query layers.

---

## Objectives and Scope

### Primary Objectives
- **Zero Data Loss**: Persist every subject selection and faculty ranking immediately on change via `/portal-api/[resource]`.
- **Deterministic Cohort Isolation**: Automatically bind each student to their specialization's assigned cluster (`Cluster-1` for Sections `S1–S50`, `Cluster-2` for Sections `S51–S100`) using `eligibilityEngine.js`.
- **Structured Faculty Ranking**: Collect 1st, 2nd, and 3rd preference rankings for lectures and linked lab/tutorial components instead of a first-come, first-served race.
- **Privacy-First PII Storage**: Store only masked identifiers in the local SQLite database while keeping unmasked confidential records in an optional, server-authenticated Supabase PostgreSQL pooler.

### Supported User Roles
| Role | Access Path | Capabilities |
| :--- | :--- | :--- |
| **Student** | `/KLEF/8-2/GBS.php` (Student ID + Date of Birth or Custom Password) | View academic overview, confirm cluster cohort, select courses across buckets, rank faculty preferences, download PDF/PNG receipts, manage profile & password. |
| **Administrator** | `/KLEF/8-2/GBS.php` (`ADMIN_ID` + `ADMIN_PASSWORD`) | Access `/KLEF/8-2/Admin/G-Bhaanu-Sai/Dashboard.php`, search/create/update/delete student records, reset student passwords to DOB, inspect faculty allocations, manage buckets and courses. |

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

### 1. Sign-In (`/KLEF/8-2/GBS.php`)
Students enter their 10-digit University Registration Number (for example, `2300030001`) and authenticate using their registered Date of Birth from the calendar picker, or their custom password if they have configured one in **My Profile**. Administrators can also reset a student's password back to their Date of Birth.

### 2. Academic Overview (`Academic-Overview.php`)
Right after signing in, students see their personalized dashboard:
- Selected credits versus required semester credits.
- Assigned faculty counselor's name, employee ID, masked contact mobile, and institutional email.
- University registration guidelines and progress milestones.

### 3. Cluster Confirmation (`Cluster-Selection.php`)
To balance classroom capacity, the department splits students into two cohorts based on specialization:
- **Cluster 1 (Sections S1 to S50):** Cloud Architecture, Data Science, Software Engineering, DevOps, Cybersecurity, and related tracks.
- **Cluster 2 (Sections S51 to S100):** Artificial Intelligence, Machine Learning, Robotics, Autonomous Systems, and related tracks.

The portal verifies the student's specialization and locks them into their assigned cluster, preventing cross-cluster timetable clashes.

### 4. Course Selection (`Subject-Selection.php`)
The curriculum is organized into curricular buckets (`C0` through `C8`), including:
- **Bucket C0:** Capstone Major Project
- **Bucket C1 & C2:** Open Electives
- **Bucket C3 & C4:** Professional Electives
- **Bucket C5 & C6:** Practical Skills and Audit Courses (Campus Recruitment Training, Ethics, and Constitution of India)

A live credit counter updates as subjects are selected so students stay within semester credit limits.

### 5. Ranking Preferred Teachers (`Faculty-Preferences.php`)
- For each selected subject, students submit **1st, 2nd, and 3rd choice professors** for lectures.
- When a student selects a lecture professor in a specific section (e.g., `S-58`), the portal resolves the laboratory and tutorial instructors tied to that section so sub-preferences (`A`, `B`, `C`) can be ranked consistently.

### 6. Saving and Getting Proof (`My-Preference.php`)
Students can review a consolidated summary of their selected subjects, sections, and faculty rankings:
- **Download PDF Directory:** Exports a formatted PDF of available faculty in their cohort using `jspdf` and `jspdf-autotable`.
- **Download PNG Receipt:** Generates a downloadable image card summarizing submitted preferences using `html-to-image`.

---

## Core Capabilities

- **Instant Auto-Save**: Every subject selection and faculty preference change is persisted immediately to SQLite via `/portal-api/[resource]` without requiring a final submit-all form.
- **7-Second Authenticated PII Reveal**: On **My Profile**, sensitive fields (Aadhaar, APAAR, Parent Contact, Counselor Mobile) are displayed in masked form and can be temporarily unmasked for 7 seconds via `POST /portal-api/reveal-student-credential`.
- **Administrative Console**: Staff can filter all 1,159 student profiles, inspect 426 faculty allocations, edit records, and reset student passwords.

---

## System Architecture

The application runs on **Next.js 16 (App Router)** with a client-side **React 19** portal mounted inside `src/app/(frontend)/[...slug]/page.jsx`. All `.php`-style routes are handled by `src/portal/app/routes.jsx`, while backend data and authentication are served through Next.js Route Handlers under `src/app/(frontend)/portal-api/`.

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

---

## Database Design and PII Protection

### Dual-Database Architecture
1. **Local SQLite (`node:sqlite` / `DatabaseSync`)**: Stored at `.data/academic_portal.sqlite` and initialized from `src/lib/db/schema.sql` via `src/lib/db/client.js`. Stores curriculum, buckets, courses, faculty, sections, allocations, student selections, and **masked** student records (`XXXX XXXX 4977`, `XXX-XXX-XXX-986`, `+91 987XX XX210`).
2. **Optional Supabase PostgreSQL (`pg`)**: Configured via `DATABASE_URL` in `.env.local` and queried through `src/lib/db/supabaseClient.js`. Stores unmasked confidential student PII and `student_custom_passwords`, falling back to local SQLite if `DATABASE_URL` is not configured.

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
| **Total Enrolled Students** | **1,159 Students** | Complete Y23 cohort roster in SQLite. |
| **Total Teaching Faculty** | **426 Teachers** | Professors, associate professors, and lab mentors. |
| **Classroom Allocations** | **682 Allocations** | Teaching assignments across lectures, practicals, and tutorials. |
| **Total Courses Offered** | **102 Courses** | Core subjects and electives across buckets. |
| **Curricular Buckets** | **9 Buckets (C0 to C8)** | Structured course groups required for degree completion. |
| **Specialization Tracks** | **17 Disciplines** | Distributed across Cluster 1 and Cluster 2. |
| **Section Groups** | **2 Clusters** | `Cluster 1` (Sections S1–S50: 646 students) and `Cluster 2` (Sections S51–S100: 512 students). |

### Cluster 1 (Sections S1 through S50 — 646 Students)
- Data Science and Big Data Analytics (87 students)
- Cyber Security and Blockchain Technology (128 students)
- Data Engineering for AI (95 students)
- Software Modelling and DevOps (87 students)
- Cloud Native Software Engineering (62 students)
- Cloud Infrastructure Design and Engineering (57 students)
- Distributed Ledger Analytics (36 students)
- Cloud and Edge Computing (30 students)
- Social and Digital Media Analytics (26 students)
- Blockchain Engineering for Web3 (23 students)
- Game Development and UX Design (15 students)

### Cluster 2 (Sections S51 through S100 — 512 Students)
- AI for Computational Intelligence (191 students)
- AI Systems for Visual Intelligence (171 students)
- AI-Driven Language Technologies (124 students)
- AI-Driven Edge Architectures and Applications (13 students)
- AI and Autonomous Systems (9 students)
- Robotics and Automation (4 students)

---

## Complete Page Address Map

All portal views use clean `.php`-style addresses routed through `src/portal/app/routes.jsx`:

| View | Web Address | Audience | Purpose |
| :--- | :--- | :--- | :--- |
| **Sign-In** | `/KLEF/8-2/GBS.php` | Students & Staff | Login with student ID + Date of Birth or password |
| **Dashboard** | `/KLEF/8-2/{id}/{name}/Academic-Overview.php` | Students | Progress, credit summary, and counselor info |
| **Cluster** | `/KLEF/8-2/{id}/{name}/Cluster-Selection.php` | Students | View specialization cohort (Cluster 1 or 2) |
| **Courses** | `/KLEF/8-2/{id}/{name}/Subject-Selection.php` | Students | Select subjects across curricular buckets |
| **Faculty** | `/KLEF/8-2/{id}/{name}/Faculty-Preferences.php` | Students | Rank 1st, 2nd, and 3rd choice professors |
| **Directory** | `/KLEF/8-2/{id}/{name}/Faculty-Directory.php` | Students | Searchable staff directory with PDF download |
| **Summary** | `/KLEF/8-2/{id}/{name}/My-Preference.php` | Students | Final review grid with PNG proof download |
| **Profile** | `/KLEF/8-2/{id}/{name}/My-Profile.php` | Students | Personal info, masked PII reveal, and password management |
| **Admin** | `/KLEF/8-2/Admin/G-Bhaanu-Sai/Dashboard.php` | Staff / Admin | Overall registration stats and quick actions |
| **Students** | `/KLEF/8-2/Admin/G-Bhaanu-Sai/Students.php` | Staff / Admin | Search and edit all 1,159 student records |
| **Teachers** | `/KLEF/8-2/Admin/G-Bhaanu-Sai/Faculty.php` | Staff / Admin | Search and inspect 426 faculty assignments |
| **Buckets** | `/KLEF/8-2/Admin/G-Bhaanu-Sai/Buckets.php` | Staff / Admin | Configure academic bucket rules |
| **Catalog** | `/KLEF/8-2/Admin/G-Bhaanu-Sai/Courses.php` | Staff / Admin | View all 102 curriculum courses |
| **About Me** | `/KLEF/8-2/Developer/G-Bhaanu-Sai.php` | Everyone | Developer portfolio and bio |

---

## API Reference

Backend endpoints are served under `/portal-api/`:

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/portal-api/auth` | Public | Authenticates student (ID + DOB or custom password) or admin (`ADMIN_ID` + `ADMIN_PASSWORD`) and sets `klef_portal_session` cookie. |
| `DELETE` | `/portal-api/auth` | Session | Clears the active session cookie. |
| `GET` | `/portal-api/clusters`, `specializations`, `buckets`, `courses`, `course-details`, `faculty`, `allocations` | Public / Session | Returns curriculum, course catalog, and faculty allocation data. |
| `GET` | `/portal-api/student-profile`, `my-profile`, `my-subjects`, `my-buckets`, `my-electives`, `my-faculty`, `my-sections` | Student / Admin | Returns student-specific profile, eligible buckets, and faculty options (cross-student access blocked with `403`). |
| `GET` | `/portal-api/students`, `dashboard-stats`, `audit-logs` | Admin | Administrative queries (students receive `403 Unauthorized`). |
| `POST` | `/portal-api/student-selections`, `student-preferences`, `student-section-selections`, `finalize-preferences`, `reopen-preferences` | Student / Admin | Persists course selections, faculty rankings, and finalization status. |
| `POST` | `/portal-api/reveal-student-credential` | Student (self) / Admin | Returns unmasked `aadhaar`, `apaar`, `parent_phone`, `counselor_mobile`, or `mobile` from Supabase/SQLite. |
| `POST` | `/portal-api/student-set-password`, `student-reset-password`, `student-update`, `student-create`, `student-delete` | Student (self) / Admin | Manages student custom passwords and admin CRUD operations. |

---

## Authentication and Security

- **Signed Session Tokens**: `src/lib/portal-auth.js` signs session payloads with HMAC-SHA256 (`SESSION_SECRET`) and verifies signatures using `crypto.timingSafeEqual` to prevent timing side-channel attacks.
- **Cross-Student Isolation**: Student sessions are bound to their authenticated `studentId`; requests for another student's profile, selections, or credentials return `403`.
- **Inactivity & Cross-Tab Enforcement**: `PortalShell.jsx` enforces a 300-minute (5-hour) student inactivity timeout and logs out duplicate student sessions across browser tabs via `klef-active-browser-student` in `localStorage`.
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
      Student ID: <code>2400030952</code><br />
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
