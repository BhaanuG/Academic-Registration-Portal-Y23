# Testing

[← README](../README.md) · See also: [Contributing](CONTRIBUTING.md) · [API](API.md)

## API and engine tests

```bash
MONGODB_URI=mongodb://127.0.0.1:27017 npm test
```

`npm test` runs two files, one after the other:

- `tests/engine.test.mjs` checks the eligibility engine (`src/lib/academic.js`) against a snapshot of the output it gave for three students. It has one test per student: **3 tests**.
- `tests/e2e.test.mjs` runs the real route handlers (`src/app/(frontend)/portal-api`) in one process, with each browser simulated as its own client with its own cookies and network address: **26 tests**.

That makes **29 tests** in all. They need no test library, only Node and a MongoDB.

The tests never touch the `academic_registration` database. Each file creates its own `portal_test_<random>` database, fills it with invented data and drops it when it finishes. Use a local MongoDB, as in the command above, rather than a shared or production server.

The snapshot in `tests/fixtures/engine-snapshot.json` and the tables in `tests/support/engine-seed.mjs` are rebuilt for the test. The names, emails and numbers in the tests are invented.

### What the tests check

| Area | Checked |
| --- | --- |
| Access | Visitors get nothing; students cannot read other students' data; changes sent from another website are refused; no response carries a hash, an encrypted password or a full Aadhaar number |
| Sign-in | Wrong passwords, operators in place of text, forged cookies; the mobile number works as the first password; the bootstrap is complete |
| Student pages | What the engine gives each student; Aadhaar and APAAR are masked, and only the owner or an administrator can reveal them |
| Choices | Valid choices are kept and invalid ones dropped; a student sees only the courses assigned to them; two students at once never overwrite each other |
| Versions | A stale tab gets `409`; a badly formed version gets `400` |
| Clusters | A cluster lock refuses other clusters; an unverified cluster refuses every save |
| Finalizing | Finalizing blocks changes; reopening allows them |
| Catalogue changes | A course or lecturer removed by an administrator shows as pending |
| Passwords | Weak passwords are refused; a change ends the other sessions; an administrator sees a chosen password (and it is logged) and can reset it to the mobile number |
| Administrators | Admin accounts; students created, edited and deleted; one row per allocation; buckets and courses |
| Import and export | Dry runs report every error and change nothing; saving in parts; replacing a list; the import history; students and faculty replaced |
| Dashboard | Counts and breakdowns |
| Limits | Per-account request limits; sign-in attempt limits. On a busy network, a correct password still gets in and a wrong one is refused. |

## Before a release, by hand

The pages have no automated tests in this repository. With invented accounts:

1. Student: sign in with the first password, agree to the guidelines, choose a course in every bucket, fill every dropdown, reload, and check **My Preference**.
2. Student: change the password, sign out, sign in with the new one. Check that another browser's session ends.
3. Student: finalize, try to change a choice (refused), then reopen.
4. Student with an unverified cluster: confirm the pages open and that a save is refused with a message.
5. Admin: add, edit and delete a record; export; import the same file (nothing should change).
6. Admin: look up a student's password with **Login with Student ID**, and reset a student.
7. Repeat the student steps on a phone.
8. Look at each page at 360, 768, 1024, 1366 and 1920 px. Nothing may be cut off, and the page must not scroll sideways.
