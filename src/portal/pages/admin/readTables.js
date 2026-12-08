/**
 * Reads an uploaded file into tables of text cells, whatever it is: CSV or text, Excel (.xlsx), PDF or
 * Word (.docx). Runs in the browser; the file never leaves the admin's computer, only the records read
 * from it are sent. The readers for Excel, PDF and Word load only when such a file is picked.
 *
 * readTables(file, { findHeader }) -> [{ name, rows: string[][] }]
 *   findHeader(cells) -> { score, idIndex } | null scores a possible header row (idIndex -1 when it has no ID
 *   column); PDF pages need it to rebuild their tables from the position of each word.
 */
import { cellText } from "../../../lib/exam-results.js";

export const ACCEPTED_FILES =
  ".csv,.tsv,.txt,.xlsx,.xlsm,.pdf,.docx,text/csv,text/plain,application/pdf," +
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** CSV text -> rows of cells. Handles quotes, line breaks inside cells, and , ; | or tab separators. */
export function parseCsv(source) {
  const text = source.replace(/^﻿/, "");
  const firstLine = text.split(/\r?\n/, 1)[0];
  const separator = [",", ";", "\t", "|"].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const rows = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const row = rows.at(-1);
    if (quoted) {
      if (char !== '"') row[row.length - 1] += char;
      else if (text[i + 1] === '"') row[row.length - 1] += text[++i];
      else quoted = false;
    } else if (char === '"' && !row[row.length - 1].trim()) quoted = true;
    else if (char === separator) row.push("");
    else if (char === "\n") rows.push([""]);
    else if (char !== "\r") row[row.length - 1] += char;
  }
  if (quoted) throw new Error("The file has an unclosed quote and cannot be read.");
  return rows.map((cells) => cells.map((cell) => cell.trim()));
}

const startsWith = (bytes, ...values) => values.every((v, i) => bytes[i] === v);

function decodeText(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes); // a CSV saved by older Excel
  }
}

export async function readTables(file, { findHeader } = {}) {
  const name = file.name || "file";
  const ext = (name.toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || "";
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!bytes.length) throw new Error(`${name} is empty.`);

  if (startsWith(bytes, 0xd0, 0xcf, 0x11, 0xe0)) {
    const kind = ext === "doc" ? "Word" : "Excel";
    throw new Error(`${name} is an old ${kind} 97-2003 file. Open it in ${kind} and use Save As ${kind === "Word" ? ".docx" : ".xlsx"}, then import that file.`);
  }
  if (startsWith(bytes, 0x25, 0x50, 0x44, 0x46)) return pdfTables(bytes, name, findHeader);
  if (startsWith(bytes, 0x50, 0x4b)) {
    if (ext === "docx") return docxTables(bytes, name);
    if (["xlsx", "xlsm"].includes(ext)) return xlsxTables(bytes, name);
    try {
      return await xlsxTables(bytes, name);
    } catch {
      return docxTables(bytes, name);
    }
  }
  if (["xls", "doc", "pdf", "xlsx", "docx", "ods", "odt"].includes(ext)) {
    throw new Error(`${name} could not be read as a ${ext.toUpperCase()} file. It may be damaged or saved in another format.`);
  }
  return [{ name, rows: parseCsv(decodeText(bytes)) }];
}

async function xlsxTables(bytes, name) {
  const { default: readXlsxFile } = await import("read-excel-file/universal-single-thread");
  let sheets;
  try {
    sheets = await readXlsxFile(new Blob([bytes]));
  } catch (err) {
    throw new Error(`${name} could not be read as an Excel file (${err.message}).`);
  }
  return sheets.map(({ sheet, data }) => ({ name: sheet, rows: data.map((cells) => cells.map(cellText)) }));
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decodeHtml = (text) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) =>
    code[0] === "#" ? String.fromCodePoint(code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1))) : (ENTITIES[code.toLowerCase()] ?? match),
  );

/** The tables in HTML (as Word's converter writes it): rows of cell texts, merged cells spread out. */
export function htmlTables(html) {
  const tables = [];
  for (const [, table] of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
    const rows = [];
    for (const [, row] of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells = [];
      for (const [, , attrs, content] of row.matchAll(/<t(d|h)\b([^>]*)>([\s\S]*?)<\/t\1>/gi)) {
        const text = decodeHtml(content.replace(/<br\s*\/?>|<\/p>|<\/li>/gi, " ").replace(/<[^>]+>/g, ""));
        cells.push(text.replace(/\s+/g, " ").trim());
        const span = Number((attrs.match(/colspan="?(\d+)/i) || [])[1] || 1);
        for (let i = 1; i < Math.min(span, 50); i++) cells.push("");
      }
      rows.push(cells);
    }
    tables.push(rows);
  }
  return tables;
}

async function docxTables(bytes, name) {
  const mammoth = await import("mammoth");
  const lib = mammoth.default || mammoth;
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  // The browser build reads `arrayBuffer`; Node (scripts and tests) reads `buffer`.
  const input = typeof Buffer === "undefined" ? { arrayBuffer } : { arrayBuffer, buffer: Buffer.from(arrayBuffer) };
  let html;
  try {
    ({ value: html } = await lib.convertToHtml(input));
  } catch (err) {
    throw new Error(`${name} could not be read as a Word file (${err.message}).`);
  }
  const tables = htmlTables(html).map((rows, i) => ({ name: `Table ${i + 1}`, rows }));
  if (tables.length) return tables;
  // No table: lines of text separated by tabs, commas or semicolons.
  const { value: text } = await lib.extractRawText(input);
  return [{ name: "Text", rows: parseCsv(text.replace(/\n{2,}/g, "\n")) }];
}

let pdfjsLoading;
function loadPdfjs() {
  pdfjsLoading ||= (async () => {
    // The PDF reader runs on this page, not in a separate worker file: nothing else has to be served.
    const worker = await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs");
    globalThis.pdfjsWorker = { WorkerMessageHandler: worker.WorkerMessageHandler };
    return import("pdfjs-dist/legacy/build/pdf.min.mjs");
  })();
  return pdfjsLoading;
}

/**
 * One page's text -> lines, top to bottom. Each line has `words` (the text pieces as the PDF placed them,
 * letters drawn one by one joined up) and `chunks` (pieces close together, as a title would be).
 */
export function pageLines(items) {
  const pieces = items
    .filter((i) => i.str && i.str.trim())
    .map((i) => ({ text: i.str.replace(/\s+/g, " "), x0: i.transform[4], x1: i.transform[4] + (i.width || 0), y: i.transform[5], h: Math.abs(i.transform[3]) || i.height || 8 }))
    .sort((a, b) => b.y - a.y || a.x0 - b.x0);
  const lines = [];
  for (const piece of pieces) {
    const line = lines.at(-1);
    if (line && Math.abs(line.y - piece.y) <= Math.max(2, Math.min(line.h, piece.h) * 0.5)) line.pieces.push(piece);
    else lines.push({ y: piece.y, h: piece.h, pieces: [piece] });
  }
  const group = (sorted, h, limit) => {
    const out = [];
    for (const piece of sorted) {
      const last = out.at(-1);
      const gap = last ? piece.x0 - last.x1 : Infinity;
      if (last && gap < h * limit) {
        last.text += (gap > h * 0.12 && !last.text.endsWith(" ") && !piece.text.startsWith(" ") ? " " : "") + piece.text;
        last.x1 = Math.max(last.x1, piece.x1);
      } else out.push({ text: piece.text, x0: piece.x0, x1: piece.x1 });
    }
    return out.map((c) => ({ ...c, text: c.text.trim() })).filter((c) => c.text);
  };
  return lines.map(({ y, h, pieces: all }) => {
    const sorted = all.sort((a, b) => a.x0 - b.x0);
    return { y, h, words: group(sorted, h, 0.25), chunks: group(sorted, h, 0.8) };
  });
}

const compact = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Two pieces of one cell, as they wrapped: a number, e-mail or date broken across lines joins without a space. */
const joinPieces = (left, right) => {
  if (!left) return right;
  const glued =
    (/[0-9@./_-]$/.test(left) && /^[0-9@./_-]/.test(right)) ||
    /[@./_-]$/.test(left) ||
    /^[@._-]/.test(right) ||
    (/@\S*$/.test(left) && /^[\w.-]+$/.test(right)); // the rest of an e-mail address
  return glued ? left + right : `${left} ${right}`;
};

/**
 * Pages of lines -> table rows, using the header: its titles mark where each column is, and every later
 * piece of text goes to the column it overlaps most. A title written over two or more lines is one header.
 * A line with no ID, or one closer to the line above than rows are to each other, continues the row above (a
 * name, ID or e-mail that wrapped). Headers repeated on later pages are skipped.
 */
export function linesToRows(pages, findHeader) {
  if (!findHeader) return null;
  let header = null;
  pages.forEach((lines, page) =>
    lines.forEach((line, index) => {
      for (const kind of ["chunks", "words"]) {
        let titles = line[kind].map((c) => ({ ...c }));
        for (let k = 0; k < 4 && titles; k++) {
          if (k) {
            const next = lines[index + k];
            const prev = lines[index + k - 1];
            if (!next || prev.y - next.y > Math.max(prev.h, next.h) * 1.8) break;
            for (const extra of next.chunks) {
              const target = titles.find((c) => extra.x0 < c.x1 + line.h * 0.5 && extra.x1 > c.x0 - line.h * 0.5);
              if (!target) {
                titles = null;
                break;
              }
              target.text += ` ${extra.text}`;
              target.x0 = Math.min(target.x0, extra.x0);
              target.x1 = Math.max(target.x1, extra.x1);
            }
            if (!titles) break;
          }
          const found = findHeader(titles.map((c) => c.text));
          if (found?.idIndex >= 0 && (!header || found.score > header.score)) {
            header = { ...found, page, index, skip: k + 1, titles: titles.map((c) => ({ ...c })) };
          }
        }
      }
    }),
  );
  if (!header) return null;

  const { titles, idIndex } = header;
  const h = pages[header.page][header.index].h;
  // A column starts a little before its title: titles and text sit at the left of their cells, and numbers at
  // the right, so the space between two titles belongs to the column on the left.
  const edge = (i) => Math.max(titles[i - 1].x1, titles[i].x0 - h * 0.4);
  const columns = titles.map((c, i) => ({ x0: c.x0, left: i ? edge(i) : -Infinity, right: i < titles.length - 1 ? edge(i + 1) : Infinity }));
  const headerLines = new Set(pages[header.page].slice(header.index, header.index + header.skip).map((l) => compact(l.chunks.map((c) => c.text).join(""))));

  // A piece running over a column edge, as when a PDF joins two cells into one run of text, is cut at the
  // space nearest the place where the next column's title starts.
  const split = (piece) => {
    const parts = [piece];
    for (const col of columns.slice(1)) {
      const last = parts.at(-1);
      if (!(last.x0 < col.x0 - h * 0.5 && last.x1 > col.x0 + h)) continue;
      const perChar = (last.x1 - last.x0) / last.text.length;
      const at = Math.round((col.x0 - last.x0) / perChar);
      const spaces = [...last.text.matchAll(/ /g)].map((m) => m.index).filter((i) => Math.abs(i + 1 - at) * perChar <= h * 1.2);
      if (!spaces.length) continue;
      const cut = spaces.sort((a, b) => Math.abs(a + 1 - at) - Math.abs(b + 1 - at))[0];
      parts.pop();
      parts.push(
        { text: last.text.slice(0, cut).trim(), x0: last.x0, x1: last.x0 + cut * perChar },
        { text: last.text.slice(cut + 1).trim(), x0: last.x0 + (cut + 1) * perChar, x1: last.x1 },
      );
    }
    return parts.filter((p) => p.text);
  };
  const cellsOf = (line) => {
    const cells = titles.map(() => "");
    for (const piece of line.words.flatMap(split)) {
      let target = 0;
      let most = -Infinity;
      columns.forEach((col, i) => {
        const overlap = Math.min(piece.x1, col.right) - Math.max(piece.x0, col.left);
        if (overlap > most) {
          most = overlap;
          target = i;
        }
      });
      cells[target] = cells[target] ? `${cells[target]} ${piece.text}` : piece.text;
    }
    return cells;
  };

  // The lines of the table, with the space above each (none at the top of a page).
  const body = [];
  pages.forEach((lines, page) => {
    if (page < header.page) return;
    lines.forEach((line, index) => {
      if (page === header.page && index < header.index + header.skip) return;
      if (headerLines.has(compact(line.chunks.map((c) => c.text).join("")))) return body.push({ header: true });
      const titlesHere = findHeader(line.chunks.map((c) => c.text));
      if (titlesHere && titlesHere.idIndex < 0) return body.push({ titles: titlesHere });
      const above = index ? lines[index - 1].y - line.y : null;
      body.push({ cells: cellsOf(line), gap: page === header.page && index === header.index + header.skip ? null : above });
    });
  });
  // Rows further apart than the lines inside one cell: the widest jump between the measured gaps.
  const gaps = [...new Set(body.filter((l) => l.gap > 0 && l.cells?.[idIndex]).map((l) => Math.round(l.gap * 10) / 10))].sort((a, b) => a - b);
  let rowGap = 0;
  for (let i = 1; i < gaps.length; i++) if (gaps[i] / gaps[i - 1] > 1.015 && gaps[i] / gaps[i - 1] > rowGap / (gaps[i - 1] || 1)) rowGap = Math.sqrt(gaps[i] * gaps[i - 1]);

  const rows = [titles.map((c) => c.text)];
  let previous = null;
  let foreign = false; // under another table's header, as when a wide sheet prints its last columns on another page
  for (const line of body) {
    if (line.header) {
      previous = null;
      foreign = false;
      continue;
    }
    if (line.titles?.score >= 2) {
      previous = null;
      foreign = true;
      continue;
    }
    if (foreign) continue;
    const startsRow = line.cells[idIndex] && (line.gap === null || !previous || line.gap >= rowGap);
    if (startsRow) {
      previous = line.cells;
      rows.push(previous);
    } else if (previous && line.gap !== null && line.gap < h * 2.6) {
      line.cells.forEach((text, i) => text && (previous[i] = joinPieces(previous[i], text)));
    } else previous = null; // a title, note or page footer
  }
  return rows;
}

async function pdfTables(bytes, name, findHeader) {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false, disableFontFace: true, useWorkerFetch: false });
  let doc;
  try {
    doc = await task.promise;
  } catch (err) {
    throw new Error(`${name} could not be read as a PDF (${err.message}).`);
  }
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    pages.push(pageLines((await page.getTextContent()).items));
  }
  await task.destroy();
  if (!pages.some((lines) => lines.length)) {
    throw new Error(`${name} has no text to read: it is probably a scanned image. Import the Excel or Word file it was made from instead.`);
  }
  const rows = linesToRows(pages, findHeader);
  if (!rows) return [{ name, rows: pages.flat().map((line) => line.chunks.map((c) => c.text)) }];
  return [{ name, rows }];
}
