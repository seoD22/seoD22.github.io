$(function () {
  // ───── 프로젝트 화면 슬라이더 (Swiper): 모션 설정과 무관하게 동작 ─────
  var $sw = $('.pd-swiper');
  if ($sw.length) {
    var $slides = $sw.find('.swiper-slide'), $cap = $('.shots-cap');
    var pad = function (v) { return (v < 10 ? '0' : '') + v; };
    $cap.text($slides.eq(0).data('title'));
    if ($slides.length < 2 || !window.Swiper) {
      $('.shots').addClass('is-single');            // 이미지가 1장이면 페이징/버튼 숨김
    } else {
      new Swiper('.pd-swiper', {
        speed: App.reduce ? 0 : 600,
        keyboard: { enabled: true },
        a11y: { enabled: true, prevSlideMessage: '이전 화면', nextSlideMessage: '다음 화면' },
        navigation: { prevEl: '.shots-prev', nextEl: '.shots-next' },
        pagination: { el: '.shots-pg', type: 'custom', renderCustom: function (s, cur, total) { return pad(cur) + ' / ' + pad(total); } },
        on: { slideChange: function () { $cap.text($(this.slides[this.activeIndex]).data('title')); } }
      });
    }
  }

  if (App.reduce) return;
  var d = App.delay + .1;

  gsap.from('.ph .pd-back, .ph .pd-ty, .ph h2, .ph .ph-sub', { yPercent: 30, opacity: 0, duration: 1, stagger: .12, ease: 'power4.out', delay: d });

  // 개요: 이미지 + 메타 정보
  gsap.fromTo('.pd-img', { clipPath: 'inset(0% 0% 100% 0% round 16px)' }, { clipPath: 'inset(0% 0% 0% 0% round 16px)', duration: 1.1, ease: 'power3.inOut', clearProps: 'clipPath', delay: d + .2 });
  gsap.from('.pd-meta > div', { opacity: 0, y: 20, duration: .7, stagger: .08, delay: d + .4 });

  // 섹션 제목 / 하위 제목
  $('.sec-t, .sub-t').each(function () {
    gsap.from(this, { opacity: 0, y: 30, duration: .8, scrollTrigger: { trigger: this, start: 'top 88%' } });
  });

  // 수치 / 작업 목록
  $('.pj-stats').each(function () {
    gsap.from($(this).find('.stat').toArray(), { opacity: 0, y: 24, duration: .7, stagger: .12, scrollTrigger: { trigger: this, start: 'top 88%' } });
  });
  $('.task-list').each(function () {
    gsap.from($(this).find('li').toArray(), { opacity: 0, y: 16, duration: .6, stagger: .06, scrollTrigger: { trigger: this, start: 'top 88%' } });
  });

  // 사용 기술 / 화면
  gsap.from('.tb', { opacity: 0, y: 30, duration: .8, stagger: .1, scrollTrigger: { trigger: '.tb-grid', start: 'top 85%' } });
  gsap.from('.pd-swiper', { opacity: 0, y: 40, duration: 1, scrollTrigger: { trigger: '.pd-swiper', start: 'top 85%' } });
});
