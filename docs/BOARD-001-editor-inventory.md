# BOARD-001 게시판 글쓰기 사전 분석

조사일: 2027-01-02  
대상: 하늘사랑교회 홈페이지 작성·수정 화면

## 공통 구조

| 항목 | 현재 구현 |
| --- | --- |
| 공통 에디터 | `BoardRichEditor` (TipTap 3 / ProseMirror) |
| 툴바 | `BoardEditorToolbar` |
| 이미지 노드 | `BoardImageNodeView`, `boardImageRow` |
| 유튜브 노드 | `BoardYouTubeNodeView` |
| 동영상 노드 | `boardVideo` |
| HTML 정리 | `sanitizeBoardHtml`, 매일 묵상은 `sanitizeDailyQtHtml` |
| 저장 | `board_posts` 및 매일 묵상 `daily_qt_posts` |
| 이탈 확인 | `useUnsavedLeaveGuard` |

`contenteditable`는 TipTap 편집 영역에만 있습니다. 주보와 중보기도는 별도 양식입니다.

## 게시판별 분석표

| 게시판명 | 작성 경로 | 수정 경로 | 에디터 | 이미지 | 다중 이미지 | 유튜브 | 동영상 | 첨부파일 | 대표 이미지 | 개별 양식 | 작성·수정 권한 | 저장 구조 | 이번 수정 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 교회소식 | `/news/write` | `/news/edit/:postId` | BoardRichEditor, 주보 서식 전환 | 지원 | 본문 삽입 | 본문 삽입 | 본문 업로드 | 지원 | 직접 등록 및 본문 선택 | 주보 V1/V2 | 관리자·매니저·담임목사, 매니저는 본인 글 수정 | `board_posts` HTML, 예약 게시, 첨부 | 공통 에디터 |
| 교회앨범 | `/album/write` | `/album/edit/:postId` | BoardRichEditor | 지원 | 본문 삽입 | 선택 링크 + 본문 | 본문 업로드 | 지원 | 지원 | 앨범 상세 갤러리 | 교회소식과 동일 | `board_posts`, `youtube_url` | 공통 에디터, 앨범 기능 유지 |
| 담임목사 이야기 | `/pastor-story/write` | `/pastor-story/edit/:postId` | BoardRichEditor | 지원 | 본문 삽입 | 본문 삽입 | 본문 업로드 | 지원 | 지원 | 없음 | 최고관리자·담임목사 | `board_posts` | 공통 에디터 |
| 주일예배 | `/worship-word/sunday/write` | `/worship-word/sunday/edit/:postId` | BoardRichEditor | 지원 | 본문 삽입 | 필수 링크 + 미리보기 | 본문 업로드 | 지원 | 유튜브 썸네일 가능 | 영상 글 양식 | 관리자 라우트, 담임목사 작성 가능 | `board_posts`, 필수 `youtube_url` | 공통 에디터, 유튜브 칸 유지 |
| 엘샤다이 찬양단 | `/worship-word/el-shaddai/write` | `/worship-word/el-shaddai/edit/:postId` | BoardRichEditor | 지원 | 본문 삽입 | 필수 링크 + 미리보기 | 본문 업로드 | 지원 | 유튜브 썸네일 가능 | 영상 글 양식 | 주일예배와 동일 | `board_posts`, 필수 `youtube_url` | 공통 에디터, 유튜브 칸 유지 |
| 매일 묵상 | `/daily-qt/write` | `/daily-qt/:id/edit` | BoardRichEditor, 미디어 도구 숨김 | 대표 이미지 1장 | 본문 이미지 제한 | 본문 제한 | 본문 제한 | 없음 | 별도 입력칸 | 날짜, 이미지 설명, 성경 말씀, 예약, 임시저장, 미리보기 | 담임목사·최고관리자 | `daily_qt_posts` | 묵상 본문 에디터만 |
| 교회 주보 | 교회소식 작성에서 서식 불러오기 | 교회소식 수정 | SundayBulletinEditor | 주보 양식 유지 | 해당 없음 | 해당 없음 | 해당 없음 | 교회소식 첨부 유지 | 기본 표지 | 전용 입력 양식 | 교회소식과 동일 | JSON 주보 본문 | 공통 에디터로 바꾸지 않음 |
| 중보기도 | `/prayer/write`, `/prayer/write/:board` | `/prayer/:prayerId/edit` | textarea | 없음 | 없음 | 없음 | 없음 | 없음 | 없음 | 기도 전용 양식 | 로그인 회원, 본인 수정 | 기도 테이블 | 리치 에디터 추가 안 함 |
| 새가족 안내 | 작성 화면 없음 | 없음 | 없음 | 없음 | 없음 | 없음 | 없음 | 없음 | 없음 | 안내 페이지 | 해당 없음 | 정적 페이지 | 대상 아님 |

공지사항 전용 게시판은 현재 `/church-news`로 연결되어 있습니다. 별도 공지 고정 입력은 작성 화면에서 확인되지 않았습니다.

## 기존 에디터에서 확인된 문제

1. 본문 영역에 `max-height`와 내부 스크롤이 있어 페이지 스크롤과 겹칩니다.
2. 이미지 버튼은 파일 1장만 받습니다. 붙여넣기와 드롭도 첫 파일만 처리합니다.
3. 파일 선택창을 열면 커서 위치를 따로 기억하지 않습니다.
4. 이미지와 유튜브 아래마다 `글 입력` 버튼이 붙습니다.
5. 대표 이미지 체크박스가 모든 본문 이미지에 항상 보입니다.
6. 외부 `value`가 바뀔 때 `setContent`를 다시 넣어 한글 입력 중 커서가 흔들릴 수 있습니다.
7. 붙여넣은 HTML을 편집 중에 정리하지 않습니다.
8. 툴바 고정은 매일 묵상에만 켜져 있고, 버튼 설명이 일부만 구체적입니다.

## 수정 원칙

- TipTap 엔진은 유지합니다.
- 주보, 중보기도, 매일 묵상 전용 입력칸은 그대로 둡니다.
- 매일 묵상의 본문 이미지·동영상 제한은 유지합니다.
- 기존 게시글 HTML은 일괄 변환하지 않습니다.
- 운영 데이터와 Storage 파일은 삭제하지 않습니다.
