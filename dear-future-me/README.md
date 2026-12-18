# Dear Future Me

오늘의 마음을 담아, 미래의 나에게 보내는 타임캡슐 웹앱입니다.

## 실행

```sh
npm install
npm run dev
```

개발 서버의 경로는 Vite 설정의 `/dear-future-me/`를 기준으로 합니다. GitHub 저장소 이름이 다르면 배포 전에 `vite.config.js`의 `base` 값을 저장소 경로에 맞게 변경하세요.

## Supabase Auth 설정

1. Supabase 프로젝트의 Project URL과 anon/publishable key를 준비합니다. `service_role` 키는 브라우저 환경변수에 넣지 마세요.
2. 프로젝트 루트에서 `.env.example`을 `.env`로 복사하고 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 입력합니다.
3. Supabase Authentication의 URL Configuration에 개발 주소와 배포 주소를 허용 목록으로 추가합니다. 개발 주소 예시는 `http://localhost:5173/**`입니다.
4. 개발 서버를 다시 시작합니다.

`.env`는 Git에서 제외됩니다. 현재 계정 화면은 이메일 가입, 로그인, 로그아웃, 재설정 이메일 요청과 복구 링크를 통한 비밀번호 변경을 지원합니다. Supabase 프로젝트 설정 전에는 인증 요청이 명확한 설정 오류로 안내됩니다.

## 예정 프로젝트 구조

```text
src/
  app/                 앱 라우팅
  components/          공통 브랜드와 앱 레이아웃
  features/
    auth/              회원가입, 로그인, 비밀번호 재설정
    capsules/          캡슐 작성, 목록, 상세, 개봉
    memories/          추억 보관함
    questions/         미래의 나에게 질문하기
    settings/          프로필, 알림 설정
  lib/                 Supabase 클라이언트와 공통 유틸리티
  pages/               페이지 단위 화면 조합
  styles/              디자인 토큰 및 전역 CSS
supabase/
  migrations/          PostgreSQL 스키마, RLS 정책, RPC
  functions/           예약 알림 발송 등 Edge Functions
```

친구와 함께 쓰는 캡슐은 `capsule_members` 멤버십 테이블을 추가할 수 있도록 확장하되, 1차 버전의 개인 캡슐 보안 범위에는 포함하지 않습니다.

## 데이터베이스 설계 초안

| 테이블 | 용도 | 주요 제약 및 접근 |
| --- | --- | --- |
| `profiles` | 사용자 표시 이름 및 생성 시각 | `id`는 `auth.users.id` 참조 |
| `capsules` | 소유자, 제목, 유형, 테마, 개봉 시각, 상태 | 소유자 FK, `status`/`kind` 체크, 소유자·개봉시각 인덱스 |
| `capsule_contents` | 편지와 당시 감정 | 캡슐당 1행, 직접 클라이언트 읽기 차단 |
| `capsule_questions` | 미래의 나에게 남기는 질문 | 캡슐 FK, 개봉 전 읽기 차단 |
| `capsule_goals` | 목표 문구 및 개봉 후 달성 여부 | 캡슐 FK, 순서 및 상태 제약 |
| `capsule_photos` | 비공개 Storage 객체 경로와 메타데이터 | 캡슐 FK, 최대 5개 검증, 비공개 버킷 |
| `notification_preferences` | 이메일 개봉 알림 설정 | 사용자당 1행, 기본 비활성 |
| `notification_deliveries` | 발송 예약/성공/실패 상태 | 캡슐·사용자 FK, 캡슐당 이벤트 고유 제약으로 중복 방지 |

`capsules`에는 목록에 필요한 메타데이터만 둡니다. 비밀 콘텐츠 테이블에는 브라우저의 직접 `SELECT` 정책을 주지 않고, 소유자 인증과 `opens_at <= now()`를 확인하는 PostgreSQL RPC만 개봉 내용을 반환하게 설계합니다. 캡슐은 만든 뒤 봉인 상태가 되면 콘텐츠 변경 RPC를 허용하지 않습니다. 사진 경로와 Storage 객체 역시 같은 개봉 검증을 통과한 뒤에만 서명 URL로 제공합니다. `service_role` 키는 Edge Function 환경에만 두고 브라우저에는 공개 anon 키만 사용합니다.

> 실제 프로젝트 base 경로는 저장소 이름을 확정한 뒤 배포 단계에서 조정하세요.

## 초기 데이터베이스 마이그레이션

초기 스키마는 [`supabase/migrations/20261218000000_initial_schema.sql`](./supabase/migrations/20261218000000_initial_schema.sql)에 있습니다. Supabase 프로젝트의 SQL Editor에서 검토 후 실행하거나, Supabase CLI에 프로젝트를 연결한 뒤 마이그레이션으로 적용하세요. 현재 대화 환경에는 연결된 Supabase 프로젝트가 없어 원격 DB에는 적용하지 않았습니다.

캡슐 상태는 `draft → locked → opened` 순서로 바뀝니다. 인증된 사용자만 호출할 수 있는 `create_capsule_draft`, `seal_capsule`, `open_capsule` 함수가 상태와 서버 시각을 검증합니다. 편지 본문은 직접 조회 권한을 부여하지 않고 `open_capsule`이 소유자와 개봉 시각을 확인한 뒤 반환합니다. 사진은 비공개 버킷에서 초안 소유자만 업로드할 수 있도록 예약 함수와 Storage 정책을 둡니다.

[`20261218000001_add_create_and_seal_capsule.sql`](./supabase/migrations/20261218000001_add_create_and_seal_capsule.sql)은 메타데이터 생성과 봉인을 하나의 트랜잭션으로 처리하는 함수를 추가합니다. 사진이 없을 때 캡슐 작성 화면은 이 RPC를 호출합니다. 작성 중인 내용은 계정별로 현재 브라우저에 임시저장하며, 봉인 성공 후에는 임시저장을 지우고 편지 본문을 화면에 남기지 않습니다.

[`20261218000002_add_discard_capsule_draft.sql`](./supabase/migrations/20261218000002_add_discard_capsule_draft.sql)은 사진 업로드 또는 봉인 중 실패했을 때, 업로드된 객체가 남아 있지 않은 초안만 소유자가 안전하게 정리할 수 있도록 추가합니다. 사진은 예약 RPC로 개수를 제한하고, 비공개 버킷에 업로드한 뒤 모든 파일 업로드가 성공해야 봉인됩니다.

## 현재 단계

- 1단계: React + Vite 앱 부트스트랩 완료
- 2단계: `HashRouter` 기반 페이지 경로와 공통 레이아웃 완료
- 3단계: 반응형 홈 랜딩 화면 및 서비스 소개 섹션 완료
- 4단계: Supabase Auth 연동 코드, 인증 화면 및 보호 라우트 완료
- 5단계: 프로필·캡슐·비밀 콘텐츠·목표·사진·알림 테이블과 RLS/RPC 마이그레이션 작성
- 6단계: [캡슐 작성 화면](./src/features/capsules/CapsuleComposer.jsx), 브라우저 임시저장, 개봉일 검증 및 원자적 봉인 RPC 연결
- 7단계: 사진 형식·용량 검증, 미리보기, 비공개 Storage 예약 업로드 연결
- 8단계: [나의 타임캡슐](./src/features/capsules/CapsuleListPage.jsx) 목록·상태 필터, [상세 및 개봉 화면](./src/features/capsules/CapsuleDetailPage.jsx), 개봉 후 사진·질문·목표 표시와 달성률 저장 연결
- 9단계: 로그인한 사용자의 홈 대시보드에 전체·잠김·개봉 캡슐 수와 가장 가까운 개봉일 D-day 표시
- 10단계: [추억 보관함](./src/features/memories/MemoryArchivePage.jsx)에 개봉한 캡슐만 표시하고, 종류 필터·작성일 정렬·개봉일 정렬 제공
- 질문 기능: [미래의 나에게 질문하기](./src/features/questions/QuestionsPage.jsx)에서 질문을 작성하면 타임캡슐 작성 화면으로 안전하게 전달하며, 봉인할 때 기존 `capsule_questions`에 저장
- 개봉 RPC는 서버 시각으로 개봉 가능 여부를 다시 검증합니다. 목록/상세의 일반 조회는 메타데이터만 가져오며, 봉인 중인 비밀 콘텐츠는 브라우저에서 조회하지 않습니다.
- 다음 단계: 실제 Supabase 설정으로 인증·DB·Storage 연결 테스트 및 알림 설정 기능 구현
- 실제 Supabase 프로젝트 적용은 연결 설정 후 진행합니다.
