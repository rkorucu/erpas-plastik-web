// Erpas Plastik - menü ve teklif formu
(function () {
  "use strict";

  // Mobil menü
  var dugme = document.querySelector(".menu-dugme");
  var menu = document.getElementById("ana-menu");
  if (dugme && menu) {
    dugme.addEventListener("click", function () {
      var acik = dugme.getAttribute("aria-expanded") === "true";
      dugme.setAttribute("aria-expanded", String(!acik));
      menu.classList.toggle("acik", !acik);
      if (!acik) { var ilk = menu.querySelector("a"); if (ilk) ilk.focus(); }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && dugme.getAttribute("aria-expanded") === "true") {
        dugme.setAttribute("aria-expanded", "false");
        menu.classList.remove("acik");
        dugme.focus();
      }
    });
  }

  // Teklif formu
  var form = document.getElementById("teklif-formu");
  if (!form) return;
  var waNumara = form.getAttribute("data-wa");
  var urunSec = form.querySelector("#urun");
  var capSec = form.querySelector("#cap");
  var capAlan = form.querySelector("#cap-alan");
  var durum = document.getElementById("form-durum");

  function caplariDoldur(secili) {
    var opt = urunSec.options[urunSec.selectedIndex];
    var caplar = (opt && opt.getAttribute("data-caplar")) ? opt.getAttribute("data-caplar").split(",") : [];
    capSec.innerHTML = "";
    if (!caplar.length) { capAlan.hidden = true; return; }
    capAlan.hidden = false;
    var bos = document.createElement("option");
    bos.value = ""; bos.textContent = "Çap seçin (isteğe bağlı)";
    capSec.appendChild(bos);
    caplar.forEach(function (c) {
      var o = document.createElement("option");
      o.value = c; o.textContent = c + " mm";
      if (c === secili) o.selected = true;
      capSec.appendChild(o);
    });
  }

  // URL'den seçili ürünü ve çapı al (ürün sayfasındaki "teklif iste" butonları)
  // Tek sayfalık sürüm de bu fonksiyonu çağırır.
  window.__teklifDoldur = function (urunParam, capParam) {
    if (urunParam) {
      for (var i = 0; i < urunSec.options.length; i++) {
        if (urunSec.options[i].value === urunParam) { urunSec.selectedIndex = i; break; }
      }
    }
    caplariDoldur(capParam);
    var bilgi = document.getElementById("secili-urun-bilgi");
    if (bilgi) bilgi.hidden = true;
    if (urunParam && bilgi && urunSec.value) {
      bilgi.textContent = "Seçtiğiniz ürün forma eklendi: " + urunSec.options[urunSec.selectedIndex].text + (capParam ? ", " + capParam + " mm" : "") + ".";
      bilgi.hidden = false;
    }
  };
  var params = new URLSearchParams(window.location.search);
  urunSec.addEventListener("change", function () { caplariDoldur(null); });
  window.__teklifDoldur(params.get("urun"), params.get("cap"));

  function hataGoster(alan, mesaj) {
    var el = document.getElementById(alan.id + "-hata");
    alan.setAttribute("aria-invalid", mesaj ? "true" : "false");
    if (el) { el.textContent = mesaj || ""; el.hidden = !mesaj; }
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var ad = form.querySelector("#ad");
    var il = form.querySelector("#il");
    var miktar = form.querySelector("#miktar");
    var gecerli = true;
    [[ad, "Lütfen adınızı yazın."], [il, "Lütfen il veya ilçenizi yazın."]].forEach(function (p) {
      if (!p[0].value.trim()) { hataGoster(p[0], p[1]); gecerli = false; } else { hataGoster(p[0], ""); }
    });
    if (!urunSec.value) { hataGoster(urunSec, "Lütfen bir ürün seçin."); gecerli = false; } else { hataGoster(urunSec, ""); }
    if (!gecerli) {
      var ilkHata = form.querySelector('[aria-invalid="true"]');
      if (ilkHata) ilkHata.focus();
      return;
    }
    var tip = form.querySelector('input[name="musteri"]:checked');
    var not = form.querySelector("#not").value.trim();
    var satirlar = [
      "Merhaba Erpas Plastik, teklif almak istiyorum.",
      "Ürün: " + urunSec.options[urunSec.selectedIndex].text + (capSec.value ? " - " + capSec.value + " mm" : ""),
      miktar.value.trim() ? "Miktar: " + miktar.value.trim() : null,
      "Ad: " + ad.value.trim(),
      "Konum: " + il.value.trim(),
      tip ? "Müşteri tipi: " + tip.value : null,
      not ? "Not: " + not : null
    ].filter(Boolean);
    var url = "https://wa.me/" + waNumara + "?text=" + encodeURIComponent(satirlar.join("\n"));
    var pencere = window.open(url, "_blank", "noopener");
    durum.hidden = false;
    durum.innerHTML = "";
    var p = document.createElement("p");
    p.style.margin = "0";
    p.textContent = pencere
      ? "Mesajınız WhatsApp'ta hazırlandı. Talebinizin bize ulaşması için WhatsApp'ta Gönder tuşuna basmanız gerekiyor."
      : "Mesajınız hazır. Aşağıdaki bağlantıya dokunup WhatsApp'ta Gönder tuşuna basın. WhatsApp kullanmıyorsanız bizi arayabilirsiniz.";
    durum.appendChild(p);
    var a = document.createElement("a");
    a.href = url; a.target = "_blank"; a.rel = "noopener";
    a.textContent = pencere ? "WhatsApp mesajını tekrar aç" : "WhatsApp'ta aç ve gönder";
    var p2 = document.createElement("p"); p2.style.margin = ".4rem 0 0"; p2.appendChild(a);
    durum.appendChild(p2);
    durum.focus();
  });
})();
