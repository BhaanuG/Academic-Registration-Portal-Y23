# Deployment

[← README](../README.md) · See also: [Testing](TESTING.md) · [Security](SECURITY.md) · [Database](DATABASE.md)

The portal runs on **Vercel** and its data is in **MongoDB Atlas**. Vercel builds and publishes the branch the project is connected to.

## MongoDB Atlas

1. Create a cluster. Mumbai (`ap-south-1`) keeps the database next to the server.
2. **Database Access:** add a user with *Read and write* on `academic_registration` only.
3. **Network Access:** Vercel functions do not have fixed addresses, so `0.0.0.0/0` must be allowed. The strong database password is then what protects the data.
4. **Connect → Drivers:** copy the connection string. Special characters in the password must be URL-encoded (`@` becomes `%40`).

## Vercel

1. Import the repository. Vercel recognises Next.js; change nothing in the build settings.
2. **Settings → Environment Variables**, for Production:

   | Name | Value |
   | --- | --- |
   | `MONGODB_URI` | The connection string, **without quotes** |
   | `MONGODB_DB` | Optional. `academic_registration` if left out. |
   | `SESSION_SECRET` | At least 32 random characters: `openssl rand -hex 32` |

   Give Preview deployments a *different* database and a *different* `SESSION_SECRET`. Preview addresses can be public.
3. Deploy, then add your domain under **Settings → Domains**.

The server refuses to sign anyone in if `SESSION_SECRET` is missing or shorter than 32 characters, in Preview as well as Production.

### Domain on Cloudflare

The DNS for `klef.me` is on Cloudflare (nameservers `daphne.ns.cloudflare.com` and `max.ns.cloudflare.com`). The site `y23cse2registrations.klef.me` runs on Vercel, so:

1. In Vercel, **Settings → Domains**, add `y23cse2registrations.klef.me`. Vercel shows the DNS record to add.
2. In Cloudflare, open `klef.me` → **DNS → Records → Add record**, and add the record Vercel showed. It is usually a CNAME: name `y23cse2registrations`, target `cname.vercel-dns.com`.
3. Set the cloud to **DNS only** (grey). This is what Vercel recommends. Vercel then issues the HTTPS certificate itself.
4. If the cloud is left **Proxied** (orange), open **SSL/TLS → Overview** in Cloudflare and set the mode to **Full (strict)**. Otherwise the connection to Vercel is not checked.

### Region

This repository has **no `vercel.json`**, so the functions run in Vercel's default region. Sign-in can be noticeably slower when the server is far from the database. To keep the server in Mumbai, next to the database, add a file named `vercel.json` in the root:

```json
{ "regions": ["bom1"] }
```

Save it as plain UTF-8. The [Y24 portal](https://github.com/BhaanuG/Academic-Registration-Portal-Y24) keeps this file for that reason.

### Changing `SESSION_SECRET`

Everyone is signed out, and the passwords students chose can no longer be shown to administrators. Students can still sign in with them. Change it at once if it may have leaked.

## The first administrator

An empty database has no accounts. Run this once, with `.env` filled in. It prints the password:

```bash
node --env-file=.env --input-type=module -e "
import { MongoClient } from 'mongodb'
import { issueFirstPassword } from './src/lib/passwords.js'
const mongo = new MongoClient(process.env.MONGODB_URI)
const { password, fields } = await issueFirstPassword()
await mongo.db(process.env.MONGODB_DB || 'academic_registration').collection('admins')
  .insertOne({ _id: '9000000001', name: 'First Admin', email: '', updatedAt: new Date(), ...fields })
console.log(password)
await mongo.close()"
```

Replace `9000000001` with the real 10-digit admin ID. Sign in with that ID and the printed password, change the password in **My Profile**, and add everyone else from **Admin Accounts**.

## Reference data

The portal's bulk import covers **buckets, courses, faculty and students**. It cannot create:

- `sections` (`S-1` to `S-100`, each with its cluster)
- `clusters` (the names and section ranges of Cluster 1 and Cluster 2)
- `student_assigned_buckets` (which buckets and courses each student is assigned)

Faculty rows are refused unless their section already exists, so these three collections must be in the database before faculty are imported, and before students can see their assignments. Nothing in this repository loads them. Check how they were loaded for the current database before relying on these steps.

Suggested order for an empty database, once the first administrator can sign in:

1. Load `sections`, `clusters` and `student_assigned_buckets` by the route used for the existing data.
2. Admin **Course Buckets**, then **Course Catalog**: import the buckets, then the courses.
3. **Faculty List**: import the allocations.
4. **Students List**: import the students.
5. Check the **Dashboard** for *Needs attention* and the students with no assignment rows.

## Data scripts

Run these from the project folder with `.env` filled in. The first two write nothing unless `--write` is given. `reset-admin.mjs` has no dry run: it sets the new password as soon as it runs.

```bash
# 1. Folds the three older per-row tables into one registration per student.
#    Only for a database that still holds student_subject_selections,
#    student_faculty_preferences and student_preference_finalizations.
node --env-file=.env scripts/fold-registrations.mjs            # dry run
node --env-file=.env scripts/fold-registrations.mjs --write

# 2. Copies the private details from the old Supabase database (needs DATABASE_URL in .env).
#    Never overwrites a password a student already has.
node --env-file=.env scripts/import-supabase.mjs               # dry run: counts only
node --env-file=.env scripts/import-supabase.mjs --write

# 3. A new password for an administrator who is locked out. Prints the password.
node --env-file=.env scripts/reset-admin.mjs <admin ID>
```

`npm run import-supabase` runs step 2 as well; pass `--write` after `--`: `npm run import-supabase -- --write`.

Students without a valid mobile number get a random first password that nobody knows. Fix their number, then reset them from **Reset Password**.

## A locked-out administrator

Another admin can reset them from **Admin Accounts**. If nobody can sign in, use step 3 above.

## Problems

| What you see | Cause and fix |
| --- | --- |
| *The portal is temporarily unavailable* (503) | Vercel → Logs. Usually `MONGODB_URI` is wrong, has quotes, or Atlas blocks the address. |
| `SESSION_SECRET must be set to at least 32 characters` in the logs | Missing, or shorter than 32 characters |
| `tlsv1 alert internal error` | The address is not allowed under Atlas → Network Access |
| Signing in is slow | Add `vercel.json` as shown under [Region](#region), then redeploy |
| A change is not live | Vercel → Deployments: did the build fail? Redeploy after changing an environment variable. |
| *Too many attempts* | Wait 5 minutes. Resetting the password does not clear the wait. |
| *Your cluster is still pending verification* | The student's cluster is `UNVERIFIED`. Set the cluster in **Students List**. Until then they can read the pages but cannot save. |
| Faculty import says a section does not exist | Load `sections` first. See [Reference data](#reference-data). |

To undo a bad release: **Vercel → Deployments → the last good one → Promote to Production**. This does not undo changes to data.
