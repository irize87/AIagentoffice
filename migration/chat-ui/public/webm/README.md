# 캐릭터 영상 (WebM)

대시보드 캐릭터 4종(red·blue·purple·orange)의 상태별 애니메이션입니다.
브라우저 URL은 `/webm/{색상}/{상태}_{변형}.webm` 입니다 (예: `/webm/blue/idle_stand.webm`).

| 상태 | 파일 접두어 | 변형 |
|------|-------------|------|
| 대기 | `idle_` | stand, coffee, eat, phone, waiting |
| 작업 중 | `working_` | type, write, news, report |
| 이용 불가 | `unavailable_` | charging, repair |

교체할 때는 같은 파일명으로 덮어쓰고 `npm run build` 를 다시 실행합니다.
