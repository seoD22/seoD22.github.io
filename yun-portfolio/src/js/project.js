$(function () {
  if (App.reduce) return;
  var d = App.delay + .1;

  gsap.from('.ph h2, .ph .ph-sub', { yPercent: 30, opacity: 0, duration: 1, stagger: .15, ease: 'power4.out', delay: d });

  $('.co-h, .sub-t').each(function () {
    gsap.from(this, { opacity: 0, y: 30, duration: .8, scrollTrigger: { trigger: this, start: 'top 88%' } });
  });
  gsap.from('.impact-grid li', { opacity: 0, y: 30, duration: .8, stagger: .1, scrollTrigger: { trigger: '.impact-grid', start: 'top 85%' } });

  // 프로젝트 카드: 이미지/텍스트 교차
  $('.wk').each(function () {
    var st = { trigger: this, start: 'top 75%' };
    gsap.fromTo($(this).find('.wk-img')[0], { clipPath: 'inset(0% 0% 100% 0% round 16px)' }, { clipPath: 'inset(0% 0% 0% 0% round 16px)', duration: 1.1, ease: 'power3.inOut', clearProps: 'clipPath', scrollTrigger: st });
    gsap.from($(this).find('.wk-img img')[0], { scale: 1.3, duration: 1.4, ease: 'power3.out', scrollTrigger: st });
    gsap.from($(this).find('.wk-txt')[0], { opacity: 0, y: 30, duration: .9, delay: .25, scrollTrigger: st });
  });
});
