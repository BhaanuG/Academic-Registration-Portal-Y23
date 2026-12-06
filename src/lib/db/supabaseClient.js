import { Pool } from 'pg';

let pool = null;
const privateDetailsCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export function getSupabasePool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    return null;
  }

  if (!pool) {
    pool = new Pool({
      connectionString,
      ssl: { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 1500,
    });
  }

  return pool;
}

/**
 * Fetch verified student confidential identity details from Supabase PostgreSQL
 */
export async function getStudentPrivateDetails(studentId) {
  const cached = privateDetailsCache.get(studentId);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  const p = getSupabasePool();
  if (!p) return null;

  try {
    const res = await p.query(
      'SELECT student_id, aadhaar_number, apaar_number, mobile_number, parent_phone_number, counselor_name, counselor_mobile, counselor_email FROM students WHERE student_id = $1 LIMIT 1',
      [studentId]
    );
    if (res.rows && res.rows.length > 0) {
      privateDetailsCache.set(studentId, { data: res.rows[0], ts: Date.now() });
      return res.rows[0];
    }
  } catch (err) {
    console.warn('[Supabase] Could not query student confidential details:', err.message);
    privateDetailsCache.set(studentId, { data: null, ts: Date.now() - (CACHE_TTL_MS - 60000) });
  }
  return null;
}

export async function getStudentCustomPassword(studentId) {
  const p = getSupabasePool();
  if (!p) return null;

  try {
    const res = await p.query(
      'SELECT password FROM student_custom_passwords WHERE student_id = $1 LIMIT 1',
      [studentId]
    );
    if (res.rows && res.rows.length > 0) {
      return res.rows[0].password;
    }
  } catch (err) {
    console.warn('[Supabase] Could not query custom password:', err.message);
  }
  return null;
}

export async function setStudentCustomPassword(studentId, password) {
  const p = getSupabasePool();
  if (!p) return false;

  try {
    await p.query(
      `INSERT INTO student_custom_passwords (student_id, password, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (student_id) DO UPDATE SET password = EXCLUDED.password, updated_at = NOW()`,
      [studentId, password]
    );
    return true;
  } catch (err) {
    console.warn('[Supabase] Could not save custom password:', err.message);
    return false;
  }
}

export async function deleteStudentCustomPassword(studentId) {
  const p = getSupabasePool();
  if (!p) return false;

  try {
    await p.query('DELETE FROM student_custom_passwords WHERE student_id = $1', [studentId]);
    return true;
  } catch (err) {
    console.warn('[Supabase] Could not delete custom password:', err.message);
    return false;
  }
}
