export function initAnimations(){
 const els=[...document.querySelectorAll("[data-animate]")];if(!els.length)return;
 const obs=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("is-visible");obs.unobserve(e.target)}}),{threshold:.12});
 els.forEach(x=>obs.observe(x));
}
/* =========================================================
   AUTO CAROUSEL - تحريك البطاقات تلقائياً بشكل احترافي
   يعمل على أي عنصر يحمل data-carousel
   ========================================================= */
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-carousel]').forEach((wrapper) => {
    const track = wrapper.querySelector('.carousel-track');
    const slides = Array.from(wrapper.querySelectorAll('.carousel-slide'));
    const prevBtn = wrapper.querySelector('.carousel-prev');
    const nextBtn = wrapper.querySelector('.carousel-next');
    const dotsContainer = wrapper.querySelector('.carousel-dots');

    if (!track || !slides.length) return;

    let currentIndex = 0;
    let autoplayTimer = null;
    const AUTOPLAY_DELAY = 3500; // 3.5 ثانية لكل انتقال

    // إنشاء النقاط
    slides.forEach((_, i) => {
      const dot = document.createElement('button');
      dot.className = 'carousel-dot' + (i === 0 ? ' active' : '');
      dot.setAttribute('aria-label', `الانتقال إلى البطاقة ${i + 1}`);
      dot.addEventListener('click', () => goToSlide(i));
      dotsContainer?.appendChild(dot);
    });
    const dots = Array.from(dotsContainer?.querySelectorAll('.carousel-dot') || []);

    // الانتقال إلى بطاقة معينة
    const goToSlide = (index) => {
      currentIndex = (index + slides.length) % slides.length;
      const slide = slides[currentIndex];
      const offsetLeft = slide.offsetLeft - track.offsetLeft;
      track.scrollTo({ left: offsetLeft, behavior: 'smooth' });
      updateUI();
    };

    // تحديث النقطة النشطة
    const updateUI = () => {
      dots.forEach((dot, i) => dot.classList.toggle('active', i === currentIndex));
    };

    // اكتشاف البطاقة الحالية عند التمرير اليدوي
    let scrollTimeout;
    track.addEventListener('scroll', () => {
      clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(() => {
        const trackCenter = track.scrollLeft + track.clientWidth / 2;
        let closest = 0;
        let minDist = Infinity;
        slides.forEach((slide, i) => {
          const slideCenter = slide.offsetLeft - track.offsetLeft + slide.clientWidth / 2;
          const dist = Math.abs(slideCenter - trackCenter);
          if (dist < minDist) { minDist = dist; closest = i; }
        });
        currentIndex = closest;
        updateUI();
      }, 120);
    }, { passive: true });

    // تشغيل التمرير التلقائي
    const startAutoplay = () => {
      stopAutoplay();
      autoplayTimer = setInterval(() => {
        goToSlide(currentIndex + 1);
      }, AUTOPLAY_DELAY);
    };
    const stopAutoplay = () => { if (autoplayTimer) clearInterval(autoplayTimer); };

    // الأسهم
    nextBtn?.addEventListener('click', () => { goToSlide(currentIndex + 1); startAutoplay(); });
    prevBtn?.addEventListener('click', () => { goToSlide(currentIndex - 1); startAutoplay(); });

    // إيقاف مؤقت عند تفاعل المستخدم
    ['mouseenter', 'touchstart', 'focusin'].forEach(evt =>
      wrapper.addEventListener(evt, stopAutoplay, { passive: true })
    );
    ['mouseleave', 'touchend', 'focusout'].forEach(evt =>
      wrapper.addEventListener(evt, startAutoplay, { passive: true })
    );

    // احترام تفضيل تقليل الحركة
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduceMotion) startAutoplay();
  });
});