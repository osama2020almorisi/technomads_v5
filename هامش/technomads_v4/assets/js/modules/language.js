import { storage } from "../core/storage.js";

/*
 * Keep the language declared by the current document.
 * The site has separate Arabic and English pages; never force an English
 * page back to RTL because an old localStorage preference exists.
 */
export function initLanguage() {
  const declared = document.documentElement.lang?.toLowerCase();
  const initial = declared === "en" ? "en" : "ar";
  apply(initial);

  document.querySelectorAll("[data-lang]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.lang;
      if (next !== "ar" && next !== "en") return;
      storage.set("lang", next);
      apply(next);
    });
  });
}

function apply(lang) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = `i18n${lang.charAt(0).toUpperCase()}${lang.slice(1)}`;
    const value = el.dataset[key];
    if (value) el.textContent = value;
  });
}
