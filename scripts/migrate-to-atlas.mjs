// One-time copy of .data/academic_portal.sqlite into MongoDB (database "academic_registration").
// Usage: node --env-file=.env scripts/migrate-to-atlas.mjs [--resume]
// Refuses to write into a collection that already has documents; --resume skips those instead.
// ponytail: tables copied 1:1 (one collection per table, columns kept); real mobile numbers and
// first passwords come later from Supabase.
import { DatabaseSync } from 'node:sqlite';
import { MongoClient } from 'mongodb';

const resume = process.argv.includes('--resume');
const sqlite = new DatabaseSync('.data/academic_portal.sqlite', { readOnly: true });
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db('academic_registration');

const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map((t) => t.name);
let failed = false;
for (const table of tables) {
  const rows = sqlite.prepare(`SELECT * FROM "${table}"`).all();
  const col = db.collection(table);
  const existing = await col.estimatedDocumentCount();
  if (existing) {
    if (resume) { console.log(`skip  ${table} (${existing} already there)`); continue; }
    console.error(`stop  ${table} already has ${existing} documents; rerun with --resume to skip filled collections`);
    failed = true; break;
  }
  if (!rows.length) { console.log(`empty ${table}`); continue; }
  const docs = rows.map((r) => {
    const d = { ...r };
    if (table === 'students') d._id = r.student_id;
    else if (r.id != null) d._id = String(r.id);
    return d;
  });
  await col.insertMany(docs, { ordered: true });
  const copied = await col.countDocuments();
  if (copied !== rows.length) { console.error(`MISMATCH ${table}: sqlite ${rows.length}, mongo ${copied}`); failed = true; break; }
  console.log(`ok    ${table} ${copied}`);
}
await client.close();
process.exit(failed ? 1 : 0);
