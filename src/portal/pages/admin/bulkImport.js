import { request } from "../../services/request.js";
import { fields, setValueByPath } from "./adminConfig.js";
import { columnName } from "./bulkExport.js";
import { headerKey } from "../../../lib/exam-results.js";
import { parseCsv, readTables } from "./readTables.js";

export { parseCsv };
export const bulkImports = ["Students", "Faculty", "Courses", "Buckets"];

const CHUNK = 100;
const ID_FIELDS = ["username", "employeeId", "courseCode", "code"];

/**
 * Other titles a column may have in a file that was not exported from the portal, best first. A column
 * is matched by its exact title (case, spacing and punctuation aside), never by a part of it.
 */
const ALIASES = {
  Students: {
    username: ["student id", "university id", "id number", "regd no", "reg no", "registration number", "roll no", "roll number", "univ id", "student number", "id"],
    name: ["student name", "name of the student", "full name", "name"],
    dateOfBirth: ["date of birth", "dob", "birth date"],
    universityEmail: ["university email", "college email", "official email", "kl email", "university email id"],
    personalEmail: ["personal email id", "personal email", "personal mail", "email id", "email", "mail id"],
    mobileNumber: ["mobile number", "mobile no", "mobile", "student mobile", "student mobile number", "phone number", "phone", "contact number", "contact no"],
    gender: ["gender", "sex"],
    aadhaarNumber: ["aadhaar number", "aadhaar no", "aadhaar", "aadhar number", "aadhar no", "aadhar"],
    aapaarNumber: ["apaar number", "apaar id", "apaar", "aapaar number", "aapaar"],
    specialization: ["specialization", "specialisation", "stream"],
    residencyStatus: ["status", "residency status", "residency", "hosteler day scholar", "hostel status"],
    parentName: ["parent name", "father name", "guardian name", "parent guardian name"],
    parentPhoneNumber: ["parent phone number", "parent phone", "parent mobile", "parent mobile number", "father mobile", "guardian phone", "guardian mobile"],
    cluster: ["cluster allocation", "cluster"],
    "counselor.name": ["counselor name", "counsellor name", "counselor", "counsellor"],
    "counselor.employeeId": ["counselor emp id", "counsellor emp id", "counselor id", "counsellor id", "counselor employee id"],
    "counselor.designation": ["counselor designation", "counsellor designation"],
    "counselor.mobileNumber": ["counselor mobile number", "counsellor mobile number", "counselor mobile", "counsellor mobile"],
    "counselor.email": ["counselor email address", "counselor email", "counsellor email"],
  },
  Faculty: {
    employeeId: ["emp id", "employee id", "emp no", "employee code", "emp code", "faculty id", "staff id"],
    facultyName: ["faculty name", "name of the faculty", "teacher name", "staff name", "faculty", "name"],
    section: ["section", "sec", "section number"],
    component: ["component", "components", "ltps"],
    courseCode: ["course code", "subject code", "code"],
  },
  Courses: {
    bucket: ["course bucket", "bucket code", "bucket"],
    courseCode: ["course code", "subject code", "code"],
    name: ["course name", "course title", "subject name", "title", "name"],
    credits: ["credits", "credit"],
    lectureHours: ["lecture hours", "lecture", "l"],
    tutorialHours: ["tutorial hours", "tutorial", "t"],
    practicalHours: ["practical hours", "practical", "lab hours", "p"],
    skillHours: ["skill hours", "skill", "s"],
    components: ["components", "component", "ltps"],
    description: ["course description", "description"],
    prerequisite: ["prerequisites", "prerequisite", "pre requisite", "pre requisites"],
    active: ["active in course catalog", "active", "is active"],
  },
  Buckets: {
    code: ["bucket code", "code", "bucket"],
    shortName: ["short name", "abbreviation"],
    title: ["bucket title", "title", "name"],
    sortOrder: ["display order", "sort order", "order"],
    active: ["available to students", "available", "active"],
  },
};

/** Every title a field answers to: its own label, the export's column title, then the other names. */
const titlesOf = (active, field) => [...new Set([headerKey(columnName(field)), headerKey(field[1]), ...(ALIASES[active]?.[field[0]] || [])])];

/** A header row -> field per column (or undefined), and the column of the ID. */
export function matchHeader(active, cells) {
  // Spaces are left out too: a title broken over two lines in a PDF ("Univers" / "ity ID") still matches.
  const squeeze = (text) => text.replace(/ /g, "");
  const keys = cells.map((cell) => squeeze(headerKey(cell)));
  const columns = cells.map(() => undefined);
  // Exact titles from the export first, so "Name" never takes a column meant for "Student Name".
  for (const pass of [0, 1]) {
    for (const field of fields[active]) {
      if (columns.includes(field)) continue;
      const titles = pass ? titlesOf(active, field) : titlesOf(active, field).slice(0, 2);
      for (const title of titles) {
        const i = keys.findIndex((key, index) => key && key === squeeze(title) && !columns[index]);
        if (i >= 0) {
          columns[i] = field;
          break;
        }
      }
    }
  }
  const idField = fields[active].find(([path]) => ID_FIELDS.includes(path));
  return { columns, idField, idIndex: columns.indexOf(idField), score: columns.filter(Boolean).length };
}

/** The header among the first rows of a table: it names the ID column and at least one more. */
function findHeaderRow(active, rows) {
  let best = null;
  rows.slice(0, 25).forEach((cells, index) => {
    const match = matchHeader(active, cells || []);
    if (match.idIndex >= 0 && match.score >= 2 && (!best || match.score > best.score)) best = { ...match, index };
  });
  return best;
}

const NUMERIC_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const fullYear = (y) => (y.length === 4 ? y : Number(y) > (new Date().getFullYear() % 100) + 1 ? `19${y}` : `20${y}`);

/**
 * Whether a column of dates is day first (31/01/2006, the usual way here) or month first (01/31/2006, as an
 * Excel set to US English saves it): one value with a day above 12 settles it for the whole column.
 */
function dateOrder(values) {
  for (const value of values) {
    const match = value.match(NUMERIC_DATE);
    if (match && Number(match[1]) > 12 && Number(match[2]) <= 12) return "DMY";
    if (match && Number(match[2]) > 12 && Number(match[1]) <= 12) return "MDY";
  }
  return "DMY";
}

// Dates as YYYY-MM-DD, however the file wrote them: 31/01/2006, 31-01-06, 31 Jan 2006 or Jan 31, 2006.
function isoDate(value, order = "DMY") {
  const pad = (n) => String(n).padStart(2, "0");
  let match = value.match(NUMERIC_DATE);
  if (match) {
    const [day, month] = order === "MDY" ? [match[2], match[1]] : [match[1], match[2]];
    return `${fullYear(match[3])}-${pad(month)}-${pad(day)}`;
  }
  match = value.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3,})\.?[\s,-]+(\d{4})$/) || value.match(/^([A-Za-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/);
  if (match) {
    const [day, name] = /^\d/.test(match[1]) ? [match[1], match[2]] : [match[2], match[1]];
    const month = MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
    if (month) return `${match[3]}-${pad(month)}-${pad(day)}`;
  }
  return value;
}

/**
 * Tables -> records holding only the cells that were filled in, so blanks and missing columns change nothing.
 * Picks the table (sheet, Word table or PDF) with the best header; tables after it with the same columns are
 * read too (a Word table split over pages). Returns { records, table, header, ignored, unnamedValues }.
 */
export function toRecords(active, tables) {
  const candidates = tables
    .map((table, order) => ({ table, order, header: findHeaderRow(active, table.rows) }))
    .filter((c) => c.header)
    .sort((a, b) => b.header.score - a.header.score || a.order - b.order);
  const best = candidates[0];
  const idTitle = columnName(fields[active].find(([path]) => ID_FIELDS.includes(path)));
  if (!best) {
    throw new Error(`This does not look like a ${active} file: no table in it has a "${idTitle}" column next to other ${active} columns. Export ${active} to see the expected columns.`);
  }
  const signature = (header) => header.columns.map((f) => f?.[0] || "").join("|");
  const parts = candidates.filter((c) => c === best || (c.order > best.order && signature(c.header) === signature(best.header)));

  const records = [];
  const ignored = new Set();
  let unnamedValues = 0;
  for (const { table, header } of parts.sort((a, b) => a.order - b.order)) {
    const titles = table.rows[header.index];
    titles.forEach((title, i) => title?.trim() && !header.columns[i] && ignored.add(title.trim()));
    const orders = header.columns.map((field, i) => field?.[2] === "date" && dateOrder(table.rows.slice(header.index + 1).map((cells) => String(cells?.[i] ?? "").trim())));
    table.rows.slice(header.index + 1).forEach((cells, offset) => {
      const row = header.index + offset + 2;
      if (!cells || cells.every((cell) => !String(cell ?? "").trim())) return;
      if (signature(matchHeader(active, cells)) === signature(header)) return; // the header repeated
      const record = {};
      cells.forEach((cell, i) => {
        const value = String(cell ?? "").trim().replace(/^'(?=[=@+-])/, "");
        if (!value) return;
        const field = header.columns[i];
        if (!field) {
          if (!titles[i]?.trim()) unnamedValues++;
          return;
        }
        const [path, , type] = field;
        let parsed = value;
        if (type === "checkbox") {
          if (!/^(yes|no|true|false|y|n|1|0|active|inactive)$/i.test(value)) throw new Error(`${table.name}, row ${row}: "${columnName(field)}" must be Yes or No, not "${value}".`);
          parsed = /^(yes|true|y|1|active)$/i.test(value);
        } else if (type === "multiselect") parsed = value.toUpperCase().split(/[\s,;/+&]+/).filter(Boolean);
        else if (type === "date") parsed = isoDate(value, orders[i]);
        setValueByPath(record, path, parsed);
      });
      if (!record[header.idField[0]] && !Object.keys(record).length) return;
      records.push({ row, record });
    });
  }
  if (!records.length) throw new Error("The file has no rows to import under its header.");
  return { records, table: best.table.name, header: best.table.rows[best.header.index], ignored: [...ignored], unnamedValues };
}

/**
 * Reads the file, checks every row on the server first, and lets `confirm` decide with what would happen.
 * Returns { message } or, when rows are wrong and nothing was saved, { message, problems }.
 */
export async function importFile(active, file, { replace, confirm, onProgress }) {
  onProgress(`Reading ${file.name}…`);
  const tables = await readTables(file, {
    findHeader: (cells) => {
      const match = matchHeader(active, cells);
      return match.score >= 2 ? match : null;
    },
  });
  const { records, table, ignored, unnamedValues } = toRecords(active, tables);
  const send = (body) => request(active.toLowerCase(), { method: "PATCH", body });

  onProgress(`Checking ${records.length} rows…`);
  const plan = await send({ records, replace, dryRun: true });
  if (plan.problems.length) {
    return { message: `${file.name}: nothing was imported. ${plan.problems.length} ${plan.problems.length === 1 ? "row needs" : "rows need"} fixing.`, problems: plan.problems };
  }
  if (!plan.created && !plan.updated && !plan.removed) return { message: `${active}: nothing to import, all ${plan.unchanged} rows already match.` };
  const source = tables.length > 1 || table !== file.name ? `${table} in ${file.name}` : file.name;
  if (!confirm({ ...plan, rows: records.length, source, ignored, unnamedValues })) return { message: "Import cancelled. Nothing was changed." };

  const log = { id: crypto.randomUUID(), file: file.name.slice(-200), total: records.length };
  const keep = [];
  for (let done = 0; done < records.length; done += CHUNK) {
    onProgress(`Importing ${Math.min(done + CHUNK, records.length)} of ${records.length}…`);
    try {
      keep.push(...(await send({ records: records.slice(done, done + CHUNK), log })).ids);
    } catch (err) {
      throw new Error(`Stopped after ${done} of ${records.length} rows: ${err.message} It is safe to import the same file again.`);
    }
  }
  if (plan.removed) await send({ keep, expected: plan.removed, log });
  return {
    message: `${active} imported from ${file.name}: ${plan.created} added, ${plan.updated} changed, ${plan.unchanged} unchanged${plan.removed ? `, ${plan.removed} deleted` : ""}.`,
  };
}
