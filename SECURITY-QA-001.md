# SECURITY-QA-001 보안 점검 보고서

- 대상: 하늘사랑교회 웹 (React 19, Vite, Supabase, Vercel API)
- 점검일: 2026-12-11
- 범위: 저장소 소스, SQL 마이그레이션, Edge Function, Vercel API
- 이번 단계에서 하지 않은 일: 기능 수정, 운영 데이터베이스 조회·변경, 회원·랭킹 데이터 변경, 운영 사이트에 대한 공격 재현
- 키·비밀번호 원문은 이 문서에 적지 않는다.

운영에 실제로 적용된 RLS·함수 정의는 대시보드에서 저장소와 달라질 수 있다. 아래 “소스에서 확인”은 저장소 SQL의 최종 정의이고, 운영 카탈로그를 이번 점검에서 읽지 않은 항목은 각 항목에 미검증으로 적었다.

## 요약

| 등급 | 건수 | 대표 항목 |
| --- | --- | --- |
| CRITICAL | 2 | 비밀번호 찾기 질문 덮어쓰기, 본인 프로필로 관리자 권한 변경 |
| HIGH | 3 | 비로그인 프로필 조회, 비밀번호 찾기 무제한 시도, 미니게임 점수 위조 |
| MEDIUM | 5 | 공개 스토리지 파일 종류, 예약 글 공개 RPC, 브라우저 로그, Edge CORS, 에디터 의존성 |
| LOW | 3 | CSP 없음, 회원관리 디버그 로그, 랭킹 동시성 |
| PASS | 8 | 비밀 키 커밋, 서비스 롤 키의 프론트 노출, 세션 로그아웃, 일부 관리자 API |
| UNVERIFIED | 4 | 운영 DB 정책 일치, 랭킹 SQL 적용 여부, 배포된 Edge JWT 설정, 빌드 산출물 재검사 |

수정은 이 문서 다음 단계에서 한다. 우선순위는 CRITICAL 두 건을 먼저, 그다음 미니게임 점수와 프로필 조회다.

---

## SEC-001 비밀번호 찾기 질문을 다른 회원 것으로 바꿀 수 있음

1. 보안 문제 ID: SEC-001
2. 위험도: CRITICAL
3. 관련 파일: `supabase/migrations/017_normalize_security_answer.sql` 34–65행, `supabase/fix_account_recovery.sql` 156–189행, `supabase/functions/reset-password/index.ts` 25–154행, `supabase/config.toml` 18–19행
4. 원인: `set_profile_security_recovery(p_user_id, …)` 는 `SECURITY DEFINER` 이고 `anon`, `authenticated` 에 실행 권한이 있다. 함수는 전달된 `p_user_id` 의 질문과 답변 해시를 갱신하며 `auth.uid()` 와 같은지 보지 않는다. `reset-password` Edge Function은 JWT 검증이 꺼져 있고, 이름·아이디·이메일·답변이 맞으면 서비스 롤로 비밀번호를 바꾼다.
5. 예상 피해: 대상 회원 UUID를 아는 호출자가 보안 답변을 자기 값으로 바꾼 뒤, 비밀번호 찾기로 그 계정에 로그인할 수 있다. 최고관리자 계정도 같은 경로다.
6. 확인 방법: 로컬 Supabase에만 테스트 회원 둘을 만든다. 회원 A의 세션 또는 anon 키로 `set_profile_security_recovery` 에 회원 B의 id와 새 답변을 보낸다. B의 질문 조회 결과가 바뀌면 재현된 것이다. 운영 프로젝트에는 이 호출을 보내지 않는다.
7. 권장 수정: 함수 안에서 `auth.uid() = p_user_id` 가 아니면 거절한다. `anon` 실행 권한을 제거한다. 비밀번호 변경은 기존 답변 검증 뒤에만 하고, 질문 변경은 로그인 세션에만 연다. 실패 횟수 제한을 둔다.
8. 기존 기능: 가입 직후 본인이 질문을 저장하는 흐름은 `auth.uid()` 검사를 통과하면 유지된다. 비로그인 상태에서의 질문 변경은 막힌다.
9. 수정 우선순위: 1. 출시 전에 즉시.

운영 함수 본문이 이 파일과 같은지는 이번 점검에서 조회하지 않았다. 상태: 소스는 확인, 운영 카탈로그는 UNVERIFIED.

## SEC-002 로그인한 회원이 자기 권한을 바꿀 수 있음

1. 보안 문제 ID: SEC-002
2. 위험도: CRITICAL
3. 관련 파일: `supabase/migrations/001_create_profiles.sql` 108–114행, `supabase/sql_editor_functions_only.sql` 115–118행, `supabase/migrations/042_profile_nickname.sql` 48–69행, `src/services/auth/roles.js` 294–310행
4. 원인: `Users can update own profile` 은 `auth.uid() = user_id` 만 본다. 컬럼 제한이 없다. 이후 트리거 `prevent_profile_name_change` 는 이름만 막는다. `role` 을 `super_admin` 으로 바꾸는 UPDATE를 거절하는 정책·트리거가 저장소에 없다. 화면의 `canManageMembers` 는 이 검사를 대신하지 못한다. `update_member_role_by_super_admin` 은 호출자가 최고관리자인지 보지만, 그 함수를 쓰지 않는 직접 UPDATE는 별개다.
5. 예상 피해: 일반 회원이 `profiles.role` 을 관리자 또는 최고관리자로 바꾸면 회원 관리, 게시판 운영, 미니게임, 중보기도 관리에 들어갈 수 있다.
6. 확인 방법: 로컬에 일반 회원으로 로그인한 뒤, 본인 행의 `role` 만 바꾸는 UPDATE를 보낸다. 행이 바뀌면 재현된 것이다. 운영 회원 행은 갱신하지 않는다.
7. 권장 수정: `BEFORE UPDATE` 트리거에서 호출자가 최고관리자 전용 RPC가 아니면 `role` 변경을 거절한다. 또는 `role` 컬럼 UPDATE 권한을 `authenticated` 에서 빼고, 변경은 `update_member_role_by_super_admin` 만 허용한다.
8. 기존 기능: 닉네임, 전화 등 본인 프로필 수정은 남긴다. 권한 변경 화면은 기존 RPC를 계속 쓴다.
9. 수정 우선순위: 1. SEC-001과 함께.

운영에 저장소 밖 트리거가 있는지는 UNVERIFIED.

## SEC-003 비로그인 조회가 프로필 행 전체를 열 수 있음

1. 보안 문제 ID: SEC-003
2. 위험도: HIGH
3. 관련 파일: `supabase/migrations/001_create_profiles.sql` 124–128행, `src/services/auth/login.js` 23–27행, `src/services/auth/profileSchema.js` 18–27행
4. 원인: anon 정책 `Allow login email lookup by username` 의 조건은 `username IS NOT NULL` 이다. RLS는 컬럼을 가리지 않는다. 로그인은 `email` 만 고르지만, 같은 정책으로 `phone`, `birth_date`, `role`, `security_question` 을 고를 수 있다. 이후 마이그레이션이 이 정책을 좁힌 기록이 없다.
5. 예상 피해: 아이디가 있는 회원의 연락처, 생년월일, 권한, 비밀번호 찾기 질문이 비로그인으로 수집된다. 질문은 SEC-001, SEC-004와 이어진다.
6. 확인 방법: 로컬 anon 키로 `profiles` 에서 `username` 이 있는 행의 `phone`, `role` 을 select 한다. 행이 반환되면 재현된 것이다.
7. 권장 수정: anon 이 테이블을 직접 읽지 못하게 한다. 로그인에 필요한 이메일은 `SECURITY DEFINER` 함수가 이메일만 반환하게 한다.
8. 기존 기능: 아이디로 로그인하는 흐름은 함수가 이메일을 돌려주면 유지된다.
9. 수정 우선순위: 2. SEC-001 직후.

## SEC-004 비밀번호 찾기와 아이디 찾기에 횟수 제한이 없음

1. 보안 문제 ID: SEC-004
2. 위험도: HIGH
3. 관련 파일: `supabase/functions/reset-password/index.ts`, `supabase/functions/verify_security_answer/index.ts`, `supabase/functions/find_by_name_email/index.ts`, `supabase/config.toml` 12–19행, `package.json` 17–20행
4. 원인: 세 함수는 `verify_jwt = false` 로 배포되도록 적혀 있다. 서비스 롤로 회원 정보를 읽고, 실패 횟수나 지연이 없다. `find_by_name_email` 은 이름과 이메일이 맞으면 아이디를 돌려준다. `reset-password` 는 답변이 맞으면 비밀번호를 교체한다. CORS는 `*` 이다 (`supabase/functions/_shared/cors.ts`).
5. 예상 피해: 이름·이메일·아이디를 아는 사람이 보안 답변을 반복 시도할 수 있다. 짧은 답변이면 계정 탈취로 이어진다. SEC-001이 열려 있으면 답변 추측 없이 같은 결과가 난다.
6. 확인 방법: 로컬 함수에 틀린 답변을 연속으로 보내고, 차단이나 지연이 없는지 본다. 운영에는 대량 요청을 보내지 않는다.
7. 권장 수정: 아이디·이메일·IP 기준으로 실패 횟수를 제한한다. 응답 시간을 맞춘다. 비밀번호 변경 오류의 원문을 클라이언트에 그대로 내리지 않는다 (`reset-password/index.ts` 149행의 `updateError.message`).
8. 기존 기능: 정상적인 한 번의 찾기·재설정은 남긴다. 짧은 시간에 많은 실패만 막는다.
9. 수정 우선순위: 2.

## SEC-005 미니게임 점수는 클라이언트가 정하고, 화면 제한은 서버에 없음

1. 보안 문제 ID: SEC-005
2. 위험도: HIGH
3. 관련 파일: `src/games/giftThief/score.js` 4–16행, `src/services/giftThief/ranking.js` 15–30행, `src/games/giftThief/AlleyRun.jsx` 166행과 557행, `supabase/migrations/087_gift_thief_ranking.sql`, `src/components/auth/GiftThiefRoute.jsx`, `src/data/giftThiefPromo.js`
4. 원인: 화면은 거리와 동전을 더해 `submit_gift_thief_run` 에 보낸다. 서버는 로그인 여부와 0 이상 1,000,000 이하인지만 보고, 그 합을 저장한다. 이동 거리, 동전, 선물 상자가 실제 플레이에서 나왔는지는 보지 않는다. 선물 개수는 요청에 없고 점수에도 없다. 이벤트 기간(미리보기 12월 10–14일, 운영 12월 15–25일)은 프론트 날짜 비교뿐이다. `canPlayGiftThief` 도 프론트다. RPC는 `authenticated` 이면 실행된다. 요청 횟수 제한이 없다.
5. 예상 피해: 로그인 세션을 가진 회원이 게임을 열지 않고 거리 1,000,000, 동전 1,000,000 을 등록할 수 있다. 관리자 테스트 모드가 아니어도 된다. 같은 방식으로 랭킹을 채울 수 있다. 이벤트 시작 전에도 RPC가 열려 있으면 기록이 쌓인다.
6. 확인 방법: 로컬에 마이그레이션 087을 적용한 뒤, 일반 회원 세션으로 임의의 `run_id` 와 상한 점수를 RPC에 보낸다. 랭킹에 그 합이 보이면 재현된 것이다. 운영 랭킹에는 쓰지 않는다.
7. 권장 수정: 서버가 발급한 짧은 세션과 종료 시각으로만 저장을 받는다. 거리·동전의 상한을 플레이 시간으로 다시 잡는다. 기간 밖이면 거절한다. 권한은 `canPlayGiftThief` 와 같은 조건을 함수 안에서 본다. 회원당 분당 저장 횟수를 제한한다.
8. 기존 기능: 정상 플레이의 게임 오버 저장은 남긴다. 상한을 플레이 가능한 범위로 낮추면 비정상 고득점만 거절된다. 선물 상자는 현재 점수에 없으므로 점수식은 그대로 둘 수 있다.
9. 수정 우선순위: 3. 이벤트 공개(2026-12-15) 전.

같은 파일에서 아래는 소스상 막혀 있다. 운영에 087이 적용됐는지는 UNVERIFIED. 이전 작업 기록에는 미적용으로 남아 있었고, 이번 점검에서 운영 함수 존재 여부를 조회하지 않았다. 미적용이면 위조 저장은 실패하고, 적용되면 SEC-005가 그대로 열린다.

| 항목 | 소스 판정 |
| --- | --- |
| 다른 회원 id로 기록 | 함수가 `auth.uid()` 를 쓴다. 인자로 사용자 id를 받지 않는다. PASS (087 적용 시) |
| 표시 이름 | `get_gift_thief_ranking` 이 `profiles` 의 닉네임·이름만 쓴다. 요청 본문의 이름을 믿지 않는다. PASS (087 적용 시) |
| 같은 run id 재등록 | 기본 키 충돌 시 소유자가 같으면 기존 점수를 유지한다. 다른 회원이면 `invalid score`. PASS (087 적용 시) |
| 랭킹 행 직접 수정·삭제 | 테이블 권한을 `anon`, `authenticated` 에서 걷는다. PASS (087 적용 시) |
| 음수, null, 상한 초과 | 함수와 CHECK가 거절한다. 소수점은 integer 인자라 거절된다. PASS (087 적용 시) |
| 선물 상자 수량 | 점수에 포함되지 않고 서버 검증도 없다. 랭킹 조작 경로는 거리·동전이다. |
| 게임 세션 | 서버가 발급한 세션이 없다. `run_id` 는 클라이언트가 만든다. SEC-005에 포함 |
| 총점 | `distance_m + coins`. 서버가 다시 더한다. 입력값 자체는 신뢰하지 않는다. |

## SEC-006 예약 글 공개 함수가 비로그인에도 열려 있음

1. 보안 문제 ID: SEC-006
2. 위험도: MEDIUM
3. 관련 파일: `supabase/migrations/043_board_post_scheduled.sql` 47–81행, `supabase/functions/publish-scheduled-posts/index.ts` 14–19행
4. 원인: `publish_due_board_posts` 는 예약 시각이 지난 글만 `public` 으로 바꾸지만, 실행 권한이 `anon` 과 `authenticated` 에도 있다. Edge Function은 cron 비밀값을 보지만, RPC는 그 검사를 다시 하지 않는다.
5. 예상 피해: 예약 시각이 된 글이 관리자 조작 없이 공개될 수 있다. 아직 시각이 되지 않은 글을 임의로 공개하는 경로는 이 함수에 없다.
6. 확인 방법: 로컬에 예약 시각이 지난 테스트 글을 두고, anon 으로 함수만 호출한다. 그 글만 공개되면 범위가 확인된 것이다.
7. 권장 수정: 실행 권한을 `service_role` 로 한정한다. 주석의 “클라이언트에서 호출해도 안전”은 권한 축소 후에만 맞다.
8. 기존 기능: cron Edge Function은 서비스 롤로 계속 호출할 수 있다.
9. 수정 우선순위: 4.

## SEC-007 게시판 파일이 공개 버킷에 종류 제한 없이 올라갈 수 있음

1. 보안 문제 ID: SEC-007
2. 위험도: MEDIUM
3. 관련 파일: `supabase/migrations/005_board_posts.sql` 90–98행, `supabase/migrations/034_senior_pastor_full_board_ops.sql` 88–137행, `supabase/migrations/060_board_upload_size_limit.sql`, `src/services/board/storage.js` 83–92행
4. 원인: `board-uploads` 는 공개 버킷이고 읽기 정책은 버킷 id만 본다. 쓰기는 게시판 작성 권한을 보지만 확장자나 MIME은 보지 않는다. 업로드는 `upsert: true` 이고 `contentType` 은 브라우저가 보낸 값을 그대로 쓴다. 크기 상한은 200MB다.
5. 예상 피해: 작성 권한이 있는 계정이 HTML이나 SVG를 올리면, 공개 URL로 열리는 파일에서 스크립트가 실행될 수 있다. 본문 HTML은 DOMPurify로 거르지만 (`src/utils/sanitizeBoardHtml.js`), 스토리지 파일 URL은 그 필터 밖이다.
6. 확인 방법: 로컬 작성 권한 계정으로 테스트용 SVG를 올리고, 공개 URL의 응답 Content-Type을 본다. 운영 버킷에는 올리지 않는다.
7. 권장 수정: 허용 확장자와 MIME을 스토리지 정책과 서버에서 같이 제한한다. SVG·HTML은 거절한다. 공개 URL은 이미지·영상만 연다.
8. 기존 기능: 사진·영상 업로드는 허용 목록에 포함하면 유지된다.
9. 수정 우선순위: 5.

## SEC-008 로그인과 회원관리 로그에 세션과 오류 본문이 남음

1. 보안 문제 ID: SEC-008
2. 위험도: MEDIUM
3. 관련 파일: `src/services/auth/login.js` 21–75행, `src/services/auth/memberManagement.js` 6–20행과 80–128행, `src/lib/supabase.js` 71–80행
4. 원인: 로그인은 `console.log(data)`, `console.log(authData)` 로 조회 결과와 로그인 응답을 찍는다. 응답에는 세션 토큰이 들어간다. 회원관리 화면은 RPC 오류 전체를 콘솔에 찍는다. Supabase 클라이언트 초기화는 URL과 키 길이를 찍고, 키 원문은 찍지 않는다.
5. 예상 피해: 공용 PC나 콘솔을 볼 수 있는 확장 기능이 세션을 가져갈 수 있다. 오류 본문에 내부 힌트가 있으면 그대로 노출된다.
6. 확인 방법: 로컬에서 로그인하고 브라우저 콘솔에 세션 객체가 찍히는지 본다. 운영 계정으로 확인한 뒤에는 그 브라우저에서 로그아웃한다.
7. 권장 수정: 토큰, 이메일, 회원 목록이 포함된 객체를 콘솔에 남기지 않는다. 실패는 코드만 남긴다.
8. 기존 기능: 로그인과 회원관리 동작은 바뀌지 않는다.
9. 수정 우선순위: 5.

## SEC-009 Edge Function CORS와 오류 메시지

1. 보안 문제 ID: SEC-009
2. 위험도: MEDIUM
3. 관련 파일: `supabase/functions/_shared/cors.ts` 1–44행, `supabase/functions/reset-password/index.ts` 148–150행, `supabase/functions/delete-account/index.ts` 74–79행
4. 원인: 허용 Origin이 `*` 이고, 예외 처리가 `error.message` 를 JSON으로 돌려준다. 쿠키 세션이 아니라 `Authorization` 헤더를 쓰므로 브라우저 CSRF 형태는 제한적이다. 다만 아무 사이트에서 비밀번호 찾기 API를 호출할 수 있다.
5. 예상 피해: 다른 사이트가 피해자의 브라우저를 통해 찾기 API를 호출할 수 있다. 비밀번호 변경 자체는 보안 답변을 알아야 한다. 상세 오류는 서버 구성을 드러낼 수 있다.
6. 확인 방법: 로컬 함수에 허용되지 않은 Origin으로 preflight를 보내고 `Access-Control-Allow-Origin` 을 확인한다.
7. 권장 수정: 운영 도메인만 허용한다. 500 응답은 고정 문구로 바꾼다.
8. 기존 기능: `www.hlckm.co.kr` 과 `hlckm.co.kr` 에서의 호출은 허용 목록에 넣으면 유지된다.
9. 수정 우선순위: 6.

## SEC-010 의존성 취약점

1. 보안 문제 ID: SEC-010
2. 위험도: MEDIUM
3. 관련 파일: `package.json`, `package-lock.json`. 2026-12-11 `npm audit` 결과
4. 원인: 취약점 50건(critical 1, high 45, moderate 4). critical은 `cross-spawn` 으로, 직접 의존성이 아닌 개발 도구 쪽이다. high의 다수는 TipTap `@tiptap/core` 권고(Markdown 파서 ReDoS, `mergeAttributes` 의 `__proto__`)에서 따라온다. TipTap은 게시판 편집기에 포함된다. 본문 표시는 DOMPurify를 거친다.
5. 예상 피해: 편집기가 악의적인 문서를 열 때 브라우저가 멈추거나, 속성 병합 경로가 열리면 DOM 속성이 예상과 달라질 수 있다. `cross-spawn` 은 사이트 방문자의 요청 경로가 아니다.
6. 확인 방법: `npm audit` 로 개수를 다시 본다. 수정은 잠금 파일을 바꾼 뒤 게시판 편집기 저장·표시를 로컬에서 확인한다. `npm audit fix` 를 무조건 실행하지 않는다.
7. 권장 수정: TipTap을 권고가 해결된 버전으로 올린다. 개발 도구 취약점은 런타임 배포와 분리해 갱신한다.
8. 기존 기능: 에디터 메이저 업그레이드면 글 작성 화면을 다시 확인해야 한다.
9. 수정 우선순위: 6.

## SEC-011 Content-Security-Policy 없음

1. 보안 문제 ID: SEC-011
2. 위험도: LOW
3. 관련 파일: `index.html`, `vercel.json`
4. 원인: CSP, `X-Content-Type-Options`, `Referrer-Policy` 헤더가 설정 파일에 없다.
5. 예상 피해: XSS가 생길 때 인라인 스크립트 실행을 브라우저가 추가로 막지 못한다. CSP만으로 SEC-001은 막히지 않는다.
6. 확인 방법: 배포 응답 헤더에 `Content-Security-Policy` 가 없는지 본다.
7. 권장 수정: 스크립트·연결 대상을 필요한 출처(자체, Supabase, 지도 타일)로 제한하는 CSP를 단계적으로 넣는다.
8. 기존 기능: 카카오 약도, Leaflet 타일, Supabase, YouTube 임베드를 허용 목록에 넣지 않으면 그 기능이 깨진다. 도입 시 그 출처를 포함한다.
9. 수정 우선순위: 7.

## SEC-012 회원관리 디버그 출력

1. 보안 문제 ID: SEC-012
2. 위험도: LOW
3. 관련 파일: `src/services/auth/memberManagement.js`, `src/games/giftThief/spawn.js` 465행
4. 원인: 회원 목록 응답과 권한 변경 요청이 콘솔에 남는다. 미니게임은 장애물 생성 수를 `console.info` 로 남긴다.
5. 예상 피해: 관리자 화면을 연 브라우저에 회원 식별 정보가 남는다. 게임 로그는 점수 검증과 무관하다.
6. 확인 방법: 로컬 관리자 화면을 열고 콘솔을 본다.
7. 권장 수정: 운영 빌드에서 해당 로그를 제거한다.
8. 기존 기능: 화면 동작은 유지된다.
9. 수정 우선순위: 8.

## SEC-013 랭킹 조회 경쟁

1. 보안 문제 ID: SEC-013
2. 위험도: LOW
3. 관련 파일: `supabase/migrations/087_gift_thief_ranking.sql` 64–93행
4. 원인: 같은 `run_id` 의 동시 INSERT는 기본 키로 한 건만 남긴다. 서로 다른 `run_id` 의 순위 계산은 저장 직후 전체 순번이라, 동시에 끝나면 응답의 `rank` 가 잠시 어긋날 수 있다. 저장된 점수 합은 CHECK로 유지된다.
5. 예상 피해: 직후 응답의 등수만 흔들린다. 다음 조회에서 다시 계산된다.
6. 확인 방법: 로컬에서 서로 다른 `run_id` 두 건을 동시에 저장하고, 응답 등수와 이후 랭킹 조회를 비교한다.
7. 권장 수정: 응답 등수는 조회 함수만 쓰게 한다.
8. 기존 기능: 저장 성공 여부는 유지된다.
9. 수정 우선순위: 9.

---

## PASS

### SEC-P01 환경 변수와 저장소의 비밀 키

1. ID: SEC-P01
2. 위험도: PASS
3. 위치: `.gitignore` 14–15행, 29행. 로컬 `.env` 는 Git 추적 대상이 아니다. `git log --all -- .env` 에 커밋이 없다. `sb_secret_` 와 JWT 형태(`eyJhbGci`)는 현재 트리와 이력 검색에서 나오지 않았다.
4. 원인: `.env` 와 `.env.*` 가 무시된다.
5. 피해: 해당 없음.
6. 확인: `git ls-files --error-unmatch .env` 가 추적되지 않음을 반환했다.
7. 권장: 현재 상태 유지. 서비스 롤 키는 Vercel·Supabase 비밀 저장소에만 둔다. `VITE_` 접두사를 붙이지 않는다.
8. 영향: 없음.
9. 우선순위: 유지.

로컬 `.env` 에 있는 이름은 `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_NAVER_MAP_CLIENT_ID` 세 개다. 서비스 롤 키 이름은 없다. publishable 키와 네이버 지도 클라이언트 ID는 브라우저에 들어가는 공개 키다. 값은 여기 적지 않는다.

`SERVICE_ROLE` 문자열이 들어 있는 과거 커밋은 변수 이름과 오류 안내 문구였다. 키 원문 커밋으로 보지 않았다.

### SEC-P02 프론트엔드에 서비스 롤 키가 없음

1. ID: SEC-P02
2. 위험도: PASS
3. 위치: `src/lib/supabase.js` 5–6행, `api/record-ip-visit.js` 24–31행
4. 원인: 브라우저는 publishable 키만 읽는다. IP 기록 API는 `SUPABASE_SERVICE_ROLE_KEY` 가 없으면 기록하지 않는다. `VITE_` 로 서비스 롤을 읽는 코드는 없다.
5. 피해: 해당 없음.
6. 확인: 소스 검색. 운영 빌드 산출물(`dist`)은 이번 점검에서 다시 만들지 않았다. 그 파일 검사는 UNVERIFIED.
7. 권장: 배포 환경 변수 목록에서 `VITE_` 로 시작하는 비밀 키가 없는지만 추가로 본다.
8. 영향: 없음.
9. 우선순위: 유지. 빌드 산출물 확인은 다음 단계의 짧은 점검.

### SEC-P03 로그아웃과 세션

1. ID: SEC-P03
2. 위험도: PASS
3. 위치: `src/contexts/AuthContext.jsx` 147–151행, `src/lib/supabase.js` 24–26행과 82–88행
4. 원인: 로그아웃은 `supabase.auth.signOut()` 을 호출한다. 세션은 localStorage에 두고, 브라우저를 닫으면 다음 방문에서 토큰을 지우는 처리가 있다. 자동 갱신이 켜져 있다.
5. 피해: 해당 없음. 만료 시각의 운영값(Supabase Auth 설정)은 이번 점검에서 읽지 않았다. 그 숫자만 UNVERIFIED.
6. 확인: 코드 경로. 운영 JWT 만료 분은 대시보드 확인이 필요하다.
7. 권장: 대시보드의 JWT 만료와 새로고침 정책을 한 번 읽어 문서에 적는다.
8. 영향: 없음.
9. 우선순위: 참고.

### SEC-P04 회원 삭제와 권한 변경 RPC의 서버 검사

1. ID: SEC-P04
2. 위험도: PASS
3. 위치: `supabase/functions/admin-delete-member/index.ts` 67–87행, `supabase/functions/delete-account/index.ts` 28–66행, `supabase/migrations/013_super_admin_member_management.sql` 37–38행, `supabase/functions/unlink-kakao/index.ts` 200–221행, `supabase/functions/convert-kakao-to-email-login/index.ts` 161–182행
4. 원인: 회원 삭제 Edge Function은 호출자 JWT로 `profiles.role` 이 `super_admin` 인지 본다. 본인 탈퇴는 관리자 역할을 거절한다. 카카오 연결 해제는 로그인 사용자를 확인한 뒤 그 사용자만 다룬다. 역할 변경 RPC는 `is_super_admin()` 을 통과해야 한다.
5. 피해: 이 경로만 보면 비로그인 삭제와 일반 회원의 RPC 권한 변경은 막힌다. SEC-002의 직접 UPDATE는 여기 포함되지 않는다.
6. 확인: 소스. 운영 함수 정의는 UNVERIFIED.
7. 권장: SEC-002를 막아 직접 UPDATE 경로를 없앤다.
8. 영향: 없음.
9. 우선순위: SEC-002에 종속.

### SEC-P05 게시판 HTML XSS 필터

1. ID: SEC-P05
2. 위험도: PASS
3. 위치: `src/utils/sanitizeBoardHtml.js`, `src/components/board/BoardPostDetail.jsx` 223행
4. 원인: 본문은 DOMPurify 허용 태그를 거친 뒤 `dangerouslySetInnerHTML` 로 넣는다. YouTube id는 11자 제한, video `src` 는 `board-uploads` 공개 경로만 허용한다.
5. 피해: 본문 HTML 기준으로는 일반 스크립트 삽입이 걸러진다. SEC-007의 파일 URL은 별개다.
6. 확인: 필터 코드.
7. 권장: `style` 속성 허용 범위를 이후 단계에서 더 좁힌다.
8. 영향: 서식 있는 글은 유지된다.
9. 우선순위: 개선 여지. 현재 본문 경로는 통과.

### SEC-P06 SQL 조합

1. ID: SEC-P06
2. 위험도: PASS
3. 위치: `src`, `api`
4. 원인: 앱 코드에서 문자열로 SQL을 만들어 실행하는 호출이 검색되지 않았다. 데이터 접근은 Supabase 클라이언트와 RPC 인자다.
5. 피해: 해당 없음.
6. 확인: `.query(`, 템플릿 SQL 검색.
7. 권장: RPC 인자 검증은 SEC-001과 SEC-005에서 다룬다.
8. 영향: 없음.
9. 우선순위: 유지.

### SEC-P07 가입 시 역할 기본값

1. ID: SEC-P07
2. 위험도: PASS (가입 페이로드에 한함)
3. 위치: `src/services/auth/signup.js` 1429–1440행, `supabase/migrations/001_create_profiles.sql` 87–88행
4. 원인: 가입 페이로드의 `role` 은 `member` 다. `create_profile_after_signup` 도 `member` 를 넣는다. 이 경로는 가입 시점의 역할 지정을 막는다. 가입 이후 UPDATE는 SEC-002다.
5. 피해: 가입 요청만으로는 관리자가 되지 않는다.
6. 확인: 소스.
7. 권장: SEC-002 수정.
8. 영향: 없음.
9. 우선순위: SEC-002에 포함.

### SEC-P08 쓰레기통 정리 cron

1. ID: SEC-P08
2. 위험도: PASS
3. 위치: `supabase/functions/purge-content-trash/index.ts` 98–103행, `supabase/config.toml` 27–28행
4. 원인: JWT 검증은 꺼져 있으나 `x-cron-secret` 이 환경 값과 같아야 한다. 비밀이 비어 있으면 거절한다.
5. 피해: 비밀이 유출되지 않는 한 외부 호출은 거절된다.
6. 확인: 소스. 운영 비밀 설정 여부는 UNVERIFIED.
7. 권장: 비밀은 Edge Secret에만 둔다. 저장소의 cron SQL 예시에 실제 값을 넣지 않는다.
8. 영향: 없음.
9. 우선순위: 유지.

---

## UNVERIFIED

### SEC-U01 운영 데이터베이스 정책

이번 점검에서 운영 프로젝트의 `pg_policies`, 함수 본문, 버킷 정책을 조회하지 않았다. SEC-001, SEC-002, SEC-003, SEC-005는 저장소의 최종 SQL 기준이다. 대시보드에만 있는 수정이 있으면 등급이 달라진다. 다음 단계의 첫 확인은 읽기 전용으로 함수 정의와 정책 이름만 대조하는 것이다. 회원 행과 랭킹 행은 갱신하지 않는다.

### SEC-U02 미니게임 랭킹 SQL 적용 여부

`supabase/migrations/087_gift_thief_ranking.sql` 은 저장소에 있다. 운영에 적용됐는지는 조회하지 않았다. 적용 전에는 위조 저장이 실패하고, 적용 후에는 SEC-005가 열린다.

### SEC-U03 배포된 Edge Function의 JWT 설정

`supabase/config.toml` 과 `package.json` 의 `--no-verify-jwt` 는 배포 스크립트 기준이다. 호스팅된 함수가 그 스크립트로 배포된 상태인지는 확인하지 않았다.

### SEC-U04 운영 빌드 산출물

`dist` 는 gitignore 되어 있다. 이번 점검에서 프로덕션 빌드를 다시 만들어 묶인 환경 변수를 검색하지 않았다. 소스상 `VITE_` 비밀 키는 없다.

### 입력값 검증 중 이번 소스 검토로 끝내지 않은 것

게시판 제목 길이, 중보기도 본문 길이, 날짜 필드의 DB CHECK는 테이블마다 다르다. 전 테이블 CHECK 목록을 운영 카탈로그와 대조하지 않았다. 미니게임 숫자 범위는 SEC-005에 적었다. 중복 가입 아이디는 `is_username_available` 과 UNIQUE에 기대며, 운영 인덱스는 미조회다.

---

## 수정 순서

1. SEC-001 보안 질문 함수에 본인 확인을 넣고 anon 실행을 제거한다.
2. SEC-002 `role` 직접 변경을 트리거 또는 컬럼 권한으로 막는다.
3. SEC-003 anon 프로필 SELECT를 이메일만 반환하는 함수로 바꾼다.
4. SEC-004 비밀번호 찾기 횟수를 제한한다.
5. SEC-005 미니게임 저장에 권한, 기간, 점수 상한, 횟수 제한을 넣는다. 087 적용 여부를 읽기 전용으로 먼저 확인한다.
6. SEC-006, SEC-007, SEC-008, SEC-009.
7. SEC-010 TipTap 갱신과 SEC-011 CSP는 화면 회귀를 보면서 진행한다.

이 문서는 분석만 담는다. 애플리케이션 코드와 운영 데이터는 바꾸지 않았다.
