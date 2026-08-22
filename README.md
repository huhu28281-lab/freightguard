# FreightGuard

포워더가 고객사에 운임을 전달하거나 청구하기 전에 기준 운임과 입력 운임을 비교해 오류를 확인하는 내부 웹서비스입니다.

## 배포 전 필수: D1 생성 및 스키마 적용

> GitHub에 push하거나 Cloudflare Pages에 배포해도 D1 마이그레이션은 자동 적용되지 않습니다. 아래 절차를 반드시 완료하지 않으면 API 호출 시 `no such table` 오류가 발생합니다.

```bash
npx wrangler d1 create freightguard
# 출력된 database_id를 wrangler.toml의 <PUT_DATABASE_ID_HERE>에 입력

npx wrangler d1 migrations apply freightguard --remote
npx wrangler d1 execute freightguard --remote --file=./seed.sql
```

`seed.sql`에는 동작 확인용 A사 / INCHEON → WEIHAI / 40HC 기준 운임이 포함되어 있습니다. 실제 계약 운임은 배포 후 기준 운임 관리 화면에서 관리합니다.

## 로컬 실행

```bash
npx wrangler pages dev public
```

로컬 D1으로 확인하려면 원격 적용 명령의 `--remote`를 제거하고 실행합니다.

## 배포

1. GitHub 저장소를 Cloudflare Pages 프로젝트에 연결합니다.
2. Production branch를 `main`으로 설정합니다.
3. 빌드 명령은 비워 두고, 출력 디렉터리는 `public`으로 설정합니다.
4. `wrangler.toml`에 실제 D1 `database_id`가 반영되었는지 확인합니다.
5. `main` 브랜치에 push하면 동일한 Pages URL에 최신 버전이 반영됩니다.

### GitHub Actions 자동 배포

`.github/workflows/deploy-pages.yml`은 `main` 브랜치 push와 수동 실행 시 Cloudflare Pages에 배포합니다. 처음 한 번만 GitHub 저장소의 **Settings** → **Secrets and variables** → **Actions**에서 아래 Repository secret 두 개를 추가합니다.

- `CLOUDFLARE_API_TOKEN`: Account 권한에서 **Cloudflare Pages: Edit** 권한을 가진 API Token
- `CLOUDFLARE_ACCOUNT_ID`: Cloudflare Account ID

토큰 값은 코드나 Git 커밋에 저장하지 않습니다. Secret을 등록한 후 Actions 탭에서 **Cloudflare Pages 배포** 워크플로를 수동 실행하거나 `main`에 다음 변경을 push하면 됩니다.

## Cloudflare Access 설정

계약 운임은 대외비이므로 Pages 프로젝트 전체를 Cloudflare Access로 보호합니다. 애플리케이션에는 별도 인증 기능을 구현하지 않습니다.

1. Cloudflare Dashboard에서 **Zero Trust**를 엽니다.
2. **Access** → **Applications** → **Add an application**을 선택합니다.
3. **Self-hosted**를 선택하고 FreightGuard Pages 도메인을 입력합니다.
4. Allow 정책을 추가하고 허용할 이메일 도메인 또는 개별 이메일 주소를 지정합니다.
5. 저장 후 Pages URL에 접근해 Access 인증이 적용되는지 확인합니다.

## 기술 구성

- Frontend: HTML, CSS, Vanilla JavaScript
- Backend: Cloudflare Pages Functions
- Database: Cloudflare D1 (SQLite)
- Dependency: `wrangler`만 개발 의존성으로 사용

## API 요약

| Method | Path | 설명 |
| --- | --- | --- |
| GET / POST | `/api/rates` | 기준 운임 조회(필터 지원) 및 등록 |
| PUT / DELETE | `/api/rates/:id` | 기준 운임 수정 및 삭제 |
| POST | `/api/validate` | 저장하지 않는 운임 검증 |
| GET / POST | `/api/validations` | 검증 이력 목록 및 결과 저장 |
| GET | `/api/validations/:id` | 저장된 검증 이력 상세 |

## 구현 확인 체크리스트

- [x] 기준 운임 등록·조회·수정·삭제 및 유효기간 관리
- [x] 공백·대소문자 정규화와 동일 시작일 중복 방지
- [x] 기준 운임 기간·통화·금액 차이·필수 Charge·중복 Charge·Total 검증
- [x] 기준 미등록 Route / Charge / 유효기간 만료 메시지 구분
- [x] 검증 시점 기준 운임 스냅샷 및 이력 상세 조회
- [x] 결과 상태별 표시와 한국어 안내 문구
- [x] 실제 Cloudflare D1 생성, 원격 마이그레이션 및 샘플 기준 운임 4건 적용
- [ ] Cloudflare Pages 프로젝트 생성·GitHub `main` 연결·배포
- [ ] Cloudflare Access 정책 설정

마지막 두 항목은 Cloudflare Pages 프로젝트와 허용 이메일 정책을 사용자가 지정해야 하므로 아직 적용하지 않았습니다.
