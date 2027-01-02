# BOARD-001 글쓰기 개선 결과

작업일: 2027-01-02

## 1. 확인된 게시판

교회소식, 교회앨범, 담임목사 이야기, 주일예배, 엘샤다이 찬양단, 매일 묵상, 교회 주보(교회소식 서식), 중보기도, 새가족 안내.

자세한 표는 `docs/BOARD-001-editor-inventory.md`에 있습니다.

## 2. 게시판별 고유 기능

- 교회소식: 일반 본문, 주보 V1/V2 서식, 대표 이미지, 첨부파일, 예약 게시
- 교회앨범: 본문 다중 이미지, 대표 이미지, 선택 유튜브 링크
- 주일예배·엘샤다이: 필수 유튜브 링크와 썸네일 미리보기
- 매일 묵상: 날짜, 대표 이미지, 이미지 설명, 성경 말씀, 예약, 임시저장, 미리보기. 본문 미디어는 계속 숨김
- 주보: `SundayBulletinEditor` 유지
- 중보기도: 일반 텍스트 양식 유지
- 새가족 안내: 정적 안내 페이지

## 3. 기존 문제

- 에디터 고정 높이와 내부 스크롤
- 이미지 1장만 선택
- 파일 선택 후 커서 위치 상실
- 이미지·유튜브 아래 `글 입력` 버튼
- 대표 체크박스가 항상 표시
- 외부 HTML 재주입으로 한글 입력 중 커서가 흔들릴 수 있음

## 4. 수정 내용

- 본문 높이를 내용에 맞게 늘리고 내부 세로 스크롤을 없앴습니다. 모바일 최소 높이는 280px입니다.
- 여러 이미지를 선택한 순서대로 올리고, `이미지 업로드 중 n / n`을 표시합니다.
- 실패 이미지는 다시 시도하거나 목록에서 제거할 수 있습니다. 성공한 이미지는 유지합니다.
- 파일 선택 전 커서 위치를 기억하고, 이미지가 들어간 뒤 바로 아래 문단에 커서를 둡니다.
- `글 입력` 버튼을 화면에서 제거했습니다. 이미지 사이 빈 자리를 누르면 문단이 생깁니다.
- 이미지를 선택했을 때만 정렬, 가로·세로, 위·아래, 교체, 대표, 삭제, 크기 조절을 보여 줍니다.
- 대표 이미지는 작은 `대표` 표시만 남깁니다.
- 붙여넣은 HTML은 기존 sanitizer로 정리하고, Ctrl+Shift+V는 일반 텍스트로 넣습니다.
- 에디터가 직접 만든 HTML은 다시 통째로 주입하지 않습니다.
- 업로드가 끝나기 전에는 등록 버튼을 막습니다. blob 주소가 남아 있으면 저장하지 않습니다.
- 페이지 이동 확인 문구를 `작성 중인 내용이 있습니다. 저장하지 않고 이동하시겠습니까?`로 맞췄습니다.

## 5. 신규 파일

- `docs/BOARD-001-editor-inventory.md`
- `docs/BOARD-001-editor-improvement-result.md`
- `docs/BOARD-001-editor-qa-result.md`
- `src/components/board/editor/boardEditorFeatures.js`

## 6. 수정 파일

- `src/components/board/editor/BoardRichEditor.jsx`
- `src/components/board/editor/BoardRichEditor.css`
- `src/components/board/editor/BoardEditorToolbar.jsx`
- `src/components/board/editor/BoardImageNodeView.jsx`
- `src/components/board/editor/BoardYouTubeNodeView.jsx`
- `src/components/board/editor/boardBlockGaps.js`
- `src/components/board/editor/boardImageCommands.js`
- `src/components/board/BoardPostWritePage.jsx`
- `src/pages/dailyQt/DailyQtWritePage.jsx`
- `scripts/test-board-editor-blocks.mjs`

## 7. 기능 보존

주보 양식, 중보기도 양식, 매일 묵상 전용 입력칸과 본문 미디어 제한은 그대로 두었습니다. 유튜브 주소 입력칸과 첨부파일, 대표 이미지 입력칸도 유지했습니다.

## 8. 기존 게시글 호환

기존 HTML을 일괄 변환하지 않았습니다. 이미지 행·유튜브 이동 단위 테스트 16개가 통과했습니다. 목록 화면에서 기존 주보, 앨범, 주일예배, 담임목사 이야기 제목이 그대로 보였습니다.

## 9. 이미지 업로드

실제 파일 업로드는 작성 권한이 없어 실행하지 못했습니다. 순서 유지, 실패 분리, blob 저장 차단은 코드와 단위 테스트로 확인했습니다.

## 10. 모바일

390px 교회소식 목록은 가로 스크롤 없이 열렸습니다. 에디터 모바일 글자 크기 16px, 최소 높이 280px, 버튼 높이 44px는 CSS에서 확인했습니다. 로그인된 작성 화면은 확인하지 못했습니다.

## 11. 테스트 요약

자세한 항목은 QA 문서에 있습니다. 로그인된 작성 화면이 없어 대부분의 조작 테스트는 NOT_RUN입니다.

## 12. 빌드

`npm run build` 성공.

## 13. 데이터베이스

변경 없음. 운영 데이터와 Storage 파일을 삭제하거나 수정하지 않았습니다.

## 14. 추가 문제

작성 화면은 관리자 또는 로그인 세션이 있어야 열립니다. 이번 환경에는 그 세션이 없었습니다.

## 15. 남은 확인

담임목사 또는 관리자 계정으로 이미지 여러 장 등록, 한글 입력, 유튜브 저장, 주보 서식, 매일 묵상 저장을 한 번씩 확인하면 됩니다.
