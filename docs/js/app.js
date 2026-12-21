// Interface VidGrab : analyse du lien, téléchargement, historique.
var P = {
  x: { n: "X (Twitter)", re: /(^|\.)(twitter\.com|x\.com)$/, c: "#111", logo: "assets/platform-x.png" },
  ig: { n: "Instagram", re: /(^|\.)instagram\.com$/, c: "#c13584", logo: "assets/platform-instagram.png" },
  fb: { n: "Facebook", re: /(^|\.)(facebook\.com|fb\.watch)$/, c: "#1877f2", logo: "assets/platform-facebook.png" },
  tt: { n: "TikTok", re: /(^|\.)tiktok\.com$/, c: "#0f9d9a", logo: "assets/platform-tiktok.png" },
};
var A = ["320 kbps", "192 kbps", "128 kbps"];
var $ = function (i) {
  return document.getElementById(i);
};
var cur = null,
  fmt = "v",
  hist = [],
  busy = false,
  downloadController = null;
function detect(u) {
  try {
    var h = new URL(u).hostname.toLowerCase();
    for (var k in P) {
      if (P[k].re.test(h)) return k;
    }
  } catch (e) {}
  return null;
}
function chips(k) {
  $("chips").textContent = "";
  for (var i in P) {
    var s = document.createElement("span");
    s.className = "chip" + (i === k ? " on" : "");
    var icon = document.createElement("span");
    icon.className = "chip-icon chip-icon-" + i;
    var image = document.createElement("img");
    image.src = P[i].logo;
    image.alt = "";
    image.width = 15;
    image.height = 15;
    icon.appendChild(image);
    s.appendChild(icon);
    s.appendChild(document.createTextNode(P[i].n));
    $("chips").appendChild(s);
  }
}
function lbl() {
  return $("auto").checked ? "Télécharger" : "Analyser le lien";
}
function err(t, reportCategory) {
  $("msg").textContent = t;
  $("msg").hidden = !t;
  $("report-error").hidden = !t || !reportCategory;
  if (reportCategory) {
    $("report-error").firstElementChild.href = "signalement.html?type=" + reportCategory;
  }
}
function syncInputActions() {
  var hasValue = $("url").value.trim().length > 0;
  $("clear").hidden = !hasValue;
  $("paste").hidden = hasValue;
}
function fmtDur(d) {
  d = d || 0;
  return Math.floor(d / 60) + ":" + ("0" + (d % 60)).slice(-2);
}
function formatMB(bytes) {
  return (bytes / 1048576).toLocaleString("fr-FR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }) + " Mo";
}
function opts() {
  var l;
  if (fmt === "v") {
    l = (cur.heights || [])
      .filter(function (h) {
        return h <= 1080;
      })
      .slice(0, 4)
      .map(function (h) {
        return h + "p";
      });
    if (!l.length) l = ["720p"];
  } else l = A;
  $("q").textContent = "";
  l.forEach(function (x) {
    var o = document.createElement("option");
    o.value = x;
    o.textContent = x;
    $("q").appendChild(o);
  });
}
function api(p, options) {
  return fetch(API + p, options).catch(function (e) {
    if (e.name === "AbortError") throw e;
    throw new Error("API injoignable. Vérifie que uvicorn tourne sur " + API);
  });
}
function fail(r) {
  return r.json().then(
    function (j) {
      throw new Error(
        typeof j.detail === "string" ? j.detail : "Requête invalide",
      );
    },
    function () {
      throw new Error("Erreur " + r.status);
    },
  );
}
function analyse() {
  err("");
  $("res").hidden = true;
  var u = $("url").value.trim();
  if (!u) {
    err("Colle d’abord un lien.");
    return;
  }
  var k = detect(u);
  chips(k);
  if (!k) {
    err(
      "Lien non reconnu. Plateformes prises en charge : X, Instagram, Facebook, TikTok.",
    );
    return;
  }
  $("go").disabled = true;
  $("go").textContent = "Analyse…";
  var wakeTimer = null;
  var wakeSeconds = 0;
  var wk = setTimeout(function () {
    $("go").textContent = "Réveil du serveur… 0 s";
    wakeTimer = setInterval(function () {
      wakeSeconds += 1;
      $("go").textContent = "Réveil du serveur… " + wakeSeconds + " s";
    }, 1000);
  }, 6000);
  api("/info?url=" + encodeURIComponent(u))
    .then(function (r) {
      return r.ok ? r.json() : fail(r);
    })
    .then(function (d) {
      if (d.too_long) throw new Error("Vidéo trop longue pour ce service.");
      cur = { k: k, u: u, heights: d.heights };
      var g = "linear-gradient(135deg," + P[k].c + ",#888)",
        t = $("thumb");
      t.style.background = /^https:\/\//.test(d.thumbnail || "")
        ? "url('" +
          encodeURI(d.thumbnail).replace(/['()]/g, escape) +
          "') center/cover," +
          g
        : g;
      t.textContent = d.thumbnail ? "" : "▶";
      $("title").textContent = d.title;
      $("info").textContent =
        fmtDur(d.duration) + (d.uploader ? " · " + d.uploader : "");
      fmt = "v";
      $("fv").className = "on";
      $("fa").className = "";
      opts();
      $("bar").hidden = true;
      $("done").hidden = true;
      $("dl").disabled = false;
      $("res").hidden = false;
      if ($("auto").checked) dl();
    })
    .catch(function (e) {
      err(e.message, "analysis");
    })
    .then(function () {
      clearTimeout(wk);
      if (wakeTimer) clearInterval(wakeTimer);
      $("go").disabled = false;
      $("go").textContent = lbl();
    });
}
function setF(f) {
  if (!cur) return;
  fmt = f;
  $("fv").className = f === "v" ? "on" : "";
  $("fa").className = f === "a" ? "on" : "";
  opts();
}
function cancelDownload() {
  if (busy && downloadController) downloadController.abort();
}
function dl() {
  if (busy || !cur) return;
  busy = true;
  downloadController = new AbortController();
  $("dl").disabled = false;
  $("dl").textContent = "Annuler";
  $("dl").setAttribute("aria-label", "Annuler le téléchargement");
  $("dl").classList.add("cancel-download");
  $("done").hidden = true;
  err("");
  $("bar").hidden = false;
  $("fill").style.width = "0%";
  $("progress-percent").textContent = "0%";
  $("progress-size").textContent = "Préparation…";
  $("bar").setAttribute("aria-valuenow", "0");
  $("bar").setAttribute("aria-valuetext", "Préparation du fichier");
  var q = $("q").value,
    f = fmt === "v" ? "mp4" : "mp3",
    name = "video." + f;
  api(
    "/download?url=" +
      encodeURIComponent(cur.u) +
      "&format=" +
      f +
      "&quality=" +
      encodeURIComponent(q),
    { signal: downloadController.signal },
  )
    .then(function (r) {
      if (!r.ok) return fail(r);
      var m = /filename\*=utf-8''([^;]+)|filename="?([^";]+)"?/i.exec(
        r.headers.get("Content-Disposition") || "",
      );
      if (m) {
        try {
          name = decodeURIComponent(m[1] || m[2]).replace(/[\\/:*?"<>|]/g, "_");
        } catch (e) {}
      }
      var tot = +r.headers.get("Content-Length") || 0,
        got = 0,
        parts = [],
        rd = r.body.getReader();
      $("progress-size").textContent = tot
        ? formatMB(0) + " / " + formatMB(tot)
        : formatMB(0) + " / taille inconnue";
      $("bar").setAttribute(
        "aria-valuetext",
        tot
          ? "0 pour cent, " + formatMB(0) + " reçus sur " + formatMB(tot)
          : formatMB(0) + " reçus, taille totale inconnue",
      );
      function pump() {
        return rd.read().then(function (x) {
          if (x.done) return new Blob(parts);
          parts.push(x.value);
          got += x.value.length;
          if (tot) {
            var percent = Math.min(99, Math.floor((got / tot) * 100));
            $("fill").style.width = percent + "%";
            $("progress-percent").textContent = percent + "%";
            $("progress-size").textContent = formatMB(got) + " / " + formatMB(tot);
            $("bar").setAttribute("aria-valuenow", String(percent));
            $("bar").setAttribute(
              "aria-valuetext",
              percent + " pour cent, " + formatMB(got) + " reçus sur " + formatMB(tot),
            );
          } else {
            $("progress-percent").textContent = "…";
            $("progress-size").textContent = formatMB(got) + " / taille inconnue";
            $("bar").setAttribute(
              "aria-valuetext",
              formatMB(got) + " reçus, taille totale inconnue",
            );
          }
          return pump();
        });
      }
      return pump();
    })
    .then(function (b) {
      $("fill").style.width = "100%";
      $("progress-percent").textContent = "100%";
      $("progress-size").textContent = formatMB(b.size) + " / " + formatMB(b.size);
      $("bar").setAttribute("aria-valuenow", "100");
      $("bar").setAttribute(
        "aria-valuetext",
        "100 pour cent, " + formatMB(b.size) + " reçus sur " + formatMB(b.size),
      );
      var a = document.createElement("a"),
        url = URL.createObjectURL(b);
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 10000);
      $("done").textContent = "Terminé : " + name;
      $("done").hidden = false;
      hist.unshift({
        n: P[cur.k].n,
        f: f.toUpperCase(),
        q: q,
        s: (b.size / 1048576).toFixed(1),
      });
      save();
      render();
    })
    .catch(function (e) {
      if (e.name === "AbortError") {
        err("");
        $("done").textContent = "Téléchargement annulé.";
        $("done").hidden = false;
      } else {
        err(e.message, "download");
      }
      $("bar").hidden = true;
    })
    .then(function () {
      busy = false;
      downloadController = null;
      $("dl").disabled = false;
      $("dl").textContent = "Télécharger";
      $("dl").setAttribute("aria-label", "Télécharger");
      $("dl").classList.remove("cancel-download");
    });
}
function render() {
  var h = $("hist");
  var count = hist.length;
  $("hist-count").textContent =
    count + (count === 1 ? " téléchargement" : " téléchargements");
  $("clr").hidden = count === 0;
  if (!hist.length) {
    h.innerHTML = '<div class="mu">Aucun téléchargement pour l’instant.</div>';
    return;
  }
  h.textContent = "";
  hist.forEach(function (e) {
    var r = document.createElement("div");
    r.className = "h";
    var a = document.createElement("span");
    a.textContent = e.n + " · " + e.f + " " + e.q;
    var b = document.createElement("span");
    b.className = "mu";
    b.textContent = e.s + " Mo";
    r.appendChild(a);
    r.appendChild(b);
    h.appendChild(r);
  });
}
function save() {
  try {
    localStorage.setItem("vg_hist", JSON.stringify(hist));
  } catch (e) {}
}
function load() {
  try {
    var s = localStorage.getItem("vg_hist");
    if (s) hist = JSON.parse(s) || [];
  } catch (e) {
    hist = [];
  }
}
$("go").onclick = analyse;
$("fv").onclick = function () {
  setF("v");
};
$("fa").onclick = function () {
  setF("a");
};
$("dl").onclick = function () {
  if (busy) cancelDownload();
  else dl();
};
$("url").addEventListener("keydown", function (e) {
  if (e.key === "Enter") analyse();
});
$("url").addEventListener("input", function () {
  chips(detect($("url").value.trim()));
  syncInputActions();
});
$("paste").onclick = function () {
  try {
    navigator.clipboard
      .readText()
      .then(function (t) {
        $("url").value = t;
        syncInputActions();
        analyse();
      })
      .catch(function () {
        err("Accès au presse-papiers refusé : colle le lien manuellement.");
      });
  } catch (e) {
    err("Colle le lien manuellement.");
  }
};
$("clear").onclick = function () {
  $("url").value = "";
  syncInputActions();
  chips(null);
  err("");
  $("res").hidden = true;
  $("url").focus();
};
$("clr").onclick = function () {
  hist = [];
  save();
  render();
};
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  var dark = theme === "dark";
  var toggle = $("theme-toggle");
  if (!toggle) return;
  var label = dark ? "Passer au mode clair" : "Passer au mode sombre";
  toggle.setAttribute("aria-label", label);
  toggle.setAttribute("title", label);
}
var savedTheme = localStorage.getItem("vg_theme");
var initialTheme = savedTheme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
applyTheme(initialTheme);
$("theme-toggle").onclick = function () {
  var next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("vg_theme", next);
  applyTheme(next);
};
syncInputActions();
chips(null);
load();
render();
if (API.indexOf("localhost") < 0) fetch(API + "/health").catch(function () {});
try {
  $("auto").checked = localStorage.getItem("vg_auto") !== "0";
} catch (e) {}
$("auto").onchange = function () {
  try {
    localStorage.setItem("vg_auto", $("auto").checked ? "1" : "0");
  } catch (e) {}
  $("go").textContent = lbl();
};
$("go").textContent = lbl();
