import "server-only";
import { getPostgresPool } from "@/lib/database/postgres";
import { verifyPassword } from "./password";

const invalid = { ok: false, reason: "invalid_credentials" } as const;

function positiveInteger(name: string) {
  const value = Number(process.env[name]);
  if (!Number.isSafeInteger(value) || value < 1 || value > 2147483647) {
    throw new Error(`Configure a positive integer for ${name}`);
  }
  return value;
}

export async function verifyIdentityCredentials(email: string, password: string) {
  const threshold = positiveInteger("LOGIN_MAX_FAILED_ATTEMPTS");
  const minutes = positiveInteger("LOGIN_LOCKOUT_MINUTES");
  const pool = getPostgresPool();
  const { rows } = await pool.query<{ id: string; password_hash: string | null; eligible: boolean }>(
    `SELECT id, password_hash,
            status = 'active' AND (locked_until IS NULL OR locked_until <= now()) AS eligible
       FROM application_users WHERE lower(email) = lower($1) LIMIT 2`,
    [email.trim()],
  );
  if (rows.length !== 1 || !rows[0].eligible || !rows[0].password_hash) return invalid;
  const user = rows[0];
  const matches = await verifyPassword(password, user.password_hash);

  // Recheck authority after bcrypt. Concurrent updates increment the current row.
  const result = await pool.query(
    `UPDATE application_users
        SET failed_login_attempts = CASE WHEN $3 THEN 0 ELSE failed_login_attempts + 1 END,
            locked_until = CASE WHEN NOT $3 AND failed_login_attempts + 1 >= $4
                                THEN now() + make_interval(mins => $5) ELSE NULL END,
            last_login_at = CASE WHEN $3 THEN now() ELSE last_login_at END,
            updated_at = now()
      WHERE id = $1 AND password_hash = $2 AND lower(email) = lower($6)
        AND status = 'active' AND (locked_until IS NULL OR locked_until <= now())`,
    [user.id, user.password_hash, matches, threshold, minutes, email.trim()],
  );
  if (!matches || result.rowCount !== 1) return invalid;
  return { ok: true, userId: user.id } as const;
}
