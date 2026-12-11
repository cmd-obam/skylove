# SECURITY-FIX-001

SEC-001 보안 질문 변경 취약점에 대한 확인과 수정 준비 기록이다. 2026-12-11 작업. 운영 데이터베이스에는 SQL을 적용하지 않았고, 회원 비밀번호와 회원 행은 바꾸지 않았다. 운영에서 막힌 것을 확인하기 전에는 해결 완료로 보지 않는다.

## 운영 DB 확인 결과

프로젝트 참조는 저장소의 Supabase URL 호스트와 같다. 로컬 `.env`에는 브라우저용 publishable 키만 있고, 서비스 롤 키는 없다. 스키마 루트(`/rest/v1/`)는 secret 키만 허용해 정책 목록과 함수 본문은 읽지 못했다.

읽기 전용으로 확인한 내용:

| 항목 | 결과 |
| --- | --- |
| Auth 상태 | `/auth/v1/health` 200. GoTrue v2.199.0 |
| `set_profile_security_recovery` | 운영에 있다. 비로그인 키로 호출하면 본인 확인 없이 함수 본문이 실행된다 |
| 함수 본문 전문 | 읽지 못함 |
| EXECUTE 권한 목록 | 카탈로그를 읽지 못함. 비로그인 키로 실행된 것으로 anon 또는 PUBLIC 실행은 열려 있다 |
| SECURITY DEFINER | 소스 정의는 DEFINER. 운영 본문은 읽지 못함 |
| `reset-password` Edge Function | `POST /functions/v1/reset-password` 가 404 `NOT_FOUND`. 배포되어 있지 않다 |
| 다른 Edge Function | `find_by_name_email`, `verify_security_answer`, `delete-account`, `admin-delete-member` 도 같은 방식으로 404 |
| 배포된 JWT 설정 | 함수가 없어 확인하지 못함 |
| RLS 정책 이름 | 카탈로그 미조회 |
| anon의 `profiles` 조회 | 한 행에서 `role`, `phone`, `security_question` 컬럼을 읽을 수 있었다. 값은 기록하지 않음 |
| 관리자 계정, 권한 변경 이력 | 이력 테이블이 저장소에 없고, 운영 로그를 읽지 못함 |
| 인증·비밀번호 변경 로그 | secret 키가 없어 미조회 |

비로그인 확인 호출은 `p_user_id`, 질문, 답변을 모두 비운 한 번이다. 응답은 `400` / `P0001` / `Security question is required` 이다. 이 문장은 저장소의 기존 함수에서 `UPDATE` 앞에 있다. 로그인 검사가 먼저 있었다면 `로그인이 필요합니다` 가 먼저 나왔을 것이다. 비밀번호는 보내지 않았다.

## 실제 취약점 존재 여부

있다. 운영의 `set_profile_security_recovery` 는 로그인하지 않은 호출을 함수 안에서 거절하지 않는다. 질문이 비어 있어 이번 호출은 행을 고치기 전에 멈췄다. 질문과 답변을 채워 다른 회원 id로 호출하면 그 회원의 보안 질문을 덮어쓸 수 있는 상태다. 그 호출은 하지 않았다.

비밀번호를 보안 답변만으로 바꾸는 Edge Function은 현재 URL에 없다. 화면의 비밀번호 재설정은 이메일 인증 세션 뒤 `auth.updateUser` 를 사용한다 (`src/services/auth/passwordReset.js`). 보안 질문을 덮어쓰는 것만으로 비밀번호가 바뀌지는 않는다. 질문을 가로채고, 나중에 답변만으로 비밀번호를 바꾸는 함수가 배포되면 계정 탈취로 이어진다.

## 긴급 차단 필요 여부

필요하다. 차단 SQL은 `supabase/migrations/088_restrict_profile_security_recovery.sql` 에 있다. 관리자 승인 전이라 운영에 실행하지 않았다.

## 취약점 발생 원인

`supabase/migrations/017_normalize_security_answer.sql` 과 `supabase/fix_account_recovery.sql` 의 함수가 `p_user_id` 로 `profiles` 를 고친다. `auth.uid()` 비교가 없고, `anon` 과 `authenticated` 에 실행 권한이 있다. `SECURITY DEFINER` 라서 호출자 권한 대신 함수 소유자 권한으로 갱신된다.

## 수정된 파일 및 함수

- `supabase/migrations/088_restrict_profile_security_recovery.sql`
- `supabase/functions/reset-password/index.ts`
- `supabase/config.toml` 의 `reset-password` `verify_jwt`
- `package.json` 배포 스크립트
- `scripts/test-sec-001-security-recovery.mjs`

`set_profile_security_recovery` 변경:

- `auth.uid()` 가 없으면 거절한다.
- 인자 `p_user_id` 가 `auth.uid()` 와 다르면 거절한다. 없는 값도 거절한다.
- 갱신 대상은 `auth.uid()` 이다.
- `PUBLIC` 과 `anon` 실행 권한을 제거한다.
- `authenticated` 만 실행할 수 있다.
- `SECURITY DEFINER` 와 `search_path = public, extensions` 는 유지한다. 해시 함수가 extensions에 있다.
- 답변 원문은 반환하지 않는다.

재인증(비밀번호를 한 번 더 확인)은 넣지 않았다. 가입과 일반 로그인 등록은 이미 그 세션으로 질문을 저장한다. 재인증을 지금 넣으면 그 흐름이 막힌다. 다른 회원 변경은 세션 검사로 막힌다.

`reset-password` 함수는 비밀번호를 저장하지 않고 `403` `recovery_disabled` 를 반환한다. 서비스 롤과 `updateUserById` 호출을 제거했다. 이 함수는 지금 운영에 없으므로, 배포하기 전에는 운영 동작이 바뀌지 않는다. 배포 스크립트에서 이 함수를 `--no-verify-jwt` 묶음에서 뺐다.

## SQL 변경 사항

새 마이그레이션만 추가했다. 기존 마이그레이션 파일은 고치지 않았다. 008, 017, `fix_account_recovery.sql` 을 다시 실행하면 열린 함수가 돌아온다. 복구는 그 파일들이 아니라 088을 다시 적용하는 것이다.

적용 후 기존 질문, 답변 해시, 비밀번호, 권한 행은 그대로다. 로그인 세션이 있는 회원만 자기 질문을 저장할 수 있다.

## 테스트 결과

`node --test scripts/test-sec-001-security-recovery.mjs` 1건 통과. 검사 내용은 마이그레이션 문장과 Edge Function 소스다. 로컬 Postgres가 없어 새 함수를 실행해 거절을 보지 못했다.

운영에서 확인한 것은 수정 전 함수다. 비로그인 호출이 질문 누락 오류까지 진행했다. 수정 후 거절은 아직 운영에서 보지 못했다.

로그인, 로그아웃, 회원정보 수정 화면은 이번 변경으로 코드를 건드리지 않았다. 브라우저 재확인은 하지 않았다.

## 운영 반영 여부

하지 않았다. 승인 후 순서:

1. 운영 SQL 편집기에서 `supabase/migrations/088_restrict_profile_security_recovery.sql` 전체를 한 번 실행한다.
2. 테스트 계정으로만 확인한다. 비로그인 호출은 `로그인이 필요합니다` 여야 한다. 다른 회원 id는 `본인 계정만 보안 질문을 변경할 수 있습니다` 여야 한다. 본인 세션의 질문 저장은 성공해야 한다.
3. 실제 회원 비밀번호와 보안 질문은 시험하지 않는다.
4. Edge Function `reset-password` 를 배포할지는 별도 승인이다. 배포하면 답변만으로 비밀번호를 바꾸는 경로가 403이 된다. 배포하지 않아도 그 URL은 지금 404다.
5. 위 거절이 운영에서 확인되기 전에는 SEC-001을 해결 완료로 적지 않는다.

## 미검증 항목

- 운영 함수 본문 전문, GRANT 목록, RLS 정책 이름
- 관리자 목록과 권한 변경 이력
- Auth 감사 로그
- 088 적용 뒤의 운영 거절
- 로컬 데이터베이스에서의 실행
- `verify_password_recovery_answer` 가 운영에 있는지는 호출하지 않음

## 추가 보안 문제

이번 작업에서 고치지 않는다.

- SEC-002. 본인 프로필 UPDATE로 `role` 을 바꿀 수 있는 정책. 운영 정책 본문은 미조회.
- SEC-003. anon이 `profiles` 의 `role`, `phone`, `security_question` 을 조회할 수 있다. 운영에서 컬럼 조회가 되었다.
- SEC-004. 보안 답변 검증 RPC와 화면의 로컬 횟수 제한. 서버 횟수 제한은 없다. Edge `verify_security_answer` 는 404.
- SEC-005. 미니게임 점수. 범위 밖.
- SEC-014. `create_profile_after_signup` 은 프로필이 아직 없을 때 보안 답변 해시를 넣고, 소스상 `anon` 도 실행할 수 있다. `auth.uid()` 검사가 없다. 이미 있는 프로필의 질문을 덮어쓰지는 않는다. 운영 호출은 하지 않아 적용 여부는 미검증.

## 기존 회원에게 미치는 영향

088을 적용하기 전에는 없다. 이 저장소 변경만으로는 운영 함수가 바뀌지 않는다.

적용 이후:

- 이미 저장된 비밀번호, 보안 질문, 권한은 유지된다.
- 로그인한 회원의 본인 질문 저장은 유지된다. 가입, 카카오 일반 로그인 등록, 프로필 보완이 이 함수를 쓴다.
- 세션 없이 질문을 저장하는 호출은 실패한다. 가입 코드는 그 실패를 이미 치명 오류로 보지 않는다.
- 화면의 이메일 인증 후 비밀번호 변경은 이 함수를 쓰지 않으므로 유지된다.
- 디자인, 미니게임 점수, 랭킹은 변경하지 않았다.

## 해결 상태

미완료. 운영 함수가 비로그인 변경을 거절하는 것을 확인한 뒤에만 완료로 볼 수 있다.

## 2026-12-11 운영 재검증

운영에 088을 적용했다는 확인 요청을 받고, 비로그인 키로 질문과 답변을 비운 호출을 다시 보냈다. 응답은 여전히 `400` / `P0001` / `Security question is required` 이다. 088이 적용된 함수라면 `로그인이 필요합니다` 이거나, anon 실행 권한이 없으면 함수 본문에 들어가지 못한다. 이 프로젝트의 함수는 수정 전 상태다.

존재하지 않는 회원 id에 대한 프로필 수정 요청은 대상 행이 0건이었다. 회원 데이터는 바뀌지 않았다.

본인 질문 저장, 회원가입, 회원정보 수정, 이메일 인증 비밀번호 변경은 테스트 계정 세션이 없어 실행하지 않았다. 화면 코드는 이번 재검증에서 깨지지 않게 두었다.

SEC-001은 완료로 처리하지 않는다. `089_restrict_profile_role_update.sql` 이 같은 함수 정의를 다시 넣는다. 그 파일을 운영에 적용한 뒤 같은 비로그인 호출이 거절되는지를 다시 봐야 한다.
