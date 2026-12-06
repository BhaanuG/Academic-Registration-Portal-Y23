# Architecture

[← README](../README.md) · See also: [Logic](LOGIC.md) · [Design](DESIGN.md) · [API](API.md) · [Database](DATABASE.md) · [Security](SECURITY.md) · [Deployment](DEPLOYMENT.md)

## Overview

```mermaid
flowchart LR
  B[Browser<br/>React single-page app] -->|ready-made page| E[Hosting edge]
  B -->|/portal-api, JSON| F[Next.js route handlers<br/>on Vercel]
  F --> L[src/lib<br/>sessions, limits, eligibility, validation]
  L --> M[(MongoDB Atlas)]
```

- **The page is the same for everyone** and holds no data, so it is built once and served from the nearest location.
- **All data comes from the API** under `/portal-api`, after sign-in.
- **The server decides everything that matters.** Checks in the browser are there to help the user, not to protect data.
- **The eligibility engine is pure.** `src/lib/academic.js` works on tables that were read once per request and never touches the database itself, so the same rules serve the student pages, the faculty directory and the tests.

## Addresses

| Address | Page |
| --- | --- |
| `/4-2/GBS.php` | Sign in. `/` and `/login` redirect here (`next.config.mjs`); unknown addresses also lead here. |
| `/4-2/<student ID>/<name>/Student/<page>.php` | Student pages: `Academic-Overview`, `Cluster-Selection`, `Subject-Selection`, `Faculty-Preferences`, `Faculty-Directory`, `My-Preference`, `My-Profile` |
| `/4-2/<student ID>/<name>/Student/Subject-Selection/<bucket no>/<bucket code>.php` | One bucket of course selection |
| `/4-2/<student ID>/<name>/Student/Faculty-Preferences/<bucket no>/<bucket code>/<course>/<course code>.php` | Faculty preferences for one bucket and course |
| `/4-2/Admin/G-Bhaanu-Sai/<page>.php` | Admin pages: `Dashboard`, `Students`, `Faculty`, `Buckets`, `Courses`, `Reset-Password`, `Admins`, `My-Profile` |
| `/4-2/Developer/G-Bhaanu-Sai.php` | About the developer |
| `/8-2/<student ID>/<name>/Student/...`, `/4-2/<student ID>/<name>/<page>.php` | Older student links: redirect to the `/4-2/.../Student/...` address |

`.php` is only part of the name; there is no PHP. The name in a student address is decoration. Only the ID counts, and it must be the signed-in student. Student and admin addresses are checked again by the API, so a page address cannot reveal anything by itself.

## Signing in

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as POST /portal-api/auth
  participant D as Database
  B->>A: ID and password
  par at the same time
    A->>D: count the attempt
    A->>D: find the admin and the student with this ID
  end
  A->>A: compare with the scrypt hash
  A->>D: load tables, the student, saved choices
  A-->>B: session cookie and everything the portal needs
  A->>D: clear this account's failed-attempt counters
```

One request opens the portal. Coming back later, `GET /portal-api/auth` returns the same data if the cookie is still valid. The student's bootstrap includes the student profile, all active buckets and courses, every active lecturer, every allocation and the saved registration.

## Saving choices

`src/portal/services/registrationService.js` saves half a second after the last change.

- Each open page has a random `writer` name and counts its saves in `seq`. It also sends the version it started from (`base`).
- The server replaces only that version or an earlier save by the same page. Anything else means another tab or device saved in between, and the answer is `409`.
- Moving between pages stores the last page (`lastRoute`) but does not make a new version.
- `cleanRegistration` in `src/lib/records.js` drops anything that no longer applies, on saving **and** on reading. That is why a removed course or lecturer shows as pending.
- Finalizing locks the registration. A locked registration refuses any change until it is reopened.

## Sections and clusters

Each student belongs to one cluster. The cluster decides which sections they can be placed in.

- **Cluster 1** is sections `S-1` to `S-50`; **Cluster 2** is `S-51` to `S-100`. The Cluster Selection page states these ranges.
- A student whose cluster is not yet verified (`UNVERIFIED`) can read every page, but cannot save any choice.
- `getOptionSheetSectionRange` in `src/lib/academic.js` reads `src/lib/optionSheetRules.json`, which gives the sections prescribed for each specialization. That data overrides the sections stored for the student (see [Logic](LOGIC.md#4-sections-and-the-option-sheet)).

## Source map

### `src/app/(frontend)`: Next.js

| File | Purpose |
| --- | --- |
| `layout.jsx` | HTML shell, fonts, title and link preview |
| `page.jsx`, `[...slug]/page.jsx`, `PortalMount.jsx` | Every address shows the single-page app |
| `not-found.jsx` | Page for addresses outside the app |
| `portal-api/auth/route.js` | Sign in, sign out, change your own password, admin resets of students and admins |
| `portal-api/[resource]/route.js` | Records, bulk import and export data, registrations, reveals, dashboard statistics |
| `[resource]/route.js` → `GET student-profile`, `student-subjects`, `student-eligible-buckets`, `faculty?studentId=` | What a student sees about their own assignments |
| `styles.css`, `styles/*.css` | Stylesheets, one per area. `platform-responsive.css` adapts them to screen sizes. |
| `.figma/make/site.json` | Site settings from the design tool (title, description, and an optional analytics ID; currently empty) |

### `src/lib`: server only

| File | Purpose |
| --- | --- |
| `db.js` | One shared connection; creates the rate-limit index; turns errors into JSON answers |
| `academic.js` | Reference tables and the eligibility engine: buckets, eligible courses, sections, faculty mapping, directory, dashboard statistics |
| `optionSheetRules.json` | Prescribed section ranges for each of the 29 specializations (14 in Cluster 1, 15 in Cluster 2) |
| `records.js` | Validation and translation between forms, stored documents and screens; `cleanRegistration` |
| `portal-auth.js` | Creates and checks session cookies; `requireAccount(role)` |
| `passwords.js` | Hashing, first passwords, the encrypted copy of a chosen password, and who may read it |
| `rate-limit.js` | Counters in the database |
| `make-site-settings.js`, `make-custom-code.jsx` | Support for the site settings the project began with |

### `src/portal`: the app

| Folder or file | Purpose |
| --- | --- |
| `app/routes.jsx` | Addresses, and the student page wrapper that autosaves choices |
| `context/AuthContext.jsx` | Who is signed in; loads the data before any page is shown; shows the guidelines after sign-in |
| `components/common/Select.jsx` | The portal's own dropdown, used like `<select>` |
| `components/common/PasswordInput.jsx`, `PasswordRules.jsx`, `PasswordSupportModal.jsx` | Password field, strength list, and the sign-in help dialog |
| `components/common/OverlayPortal.jsx` | Puts dialogs above everything else |
| `components/academic/PreferenceSelect.jsx`, `RegistrationGuidelinesModal.jsx` | Lecturer choice; the guidelines dialog |
| `components/layout/` | Student header, menu and footer |
| `hooks/useAutoClear.js` | Makes messages disappear after 7 seconds |
| `hooks/useFaculty.js`, `services/facultyService.js` | Lecturer lookups |
| `pages/*.jsx` | Student pages, sign-in, and the developer page |
| `pages/Admin.jsx` | Admin header and menu; loads the lists and saves records; reports the admin as online every minute |
| `pages/admin/adminConfig.js` | The fields of every admin form. Export and import use the same list. |
| `pages/admin/bulkExport.js`, `bulkImport.js`, `BulkDataPanel.jsx` | CSV out and in |
| `pages/admin/StudentLoginDialog.jsx` | *Login with Student ID* |
| `pages/admin/AdminPresence.jsx` | Who is online |
| `services/request.js` | Every call to the API goes through here |
| `services/registrationService.js` | Autosave and version numbers |
| `services/academicData.js` | Lecturer options, sections, and section helpers for the pages |
| `utils/routes.js`, `utils/validation.js` | Addresses; password rules, also used by the server |

## Screen sizes

The stylesheets have rules at many widths, from phones to wide laptops. The list and the touch and motion rules are in [Design](DESIGN.md#screen-sizes). The page itself is meant never to scroll sideways; wide tables scroll inside their own box.

## Known limits

- The lecturer check on save asks whether a lecturer is active and teaches the component **somewhere**, not in the course being chosen (see [Logic](LOGIC.md#5-faculty-preferences)).
- The credit total is shown against 25 but is not enforced.
- The portal does not send email or messages.
