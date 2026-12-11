import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const sql = readFileSync(
  new URL('../supabase/migrations/088_restrict_profile_security_recovery.sql', import.meta.url),
  'utf8',
)
const edge = readFileSync(
  new URL('../supabase/functions/reset-password/index.ts', import.meta.url),
  'utf8',
)

assert.match(sql, /auth\.uid\(\)/)
assert.match(sql, /SECURITY DEFINER/)
assert.match(sql, /SET search_path = public, extensions/)
assert.match(sql, /p_user_id IS DISTINCT FROM v_uid/)
assert.match(sql, /WHERE user_id = v_uid/)
assert.match(sql, /REVOKE ALL ON FUNCTION public\.set_profile_security_recovery\(uuid, text, text\) FROM PUBLIC/)
assert.match(sql, /REVOKE ALL ON FUNCTION public\.set_profile_security_recovery\(uuid, text, text\) FROM anon/)
assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.set_profile_security_recovery\(uuid, text, text\) TO authenticated/)
assert.doesNotMatch(sql, /GRANT EXECUTE ON FUNCTION public\.set_profile_security_recovery\(uuid, text, text\) TO anon/)
assert.doesNotMatch(sql, /WHERE user_id = p_user_id/)

assert.match(edge, /recovery_disabled/)
assert.doesNotMatch(edge, /updateUserById/)
assert.doesNotMatch(edge, /SERVICE_ROLE/)
assert.doesNotMatch(edge, /security_answer/)

console.log('PASS SEC-001 migration and reset-password function refuse unowned writes')
