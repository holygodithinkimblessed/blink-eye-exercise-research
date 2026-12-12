# Blink — 웹캠 기반 안구 운동 수행 평가

웹캠 시선 추적, 개인별 보정, 8방향 운동 기록과 3등급 분류 모델을 결합한 졸업심화연구 웹앱입니다. 결과는 연구용 수행 경향이며 실제 사용자 정확도나 건강상 효과는 검증하지 않았습니다.

## 실행 사이트

[Blink 실행](https://blink-eye-routine-0913.merry-moon-2210.chatgpt.site)

2026-12-12부터 웹앱과 GitHub 저장소를 공개했습니다. 누구나 링크로 웹앱을 열고 소스 코드를 열람·다운로드할 수 있습니다. 카메라 없는 데모를 먼저 실행할 수 있으며, 실제 카메라 측정에는 브라우저의 카메라 사용 허용이 필요합니다. 저장소를 내려받아 아래 절차로 로컬 실행할 수도 있습니다.

## 연구 기능

- 웹캠 얼굴·홍채 추정과 화면 5점 시선 보정
- 8방향 목표 추적, 방향별 중앙 준비 2초와 이동 약 3.1초
- 8개 움직임 특징을 이용한 정확·부분·부정확 수행 경향 분류
- 표본 부족, 정지 시선 및 목표 도달 신호 불일치 시 판정 보류
- 방향별 궤적, 추적 품질, 피드백과 CSV 다운로드
- 카메라 없이 확인하는 모의 데이터 데모. 데모는 활동 기록에 저장하지 않음

기존 눈 스트레칭, 시력 참고 체크, 시선 게임과 활동 기록 기능도 포함합니다. 본 연구의 평가 대상은 8방향 AI 수행 평가입니다.

## 로컬 실행

Node.js 22.13 이상과 npm이 필요합니다. Node.js 21은 지원하지 않습니다.

```sh
npm ci
npm run dev
```

콘솔에 표시되는 주소(기본 http://localhost:5173)를 엽니다. 첫 확인은 **AI 수행 평가 → 카메라 없이 데모 보기**로 가능합니다. 카메라 측정은 HTTPS 또는 localhost, 카메라 권한이 필요하며 MediaPipe 파일을 최초 다운로드하므로 인터넷 연결도 필요합니다.

기록 저장까지 확인하려면 초기 데이터베이스를 한 번 생성합니다.

```sh
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_clear_groot.sql
npm run dev
```

로컬 로그인은 `/signin-with-chatgpt?return_to=/`의 개발용 계정을 사용합니다. 로컬 로그인은 실제 서비스 인증을 검증하는 절차가 아닙니다. 배포 환경에는 Sites 인증과 Cloudflare D1 바인딩이 필요합니다. `.openai/hosting.json`에는 로컬 실행에 필요한 바인딩 이름만 포함했습니다. 기존 서비스의 배포 식별자·개인 기록·인증 정보는 포함하지 않습니다.

## 코드 확인

```sh
npm test
npm run typecheck
npm run build
```

`tests/assessment.test.mjs`는 NumPy 시험 예측 864건의 일치, 8방향 경로 특징, 긴 추적 누락, 부족한 표본과 정지 입력의 보류 동작을 검사합니다.

## 합성 실험 재현

Python 3.10 이상에서 실행합니다.

```sh
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
python -m pip install -r research/requirements.txt
python research/train_evaluate.py
```

결과는 `research/experiment/`의 `metrics.json`, `model.json`, `synthetic_features.csv`에 생성됩니다. 기존 결과 파일을 다시 계산하여 덮어씁니다. 생성 시드 3310, 잡음 증가 시험 시드 93310, 부트스트랩 시드 42를 고정했습니다. Python·NumPy 버전에 따라 미세한 부동소수점 차이가 있을 수 있습니다.

| 자료 | 프로필 수 | 시행 수 |
|---|---:|---:|
| 학습 | 36 | 2,592 |
| 검증 | 12 | 864 |
| 시험 | 12 | 864 |

시험 정확도는 **97.34% (841/864)**, Macro-F1은 **0.9734**입니다. 별도 잡음·편향 증가 조건의 정확도는 **93.47% (4,038/4,320)**입니다. 두 시험은 같은 시행에 잡음만 더한 비교가 아닙니다.

이 수치는 **합성 특징 분류기의 성능**이며 웹앱의 판정 보류 규칙 적용 전입니다. 가상 프로필 60개는 실제 참가자 60명이 아닙니다. 정답은 생성 시나리오에서 부여했고 독립 전문가가 판정하지 않았습니다. 등급별 머리 잡음·누락률 설정이 분류를 쉽게 만들 수 있습니다.

## 폴더 안내

| 경로 | 내용 |
|---|---|
| `lib/blink/assessment-activity.tsx` | 측정·데모·결과 화면 |
| `lib/blink/assessment.ts` | 재표본화, 8개 특징, 모델 추론, 품질 보류, CSV |
| `lib/blink/assessment-model.json` | 웹앱에 연결한 표준화 값과 모델 계수 |
| `lib/blink/camera.tsx` | 카메라 추적과 개인별 보정 |
| `tests/` | 합성 시험 예측과 경계 사례 검사 |
| `research/` | 학습·평가 코드와 합성 자료 |
| `docs/` | 데이터 설명, 실행 검증과 화면 |

## 데이터와 개인정보

카메라 영상과 상세 시선 경로는 브라우저에서 처리하며 서버에는 평가 요약만 저장합니다. CSV는 사용자가 직접 내려받습니다. `ground_truth`는 빈 열이며 모델 예측을 실제 정답으로 간주하지 않습니다. 상세 경로를 후속 연구에 사용하려면 별도의 동의와 독립 평가가 필요합니다.

## 참고 및 라이선스

- [MediaPipe Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker?tab=Web)
- [scikit-learn의 데이터 누출 방지 안내](https://scikit-learn.org/stable/common_pitfalls.html)

제3자 코드의 라이선스는 `build/` 및 `vendor/`의 원문을 유지했습니다. 이 저장소의 자체 연구 코드에 별도 오픈소스 라이선스를 부여하지 않았습니다.
