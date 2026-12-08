import { request } from "../../services/request.js";
import { mapHeader, readExamWorkbook, RESULT_COLUMNS } from "../../../lib/exam-results.js";
import { readTables } from "./readTables.js";

const CHUNK = 50; // students per request: about half a megabyte

/**
 * Imports the university's merged exam results workbook (or the same table as CSV, PDF or Word): one record per
 * student with every course, grade and the CGPA. The file is read here; the server checks each student again.
 */
export async function importExamResults(file, { replace, confirm, onProgress }) {
  onProgress(`Reading ${file.name}…`);
  const tables = await readTables(file, {
    findHeader: (cells) => {
      const map = mapHeader(cells, RESULT_COLUMNS);
      const score = Object.keys(map).length;
      return "studentId" in map && "code" in map ? { score, idIndex: map.studentId } : score >= 3 ? { score, idIndex: -1 } : null;
    },
  });
  const read = readExamWorkbook(tables, { file: file.name });
  if (read.problems.length) {
    return {
      message: `${file.name}: nothing was imported. ${read.problems.length} ${read.problems.length === 1 ? "row needs" : "rows need"} fixing in the sheet "${read.sheet}".`,
      problems: read.problems.slice(0, 500),
    };
  }
  if (!read.results.length) throw new Error(`${file.name} has no exam results under its header.`);

  const send = (body) => request("exam-results", { method: "PATCH", body });
  onProgress(`Checking ${read.results.length} students…`);
  const plan = await send({ dryRun: true, replace, ids: read.results.map((r) => r._id) });
  const courses = read.results.reduce((sum, r) => sum + r.courses.length, 0);
  if (!confirm({ ...plan, courses, rows: read.rows, sheet: read.sheet, summarySheet: read.summarySheet, ignored: read.ignoredColumns })) {
    return { message: "Import cancelled. Nothing was changed." };
  }

  const log = { id: crypto.randomUUID(), file: file.name.slice(-200), total: read.results.length };
  const keep = [];
  for (let done = 0; done < read.results.length; done += CHUNK) {
    onProgress(`Saving exam results: ${Math.min(done + CHUNK, read.results.length)} of ${read.results.length} students…`);
    try {
      keep.push(...(await send({ results: read.results.slice(done, done + CHUNK), log })).ids);
    } catch (err) {
      throw new Error(`Stopped after ${done} of ${read.results.length} students: ${err.message} It is safe to import the same file again.`);
    }
  }
  if (plan.removed) await send({ keep, expected: plan.removed, log });
  return {
    message: `Exam results imported from ${file.name}: ${read.results.length} students and ${courses} course results (${plan.created} new, ${plan.updated} replaced${plan.removed ? `, ${plan.removed} removed` : ""}).`,
  };
}
