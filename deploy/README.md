# 배포 가이드 (서버 1대 + Docker Compose)

한 대의 서버에 `Caddy(웹·HTTPS)` → `API` → `PostgreSQL+PostGIS`를 Docker Compose로 올린다. 사진은 서버 디스크가 아니라 S3 호환 저장소(Cloudflare R2, AWS S3 등)에 둔다.

```
브라우저 ─HTTPS→ Caddy ─┬─ /  (프론트 정적 파일)
                        └─ /api, /oauth2, /login/oauth2 → API(Spring Boot) → DB
                                                                  └→ 사진 저장소(S3 호환)
```

## 0. 준비물

| 준비 | 비고 |
|---|---|
| 서버 1대 | Ubuntu 22.04/24.04, 메모리 2GB 이상 권장 (사진 변환과 PostGIS 때문에 1GB는 빠듯), 서울 리전 |
| 도메인 | DNS A 레코드를 서버 IP로 (HTTPS 인증서 자동 발급에 필요) |
| 사진 저장소 | R2 또는 S3 버킷 1개 + 접근 키 (버킷을 공개로 열 필요 없음 — 사진은 API가 대신 내려준다) |
| 카카오 | JS 키(공개용)에 **이 도메인을 웹 플랫폼으로 등록**, REST 키(서버 전용), 로그인 리다이렉트 URI `https://도메인/login/oauth2/code/kakao` |
| 메일 서비스 | (선택) 이메일 인증 가입·비밀번호 재설정을 쓸 때만 SMTP 서비스 1개 — 아래 "메일 설정" 참고. 없으면 `AUTH_SIGNUP_MODE=open`으로 메일 없이 가입 |
| 네이버·구글 | 콜백 주소 `https://도메인/login/oauth2/code/naver`, `…/google` 등록 (쓸 때만) |

## 1. 서버 기본 보안 (처음 한 번)

```bash
# 일반 사용자를 만들고 SSH 키로만 접속하게 한다 (root 로그인·비밀번호 로그인 끄기)
adduser deploy && usermod -aG sudo deploy
# /etc/ssh/sshd_config:  PermitRootLogin no / PasswordAuthentication no  → sudo systemctl restart ssh

# 방화벽: SSH, HTTP, HTTPS 만 연다 (DB 포트는 아예 열리지 않는다)
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443 && sudo ufw enable

# 자동 보안 업데이트
sudo apt-get install -y unattended-upgrades

# Docker
curl -fsSL https://get.docker.com | sudo sh && sudo usermod -aG docker deploy
```

## 2. 올리기

```bash
git clone https://github.com/Newbress/BigBread.git && cd BigBread
git checkout main                      # 운영은 main 만 쓴다
cp .env.production.example .env && chmod 600 .env
nano .env                              # DOMAIN, APP_BASE_URL, DB_PASSWORD, 키들, 사진 저장소를 채운다
docker compose -f docker-compose.prod.yml --env-file .env up -d --build
docker compose -f docker-compose.prod.yml ps        # api 가 healthy 가 될 때까지 1~2분
docker compose -f docker-compose.prod.yml logs -f api
```

- 처음 시작할 때 DB 마이그레이션이 자동 적용된다 (샘플 데이터는 들어가지 않는다).
- **설정이 위험하면 API가 시작하지 않고 이유를 한꺼번에 알려 준다** (http 주소, 약한 DB 비밀번호, 보안 쿠키 꺼짐, dev 프로필 등). 로그에서 `운영 설정이 안전하지 않아` 를 찾으면 된다.
- 접속: `https://도메인` (인증서는 처음 접속 때 자동 발급, DNS가 맞아야 한다).

## 3. 첫 데이터

```bash
# 빵집 데이터: 카카오 로컬 API 로 대전 5개 구를 모은다 (일회성, 몇 분 걸린다)
docker compose -f docker-compose.prod.yml run --rm collector --collector.job=kakao-bakeries --collector.dry-run=true   # 미리보기
docker compose -f docker-compose.prod.yml run --rm collector --collector.job=kakao-bakeries                              # 저장

# 첫 관리자: 사이트에서 가입(또는 소셜 로그인)한 뒤 DB 에서 한 줄로 지정한다
docker compose -f docker-compose.prod.yml exec db psql -U bigbread -d bigbread -c "SELECT id, nickname FROM app_user ORDER BY id DESC LIMIT 5"
docker compose -f docker-compose.prod.yml exec db psql -U bigbread -d bigbread -c "UPDATE app_user SET role='ADMIN' WHERE id=여기에번호"
```

## 4. 업데이트

```bash
cd ~/BigBread && git pull
docker compose -f docker-compose.prod.yml --env-file .env up -d --build   # 바뀐 것만 다시 만들어 교체한다
```

DB 구조가 바뀌는 업데이트는 API가 시작할 때 자동으로 적용된다. 되돌릴 일을 대비해 **업데이트 전에 백업**을 한 번 돌려 두면 좋다.

### 자동 배포 (GitHub Actions)

`main` 에 머지되면 `.github/workflows/deploy.yml` 이 서버에 SSH 로 접속해 위 업데이트를 대신 한다 (백업 → `up -d --build` → api healthy 확인). 수동 실행은 Actions 탭의 Deploy → Run workflow.

저장소 Settings → Secrets and variables → Actions 에 넣을 값:

| 이름 | 값 |
|---|---|
| `DEPLOY_HOST` | 서버 IP 또는 도메인 |
| `DEPLOY_USER` | 서버 사용자 (예: `deploy`, docker 그룹 소속) |
| `DEPLOY_SSH_KEY` | 배포 전용 개인키 전체 (`ssh-keygen -t ed25519 -f deploy_key -N ""` 로 새로 만들고, 공개키는 서버 `~/.ssh/authorized_keys` 에 추가) |
| `DEPLOY_KNOWN_HOSTS` | 서버 지문: 내 PC에서 `ssh-keyscan -t ed25519 서버IP` 결과 |
| `DEPLOY_PATH` | (선택) 서버의 저장소 경로. 기본 `BigBread` (사용자 홈 기준) |
| `DEPLOY_PORT` | (선택) SSH 포트. 기본 22 |

- Settings → Environments 에 `production` 을 만들고 승인자를 지정하면 배포 전에 사람이 한 번 승인하게 할 수 있다.
- 방화벽의 22번이 내 IP만 허용이라면 GitHub Actions 는 접속할 수 없다. 22번을 열어 두고 키로만 접속하게 하거나(1절 설정), 자체 러너를 쓴다.
- `.env` 는 서버에만 있고 배포가 건드리지 않는다.

## 5. 백업과 복구

```bash
# 백업 (압축 덤프, 14일 보관). 매일 새벽 3시에 돌리려면 crontab -e 에:
#   0 3 * * *  /home/deploy/BigBread/deploy/backup.sh >> /var/log/bigbread-backup.log 2>&1
./deploy/backup.sh
# 서버 밖에도 한 벌 두려면 rclone 을 설정하고 BACKUP_RCLONE_REMOTE=r2:버킷이름 을 준다.

# 복구 (새 서버나 빈 DB 에): 서비스를 멈추고 덤프를 넣는다
docker compose -f docker-compose.prod.yml stop api web
gunzip -c /var/backups/bigbread/bigbread-날짜.sql.gz | docker compose -f docker-compose.prod.yml exec -T db psql -U bigbread -d bigbread
docker compose -f docker-compose.prod.yml start api web
```

> 복구를 **한 번은 실제로 해 보세요.** 백업이 쓸 수 있는지는 복구해 봐야 압니다.
> 사진은 S3 호환 저장소에 있어서 DB 백업과 별개입니다 (저장소 자체의 버전 관리·보관 설정을 확인하세요).

## 6. 점검

| 할 일 | 방법 |
|---|---|
| 서버가 살아 있나 | `docker compose -f docker-compose.prod.yml ps`, 무료 가동 감시(UptimeRobot 등)에 `https://도메인/` 등록 |
| 로그 | `docker compose -f docker-compose.prod.yml logs --tail 200 api` (파일은 자동으로 10MB×5개까지만 남는다) |
| 디스크·메모리 | `df -h`, `free -m` (디스크가 차면 DB가 멈춘다) |
| 사진 변환 | 데스크톱에서 `.heic` 업로드 시험 (아이폰 사진은 브라우저가 변환한다) |

## DB를 화면으로 보기 (SSH 터널)

운영 DB는 인터넷에 열지 않는다. 내 PC의 VS Code 같은 DB 화면에서 보려면 **SSH로 안전한 통로(터널)**를 만들어 접속한다.

- 서버의 DB 포트(5432)는 `127.0.0.1`에만 열려 있다. 서버 안에서만 닿고, Lightsail 방화벽을 열어도 밖에서는 접속되지 않는다.
- 터널을 열어 둔 동안만 내 PC의 `localhost:5434`가 서버의 DB로 이어진다. 창을 닫으면 끊긴다.

1. 내 PC에서 터널 열기 (PowerShell, 창을 열어 둔다):
   ```powershell
   ssh -i "C:\경로\LightsailDefaultKey-ap-northeast-2.pem" -N -L 5434:127.0.0.1:5432 ubuntu@서버IP
   ```
   - `-N`은 명령 없이 통로만 연다 (아무 글자도 안 나오는 게 정상이다).
   - `.pem` 키 파일은 서버 열쇠다. 공유하지 말고, Windows에서 권한 오류가 나면 아래 "키 파일 권한"을 본다.
2. VS Code의 DB 확장에서 새 연결: 호스트 `127.0.0.1`, 포트 `5434`, 사용자 `bigbread`, DB `bigbread`, 비밀번호는 서버 `.env`의 `DB_PASSWORD`.
3. 보기만 하는 것을 권한다. 이용자·후기를 직접 고치면 앱이 모르는 상태가 생길 수 있다.

서버에서 `DB_TUNNEL_PORT`를 따로 정하지 않으면 서버 쪽 포트는 5432다. 이미 5432를 쓰는 다른 프로그램이 있으면 `.env`에 `DB_TUNNEL_PORT=15432`처럼 바꾸고 터널의 `5432`도 같은 값으로 바꾼다.

**키 파일 권한 (Windows)**: `Permissions for ... are too open` 오류가 나면 키 파일을 우클릭 → 속성 → 보안 → 고급에서 상속을 끄고, 내 계정만 읽기 권한으로 남긴다. 또는 PowerShell에서 `icacls "키경로" /inheritance:r` 후 `icacls "키경로" /grant:r "$($env:USERNAME):R"`.

**SSH 접속이 안 될 때**: Lightsail 방화벽의 22번 규칙이 내 IP로 제한되어 있으면, 집·카페 등 IP가 바뀐 곳에서는 막힌다. 방화벽 규칙의 허용 IP를 지금 IP로 고친다.

## 가입 방식 (`AUTH_SIGNUP_MODE`)

| 값 | 동작 | 필요한 것 |
|---|---|---|
| `instant` (권장) | 이메일을 입력받지만 **인증 없이 바로 가입하고 로그인**. 이메일은 아이디·비밀번호 찾기 메일에만 쓴다 | 아래 "메일 설정" (복구 메일 발송용) |
| `email` (기본값) | 이메일 인증 링크를 열어야 가입 완료 | 아래 "메일 설정" |
| `open` | 이메일을 받지 않고 바로 가입. 메일 복구 없음 | 메일 설정 불필요 |
| `social` (지금 권장) | 아이디·비밀번호 가입과 로그인을 모두 끄고 **소셜 로그인만** 쓴다. 이메일도 받지 않는다 | 메일·본인확인 모두 불필요 |
| `pass` | 휴대폰 본인확인(PASS)을 마친 사람만 가입하고, 아이디·비밀번호 찾기도 본인확인으로 한다. 이메일 없음 | `IDENTITY_PROVIDER`, `PASS_DI_PEPPER` (인증 대행사 연동은 **아직 없음**) |

- `instant` 는 이메일을 확인하지 않으므로, 이용자가 **이메일을 잘못 적으면 복구 메일을 못 받는다**. 가입 화면에 "정확히 입력해 달라"고 안내한다. 남의 이메일로 가입해도 그 사람에게는 재설정 메일만 가고 계정은 가져갈 수 없다. 다만 그 이메일로는 다른 계정을 만들 수 없다(이미 가입된 이메일 안내).
- `open` 모드에는 아이디·비밀번호 찾기가 없다. (`instant`·`email` 에서도 이메일이 없는 계정은 같다.) 비밀번호를 잊은 이용자에게는 **관리자 화면 → 사용자 관리 → 임시 비밀번호 발급**으로 운영자가 새 비밀번호를 만들어 전달한다 (발급 즉시 모든 기기의 로그인이 풀리고, 작업 기록에 남는다. 관리자·소셜 계정은 대상이 아니다).
- 소셜 로그인(카카오·네이버·구글)은 모든 모드에서 그대로 된다. `social` 에서는 로그인 창에 소셜 버튼만 보이고 `POST /api/auth/login` 은 404 를 돌려준다. 나중에 아이디·비밀번호 로그인이 필요해지면 값만 `open`/`instant`/`pass` 로 바꾼다.
- `open` → `email` 로 바꿔도 기존 계정은 유지된다 (이메일이 없는 계정은 메일 복구만 못 쓴다).

### 본인확인(`pass`) 모드 메모
- 본인확인 결과의 연계정보(DI)는 `PASS_DI_PEPPER`(서버 비밀값)로 **해시한 값만** 저장한다. 이름·생년월일·전화번호는 저장하지 않는다. 같은 DI 로는 자체 가입을 한 번만 할 수 있고(중복 가입 방지), 탈퇴하면 함께 지워진다.
- `PASS_DI_PEPPER` 는 `openssl rand -hex 32` 같은 무작위 값으로 정하고 **절대 바꾸지 않는다**(바꾸면 기존 가입자를 알아볼 수 없다). 비밀번호 관리자와 같은 곳에 백업해 둔다.
- 만 14세 미만은 가입할 수 없다(`IDENTITY_MIN_AGE`). 인증은 가입·비밀번호 찾기·아이디 찾기에만 쓰고 로그인 때는 하지 않는다. 인증 시도는 IP당 시간당 10회로 제한한다(건당 비용 보호).
- 개발에서는 `IDENTITY_PROVIDER=fake` 로 가상 인증을 쓴다. **운영에서 fake 가 켜져 있으면 서버가 시작하지 않는다.**
- 실제 인증 대행사(포트원 등) 연동은 사업자등록과 계약 뒤에 `IdentityVerifier` 구현을 추가해 붙인다.

## 메일 설정 (`AUTH_SIGNUP_MODE=instant` 또는 `email` 일 때)

SMTP 를 쓰는 서비스면 어디든 된다. 무료 한도로 시작하기 쉬운 순서:

1. **Brevo** (하루 300통 무료): 가입 → SMTP & API → SMTP 키 생성. `MAIL_HOST=smtp-relay.brevo.com`, `MAIL_PORT=587`, `MAIL_USERNAME`=로그인 이메일(표시된 SMTP 로그인), `MAIL_PASSWORD`=SMTP 키.
2. **AWS SES**: 서울 리전, 도메인 인증 후 SMTP 자격 증명 생성. `MAIL_HOST=email-smtp.ap-northeast-2.amazonaws.com`.

공통 순서:

1. 메일 서비스에서 **내 도메인을 인증**한다 (서비스가 알려 주는 SPF·DKIM DNS 레코드를 도메인 DNS에 추가). 인증 안 한 주소로 보내면 스팸함에 가거나 거절된다.
2. `MAIL_FROM` 을 그 도메인의 주소(예: `no-reply@도메인`)로 정한다.
3. `.env` 에 `MAIL_*` 값을 채우고 `docker compose -f docker-compose.prod.yml up -d` 로 api 를 다시 띄운다. 키는 `.env` 에만 둔다 (커밋·채팅 금지).
4. 확인: 이메일로 가입해 인증 메일이 오는지 본다. 로그에는 받는 사람 일부(`a**@…`)와 실패 이유만 남고 링크는 남지 않는다.

`MAIL_HOST` 가 있는데 `MAIL_FROM` 이 비었거나 `MAIL_SECURITY=NONE` 이면 서버가 시작하지 않는다. 메일 서버가 느리거나 죽으면 가입은 "잠시 후 다시 시도" 안내와 함께 취소되고 다시 시도할 수 있다.

## 7. 아직 안 된 것 (다음 작업)

- 이용약관·개인정보 처리방침 페이지.
- Content-Security-Policy 같은 추가 보안 헤더 (카카오 지도 SDK 도메인을 확인한 뒤 적용).
