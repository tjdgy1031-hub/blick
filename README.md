# BLICK · 블릭 1.0.1 테스트 빌드

별도 프로젝트에 구축한 회원형 랜덤팩 서비스입니다. 실제 결제, 영업, 발송을 위한 승인은 받지 않았습니다. 현재 코드에서 `live` 모드는 거부됩니다. 테스트에는 가상 아이디와 가상 배송지, 새 비밀번호를 사용하세요.

## 첫 사용

1. 고객 화면에서 로그인 → 회원가입을 선택합니다. 네 글자 이상 아이디와 열 글자 이상 비밀번호를 사용합니다. 별도의 이메일 인증이나 비밀번호 찾기는 아직 없습니다.
2. 상단 지갑을 눌러 10,000원 → 모의 결제 → 모의 승인을 선택합니다. 스타워즈 3팩을 충전금으로 구매하면 7,300원이 남습니다. 선택한 결과는 이용 내역 → 주문 → 상품 보기에서도 확인할 수 있습니다.
3. 보관함에서 개별 또는 현재 페이지의 등급별로 선택해 전환하거나 묶음 배송합니다. 전환한 P는 팩 구매나 P 스토어에 쓸 수 있습니다. 전환할 수 없는 상품을 함께 선택하면 일괄 전환은 잠깁니다.
4. 소유자 비공개 테스트 사이트에서는 고객 로그아웃 후 하단 관리자 또는 /admin으로 이동합니다. 호스팅이 확인한 소유자 이메일과 사이트 고유 ID로 검사합니다. 별도 Cloudflare 배포에서는 이 경로가 꺼지며 ADMIN_UID만 인정합니다.
5. 상품에서 원가와 전환 P, 표시 제품번호, 사진을 편집합니다. 사진 영역을 클릭하고 스크린샷을 붙여넣거나 파일을 선택하세요. 새 상품의 재고 코드는 변경되지 않습니다. 같은 제품의 수량을 팩 편집에서 등록합니다. 영역별로 설정 저장을 눌러야 합니다.
6. 판매 회차에서 기존 회차 종료 → 새 회차 시작 → 확정 조건 확인 → 공개 순입니다. 실제 종료는 되돌릴 수 없습니다. 테스트도 전체 초기화가 없습니다. 시험용 소량 팩을 별도로 만들어 사용하세요. 판매 중 대표 사진과 설명은 초안 저장 후 안내·사진 반영으로 갱신합니다. 판매 종료 시각 이후에는 구매가 차단되며 새 회차 시작 전 관리자가 종료를 확정합니다.
7. 배송에서 포장 중 → 출고 완료 → 배송 완료를 선택합니다. 출고할 때 택배사·송장번호를 입력합니다. 택배사 API 자동 연동은 없습니다.

## 초기 구성

기존 공개 시안의 버전 42 소스 중 worker/catalog.json과 그 파일이 참조하는 정적 사진만 가져왔습니다. 조회 당시 catalog_packs 별도 행은 없었습니다. 기존 사이트 식별자, 키, 회원·주문·당첨 데이터를 이식하지 않았습니다. 스토어 재고 5개씩, 충전 선택액, 배송비 0원, 최소 1개, 구매 한도 1,000은 시험값입니다. 실제 재고나 원가, 사진 이용 권한, 기준 가격 및 정책의 최신성은 검증되지 않았습니다.

| 회차 | 구성 | 추가 추첨 | 라스트원 |
|---|---|---|---|
| 은하계의 소장품 | 30,000팩 × 900원. 레전더리 7, 에픽 10, 레어 750, 커먼 29,233 | 1~4,000 / 4,001~8,000 / 8,001~12,000 각 1회 | 자바의 함선 |
| 마법사의 소장품 | 10,000팩 × 900원. 레전더리 4, 에픽 4, 레어 250, 커먼 9,742 | 1~4,000 1회 | 호그와트 성 동관 |

두 예시는 레전더리 소진 시 종료합니다. 원본 수량과 현재 재고는 동일한 회차 스냅샷과 상태에서 계산합니다. 개별 상위 카드는 복제 단위로 최초 1개, 당첨 뒤 잔여 0개입니다. 목록은 30초 간격과 창 복귀 시 갱신되며 최종 처리는 서버에서 이뤄집니다.

## 소스와 구조

| 경로 | 역할 |
|---|---|
| app/page.jsx, account.jsx, operator.jsx, projection.jsx | 홈·상세, 계정·배송·결제, 관리자, 예상 손익 |
| worker/index.ts, server/http.mjs | Worker 진입점, 쿠키 세션, 권한, 요청 제한, 파일 검증 |
| server/catalog.mjs, seed.json | 입력 검증, 회차 스냅샷, 난수와 비복원 배정 |
| server/core.mjs, actions.mjs | 트랜잭션, 원장, 구매, 전환, 배송, 환불 접수와 심사 |
| server/payments.mjs, read.mjs | 모의 PG와 토스 테스트 어댑터, 승인 복구, 고객·관리자 조회 |
| db/schema.ts, drizzle/*.sql | Drizzle 스키마와 D1 마이그레이션 |
| tests/flows.test.mjs, tests/worker.mjs | 임시 D1을 이용하는 회귀 테스트와 빌드한 Worker의 통합 검사 |
| ops/ | GitHub 등록, 배포 설정 생성, 암호화 백업과 정합성 검사 |

### 데이터베이스

- users와 sessions에 아이디, 비밀번호 파생값, 암호화 기본 배송지, 가입 당시 동의 문구와 시각, 해시된 세션 토큰을 보관합니다. 배송지는 AES-256-GCM으로 암호화합니다. 주문별 수령지와 기본 주소를 분리합니다.
- settings는 운영 초안과 버전, 동시 처리용 전역 거래 버전을 보관합니다. rounds.plan은 개시 시 확정한 상품·등급·수량·가격·보상입니다. 상태는 rounds.state에 기록합니다. 기존 회차의 가격과 전환 조건은 초안 저장으로 바뀌지 않습니다.
- orders와 items가 구매·전환·배송 내역 및 실물 권리입니다. items의 rid, seq, kind가 유일합니다. 보상도 별도의 item입니다. awards는 회차와 규칙당 한 번만 기록합니다. 중복 요청은 requests의 고객별 키와 본문 해시로 판별합니다.
- lots는 충전금, 이벤트 P, 상품 전환 P를 발생 건별로 구분합니다. ledger는 해당 지급 번호와 사용 주문번호를 양쪽으로 추적합니다. 충전금과 P는 혼용하지 않습니다. 이벤트 P를 먼저 쓰고 같은 종류에서는 오래된 건부터 사용합니다. 현금 인출·고객 간 송금은 없습니다.
- payments, simulator, refunds는 주문 단계와 외부 상태, 취소 심사를 구분합니다. shipments에 배송 정보와 송장을, audit에 관리 작업과 사유를 기록합니다. limits는 요청 제한용입니다. 결제 연동 시 카드번호와 CVC는 수집하지 않습니다.
- 매 거래에서 버전을 먼저 읽고 같은 버전일 때만 D1 batch로 원장·재고·지급·영수증을 함께 확정합니다. 버전이 달라지면 배치 전체를 롤백한 후 최대 8회 시도합니다. 전역 버전으로 직렬화하므로 동시 접속이 많은 운영에는 부하 측정과 회차별 분리가 필요합니다. SQL 직접 쓰기나 수동 행 삭제를 금지합니다.

### 실행과 검증

Node.js 24, npm, Git을 사용합니다. 서버에 저장한 키를 로컬에 재사용하지 마세요. 저장소 루트의 .dev.vars 파일에 PG_MODE=mock, SEED_EXAMPLES=yes, ADDRESS_KEY를 각 한 줄씩 지정합니다. 키는 아래 명령으로 새로 생성하고 셸 기록·화면 공유에 유의하세요.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
npm ci
npm test
npm run build
npm run test:worker
npx wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_glamorous_hawkeye.sql
npx wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_stage_images.sql
npm run dev
```

마이그레이션 파일은 빈 로컬 DB에 파일명 순으로 한 번씩 적용합니다. 접속 주소는 dev 명령이 출력합니다. 로컬 관리자 지정은 먼저 가입한 뒤 아래 조회에서 본인 UUID를 찾아 .dev.vars의 ADMIN_UID에 지정하고 개발 서버를 재시작합니다. 이미 실행한 SQL을 수정하지 말고 스키마 변경 후 npm run db:generate로 새 마이그레이션을 생성하세요.

```bash
npx wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --command "SELECT id,login FROM users"
```

## Cloudflare에 GitHub 연결하기

독립된 테스트 Worker입니다. 기존 사이트와 그 DB에는 연결하지 않습니다. 이 저장소를 다시 만들거나 bootstrap.ps1을 실행할 필요가 없습니다. **아래 두 배포 경로 중 하나만** 사용하세요.

### Cloudflare Workers Builds로 시작하기

1. [Cloudflare 대시보드](https://dash.cloudflare.com/)에서 Workers & Pages → Create application → GitHub 저장소 가져오기를 선택합니다. GitHub 설치 범위를 이 저장소 하나로 제한합니다. Cloudflare Pages가 아닌 Workers로 만듭니다.
2. 이름은 `blick-stage`, 브랜치는 `main`, 루트는 기본값으로 둡니다. Build command에 `npm run verify:stage`, Deploy command에 `npm run deploy:stage`를 입력하고 다른 브랜치의 빌드와 미리보기 배포를 끕니다. 기존에 같은 이름의 Worker나 다른 용도의 DB가 있다면 중단하세요.
3. 배포 토큰은 해당 계정에서 Workers 배포와 D1 편집이 가능해야 합니다. D1 인증 오류가 나면 [내 프로필의 API Tokens](https://dash.cloudflare.com/profile/api-tokens)에서 해당 Workers Builds 토큰만 Edit → Account → D1 → Edit로 보완하고 다시 빌드합니다. 토큰 값은 채팅, GitHub 파일, 일반 텍스트 변수에 넣지 마세요. [공식 빌드 설정](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)
4. 검사가 통과하면 전용 D1 `blick-stage`를 찾거나 새로 생성하고 마이그레이션을 적용한 뒤 모의 결제로만 배포합니다. 최초 생성 시 테스트용 배송지 키를 Worker Secret으로 함께 등록합니다. 이후 배포에서 키를 재생성하지 않습니다. 최초 배포 중단 후 키가 없다면 배송 테스트 전에 ADDRESS_KEY를 아래 설명대로 직접 설정합니다. 자동 생성 키는 외부 백업이 없으므로 가상 주소만 사용하세요. 원격 복구 훈련용으로는 첫 배송 전에 직접 보관한 전용 키를 사용하세요.
5. Worker → Settings → Variables and Secrets → Add에서 **Secret**으로 `STAGE_PASS`를 생성합니다. 공백 없는 영문, 숫자, 기호로 16~128자 무작위 암호를 사용하세요. 저장 후 배포합니다. 암호 등록 전에는 503으로 잠깁니다. 접속창의 사용자 이름은 `blick`이고 비밀번호는 방금 만든 값입니다. 이 암호로 관리자 권한은 생기지 않습니다. 사이트 안에서는 별도로 가입합니다. 정적 파일 자체는 비공개 자료를 담지 마세요.
6. 가입 후 **이용 내역 → 테스트 회원번호 확인**에서 본인 UUID를 복사합니다. 같은 Worker에 Secret `ADMIN_UID`로 저장하고 다시 배포한 뒤 로그인 상태에서 /admin으로 이동합니다. PRIVATE_TRIAL 및 SITE_OWNER_MAIL을 설정하지 마세요. ALERT_URL은 선택한 오류 수신 서버의 HTTPS 주소입니다.
7. 사진은 R2 없이 D1에 한 장 1.2MB, 전체 48MiB까지 저장됩니다. 지운 상품의 과거 사진도 한도에 포함합니다. R2가 필요해지면 비공개 버킷을 만든 뒤 빌드 변수 STAGE_BUCKET에 blick-stage-로 시작하는 버킷 이름을 넣습니다. 기존 D1 사진은 계속 읽을 수 있습니다.

수정은 작업 브랜치 → PR 검토 → main 병합 → 테스트와 빌드 → 마이그레이션 및 배포 순입니다. GitHub Actions 검사와 Workers Builds 검사는 독립적으로 실행됩니다. 인증되지 않은 PR에 빌드 비밀값을 공개하지 마세요. 코드 복구는 정상 커밋으로 되돌리고 DB 변경은 호환되는 새 마이그레이션으로 보정합니다. Node.js 24 환경에서 `npm run verify:stage`로 로컬 검증이 가능합니다. Worker 원격 CPU와 D1 요청 한도는 별도로 확인해야 합니다.

### GitHub Actions로만 배포하는 경우

Workers Builds 연결을 끈 경우에만 사용합니다. 전용 테스트 D1 blick-stage를 직접 만듭니다. GitHub 저장소 Settings → Secrets and variables → Actions에 Secrets로 CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID를 지정합니다. 테스트 리소스에 한정한 Workers 배포·D1 수정 권한을 사용하세요. Variables로 STAGE_D1_ID 및 선택 사항인 STAGE_BUCKET을 지정합니다. BLICK_STAGE를 enabled로 설정하면 main 브랜치 통과 건의 테스트 배포가 켜집니다. 활성화 전에는 검사만 수행합니다.

최초 배포 후 Worker Secrets에 위에서 생성 방법을 설명한 32바이트 테스트용 ADDRESS_KEY를 직접 등록합니다. 접속 및 관리자 설정은 위 5~6단계와 같습니다. 두 경로 모두 기존 키를 임의로 교체하면 이미 저장한 배송지를 읽지 못합니다.

## 결제·취소·복구

기본은 모의 결제입니다. 실제 카드 청구가 없습니다. 테스트 전용 토스 결제창은 선택 사항입니다. 별도 GitHub Actions 테스트 DB에서 STAGE_PG=toss-test, Worker Secrets에 동일한 테스트 상점의 결제창용 TOSS_CLIENT와 TOSS_SECRET을 설정합니다. test_ck_ 및 test_sk_ 형식만 허용합니다. 기본 접속 잠금은 외부 웹훅도 차단합니다. PG 연동 검증 전에 별도 콜백 접근 설정과 검증이 필요합니다. PG 상태 변경 콜백 주소는 해당 테스트 도메인의 /api/pg-hook 입니다. PG를 교체할 때는 payments.mjs의 confirm/get/cancel 및 account.jsx의 결제창 호출을 함께 구현하고 검증하세요.

- 결제 직전 서버 주문을 생성합니다. PG 검증을 통과한 승인만 원장에 반영합니다. 웹훅 본문 상태를 신뢰하지 않고 주문번호로 재조회합니다. 실제 PG 인증·리다이렉트·웹훅 재전송은 아직 미검증입니다.
- 승인 뒤 내부 저장 오류 시 이용 내역 → 결제 → 상태 재조회, 또는 관리자 → 결제에서 해당 주문을 재조회합니다. 관리자 실적의 대기 재조회는 8건씩 처리합니다. 별도 스테이징에서는 10분 간격으로 예약합니다. 현재 비공개 사이트에서는 수동 재조회입니다. 브라우저가 끊기면 같은 요청을 재전송하기 전에 내역에서 기존 주문을 조회하세요.
- 충전 환불은 시험용으로 원래 지급 건이 전액 미사용인 경우만 자동 예약합니다. 잔액을 보류하고 관리자 승인 시 PG 취소를 시도합니다. 반려하면 원래 지급 건으로 돌립니다. 취소 응답이 불명확하면 보류하고 재조회합니다. 임의로 충전금을 추가하거나 다시 취소하지 마세요.
- 팩 구매 취소는 해당 주문의 일반 상품이 모두 보관 중인 경우에만 승인할 수 있습니다. 원래 지불 출처대로 원복합니다. 이미 공개한 번호와 소진 재고는 되돌리지 않습니다. 취소 확정 이전에 마감한 구간의 추첨은 유지합니다. 취소 확정 후 마감하는 구간은 취소표를 제외합니다. 전환·배송·보상 지급 건은 자동 취소를 막고 수동 검토 대상으로 남깁니다. 관리자 지급 상품에서 주문번호 → 처리 번호 → 원장 지급 번호로 추적하세요.
- 결제사 외부 취소나 부분 취소 등 불일치 건은 investigate 여부를 확인합니다. 판매를 중지하고 주문번호와 PG 내역, 원장, 지급 상품, 배송을 대조하세요. 외부 취소·부분 환불에 대한 자동 정산과 관리자 예외 해결 화면은 미완성입니다.

## 백업과 장애 대응

- 외부 배포용으로 별도 비공개 R2 버킷 및 백업 키를 준비하고 GitHub Secrets에 BACKUP_KEY, Variables에 BACKUP_BUCKET과 BLICK_BACKUP=enabled를 지정합니다. BACKUP_KEY는 ADDRESS_KEY와 다른 32바이트 난수의 Base64 값입니다. 키를 별도 보안 저장소에 보관하고 백업 버킷에 쓰기 권한과 보존 정책을 설정합니다. 매일 한국 시간 04시 17분에 D1 SQL 내보내기 → 압축·암호화 → 복호화 검증 → 업로드를 시도합니다. 사진 원본 R2와 비밀키는 포함되지 않으므로 별도 보관해야 합니다.
- 장애 시 판매 및 쓰기 트래픽을 중지하고 현재 상태를 보존합니다. 백업을 내려받아 출처와 시각을 확인합니다. 격리된 환경에서 BACKUP_KEY를 설정한 뒤 아래와 같이 새 DB에만 복원합니다. 원본을 덮어쓰지 마세요. 복원한 DB의 sessions는 재사용하지 않습니다. ops/check.sql의 결제 대기·불일치 및 잔액·순번·보상 문제를 확인하고 백업 이후의 PG 내역과 출고 기록을 별도로 대조합니다. 기존 ADDRESS_KEY로 배송지 복호화를 확인합니다. 검증 후 DB 바인딩을 전환하고 소량 확인 후 재개합니다.

```bash
node ops/snapshot.mjs open backups/sample.enc restore/recovered.sql
npx wrangler d1 execute blick-recovery --remote --file restore/recovered.sql
npx wrangler d1 execute blick-recovery --remote --file ops/check.sql
```

- 원격 자동 백업, 사진 복구, 원격 알림 및 장애 전환은 실제 계정에서 검증해야 합니다. 현재 검증은 로컬 임시 DB에서의 실패 재현과 샘플 SQL 암호화 왕복입니다.

## 판매 전 남은 결정

충전 부분 사용 시 환불액·수수료·유효기간, 이미 공개·전환·배송·추가 당첨된 팩의 취소와 보상 회수, 미완료 구간 및 환불 확정 시점, 배송비와 출고일, P 우선순위, 고객 약관과 개인정보 보관·파기 기준을 확정하세요. 운영 설정의 수수료·유효기간은 현재 안내용입니다. 실제 자동 만료나 수수료 차감은 구현하지 않았습니다.

고객 계정 복구와 관리자 다중 인증, PG 계약 상품 심사와 테스트 거래·취소·장애 대사, 운영용 분리 DB와 비밀키·도메인, 사진 권리와 실물 조달, 부하 시험·권한 검토·실기기 점검·복구 훈련이 남았습니다. 모든 검증 후 별도 승인으로만 실결제 연동 코드를 변경합니다.

참고 문서 [D1 트랜잭션](https://developers.cloudflare.com/d1/worker-api/d1-database/), [D1 CLI](https://developers.cloudflare.com/d1/cli-commands/), [토스페이먼츠 코어 API](https://docs.tosspayments.com/reference), [결제창 SDK](https://docs.tosspayments.com/sdk/v2/js/payment).
