import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const sql = readFileSync(
  new URL('../supabase/migrations/089_restrict_profile_role_update.sql', import.meta.url),
  'utf8',
)
const oauth = readFileSync(
  new URL('../src/services/auth/oauthProfile.js', import.meta.url),
  'utf8',
)
const recovery = readFileSync(
  new URL('../src/services/auth/securityRecovery.js', import.meta.url),
  'utf8',
)
const guard = readFileSync(new URL('../supabase/fix_account_recovery.sql', import.meta.url), 'utf8')

assert.match(sql, /REVOKE UPDATE ON TABLE public\.profiles FROM PUBLIC, anon, authenticated/)
assert.match(sql, /GRANT UPDATE \(/)
assert.doesNotMatch(sql, /GRANT UPDATE \([\s\S]*\brole\b/)
assert.match(sql, /권한은 변경할 수 없습니다/)
assert.match(sql, /가입 시 권한은 일반 회원만 가능합니다/)
assert.match(sql, /회원 식별자는 변경할 수 없습니다/)
assert.match(sql, /auth\.uid\(\)/)
assert.match(sql, /p_user_id IS DISTINCT FROM v_uid/)
assert.match(sql, /REVOKE ALL ON FUNCTION public\.set_profile_security_recovery\(uuid, text, text\) FROM anon/)
assert.match(oauth, /profileFieldsForMemberUpdate/)
assert.doesNotMatch(recovery, /fix_account_recovery\.sql/)
assert.match(guard, /다시 실행하지 않습니다/)

console.log('PASS SEC-002 role guard and SEC-001 restatement')
