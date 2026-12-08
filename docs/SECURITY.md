# Security policy

[← README](../README.md) · See also: [API](API.md) · [Database](DATABASE.md) · [Deployment](DEPLOYMENT.md)

## Reporting a problem

Please **do not open a public issue**. Email **Bhaanugali@gmail.com** with what you found, how to repeat it and what it allows.

Use only your own account, do not look at other people's data, and do not try to overload the portal. We will answer as soon as we can and tell you when it is fixed.

Only the current `main` branch, the version that is live, is supported.

## How it is protected

### Accounts

| | |
| --- | --- |
| Sign-in | Passwords are checked against salted **scrypt** hashes (16-byte random salt). An unknown ID takes as long as a wrong password. |
| Sessions | An `httpOnly`, `SameSite=Lax`, `Secure` (in production) cookie named `klef_portal_session`. Its contents are signed with HMAC-SHA-256 and checked in constant time. It lasts 8 hours. |
| Tied to the password | The cookie holds a signature of the password hash. Changing or resetting the password ends every other session, on the next request. |
| New passwords | At least 8 characters with a capital letter, small letter, number and symbol |
| Guessing | Limited per ID and network, and per network ([numbers](API.md#limits)). Over a network limit, only wrong passwords are refused, so a busy campus network does not lock out students who type the right password. A signed `klef_portal_device` cookie, issued after a correct password and bound to that ID, gives the owner's own browser a separate count, so someone on the same network cannot lock them out. |
| Roles | Student or administrator, checked on the server for every request. A student can never read another student's data. |

### Passwords administrators can read

The department asked for administrators to be able to tell students the password they chose. This is a deliberate trade-off, so it is described here in full.

- When a **student** chooses a password, the server stores the hash used for signing in **and** a copy encrypted with **AES-256-GCM** (random 12-byte IV, authentication tag). Administrator passwords have no such copy.
- The key is derived from `SESSION_SECRET` with HKDF-SHA-256. That secret exists only in the server's environment. A copy of the database alone does not reveal the passwords. Someone with **both** the database and that secret could read them.
- The copy is authenticated together with the student's ID and hash, so it cannot be moved to another account, and it stops opening once the password changes.
- Only a signed-in administrator can request it, for one student at a time, and each request is written to `password_views` before the answer is sent.
- It is never part of any list, export or student answer.
- Students are told on the page where they change their password that administrators can see it.

To end this practice, in `src/app/(frontend)/portal-api/auth/route.js` use `hashPassword` for students too, instead of `chosenPasswordFields`, and remove `passwordCipher` from every student.

### Aadhaar and APAAR

- Stored in full, but every response shows only the last four digits (`XXXX XXXX 1234`), including the student's own profile.
- The full number is returned only by `POST /portal-api/reveal-student-credential`, to the student for their own record or to an administrator. Reveals are not written to the log (see [known risks](#known-risks)).
- Sending a masked value back to the server does not change the stored number.

### Data

- A write from another website is refused: when the `Origin` header names a different host, the request gets `403`.
- Only listed fields can be written, and types are checked, so database operators cannot be passed in. Sign-in IDs must be exactly 10 digits, and passwords are limited to 200 characters.
- CSV exports neutralise text that Excel would run as a formula.
- Error details stay in the server log. Users get a plain message.
- Answers from the API are never cached.

## Known risks

These are things the code does by design or does not yet do. Each one is also listed in the relevant guide.

- **A student's first password is their mobile number.** Anyone who knows the number can sign in until the student changes the password. The portal tells students to change it. Administrators can see the mobile number in the student list and in exports, and that number is the password until the student changes it.
- **Administrators can read the passwords students chose** (above). A compromised administrator account can read every student's chosen password, one at a time, with a record kept.
- **Reveals are not logged.** The Aadhaar, APAAR and contact-number reveals are not written to `password_views`. Only chosen-password lookups are.
- **Losing `SESSION_SECRET` loses the chosen passwords for administrators.** Sign-in keeps working, but the encrypted copies can no longer be opened.
- **Sign-in limits use the visitor's real address.** For requests that come through Cloudflare, the address is read from `cf-connecting-ip`. From any other address that header is ignored, so calling the `vercel.app` address directly cannot forge it.
- **Browser headers.** Every response sends `frame-ancestors 'none'` and `X-Frame-Options: DENY` (no framing, so no clickjacking), `nosniff` and a strict referrer policy. `X-Powered-By` is off.
- **There is no CSRF token.** Cookies are `SameSite=Lax`, which blocks cross-site form posts. Every write whose `Origin` header names another host is refused with `403`. A request that sends no `Origin` header is not checked against this, so the cookie rules are what protect it then.

## For administrators

- Change the first password at once and do not share accounts.
- Remove admins who no longer need access.
- Treat exports as confidential and delete them after use.
- Reset students' passwords only for the student who asks. Check who you are talking to first.
- Ask students to change their first password on the first day.

## For maintainers

- Secrets live only in Vercel and in a local `.env`. Keep `atlas-credentials-*.env`, `one-time-passwords-*.csv` and any export out of the repository.
- If a secret or personal data was ever committed, change the secret and have the data removed from the Git history. A new commit does not remove it.
