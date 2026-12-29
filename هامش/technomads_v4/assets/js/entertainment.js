(() => {
  const root = document.querySelector("[data-tool]");
  if (!root) return;
  const $ = (id) => document.getElementById(id);
  const tool = root.dataset.tool;

  if (tool === "memory") {
    const symbols = ["🚀","🎨","💡","🧩","🌟","🎮"];
    let deck = [], first = null, lock = false, moves = 0, matches = 0;
    const board = $("memory-board");
    function start() {
      deck = [...symbols, ...symbols].sort(() => Math.random() - .5);
      first = null; lock = false; moves = 0; matches = 0;
      $("moves").textContent = "0"; $("matches").textContent = "0";
      board.innerHTML = "";
      deck.forEach((symbol, index) => {
        const b = document.createElement("button");
        b.className = "memory-card"; b.type = "button"; b.textContent = "؟";
        b.setAttribute("aria-label", `بطاقة ${index + 1}`);
        b.addEventListener("click", () => {
          if (lock || b.classList.contains("is-open") || b.classList.contains("is-done")) return;
          b.textContent = symbol; b.classList.add("is-open");
          if (first === null) { first = { b, symbol }; return; }
          moves++; $("moves").textContent = moves;
          if (first.symbol === symbol) {
            first.b.classList.replace("is-open","is-done"); b.classList.replace("is-open","is-done");
            matches++; $("matches").textContent = matches; first = null;
          } else {
            lock = true; const previous = first.b; first = null;
            setTimeout(() => { previous.textContent = "؟"; b.textContent = "؟"; previous.classList.remove("is-open"); b.classList.remove("is-open"); lock = false; }, 700);
          }
        });
        board.appendChild(b);
      });
    }
    $("restart")?.addEventListener("click", start); start();
  }

  if (tool === "age") {
    $("calculate-age")?.addEventListener("click", () => {
      const value = $("birth-date").value, out = $("age-result");
      if (!value) { out.textContent = "يرجى اختيار تاريخ الميلاد أولاً."; return; }
      const birth = new Date(`${value}T00:00:00`), now = new Date();
      if (Number.isNaN(birth.getTime()) || birth > now) { out.textContent = "تاريخ الميلاد غير صالح."; return; }
      let years = now.getFullYear() - birth.getFullYear();
      let months = now.getMonth() - birth.getMonth();
      let days = now.getDate() - birth.getDate();
      if (days < 0) { months--; days += new Date(now.getFullYear(), now.getMonth(), 0).getDate(); }
      if (months < 0) { years--; months += 12; }
      out.textContent = `عمرك ${years} سنة و${months} شهر و${days} يوم.`;
    });
  }

  if (tool === "code") {
    const run = () => { const frame = $("code-preview"); frame.srcdoc = $("code-input").value; };
    $("run-code")?.addEventListener("click", run); run();
  }

  if (tool === "color") {
    const paint = () => {
      const hex = "#" + Math.floor(Math.random()*16777215).toString(16).padStart(6,"0").toUpperCase();
      $("color-swatch").style.background = hex; $("color-value").textContent = hex;
    };
    $("new-color")?.addEventListener("click", paint);
    $("copy-color")?.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText($("color-value").textContent); $("copy-status").textContent = "تم نسخ اللون."; }
      catch { $("copy-status").textContent = "تعذر النسخ تلقائياً؛ انسخ القيمة يدوياً."; }
    });
    paint();
  }

  if (tool === "image") {
    const canvas = $("image-canvas"), ctx = canvas.getContext("2d");
    let image = new Image();
    function draw() {
      if (!image.src) return;
      canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
      ctx.filter = `brightness(${$("brightness").value}%) contrast(${$("contrast").value}%)`;
      ctx.drawImage(image,0,0); ctx.filter = "none";
    }
    $("image-file")?.addEventListener("change", (e) => {
      const file = e.target.files?.[0]; if (!file || !file.type.startsWith("image/")) return;
      const url = URL.createObjectURL(file); image.onload = () => { draw(); $("download-image").disabled = false; URL.revokeObjectURL(url); }; image.src = url;
    });
    ["brightness","contrast"].forEach(id => $(id)?.addEventListener("input", draw));
    $("download-image")?.addEventListener("click", () => {
      const a = document.createElement("a"); a.download = "technomads-edited-image.png"; a.href = canvas.toDataURL("image/png"); a.click();
    });
  }

  if (tool === "quiz") {
    const questions = [
      {q:"ما اللغة المستخدمة لبناء هيكل صفحات الويب؟",a:["HTML","CSS","SQL"],c:0},
      {q:"أي تقنية تنسق مظهر الصفحة؟",a:["Python","CSS","Git"],c:1},
      {q:"ماذا تعني UX؟",a:["تجربة المستخدم","واجهة المستخدم","قاعدة البيانات"],c:0},
      {q:"أي صيغة صورة تدعم الشفافية؟",a:["TXT","PNG","CSV"],c:1},
      {q:"ما فائدة HTTPS؟",a:["ضغط الصور","تشفير الاتصال","تنسيق النص"],c:1}
    ];
    let index=0, score=0, answered=false;
    function render() {
      const item=questions[index]; $("quiz-progress").textContent=`السؤال ${index+1} من ${questions.length}`;
      $("quiz-question").textContent=item.q; $("quiz-feedback").textContent=""; $("next-question").disabled=true; answered=false;
      const options=$("quiz-options"); options.innerHTML="";
      item.a.forEach((answer,i)=>{const b=document.createElement("button");b.textContent=answer;b.addEventListener("click",()=>{
        if(answered)return; answered=true; [...options.children].forEach(x=>x.disabled=true);
        if(i===item.c){score++;$("quiz-feedback").textContent="إجابة صحيحة!";}else{$("quiz-feedback").textContent=`الإجابة الصحيحة: ${item.a[item.c]}`;}
        $("next-question").disabled=false;
      });options.appendChild(b);});
    }
    $("next-question")?.addEventListener("click",()=>{index++;if(index>=questions.length){$("quiz-area").innerHTML=`<h2>انتهى الاختبار</h2><p>نتيجتك: ${score} من ${questions.length}</p><button class="btn btn-primary" id="again">إعادة الاختبار</button>`;$("again").addEventListener("click",()=>{index=0;score=0;render();});}else render();});
    render();
  }
})();
