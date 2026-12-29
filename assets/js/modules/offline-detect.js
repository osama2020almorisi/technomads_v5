/* ============================================================
   TechNomads — Offline Detect v2
   يعرض شريط إشعار عند انقطاع الإنترنت + زر إعادة المحاولة
   ============================================================ */

export function initOffline() {
  const statusEl = document.querySelector("[data-network-status]");

  // إنشاء شريط الإشعار (مرة واحدة فقط)
  const createBar = () => {
    let bar = document.getElementById("offline-bar");
    if (bar) return bar;

    bar = document.createElement("div");
    bar.id = "offline-bar";
    bar.setAttribute("role", "status");
    bar.setAttribute("aria-live", "polite");
    bar.innerHTML = `
      <span class="offline-bar-icon">
        <i class="fa-solid fa-wifi"></i>
      </span>
      <span class="offline-bar-text">
        <strong>أنت غير متصل بالإنترنت</strong>
        <small>بعض المحتوى قد لا يكون محدثاً — يمكنك تصفح النسخة المخزنة.</small>
      </span>
      <button type="button" class="offline-bar-retry" id="offline-retry">
        <i class="fa-solid fa-rotate-right"></i> إعادة المحاولة
      </button>
    `;
    document.body.appendChild(bar);

    bar.querySelector("#offline-retry")?.addEventListener("click", () => {
      location.reload();
    });

    return bar;
  };

  const update = () => {
    const online = navigator.onLine;
    document.body.classList.toggle("offline", !online);

    if (statusEl) {
      statusEl.textContent = online ? "متصل" : "غير متصل";
    }

    if (online) {
      // إخفاء الشريط عند عودة الاتصال
      const bar = document.getElementById("offline-bar");
      if (bar) {
        bar.classList.remove("show");
        setTimeout(() => bar.remove(), 400);
      }
    } else {
      // إظهار الشريط عند الانقطاع
      const bar = createBar();
      requestAnimationFrame(() => bar.classList.add("show"));
    }
  };

  window.addEventListener("online", update);
  window.addEventListener("offline", update);

  // حالة أولية
  update();
}