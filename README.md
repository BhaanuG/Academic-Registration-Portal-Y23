# KLEF Academic Registration Portal (Y23 · CSE-2)

A planning portal for the Y23 batch of **CSE-2, Koneru Lakshmaiah Education Foundation (KL University)**. It is in **Fourth Year · Semester 8 (2026–27 EVEN)**. Students see the courses assigned to them, choose their electives and rank the lecturers they would like, and the department sees everyone's choices in one place **before the official registration in ERP**.

> This portal does not register anyone. The real registration happens in the university ERP. What students choose here is a projection they can refer to when ERP opens.

**Live portal:** <https://y23cse2registrations.klef.me/4-2/GBS.php>
**Repository:** <https://github.com/BhaanuG/Academic-Registration-Portal-Y23>

## Documents

| Read this | For |
| --- | --- |
| [Student guide](docs/STUDENT_GUIDE.md) | Signing in, changing the password, making and finalizing choices |
| [Administrator guide](docs/ADMIN_GUIDE.md) | Students, clusters, faculty allocations, courses, imports, exports and passwords |
| [Architecture](docs/ARCHITECTURE.md) | How the parts fit together, and a map of the source code |
| [Logic](docs/LOGIC.md) | Every rule: passwords, buckets and electives, sections, saving, import and export |
| [Design](docs/DESIGN.md) | Colours, type, layout, screen sizes and components |
| [API reference](docs/API.md) | Every endpoint, who may call it and what it returns |
| [Database](docs/DATABASE.md) | Every collection and field |
| [Deployment](docs/DEPLOYMENT.md) | Vercel, MongoDB Atlas, environment variables, data scripts, problems and fixes |
| [Testing](docs/TESTING.md) | Running the tests and what they cover |
| [Contributing](docs/CONTRIBUTING.md) | Setting up, conventions and pull requests |
| [Security policy](docs/SECURITY.md) | How accounts and data are protected, and reporting a problem |
| [Accessibility](docs/ACCESSIBILITY.md) | What is supported and known gaps |
| [Code of conduct](docs/CODE_OF_CONDUCT.md) | How we treat each other |
| [License](docs/LICENSE) | MIT |

## What it does

### For students

| Page | What it is for |
| --- | --- |
| Academic Overview | Enrolment details, the faculty counsellor, buckets and courses |
| Cluster Selection | Shows the student's cluster and section range. It cannot be changed. |
| Course Selection | One course, or *None of the above*, for each bucket. Prescribed courses are shown as they are; electives list the options assigned to the student. The credit total is shown against 25. |
| Faculty Preferences | Three lecturers in order for the main component of each course, then a ranking under each of them for the other components |
| Faculty Directory | Who teaches the student's courses, with search and filters. PDFs of the student's own list or the entire directory. |
| My Preference | All choices on one page, with a PNG download, and **Finalize** / **Reopen** |
| My Profile | Personal details (Aadhaar and APAAR masked, revealed on request) and changing the password |

Choices save by themselves. If the portal is open in two tabs, an older tab cannot overwrite newer choices. If a chosen course or lecturer is later removed, that choice becomes *pending* and the student chooses again.

### For administrators

| Page | What it is for |
| --- | --- |
| Dashboard | Totals and breakdowns, recently updated students, quick actions, bulk export and import, import history |
| Students List, Faculty List, Course Buckets, Course Catalog | Search, filter, add, edit and delete records |
| Reset Password | Put a student back on their first password, or look up a student's sign-in details with *Login with Student ID* |
| Admin Accounts | Add, edit, reset and remove administrators |
| My Profile | The admin's own details and password |

### What is specific to Y23

- **Assigned buckets and courses.** Each student has their own assignments. The eligibility engine (`src/lib/academic.js`) works out which buckets they have, which courses they may pick, and which sections and lecturers apply.
- **Option sheet.** `src/lib/optionSheetRules.json` gives the prescribed sections for each of the 29 specializations, and for CRT, Non-CRT and placed students.
- **Clusters.** Cluster 1 is sections S1–S50 and Cluster 2 is S51–S100. A student whose cluster is still *pending institutional verification* can read every page but cannot save a choice.
- **Faculty allocations** by course, section and component. A single section shows its lecturers as confirmed; a range shows them as options.
- **Finalize and reopen.** A finalized registration refuses changes until it is reopened.
- **Privacy.** Aadhaar and APAAR are stored in full and shown as their last four digits. The full number is revealed only to the student or an administrator.

## Technology

| Part | Used |
| --- | --- |
| Framework | [Next.js 16](https://nextjs.org) (App Router) and React 19 |
| Pages inside the portal | React Router 8, as a single-page app |
| Styling | Tailwind CSS 4 and the portal's own stylesheets |
| Icons | Lucide |
| Database | MongoDB Atlas, with the official `mongodb` driver |
| Sign-in | Signed `httpOnly` cookies and scrypt password hashes, using Node's built-in `crypto` |
| Downloads | jsPDF with jspdf-autotable (PDF) and html-to-image (PNG); CSV needs no library |
| Hosting | Vercel and MongoDB Atlas (see [Deployment](docs/DEPLOYMENT.md)) |

## Run it on your computer

You need **Node.js 20.9 or newer** (the project's `.mise.toml` pins 24.22.1) and a MongoDB database: a free Atlas cluster, or MongoDB installed locally.

```bash
git clone https://github.com/BhaanuG/Academic-Registration-Portal-Y23.git
cd Academic-Registration-Portal-Y23
npm install
cp .env.example .env      # then fill it in
npm run dev               # http://localhost:3000
```

| Variable | Needed | What it is |
| --- | --- | --- |
| `MONGODB_URI` | Yes | The connection string from Atlas. **No quotes around it in Vercel.** |
| `MONGODB_DB` | No | Database name. Default: `academic_registration` |
| `SESSION_SECRET` | Yes | At least 32 random characters: `openssl rand -hex 32` |
| `DATABASE_URL` | No | Only for `scripts/import-supabase.mjs`, the one-time copy from the old Supabase database |

An empty database has no accounts. [Deployment](docs/DEPLOYMENT.md#the-first-administrator) shows how to create the first administrator. Use invented data while developing, never real student records.

### Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm start` | Runs the production build |
| `npm test` | 29 API and engine tests against a temporary database ([details](docs/TESTING.md)) |
| `npm run format` | Formats the code |
| `npm run count` | Updates the counts at the end of this page |
| `npm run import-supabase` | One-time copy of private details from the old Supabase database |
| `node --env-file=.env scripts/fold-registrations.mjs --write` | Folds the three older per-row tables into one registration per student |
| `node --env-file=.env scripts/reset-admin.mjs <admin ID>` | New password for an administrator who is locked out |

## Project layout

```text
├── docs/                     Documentation
├── public/                   Logos, icon and the preview image for shared links
├── scripts/                  Data scripts, administrator password reset, code counts
├── src/
│   ├── app/(frontend)/       Next.js: page shell, stylesheets and the API
│   │   └── portal-api/       auth/route.js and [resource]/route.js
│   ├── lib/                  Server code: database, sessions, passwords, rate limits, eligibility, validation
│   └── portal/               The portal itself
│       ├── app/              Routes
│       ├── components/       Shared parts: dropdowns, dialogs, header, footer
│       ├── context/          Who is signed in
│       ├── hooks/            Messages and lookups
│       ├── pages/            Student pages, sign-in, and admin pages in pages/admin/
│       ├── services/         Loading and saving data, downloads
│       └── utils/            Addresses and validation rules
└── tests/                    API and engine tests, with a snapshot of the engine's output
```

[Architecture](docs/ARCHITECTURE.md#source-map) describes the files one by one.

## Security in short

- Every page of data needs a signed-in account, and every action is checked on the server.
- Passwords are stored as salted scrypt hashes. **Administrators can also see the password a student chose**, from a separate encrypted copy; students are told so where they change it. A student's first password is their mobile number until they change it.
- Sign-ins and requests are limited per account and per network. Writes from other websites are refused.
- Student data never belongs in this repository.

Found a problem? Please report it [privately](docs/SECURITY.md#reporting-a-problem), not as a public issue.

## Codebase Granular Character, Word, File & Line Counts

Counted by `npm run count`. Words are separated by spaces or line breaks; characters include both.

<!-- counts:start -->

**144 files** are tracked besides this README: 140 text files and 4 images.

| Total | Files | Lines | Words | Characters |
| --- | ---: | ---: | ---: | ---: |
| All text files | 140 | 49,768 | 136,341 | 1,516,631 |
| Without the generated `package-lock.json` | 139 | 46,650 | 130,813 | 1,410,016 |

### By area

| Area | Files | Lines | Words | Characters |
| --- | ---: | ---: | ---: | ---: |
| Pages and components (`src/portal`) | 50 | 9,705 | 31,095 | 445,790 |
| Styles (`src/app/**/*.css`) | 23 | 14,299 | 29,401 | 290,476 |
| API and page shell (`src/app`) | 8 | 951 | 5,031 | 42,902 |
| Server library (`src/lib`) | 9 | 2,037 | 7,726 | 73,568 |
| Tests (`tests`) | 10 | 17,570 | 40,983 | 445,332 |
| Scripts (`scripts`) | 4 | 219 | 1,187 | 10,323 |
| Documentation (`docs`) | 14 | 1,457 | 14,122 | 87,664 |
| `package-lock.json` (generated) | 1 | 3,118 | 5,528 | 106,615 |
| Configuration and other | 21 | 412 | 1,268 | 13,961 |

### By file type

| Type | Files | Lines | Words | Characters |
| --- | ---: | ---: | ---: | ---: |
| `.jsx` | 42 | 8,981 | 27,060 | 349,930 |
| `.js` | 26 | 2,979 | 15,403 | 193,716 |
| `.css` | 23 | 14,299 | 29,401 | 290,476 |
| `.mjs` | 14 | 1,418 | 8,837 | 83,510 |
| `.md` | 13 | 1,436 | 13,946 | 86,544 |
| `.json` | 10 | 20,396 | 40,590 | 501,171 |
| `no extension` | 10 | 243 | 1,040 | 10,754 |
| `.example` | 1 | 13 | 57 | 482 |
| `.toml` | 1 | 3 | 7 | 48 |

<details>
<summary><strong>Every file</strong></summary>

| File | Lines | Words | Characters |
| --- | ---: | ---: | ---: |
| `.env.example` | 13 | 57 | 482 |
| `.figma/make/analyze-routes` | 4 | 9 | 70 |
| `.figma/make/deploy` | 6 | 15 | 117 |
| `.figma/make/deploy-preview` | 6 | 15 | 125 |
| `.figma/make/deploy.json` | 3 | 4 | 37 |
| `.figma/make/dev` | 14 | 113 | 723 |
| `.figma/make/dev.json` | 9 | 11 | 114 |
| `.figma/make/format` | 4 | 10 | 63 |
| `.figma/make/install` | 4 | 8 | 73 |
| `.figma/make/langserver` | 3 | 11 | 106 |
| `.figma/make/site.json` | 1 | 1 | 3 |
| `.figma/make/template-transition.json` | 6 | 10 | 205 |
| `.gitattributes` | 146 | 600 | 7,728 |
| `.gitignore` | 35 | 83 | 629 |
| `.mise.toml` | 3 | 7 | 48 |
| `docs/ACCESSIBILITY.md` | 32 | 369 | 2,093 |
| `docs/ADMIN_GUIDE.md` | 117 | 1,147 | 6,587 |
| `docs/API.md` | 189 | 1,591 | 9,894 |
| `docs/ARCHITECTURE.md` | 131 | 1,198 | 8,433 |
| `docs/CODE_OF_CONDUCT.md` | 47 | 354 | 2,199 |
| `docs/CONTRIBUTING.md` | 44 | 404 | 2,637 |
| `docs/DATABASE.md` | 147 | 1,205 | 7,502 |
| `docs/DEPLOYMENT.md` | 121 | 978 | 6,554 |
| `docs/DESIGN.md` | 134 | 1,240 | 7,705 |
| `docs/LICENSE` | 21 | 176 | 1,120 |
| `docs/LOGIC.md` | 298 | 3,299 | 19,782 |
| `docs/SECURITY.md` | 75 | 966 | 5,860 |
| `docs/STUDENT_GUIDE.md` | 50 | 578 | 3,566 |
| `docs/TESTING.md` | 51 | 617 | 3,732 |
| `jsconfig.json` | 11 | 21 | 215 |
| `next.config.mjs` | 54 | 120 | 1,192 |
| `oxfmt.config.js` | 8 | 16 | 161 |
| `package-lock.json` | 3,118 | 5,528 | 106,615 |
| `package.json` | 39 | 82 | 1,035 |
| `postcss.config.mjs` | 8 | 17 | 144 |
| `scripts/count-code.mjs` | 77 | 438 | 3,619 |
| `scripts/fold-registrations.mjs` | 91 | 407 | 3,855 |
| `scripts/import-supabase.mjs` | 35 | 256 | 2,146 |
| `scripts/reset-admin.mjs` | 16 | 86 | 703 |
| `src/app/(frontend)/.figma/make/[asset]/route.js` | 34 | 98 | 883 |
| `src/app/(frontend)/PortalMount.jsx` | 7 | 15 | 121 |
| `src/app/(frontend)/[...slug]/page.jsx` | 5 | 13 | 113 |
| `src/app/(frontend)/layout.jsx` | 103 | 247 | 3,139 |
| `src/app/(frontend)/not-found.jsx` | 18 | 59 | 591 |
| `src/app/(frontend)/page.jsx` | 5 | 13 | 105 |
| `src/app/(frontend)/portal-api/[resource]/route.js` | 659 | 3,896 | 32,247 |
| `src/app/(frontend)/portal-api/auth/route.js` | 120 | 690 | 5,703 |
| `src/app/(frontend)/styles.css` | 6,142 | 11,601 | 110,199 |
| `src/app/(frontend)/styles/academic-overview.css` | 204 | 532 | 5,014 |
| `src/app/(frontend)/styles/admin-dashboard.css` | 211 | 551 | 5,660 |
| `src/app/(frontend)/styles/admin-faculty-buckets.css` | 55 | 103 | 1,295 |
| `src/app/(frontend)/styles/admin-profile.css` | 356 | 636 | 6,599 |
| `src/app/(frontend)/styles/admin-reset-password.css` | 552 | 1,007 | 10,472 |
| `src/app/(frontend)/styles/admin-shell.css` | 780 | 1,648 | 16,878 |
| `src/app/(frontend)/styles/admin-students.css` | 546 | 1,045 | 10,792 |
| `src/app/(frontend)/styles/admin-y24.css` | 49 | 115 | 1,092 |
| `src/app/(frontend)/styles/clean-popup-modal.css` | 313 | 853 | 8,223 |
| `src/app/(frontend)/styles/cluster-selection.css` | 327 | 725 | 6,515 |
| `src/app/(frontend)/styles/developer-page.css` | 390 | 992 | 8,938 |
| `src/app/(frontend)/styles/faculty-directory.css` | 134 | 389 | 3,968 |
| `src/app/(frontend)/styles/faculty-preferences.css` | 657 | 1,270 | 12,899 |
| `src/app/(frontend)/styles/guidelines-modal.css` | 230 | 625 | 5,956 |
| `src/app/(frontend)/styles/modal-positioning.css` | 183 | 519 | 5,091 |
| `src/app/(frontend)/styles/motion-interactions.css` | 338 | 660 | 8,974 |
| `src/app/(frontend)/styles/my-preferences.css` | 632 | 1,487 | 14,397 |
| `src/app/(frontend)/styles/platform-responsive.css` | 413 | 927 | 9,690 |
| `src/app/(frontend)/styles/portal-shell.css` | 721 | 1,574 | 15,664 |
| `src/app/(frontend)/styles/select.css` | 128 | 284 | 2,708 |
| `src/app/(frontend)/styles/student-profile.css` | 221 | 410 | 4,500 |
| `src/app/(frontend)/styles/subject-selection.css` | 717 | 1,448 | 14,952 |
| `src/lib/academic.js` | 565 | 2,642 | 24,526 |
| `src/lib/db.js` | 66 | 293 | 2,437 |
| `src/lib/make-custom-code.jsx` | 79 | 208 | 2,014 |
| `src/lib/make-site-settings.js` | 7 | 19 | 210 |
| `src/lib/optionSheetRules.json` | 756 | 1,531 | 19,622 |
| `src/lib/passwords.js` | 92 | 587 | 4,729 |
| `src/lib/portal-auth.js` | 65 | 318 | 2,598 |
| `src/lib/rate-limit.js` | 72 | 495 | 3,282 |
| `src/lib/records.js` | 335 | 1,633 | 14,150 |
| `src/portal/app/App.jsx` | 30 | 69 | 667 |
| `src/portal/app/routes.jsx` | 228 | 785 | 8,921 |
| `src/portal/components/academic/PreferenceSelect.jsx` | 96 | 318 | 3,556 |
| `src/portal/components/academic/RegistrationGuidelinesModal.jsx` | 132 | 391 | 5,223 |
| `src/portal/components/common/Brand.jsx` | 22 | 54 | 598 |
| `src/portal/components/common/OverlayPortal.jsx` | 81 | 254 | 2,332 |
| `src/portal/components/common/PageHeading.jsx` | 12 | 33 | 412 |
| `src/portal/components/common/PasswordInput.jsx` | 37 | 106 | 1,112 |
| `src/portal/components/common/PasswordRules.jsx` | 17 | 66 | 567 |
| `src/portal/components/common/PasswordSupportModal.jsx` | 98 | 322 | 4,262 |
| `src/portal/components/common/Select.jsx` | 183 | 871 | 7,793 |
| `src/portal/components/common/logoBase64.js` | 1 | 5 | 63,298 |
| `src/portal/components/layout/PortalFooter.jsx` | 13 | 48 | 431 |
| `src/portal/components/layout/PortalShell.jsx` | 112 | 338 | 3,905 |
| `src/portal/context/AuthContext.jsx` | 84 | 318 | 3,091 |
| `src/portal/hooks/useAuth.js` | 8 | 33 | 259 |
| `src/portal/hooks/useAutoClear.js` | 11 | 53 | 399 |
| `src/portal/hooks/useFaculty.js` | 6 | 26 | 247 |
| `src/portal/pages/AcademicOverview.jsx` | 184 | 641 | 8,283 |
| `src/portal/pages/Admin.jsx` | 481 | 1,331 | 15,913 |
| `src/portal/pages/ClusterSelection.jsx` | 142 | 449 | 5,483 |
| `src/portal/pages/Developer.jsx` | 157 | 1,242 | 10,859 |
| `src/portal/pages/FacultyDirectory.jsx` | 502 | 1,642 | 19,653 |
| `src/portal/pages/FacultyPreferences.jsx` | 727 | 2,301 | 32,699 |
| `src/portal/pages/Login.jsx` | 132 | 390 | 4,947 |
| `src/portal/pages/MyPreferences.jsx` | 394 | 1,307 | 16,141 |
| `src/portal/pages/MyProfile.jsx` | 482 | 1,333 | 19,163 |
| `src/portal/pages/SubjectSelection.jsx` | 576 | 1,544 | 21,636 |
| `src/portal/pages/admin/AdminPresence.jsx` | 34 | 130 | 1,390 |
| `src/portal/pages/admin/AdminProfilePage.jsx` | 444 | 997 | 15,514 |
| `src/portal/pages/admin/AdminsPage.jsx` | 68 | 207 | 3,074 |
| `src/portal/pages/admin/BucketsPage.jsx` | 453 | 1,104 | 16,520 |
| `src/portal/pages/admin/BulkDataPanel.jsx` | 175 | 749 | 8,249 |
| `src/portal/pages/admin/CoursesPage.jsx` | 510 | 1,277 | 19,211 |
| `src/portal/pages/admin/DashboardPage.jsx` | 255 | 760 | 10,088 |
| `src/portal/pages/admin/FacultyPage.jsx` | 599 | 1,580 | 22,073 |
| `src/portal/pages/admin/RecordModal.jsx` | 162 | 513 | 6,541 |
| `src/portal/pages/admin/ResetPasswordPage.jsx` | 299 | 747 | 10,878 |
| `src/portal/pages/admin/StudentLoginDialog.jsx` | 134 | 491 | 5,876 |
| `src/portal/pages/admin/StudentsPage.jsx` | 709 | 1,797 | 26,786 |
| `src/portal/pages/admin/adminConfig.js` | 126 | 505 | 4,672 |
| `src/portal/pages/admin/bulkExport.js` | 111 | 624 | 5,696 |
| `src/portal/pages/admin/bulkImport.js` | 107 | 705 | 5,386 |
| `src/portal/services/academicData.js` | 208 | 1,022 | 8,711 |
| `src/portal/services/facultyService.js` | 6 | 33 | 277 |
| `src/portal/services/registrationService.js` | 140 | 688 | 5,133 |
| `src/portal/services/request.js` | 15 | 95 | 648 |
| `src/portal/services/studentData.js` | 32 | 131 | 1,043 |
| `src/portal/utils/routes.js` | 67 | 194 | 2,394 |
| `src/portal/utils/validation.js` | 103 | 476 | 3,780 |
| `tests/e2e.test.mjs` | 891 | 6,118 | 59,456 |
| `tests/engine.test.mjs` | 33 | 180 | 1,910 |
| `tests/fixtures/engine-snapshot.json` | 16,418 | 33,344 | 372,634 |
| `tests/index.js` | 15 | 126 | 847 |
| `tests/support/engine-seed.mjs` | 105 | 601 | 5,497 |
| `tests/support/harness.mjs` | 68 | 377 | 3,053 |
| `tests/support/hooks.mjs` | 23 | 140 | 1,260 |
| `tests/support/mock-headers.mjs` | 11 | 59 | 412 |
| `tests/support/mock-server.mjs` | 4 | 30 | 183 |
| `tests/support/register.mjs` | 2 | 8 | 80 |
| `tsconfig.json` | 35 | 58 | 691 |
| `public/assets/klef-logo.png` | image | – | 47,429 bytes |
| `public/favicon.ico` | image | – | 404,148 bytes |
| `public/favicon.png` | image | – | 404,148 bytes |
| `public/klef-official-logo.png` | image | – | 47,429 bytes |

</details>

<!-- counts:end -->

## People

Designed and developed by **G. Bhaanu Sai** ([@BhaanuG](https://github.com/BhaanuG)).

Released under the [MIT License](docs/LICENSE). The KL University and CSE-2 names and logos belong to the university and are not covered by it.
