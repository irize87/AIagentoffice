# 데모 배포

공개 시연은 GitHub Pages다. 주소는 https://irize87.github.io/AIagentoffice/ 이고, `main`에 푸시하면 `.github/workflows/pages.yml`이 `demo/dist`를 올린다. 빌드 때 `VITE_BASE=/AIagentoffice/` 를 붙이므로 로고와 샘플 경로가 저장소 하위 주소에 맞는다.

아래는 같은 정적 파일을 기관 서버(IIS, nginx)의 도메인 루트에 둘 때의 방법이다. 그 경우에는 `VITE_BASE` 없이 빌드한다.

데모는 이 개발 PC에서 빌드하고, **정적 파일만** 다른 서버에 올린다. 그 서버에서 Node, Python, PostgreSQL, Worker 는 필요 없다.

폐쇄망의 AI Agent Office 와 포트를 나누거나 프록시로 붙이지 않는다. 데모 서버는 실제 Gateway 주소를 모르면 된다.

## 1. 빌드 (인터넷 되는 PC)

구현이 끝난 뒤, 저장소의 `demo/` 에서 실행한다.

```powershell
cd demo
npm ci
npm run build
```

결과 폴더: `demo/dist/`

- `index.html`
- `assets/` (JS, CSS)
- 캐릭터 이미지·영상, `samples/`

`dist` 안에 `.env`, 토큰, 폐쇄망 URL 이 없는지 검색한 다음 압축한다.

```powershell
Compress-Archive -Path dist\* -DestinationPath aioffice-demo-dist.zip
```

반입 수단은 배포 서버 정책에 맞춘다. HTTPS로 복사하거나, 망이 나뉘어 있으면 zip 을 반입한다.

## 2. 서버에 올릴 내용

| 서버에 둠 | 서버에 두지 않음 |
|-----------|------------------|
| zip 을 푼 정적 파일 | `migration/gateway`, `worker`, `prebuilt/*.exe` |
| 웹 서버 설정 (아래) | DB, `.env`, `scripts/secrets` |

권장 경로 예: `D:\www\aioffice-demo\` 또는 `/var/www/aioffice-demo/`.

## 3. Windows 서버 (IIS)

1. IIS에서 사이트(또는 응용 프로그램)를 만들고 실제 경로를 푼 폴더로 지정한다.
2. 바인딩은 데모용 호스트와 HTTPS 인증서. 예: `https://demo.example.go.kr`.
3. SPA 이므로 파일이 없는 경로는 `index.html` 로 보낸다. URL Rewrite 규칙:

```xml
<rule name="demo-spa" stopProcessing="true">
  <match url=".*" />
  <conditions logicalGrouping="MatchAll">
    <add input="{REQUEST_FILENAME}" matchType="IsFile" negate="true" />
    <add input="{REQUEST_FILENAME}" matchType="IsDirectory" negate="true" />
  </conditions>
  <action type="Rewrite" url="/index.html" />
</rule>
```

4. `index.html` 은 캐시하지 않는다. `assets/` 는 파일명에 해시가 있으므로 길게 캐시해도 된다.

```xml
<staticContent>
  <clientCache cacheControlMode="DisableCache" />
</staticContent>
```

`assets` 폴더만 `max-age=31536000` 로 따로 둔다.

5. 사이트를 시작한 뒤 서버 브라우저에서 `https://<데모 호스트>/` 를 연다.

## 4. Linux 서버 (nginx)

사이트 루트를 푼 폴더로 두고 아래를 넣는다. `server_name` 과 인증서 경로만 서버에 맞게 바꾼다.

```nginx
server {
    listen 443 ssl;
    server_name demo.example.go.kr;
    root /var/www/aioffice-demo;
    index index.html;

    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
        try_files $uri =404;
    }

    location / {
        add_header Cache-Control "no-cache";
        try_files $uri $uri/ /index.html;
    }
}
```

```bash
sudo nginx -t && sudo systemctl reload nginx
```

## 5. 올린 뒤 확인

| 확인 | 기대 |
|------|------|
| `/` | 로그인 화면, 데모 배너 |
| `demo` / `demo` | 캐릭터 오피스 |
| 「법령 찾기」 | 수 초 뒤 정해진 답변. 네트워크에 외부 API 없음 |
| 샘플 파일 링크 | `samples/` 에서 다운로드 |
| `admin` / `admin` | 운영센터 수치가 보임 |
| `/health`, `/api`, `/docs` | 404. Gateway 가 아님 |

브라우저 개발자 도구의 네트워크 기록에 폐쇄망 호스트, `openai`, `anthropic`, `generativelanguage` 가 없어야 한다.

선택으로 웹 서버 기본 인증을 걸어 주소가 퍼져도 아무나 열지 못하게 한다. 계정은 데모 로그인(`demo`/`admin`)과 별개다.

## 6. 갱신

화면이나 시나리오를 바꾸면 빌드 PC에서 `npm run build` 를 다시 하고 `dist` 를 같은 폴더에 덮어쓴다. 서버 재시작은 필요 없다. IIS는 파일 교체, nginx는 디스크만 바뀌면 된다.

이전 파일은 폴더째 날짜를 붙여 보관한다. 예: `aioffice-demo-20261128`.

## 7. 문제 해결

| 현상 | 원인 | 조치 |
|------|------|------|
| 새로고침 시 404 | SPA 재작성 없음 | IIS rewrite 또는 nginx `try_files` |
| 화면은 뜨는데 영상이 없음 | `public` 자산이 빌드에 빠짐 | `dist` 에 캐릭터 파일이 있는지 확인 후 다시 빌드 |
| CSS가 옛 버전 | `index.html` 이 캐시됨 | `index.html` 캐시 끄기, 강력 새로고침 |
| 데모가 운영 서버 API를 호출 | 빌드에 운영 URL이 섞임 | `dist` 문자열 검색 후 해당 설정 제거, 재빌드 |
