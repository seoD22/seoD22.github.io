# Yun Seo Hee Portfolio (seohee 프로젝트에 합치기)

## 페이지 구성 (메뉴: Home / About / Project)
- index.html — 홈: Hero → 한 줄 설명 3개 → 실무 경험 → 프로젝트 카드 → 주로 사용하는 기술 → (연출: 키워드 / 흩어지는 사진 / 영상 배너)
- about.html — 이력(Career·Education·License·Skill), likes, activities
- project.html — 프로젝트 목록 (엘루오씨앤씨 3개 + 와커스 1개, 개선 활동)
- project-mvno.html / project-ktcom.html / project-enterprise.html / project-workers.html — 프로젝트 상세
  (개요 → 작업 내용과 결과 → 사용 기술 → 프로젝트 화면(Swiper))
- 모든 페이지 하단: Let’s work together + 이메일, 푸터

## 빌드
- src/scss/main.scss (+ 파트셜) → `npm run sass:main` → css/main.css → `npm run postcss:main` → css/main.min.css
- src/js/common.js + 페이지별 js (home / about / project / project-detail). jQuery, GSAP, Lenis, Swiper(상세 페이지)는 CDN
- 프로젝트 상세로 바로 이동하는 앵커: project-mvno.html#a11y · #gitflow · #ui / project-ktcom.html#kds

## 이미지
- images/*.webp (전체 약 87MB → 약 6MB). 새 이미지는 가로 1600px 이내 webp 권장, HTML에 width/height 함께 작성

## 더미 / 확인 필요 (HTML 주석 `DUMMY` 로 검색)
- project-workers.html: 상세 내용 전체 (기존 정보가 적어 일반 문장으로 채움)
- project-enterprise.html: 작업 결과(수치 없음), TortoiseSVN 표기 확인
- project-mvno.html: 웹접근성 결과 수치(진단/보수 건수)
- 각 KT 프로젝트의 기간은 재직 기간(2024.09 – 2026.10)으로 표기 → 프로젝트별 실제 기간이 있으면 수정
