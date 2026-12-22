/* Katalog Alat Peraga LifeKids
 * Website statis: data dibaca dari data/data.js, tanpa server/API.
 * Mode Edit menyimpan perubahan di browser (localStorage) dan menghasilkan
 * ZIP berisi data/data.js + gambar baru untuk di-commit ke git.
 */
(function () {
  "use strict";

  var CFG = Object.assign({
    judulSitus: "Katalog Alat Peraga",
    subjudul: "",
    pinAdmin: "",
    gambarMaksPx: 1000,
    kualitasJpeg: 0.8
  }, window.KATALOG_CONFIG || {});

  var DRAFT_KEY = "katalogAlatPeraga.draft.v1";
  var ADMIN_KEY = "katalogAlatPeraga.admin";

  var BASE = normalizeData(window.ALAT_PERAGA || { categories: [], items: [] });

  // ---------- state ----------
  var state = {
    admin: sessionStorage.getItem(ADMIN_KEY) === "1",
    draft: loadDraft(),
    tab: "all",
    q: "",
    editingId: null,
    formImage: null // {mode: "keep"|"new"|"remove", dataUrl}
  };

  // ---------- helpers ----------
  function $(id) { return document.getElementById(id); }

  function normalizeData(d) {
    return {
      updated: d.updated || "",
      categories: (d.categories || []).map(function (c) { return { id: String(c.id), nama: String(c.nama) }; }),
      items: (d.items || []).map(function (i) {
        return {
          id: String(i.id),
          kategori: String(i.kategori),
          kode: String(i.kode == null ? "" : i.kode).trim(),
          judul: String(i.judul == null ? "" : i.judul).trim(),
          gambar: String(i.gambar || "")
        };
      })
    };
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  function compact(s) { return norm(s).replace(/[^a-z0-9]/g, ""); }
  function slug(s) { return norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function splitCode(c) {
    var m = /^([a-z]*)0*(\d+)$/.exec(c);
    return m ? { p: m[1], n: parseInt(m[2], 10) } : null;
  }

  function data() { return state.admin && state.draft ? state.draft.data : BASE; }
  function catName(id) {
    var c = data().categories.find(function (x) { return x.id === id; });
    return c ? c.nama : id;
  }
  function imgSrc(path) {
    if (!path) return "";
    if (state.draft && state.draft.images && state.draft.images[path] && state.admin) return state.draft.images[path];
    return path;
  }

  function toast(msg, ms) {
    var t = $("toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, ms || 2600);
  }

  // ---------- draft ----------
  function loadDraft() {
    try {
      var raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      d.data = normalizeData(d.data);
      d.images = d.images || {};
      return d;
    } catch (e) { return null; }
  }
  function saveDraft() {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(state.draft));
      return true;
    } catch (e) {
      toast("Penyimpanan browser penuh. Klik \u201cUnduh untuk publikasi\u201d dulu, lalu lanjutkan.", 5000);
      return false;
    }
  }
  function ensureDraft() {
    if (!state.draft) {
      state.draft = { baseUpdated: BASE.updated, exportedUpdated: null, data: clone(BASE), images: {} };
    }
    return state.draft;
  }
  function clearDraft() {
    state.draft = null;
    localStorage.removeItem(DRAFT_KEY);
  }

  function countChanges() {
    if (!state.draft) return 0;
    var baseMap = {};
    BASE.items.forEach(function (i) { baseMap[i.id] = i; });
    var n = 0, seen = {};
    state.draft.data.items.forEach(function (i) {
      seen[i.id] = 1;
      var b = baseMap[i.id];
      if (!b || b.kode !== i.kode || b.judul !== i.judul || b.kategori !== i.kategori || b.gambar !== i.gambar) n++;
    });
    BASE.items.forEach(function (i) { if (!seen[i.id]) n++; });
    return n;
  }
  function isChanged(item) {
    if (!state.admin || !state.draft) return false;
    var b = BASE.items.find(function (x) { return x.id === item.id; });
    return !b || b.kode !== item.kode || b.judul !== item.judul || b.kategori !== item.kategori || b.gambar !== item.gambar;
  }

  // Draft yang sudah diunduh lalu di-push ke git otomatis dibersihkan.
  if (state.draft && state.draft.exportedUpdated && state.draft.exportedUpdated === BASE.updated) {
    clearDraft();
    if (state.admin) setTimeout(function () { toast("Perubahan sebelumnya sudah terpublikasi."); }, 400);
  }

  // ---------- search ----------
  function matchItem(item, q) {
    if (!q.raw) return 1;
    var kc = compact(item.kode);
    var qc = q.compact;
    if (qc && kc === qc) return 4;
    var a = splitCode(kc), b = splitCode(qc);
    if (a && b && a.p === b.p && a.n === b.n) return 4;
    if (qc && kc.indexOf(qc) === 0) return 3;
    var hay = norm(item.judul) + " " + norm(item.kode) + " " + kc;
    var all = q.tokens.every(function (t) { return hay.indexOf(t) !== -1; });
    if (all) return 2;
    if (qc && qc.length >= 2 && kc.indexOf(qc) !== -1) return 1.5;
    return 0;
  }

  function parseQuery(raw) {
    var n = norm(raw).trim();
    return { raw: n, compact: compact(n), tokens: n.split(/\s+/).filter(Boolean) };
  }

  function highlight(text, tokens) {
    var safe = esc(text);
    var ts = tokens.filter(function (t) { return t.length >= 2; })
      .map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); });
    if (!ts.length) return safe;
    try {
      return safe.replace(new RegExp("(" + ts.join("|") + ")", "gi"), "<mark>$1</mark>");
    } catch (e) { return safe; }
  }

  // ---------- render ----------
  function render() {
    var d = data();
    var q = parseQuery(state.q);
    var order = {};
    d.categories.forEach(function (c, i) { order[c.id] = i; });

    var matched = [];
    d.items.forEach(function (it, idx) {
      var score = matchItem(it, q);
      if (score) matched.push({ it: it, score: score, idx: idx });
    });

    // tabs
    var counts = { all: matched.length };
    matched.forEach(function (m) { counts[m.it.kategori] = (counts[m.it.kategori] || 0) + 1; });
    var tabs = [{ id: "all", nama: "Semua" }].concat(d.categories);
    if (state.tab !== "all" && !d.categories.some(function (c) { return c.id === state.tab; })) state.tab = "all";
    $("tabs").innerHTML = tabs.map(function (t) {
      var sel = t.id === state.tab;
      return '<button type="button" class="tab" role="tab" data-tab="' + esc(t.id) + '" aria-selected="' + sel + '">' +
        (t.id !== "all" ? '<span class="dot" data-cat="' + esc(t.id) + '"></span>' : "") + esc(t.nama) + '<span class="count">' + (counts[t.id] || 0) + "</span></button>";
    }).join("");

    var shown = matched.filter(function (m) { return state.tab === "all" || m.it.kategori === state.tab; });
    shown.sort(function (a, b) {
      if (q.raw && b.score !== a.score) return b.score - a.score;
      var oc = (order[a.it.kategori] || 0) - (order[b.it.kategori] || 0);
      return oc || a.idx - b.idx;
    });

    if (state.tab === "all" && !q.raw) {
      // Tampilan awal: ringkasan per kategori supaya tidak perlu scroll panjang
      var PREVIEW = 9;
      $("list").innerHTML = d.categories.map(function (c) {
        var inCat = shown.filter(function (m) { return m.it.kategori === c.id; });
        if (!inCat.length) return "";
        var more = inCat.length > PREVIEW
          ? '<li class="more"><button type="button" class="more__btn" data-tab="' + esc(c.id) + '">Lihat semua ' +
            inCat.length + " " + esc(c.nama) + "</button></li>"
          : "";
        return '<li class="group-head"><span class="dot" data-cat="' + esc(c.id) + '"></span>' + esc(c.nama) +
          ' <span class="count">' + inCat.length + "</span></li>" +
          inCat.slice(0, PREVIEW).map(function (m) { return itemHtml(m.it, q.tokens); }).join("") + more;
      }).join("");
    } else {
      $("list").innerHTML = shown.map(function (m) { return itemHtml(m.it, q.tokens); }).join("");
    }
    $("empty").hidden = shown.length > 0;
    var label = state.tab === "all" ? "semua kategori" : catName(state.tab);
    $("resultInfo").textContent = q.raw
      ? shown.length + " hasil untuk \u201c" + state.q.trim() + "\u201d di " + label
      : (state.tab === "all"
        ? shown.length + " alat peraga dalam " + d.categories.length + " kategori"
        : shown.length + " alat peraga di " + label);

    renderAdminBar();
  }

  function itemHtml(it, tokens) {
    var src = imgSrc(it.gambar);
    var thumb = src
      ? '<span class="thumb"><img src="' + esc(src) + '" alt="" loading="lazy" onerror="this.parentNode.remove()"></span>'
      : "";
    var title = it.judul
      ? '<span class="item__title">' + highlight(it.judul, tokens) + "</span>"
      : '<span class="item__title is-empty">(belum ada judul)</span>';
    var edit = state.admin ? '<button type="button" class="item__edit" data-edit="' + esc(it.id) + '">Edit</button>' : "";
    var badge = isChanged(it) ? '<span class="badge-new">diubah</span>' : "";
    return '<li class="item" tabindex="0" data-cat="' + esc(it.kategori) + '" data-id="' + esc(it.id) + '" title="' + esc(catName(it.kategori)) + '">' +
      '<span class="item__code">' + highlight(it.kode, tokens) + "</span>" + title + badge + thumb + edit + "</li>";
  }

  function renderAdminBar() {
    $("adminBar").hidden = !state.admin;
    document.body.classList.toggle("is-admin", state.admin);
    $("btnLogin").hidden = state.admin;
    if (state.admin) {
      var n = countChanges();
      $("draftInfo").textContent = n ? "\u00b7 " + n + " perubahan belum dipublikasikan" : "\u00b7 belum ada perubahan";
      $("btnExport").disabled = !n;
      $("btnDiscard").disabled = !n;
      document.documentElement.style.setProperty("--admin-h", $("adminBar").offsetHeight + "px");
    }
    var upd = data().updated;
    $("updatedInfo").textContent = upd ? "Data diperbarui: " + formatDate(upd) : "";
  }

  function formatDate(s) {
    var d = new Date(s);
    if (isNaN(d)) return s;
    return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  }

  // ---------- detail ----------
  function openDetail(id) {
    var it = data().items.find(function (x) { return x.id === id; });
    if (!it) return;
    var src = imgSrc(it.gambar);
    var img = src
      ? '<div class="detail__img"><img src="' + esc(src) + '" alt="' + esc(it.kode + " " + it.judul) + '"></div>'
      : '<div class="detail__noimg" data-cat="' + esc(it.kategori) + '"><span>' + esc(it.kode) + "</span></div>";
    $("detailBody").innerHTML = img +
      '<div class="detail__body"><p class="detail__meta"><span class="dot" data-cat="' + esc(it.kategori) + '"></span>' + esc(catName(it.kategori)) + "</p>" +
      (src ? '<p class="detail__code">' + esc(it.kode) + "</p>" : "") +
      (it.judul ? '<p class="detail__title">' + esc(it.judul) + "</p>" : '<p class="detail__title is-empty">(belum ada judul)</p>') +
      (src ? "" : '<p class="detail__note">Belum ada foto untuk alat peraga ini.</p>') +
      '<div class="detail__actions"><button type="button" class="btn btn--primary" id="btnCopy">Salin kode</button>' +
      (state.admin ? '<button type="button" class="btn btn--ghost-dark" id="btnDetailEdit">Edit</button>' : "") +
      "</div></div>";
    $("btnCopy").onclick = function () { copyText(it.kode); };
    if (state.admin) $("btnDetailEdit").onclick = function () { $("detailDlg").close(); openEdit(it.id); };
    $("detailDlg").showModal();
  }

  function copyText(t) {
    function ok() { toast("Kode \u201c" + t + "\u201d disalin."); }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(t).then(ok, fallback);
    } else fallback();
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = t;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); ok(); } catch (e) { toast("Gagal menyalin."); }
      ta.remove();
    }
  }

  // ---------- admin: login ----------
  function openLogin() {
    if (!CFG.pinAdmin) { toast("PIN admin belum diatur di config.js."); return; }
    $("pinInput").value = "";
    $("pinError").hidden = true;
    $("pinDlg").showModal();
    $("pinInput").focus();
  }
  $("pinForm").addEventListener("submit", function (e) {
    e.preventDefault();
    if ($("pinInput").value === String(CFG.pinAdmin)) {
      state.admin = true;
      sessionStorage.setItem(ADMIN_KEY, "1");
      $("pinDlg").close();
      if (state.draft && !state.draft.exportedUpdated && state.draft.baseUpdated !== BASE.updated) {
        toast("Perhatian: data di repo sudah berubah sejak draft ini dibuat. Periksa sebelum publikasi.", 6000);
      } else {
        toast("Mode Edit aktif. Perubahan tersimpan di browser ini sampai dipublikasikan.", 4000);
      }
      render();
    } else {
      $("pinError").hidden = false;
      $("pinInput").select();
    }
  });

  function logout() {
    state.admin = false;
    sessionStorage.removeItem(ADMIN_KEY);
    toast(countChanges() ? "Keluar dari Mode Edit. Draft tetap tersimpan di browser ini." : "Keluar dari Mode Edit.");
    render();
  }

  // ---------- admin: edit ----------
  function nextCode(kategori) {
    var items = data().items.filter(function (i) { return i.kategori === kategori; });
    var best = null;
    items.forEach(function (i) {
      var m = /^(.*?)(\d+)\s*$/.exec(i.kode);
      if (!m) return;
      var n = parseInt(m[2], 10);
      if (!best || n > best.n) best = { prefix: m[1], n: n, width: m[2].length };
    });
    if (!best) return "";
    var num = String(best.n + 1);
    if (best.width > 1) while (num.length < best.width) num = "0" + num;
    return best.prefix + num;
  }

  function openEdit(id) {
    var d = data();
    var it = id ? d.items.find(function (x) { return x.id === id; }) : null;
    state.editingId = it ? it.id : null;
    state.formImage = { mode: "keep", dataUrl: null };
    $("editTitle").textContent = it ? "Edit alat peraga" : "Tambah alat peraga";
    $("fKategori").innerHTML = d.categories.map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.nama) + "</option>";
    }).join("");
    var kat = it ? it.kategori : (state.tab !== "all" ? state.tab : (d.categories[0] || {}).id);
    $("fKategori").value = kat;
    $("fKode").value = it ? it.kode : nextCode(kat);
    $("fJudul").value = it ? it.judul : "";
    $("fGambar").value = "";
    $("editError").hidden = true;
    $("btnDelete").hidden = !it;
    updatePreview(it ? imgSrc(it.gambar) : "");
    $("editDlg").showModal();
    (it ? $("fJudul") : $("fKode")).focus();
  }

  $("fKategori").addEventListener("change", function () {
    if (!state.editingId) $("fKode").value = nextCode(this.value);
  });

  function updatePreview(src) {
    $("fPreview").innerHTML = src ? '<img src="' + esc(src) + '" alt="">' : "Belum ada";
    $("fHapusGambar").hidden = !src;
  }

  $("fGambar").addEventListener("change", function () {
    var f = this.files && this.files[0];
    if (!f) return;
    resizeImage(f).then(function (url) {
      state.formImage = { mode: "new", dataUrl: url };
      updatePreview(url);
    }).catch(function () { toast("Gambar tidak bisa dibaca. Coba file JPG atau PNG."); });
  });
  $("fHapusGambar").addEventListener("click", function () {
    state.formImage = { mode: "remove", dataUrl: null };
    $("fGambar").value = "";
    updatePreview("");
  });

  function resizeImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = CFG.gambarMaksPx || 1000;
        var s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        var w = Math.round(img.naturalWidth * s), h = Math.round(img.naturalHeight * s);
        var c = document.createElement("canvas");
        c.width = w; c.height = h;
        var ctx = c.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", CFG.kualitasJpeg || 0.8));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(); };
      img.src = url;
    });
  }

  $("editForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var kategori = $("fKategori").value;
    var kode = $("fKode").value.trim().replace(/\s+/g, " ");
    var judul = $("fJudul").value.trim().replace(/\s+/g, " ");
    var err = $("editError");
    if (!kode || !judul) { err.textContent = "Kode dan judul wajib diisi."; err.hidden = false; return; }

    var before = state.draft ? JSON.stringify(state.draft) : null;
    var d = ensureDraft();
    var dup = d.data.items.find(function (i) {
      return i.id !== state.editingId && i.kategori === kategori && compact(i.kode) === compact(kode);
    });
    if (dup) { err.textContent = "Kode \u201c" + kode + "\u201d sudah dipakai di " + catName(kategori) + "."; err.hidden = false; return; }

    var it;
    if (state.editingId) {
      it = d.data.items.find(function (i) { return i.id === state.editingId; });
    } else {
      var baseId = slug(kategori + "-" + kode) || ("item-" + Date.now());
      var newId = baseId, n = 2;
      while (d.data.items.some(function (i) { return i.id === newId; })) newId = baseId + "-" + (n++);
      it = { id: newId, kategori: kategori, kode: kode, judul: judul, gambar: "" };
      // sisipkan setelah item terakhir di kategori yang sama
      var lastIdx = -1;
      d.data.items.forEach(function (i, idx) { if (i.kategori === kategori) lastIdx = idx; });
      d.data.items.splice(lastIdx + 1, 0, it);
    }
    it.kategori = kategori;
    it.kode = kode;
    it.judul = judul;

    if (state.formImage.mode === "new") {
      if (it.gambar && d.images[it.gambar]) delete d.images[it.gambar];
      var path = "images/" + (slug(kategori + "-" + kode) || it.id) + "-" + Date.now().toString(36) + ".jpg";
      d.images[path] = state.formImage.dataUrl;
      it.gambar = path;
    } else if (state.formImage.mode === "remove") {
      if (it.gambar && d.images[it.gambar]) delete d.images[it.gambar];
      it.gambar = "";
    }
    d.exportedUpdated = null;
    d.baseUpdated = BASE.updated;

    if (!saveDraft()) {
      state.draft = before ? JSON.parse(before) : null;
      return;
    }
    $("editDlg").close();
    toast("Tersimpan di browser. Jangan lupa \u201cUnduh untuk publikasi\u201d.");
    render();
  });

  $("btnDelete").addEventListener("click", function () {
    var d = ensureDraft();
    var it = d.data.items.find(function (i) { return i.id === state.editingId; });
    if (!it) return;
    if (!confirm("Hapus " + it.kode + " \u2013 " + (it.judul || "(tanpa judul)") + "?")) return;
    if (it.gambar && d.images[it.gambar]) delete d.images[it.gambar];
    d.data.items = d.data.items.filter(function (i) { return i.id !== it.id; });
    d.exportedUpdated = null;
    saveDraft();
    $("editDlg").close();
    toast("Item dihapus dari draft.");
    render();
  });

  // ---------- admin: export ----------
  function buildDataJs(d) {
    var j = function (v) { return JSON.stringify(v); };
    var lines = [
      "// Data katalog alat peraga. Dibuat lewat Mode Edit di website atau tools/xlsx_ke_data.py.",
      "// Boleh diedit manual, asal format JSON-nya tetap benar.",
      "window.ALAT_PERAGA = {",
      ' "updated": ' + j(d.updated) + ",",
      ' "categories": [',
      d.categories.map(function (c) { return "  " + j({ id: c.id, nama: c.nama }); }).join(",\n"),
      " ],",
      ' "items": [',
      d.items.map(function (i) {
        return "  " + j({ id: i.id, kategori: i.kategori, kode: i.kode, judul: i.judul, gambar: i.gambar });
      }).join(",\n"),
      " ]",
      "};",
      ""
    ];
    return lines.join("\n");
  }

  function localIso() {
    var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" +
      p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
  }

  $("btnExport").addEventListener("click", function () {
    var d = state.draft;
    if (!d) return;
    var stamp = localIso();
    var out = clone(d.data);
    out.updated = stamp;
    var files = [{ name: "data/data.js", bytes: new TextEncoder().encode(buildDataJs(out)) }];
    var used = {};
    out.items.forEach(function (i) { if (i.gambar) used[i.gambar] = 1; });
    var imgCount = 0;
    Object.keys(d.images).forEach(function (path) {
      if (!used[path]) return;
      files.push({ name: path, bytes: dataUrlToBytes(d.images[path]) });
      imgCount++;
    });
    var blob = makeZip(files);
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "katalog-update-" + stamp.replace(/[-:]/g, "").replace("T", "-").slice(0, 13) + ".zip";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);

    d.exportedUpdated = stamp;
    saveDraft();
    $("exportText").textContent = "File ZIP berisi data/data.js" +
      (imgCount ? " dan " + imgCount + " gambar baru" : "") + " sudah diunduh. Langkah berikutnya:";
    $("exportDlg").showModal();
  });

  $("btnDiscard").addEventListener("click", function () {
    if (!confirm("Batalkan semua perubahan yang belum dipublikasikan?")) return;
    clearDraft();
    toast("Perubahan dibatalkan.");
    render();
  });

  function dataUrlToBytes(url) {
    var b64 = url.split(",")[1] || "";
    var bin = atob(b64), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  // ZIP sederhana (tanpa kompresi) supaya tidak perlu library luar.
  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function makeZip(files) {
    var now = new Date();
    var dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    var dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    var enc = new TextEncoder();
    var parts = [], central = [], offset = 0;
    files.forEach(function (f) {
      var name = enc.encode(f.name), crc = crc32(f.bytes), size = f.bytes.length;
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint16(8, 0, true); h.setUint16(10, dosTime, true); h.setUint16(12, dosDate, true);
      h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true);
      h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, f.bytes);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true);
      c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, dosTime, true);
      c.setUint16(14, dosDate, true); c.setUint32(16, crc, true); c.setUint32(20, size, true);
      c.setUint32(24, size, true); c.setUint16(28, name.length, true); c.setUint16(30, 0, true);
      c.setUint16(32, 0, true); c.setUint16(34, 0, true); c.setUint16(36, 0, true);
      c.setUint32(38, 0, true); c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + size;
    });
    var cdSize = central.reduce(function (s, p) { return s + p.length; }, 0);
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [new Uint8Array(e.buffer)]), { type: "application/zip" });
  }

  // ---------- events ----------
  var qInput = $("q");
  var debounce;
  qInput.addEventListener("input", function () {
    $("clearQ").hidden = !qInput.value;
    clearTimeout(debounce);
    debounce = setTimeout(function () { state.q = qInput.value; render(); syncUrl(); }, 60);
  });
  qInput.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { qInput.value = ""; qInput.dispatchEvent(new Event("input")); }
  });
  $("clearQ").addEventListener("click", function () {
    qInput.value = "";
    qInput.dispatchEvent(new Event("input"));
    qInput.focus();
  });

  $("tabs").addEventListener("click", function (e) {
    var b = e.target.closest("[data-tab]");
    if (!b) return;
    state.tab = b.getAttribute("data-tab");
    render();
    syncUrl();
  });

  $("list").addEventListener("click", function (e) {
    var mb = e.target.closest(".more__btn");
    if (mb) {
      state.tab = mb.getAttribute("data-tab");
      render();
      syncUrl();
      window.scrollTo({ top: 0 });
      return;
    }
    var ed = e.target.closest("[data-edit]");
    if (ed) { e.stopPropagation(); openEdit(ed.getAttribute("data-edit")); return; }
    var li = e.target.closest(".item");
    if (li) openDetail(li.getAttribute("data-id"));
  });
  $("list").addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target.classList.contains("item")) {
      e.preventDefault();
      openDetail(e.target.getAttribute("data-id"));
    }
  });

  $("btnLogin").addEventListener("click", openLogin);
  $("btnLogout").addEventListener("click", logout);
  $("btnAdd").addEventListener("click", function () { openEdit(null); });

  document.querySelectorAll("[data-close]").forEach(function (b) {
    b.addEventListener("click", function () { b.closest("dialog").close(); });
  });
  document.querySelectorAll("dialog").forEach(function (dlg) {
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
  });
  window.addEventListener("resize", function () {
    if (state.admin) document.documentElement.style.setProperty("--admin-h", $("adminBar").offsetHeight + "px");
  });

  // Tombol kembali ke atas
  window.addEventListener("scroll", function () { $("toTop").hidden = window.scrollY < 500; }, { passive: true });
  $("toTop").addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });

  // Buka Mode Edit lewat alamat ...#admin
  if (location.hash === "#admin" && !state.admin) setTimeout(openLogin, 200);

  // ---------- URL (?q=...&k=...) supaya hasil pencarian bisa dibagikan ----------
  function syncUrl() {
    var p = new URLSearchParams();
    if (state.q.trim()) p.set("q", state.q.trim());
    if (state.tab !== "all") p.set("k", state.tab);
    var s = p.toString();
    try { history.replaceState(null, "", location.pathname + (s ? "?" + s : "") + location.hash); } catch (e) {}
  }
  (function readUrl() {
    var p = new URLSearchParams(location.search);
    if (p.get("q")) { state.q = p.get("q"); qInput.value = state.q; $("clearQ").hidden = false; }
    if (p.get("k")) state.tab = p.get("k");
  })();

  // ---------- init ----------
  document.title = CFG.judulSitus;
  $("siteTitle").textContent = CFG.judulSitus;
  $("siteSubtitle").textContent = CFG.subjudul;
  render();
})();
