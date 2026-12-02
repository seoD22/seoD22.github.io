/* 공통: 부드러운 스크롤 / 페이지 전환 / 이메일 복사 */
window.App = { reduce: matchMedia('(prefers-reduced-motion: reduce)').matches, entering: false, delay: 0 };
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
try { if (sessionStorage.getItem('nav') === '1') { App.entering = true; App.delay = .75; } } catch (e) {}

$(function () {
  gsap.registerPlugin(ScrollTrigger);

  window.scrollTo(0, 0);

  // 폰트/이미지 로딩 등으로 레이아웃이 바뀐 뒤 스크롤 위치를 다시 계산
  function refresh() { ScrollTrigger.refresh(); }
  $(window).on('load', function () { setTimeout(refresh, 100); });
  if (document.fonts) document.fonts.ready.then(function () { setTimeout(refresh, 100); });
  $(window).on('pageshow', function (e) { if (e.originalEvent.persisted) refresh(); });

  var $cover = $('#cover');

  // 현재 페이지 메뉴 활성화
  $('header nav a[data-n="' + $('body').data('page') + '"]').addClass('on').attr('aria-current', 'page');

  // 모션 줄이기 설정이면 자동 재생 영상도 멈춤
  if (App.reduce) $('video').each(function () { this.removeAttribute('autoplay'); this.pause(); });

  // 앵커 이동 (헤더 높이만큼 보정, Lenis 사용 시 Lenis로 이동)
  function scrollToEl(el, instant) {
    var top = el.getBoundingClientRect().top + window.pageYOffset - $('header').outerHeight();
    if (lenis) lenis.scrollTo(Math.max(0, top), { immediate: !!instant });
    else window.scrollTo(0, Math.max(0, top));
  }

  // 부드러운 스크롤 (Lenis)
  var lenis;
  if (window.Lenis && !App.reduce) {
    lenis = new Lenis({ lerp: .1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);
  }

  // 페이지 진입: 덮고 있던 패널을 걷어내기
  if (App.entering) {
    gsap.set($cover, { y: 0 });
    $('html').removeClass('is-nav');
    sessionStorage.removeItem('nav');
    gsap.to($cover, { y: '-101%', duration: .7, ease: 'power3.inOut', delay: .05 });
  }

  // 페이지 이동: 패널이 올라온 뒤 이동
  $(document).on('click', 'a[href*=".html"]', function (e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || App.reduce) return;
    var href = $(this).attr('href');
    if (/^(https?:|mailto:|tel:)/.test(href)) return;
    var parts = href.split('#'), curPage = location.pathname.split('/').pop() || 'index.html';
    e.preventDefault();
    if (parts[0] === curPage) {
      var same = parts[1] && document.getElementById(parts[1]);
      if (same) scrollToEl(same);
      return;
    }
    try { sessionStorage.setItem('nav', '1'); } catch (err) {}
    gsap.fromTo($cover, { y: '101%' }, { y: 0, duration: .6, ease: 'power3.inOut', onComplete: function () { location.href = href; } });
  });
  $(window).on('pageshow', function (e) { if (e.originalEvent.persisted) gsap.set($cover, { y: '101%' }); });

  // 같은 페이지 안의 #앵커 (본문 건너뛰기, Contact 등)
  $(document).on('click', 'a[href^="#"]', function (e) {
    var id = $(this).attr('href').slice(1), el = id && document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    scrollToEl(el);
    if (el.hasAttribute('tabindex')) el.focus({ preventScroll: true });
  });

  // 다른 페이지에서 project-mvno.html#a11y 처럼 들어온 경우: 로드 직후 스크롤 초기화 때문에 직접 이동
  if (location.hash.length > 1) {
    $(window).on('load', function () {
      setTimeout(function () {
        var t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (t) scrollToEl(t, true);
      }, 350);
    });
  }

  // 이메일 복사
  $(document).on('click', '[data-copy]', function () {
    var t = $(this).data('copy');
    try { navigator.clipboard.writeText(t); } catch (e) {
      var $x = $('<textarea>').val(t).appendTo('body'); $x[0].select();
      try { document.execCommand('copy'); } catch (_) {} $x.remove();
    }
    gsap.timeline().to('#toast', { opacity: 1, y: 0, duration: .3 }).to('#toast', { opacity: 0, y: 20, duration: .3, delay: 1.4 });
  });

  // 하단 Contact 섹션
  if (!App.reduce && $('.ct').length) {
    gsap.from('.ct h2 .ln > span', { yPercent: 110, duration: 1.1, stagger: .12, ease: 'power4.out', scrollTrigger: { trigger: '.ct', start: 'top 70%' } });
  }

  // marquee: 왼쪽 → 오른쪽
  $('.marquee-container').each(function () {
    var $c = $(this), $track = $c.find('.marquee-track'), base = $track.html(), tween;

    function build() {
      if (tween) tween.kill();
      $track.html(base);
      while ($track.width() < $c.width()) $track.append(base);   // 한 세트가 화면보다 길어지게 반복
      $track.append($track.html());                              // 같은 세트를 한 번 더 붙여 이음새 제거
      if (App.reduce) return;
      var speed = Number($c.data('speed')) || 80;                // px/초
      tween = gsap.fromTo($track[0], { xPercent: -50 }, { xPercent: 0, duration: ($track.width() / 2) / speed, ease: 'none', repeat: -1 });
      ScrollTrigger.refresh();
    }

    (document.fonts ? document.fonts.ready : Promise.resolve()).then(build);  // 웹폰트 로딩 후 폭 계산
    var t; $(window).on('resize', function () { clearTimeout(t); t = setTimeout(build, 200); });
  });
});