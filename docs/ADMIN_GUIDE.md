# Administrator guide

[← README](../README.md) · See also: [Student guide](STUDENT_GUIDE.md) · [Security](SECURITY.md) · [Database](DATABASE.md) · [Deployment](DEPLOYMENT.md)

Administrators sign in on the same page as students, with a 10-digit admin ID. The current administrators are Bhaanu (`8897337687`) and Akhil (`9848944844`). Their first passwords are handed over privately; change yours in **My Profile** at once.

## The pages

| Page | What it is for |
| --- | --- |
| Dashboard | Totals, breakdowns, recently updated students, quick actions, bulk export and import, and import history |
| Students List | Students: search, add, edit, delete |
| Faculty List | Lecturer allocations: one row per lecturer, course, section and component |
| Course Buckets | The buckets students choose from, and whether each is available |
| Course Catalog | The courses in each bucket |
| Reset Password | Put a student back on their first password, or look up a student's sign-in details |
| Admin Accounts | Add, edit, reset and remove administrators |
| My Profile | Your own details and password |

## Accounts and passwords

### Students

- A new student gets a first password, shown when you add them. It is their **mobile number** (the last 10 digits). Without a valid mobile number, it is random and shown once.
- Changing a student's mobile number also changes that first password, and the portal tells you so. **A password the student chose is never changed this way.**
- **Reset Password** puts a student back on their first password and signs them out everywhere.

### Look up a student's sign-in details

On **Reset Password**, press **Login with Student ID**. Type the 10-digit ID to see the name, ID, specialization, gender, mobile number and current password, with a button to copy it. This includes a password the student chose.

- Only administrators can open this, and each lookup is recorded with your name and the time.
- Check who you are talking to first, and give the password only to that student.
- *"Not available"* means the password cannot be shown: the server's secret has changed since the student chose it. Use the reset button in the same window.

### Administrators

**Admin Accounts** lists everyone with admin access. A new admin gets a random password that is **shown once**: copy it before leaving the page. You cannot delete or reset the account you are signed in with.

Every admin can see and change everything, including other admins. Add only people who need it.

If no admin can sign in, see [Deployment](DEPLOYMENT.md#a-locked-out-administrator).

## Clusters

Each student is in **Cluster 1** (sections 1 to 50), **Cluster 2** (sections 51 to 100), or **Pending institutional verification**.

- A student who is pending can sign in and read every page, but **cannot save any choice** until their cluster is set.
- The Dashboard counts pending clusters under *Needs attention*.
- The cluster decides which sections a student's lecturers are taken from, so set it before the registration period opens.

## Records

| List | Good to know |
| --- | --- |
| Students | The Student ID cannot be changed. Aadhaar and APAAR show the last four digits only. Leaving the box empty, or sending the masked value back, keeps the stored number. The portal cannot clear these numbers. Deleting a student deletes their choices and assignments. |
| Faculty | One row per lecturer, course, section and component. A lecturer teaching two components in one section needs two rows (the form creates them for a list such as `L,T`). Section can be typed as `S-1`, `S1` or `1`. The course and section must already exist. |
| Course Buckets | A bucket with courses in it, or with students assigned to it, cannot be deleted. Turn off *Available to Students* to hide it instead. |
| Course Catalog | Turn off *Active in Course Catalog* to hide a course. Students who already chose it keep it; nobody new can choose it. A course used by an allocation or a student cannot be deleted either. |

## Lecturer allocations

Each row says which lecturer teaches which component of which course in which section. Students see these rows:

- as **confirmed** lecturers when their section is a single section, and
- as **options** when their section is a range.

To give a lecturer a second section of the same course, add another row. To take a lecturer off a section, delete that row. Deleting the last row of a lecturer does not delete the lecturer.

## Bulk export

**Dashboard → Bulk Export & Import.** The files are CSV and open in Excel.

| File | One row per |
| --- | --- |
| Registration Summary | Student: chosen courses, credits, what is pending |
| Faculty Preferences | Student, course and component: three ranked choices |
| Students | Student |
| Faculty | Allocation (lecturer, course, section and component) |
| Courses | Course |
| Buckets | Bucket |

Exports contain personal data. Do not post them in groups, email them widely or put them in this repository.

## Bulk import

1. **Export** the list first, to get the right columns.
2. Edit it in Excel and save as **CSV UTF-8 (Comma delimited)**.
3. In **Bulk Export & Import**, choose the list and the file.
4. Read what will be added, changed and deleted, then confirm.

| Rule | |
| --- | --- |
| Same ID | The record is updated. There are never two. |
| Blank cell or missing column | Keeps the current value (students, buckets and courses). Faculty rows are always whole. |
| Same ID twice in the file | An error |
| Any error | Nothing is saved. Every wrong row is listed with the reason. |
| Dates | `YYYY-MM-DD` or `DD/MM/YYYY` |
| Yes and No cells | Become true and false |
| Components in one cell | `L, T, P` |
| New student | Needs a 10-digit mobile number, which becomes the first password |

**Replace the whole list** also deletes everything that is *not* in the file. You see how many, and must type `REPLACE`. Replacing Students deletes the choices and assignments of those removed. **It cannot be undone**, so export first. Replacing Buckets is refused while a bucket left out of the file still holds courses.

**Import History** shows who imported which file, when, and the result.

Sections, clusters and student assignments are not part of the bulk import. See [Deployment](DEPLOYMENT.md#reference-data).

### Updating the faculty list

1. Export Faculty, change the rows, and import the file. Tick **Replace the whole list** only if rows were removed.
2. Students who had chosen someone who is gone see that choice as *pending*.
3. Tell students to open the portal and choose again. The portal does not send messages.

## Messages

Success and error messages disappear after 7 seconds. Copy anything you need before it goes, especially a new admin's password.
