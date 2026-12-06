# 다음 세트 — 운동 기록과 다음 목표 제안

헬스 초보가 세트를 기록하면 지난 기록을 보고 다음 목표 무게·횟수를 알려 주는 웹서비스.
배포: https://next-set-tau.vercel.app (데모 계정 `demo`)

프런트엔드(`public/`) + 서버(`api/`, Vercel 함수) + DB(PostgreSQL, Neon).

## 구조

| 경로 | 역할 |
| --- | --- |
| `public/` | 화면 (HTML/CSS/JS) |
| `api/` | API 11개, 파일 경로 = URL (`api/sets/[id].js` → `/api/sets/12`) |
| `lib/progression.js` | F3 다음 목표·F6 시작 무게 계산 (순수 함수) + `progression.test.js` 스펙 테스트 |
| `lib/ground.js` | F7 챗봇 근거 데이터: 질문에 맞는 종목 고르기, 답변 속 종목 찾기 |
| `lib/api.js` | DB 연결, 로그인 토큰, 공통 오류 처리 |
| `db/schema.sql`, `db/setup.js` | 테이블·종목 421개·데모 계정 생성 |
| `db/exercises-ko.json` | F8 종목 데이터 ([free-exercise-db](https://github.com/yuhonas/free-exercise-db), Unlicense) 한국어판. `scripts/build-exercises.mjs`로 생성 |
| `scripts/eval-chat.mjs` | 챗봇 할루시네이션 평가 10문항×3 (`npm run eval:chat`, 27/30 이상 통과) |
| `dev.js` | 로컬 개발 서버 (Vercel 없이 실행) |

## 로컬 실행

```
npm install
cp .env.example .env      # 값 채우기
npm run db:setup          # 테이블 + 데모 데이터
npm test                  # F3·F6·F8 테스트
npm run dev               # http://localhost:3000
```

## 배포 (Vercel + Neon, 무료)

1. Neon에서 프로젝트 생성 → Connection string 복사 (pooled)
2. Neon에 테이블·종목 421개·데모 계정 만들기. `.env`는 로컬용으로 두고, 터미널에서만 주소를 바꿔 실행한다 (이미 있는 환경 변수가 `.env`보다 우선):
   ```powershell
   $env:DATABASE_URL = "<Neon 주소>"; npm run db:setup; Remove-Item Env:DATABASE_URL
   ```
   데모 기록은 실행한 날 기준 최근 2주로 만들어지므로, 평가 직전에 한 번 더 실행하면 기록이 최신이 된다.
3. GitHub에 push → Vercel에서 Import (Framework: Other, Build·Output 설정 그대로. `public/`은 정적 파일, `api/`는 함수 11개로 배포)
4. Vercel Settings → Environment Variables: `DATABASE_URL`(Neon), `JWT_SECRET`(로컬과 다른 새 값), `GEMINI_API_KEY` (`GEMINI_MODEL`은 선택). 추가 후 Redeploy
5. 배포 URL에서 확인: 회원가입·로그인 → 세트 저장 → 다음 목표 → 기록 수정 → 상담 → demo 계정 로그인
