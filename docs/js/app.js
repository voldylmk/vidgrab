"use strict";

const platforms = {
  x:  { name: "X (Twitter)", domain: /(^|\.)(twitter\.com|x\.com)$/, icon: "x" },
  ig: { name: "Instagram", domain: /(^|\.)instagram\.com$/, icon: "instagram" },
  fb: { name: "Facebook", domain: /(^|\.)(facebook\.com|fb\.watch)$/, icon: "facebook" },
  tt: { name: "TikTok", domain: /(^|\.)tiktok\.com$/, icon: "tiktok" },
};
const $ = (id) => document.getElementById(id);
const sizes = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const mb = bytes => sizes.format(bytes / 1048576) + " Mo";
let current = null;
let format = "mp4";
let analysis = null;
let transfer = null;
let historyItems = [];

function detect(value) {
  try {
    const url = new URL(value);
    if (["http:", "https:"].includes(url.protocol)) {
      return Object.keys(platforms).find(key => platforms[key].domain.test(url.hostname));
    }
  } catch {}
  return null;
}

function platformIcon(key) {
  const icon = document.createElement("span");
  icon.className = "platform-icon " + key;
  const image = new Image(16, 16);
  image.src = "assets/platform-" + platforms[key].icon + ".png";
  image.alt = "";
  icon.append(image);
  return icon;
}

for (const [key, platform] of Object.entries(platforms)) {
  const item = document.createElement("span");
  item.className = "platform";
  item.dataset.platform = key;
  item.append(platformIcon(key), platform.name);
  $("chips").append(item);
}

function error(message = "", category) {
  $("msg").textContent = message;
  $("msg").hidden = !message;
  $("report-error").hidden = !category;
  if (category) $("report-error").firstElementChild.href = "signalement.html?type=" + category;
}

function refreshInput() {
  analysis?.abort();
  analysis = null;
  current = null;
  $("res").hidden = true;
  error();
  const url = $("url").value.trim();
  $("clear").hidden = !url;
  $("paste").hidden = !!url;
  const key = detect(url);
  for (const chip of $("chips").children) {
    chip.classList.toggle("active", chip.dataset.platform === key);
  }
  refreshActions();
}

function refreshActions() {
  const direct = $("auto").checked;
  const busy = !!transfer;
  $("go").classList.toggle("analyze", !direct);
  $("go").classList.toggle("loading", !!analysis);
  $("go").disabled = !!analysis || busy;
  $("go-label").textContent = analysis ? "Analyse…" : direct ? "Télécharger" : "Analyser le lien";
  $("dl-label").textContent = busy ? "Annuler" : "Télécharger";
  $("dl").classList.toggle("cancel", busy);
  $("auto").disabled = !!analysis || busy;
  for (const id of ["url", "paste", "clear", "fv", "fa", "q"]) $(id).disabled = busy;
}

function setFormat(value) {
  format = value;
  const video = format === "mp4";
  $("fv").setAttribute("aria-pressed", String(video));
  $("fa").setAttribute("aria-pressed", String(!video));
  const heights = (current.heights || []).filter(h => h <= 1080).slice(0, 4);
  const options = video
    ? (heights.length ? heights : [720]).map(h => h + "p")
    : ["320 kbps", "192 kbps", "128 kbps"];
  $("q").replaceChildren(...options.map(q => new Option(q, q)));
  resetProgress();
}

function resetProgress() {
  $("bar").hidden = true;
  $("done").hidden = true;
  error();
}

function showPreview(data) {
  const minutes = Math.floor(data.duration / 60);
  const duration = minutes + ":" + String(data.duration % 60).padStart(2, "0");
  $("title").textContent = data.title || "Vidéo";
  $("info").textContent = [platforms[current.key].name, data.duration && duration, data.uploader].filter(Boolean).join(" · ");
  $("thumb").replaceChildren(platformIcon(current.key));
  if (data.thumbnail?.startsWith("https://")) {
    const image = new Image();
    image.alt = "";
    image.onerror = () => image.remove();
    image.src = data.thumbnail;
    $("thumb").append(image);
  }
  setFormat("mp4");
  $("res").hidden = false;
  $("res").scrollIntoView({ block: "nearest" });
}

async function request(path, signal) {
  let response;
  try {
    response = await fetch(MEDIA_API + path, { signal });
  } catch (e) {
    if (e.name === "AbortError") throw e;
    throw new Error("Le serveur est injoignable. Vérifie ta connexion et réessaie dans un instant.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.detail === "string" ? body.detail : "Le serveur a renvoyé une erreur (" + response.status + ").");
  }
  return response;
}

async function analyse() {
  if (transfer || analysis) return;
  refreshInput();
  const url = $("url").value.trim();
  if (!url) {
    $("url").focus();
    return error("Colle d’abord le lien d’une vidéo.");
  }
  const key = detect(url);
  if (!key) return error("Lien non reconnu. Utilise un lien X, Instagram, Facebook ou TikTok.");

  const controller = new AbortController();
  analysis = controller;
  refreshActions();
  const start = Date.now();
  const timer = setInterval(() => {
    const seconds = Math.floor((Date.now() - start) / 1000);
    if (seconds >= 6 && analysis === controller) $("go-label").textContent = "Réveil du serveur… " + seconds + " s";
  }, 1000);
  try {
    const response = await request("/info?url=" + encodeURIComponent(url), controller.signal);
    const data = await response.json();
    if (controller.signal.aborted) return;
    if (data.too_long) throw new Error("Vidéo trop longue pour ce service.");
    current = { key, url, heights: data.heights };
    showPreview(data);
    if ($("auto").checked) download();
  } catch (e) {
    if (!controller.signal.aborted) error(e.message, "analysis");
  } finally {
    clearInterval(timer);
    if (analysis === controller) {
      analysis = null;
      refreshActions();
    }
  }
}

// La même valeur pilote le remplissage et le contraste des deux libellés.
function progress(received, total, complete = false) {
  const percent = complete ? 100 : total ? Math.min(99, Math.floor(received * 100 / total)) : 0;
  const size = received === null ? "Préparation…" : mb(received) + (total ? " / " + mb(total) : " reçus");
  const label = total || complete ? percent + "%" : "…";
  $("bar").style.setProperty("--progress", percent + "%");
  $("progress-percent").textContent = label;
  $("progress-size").textContent = size;
  if (total || complete) $("bar").setAttribute("aria-valuenow", percent);
  else $("bar").removeAttribute("aria-valuenow");
  $("bar").setAttribute("aria-valuetext", size + " " + label);
  $("bar").hidden = false;
}

function fileName(response, fallback) {
  const header = response.headers.get("Content-Disposition") || "";
  const match = /filename\*=utf-8''([^;]+)|filename="?([^";]+)"?/i.exec(header);
  if (match) {
    try { return decodeURIComponent(match[1] || match[2]).replace(/[\\/:*?"<>|]/g, "_"); } catch {}
  }
  return fallback;
}

async function download() {
  if (transfer || !current) return;
  const { key, url } = current;
  const quality = $("q").value;
  transfer = new AbortController();
  refreshActions();
  resetProgress();
  progress(null, 0);
  $("res").scrollIntoView({ block: "nearest" });
  try {
    const params = new URLSearchParams({ url, format, quality });
    const response = await request("/download?" + params, transfer.signal);
    const name = fileName(response, "video." + format);
    const total = Number(response.headers.get("Content-Length")) || 0;
    const reader = response.body.getReader();
    let received = 0;
    const parts = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      received += value.byteLength;
      progress(received, total);
    }
    if (!received || (total && total !== received)) throw new Error("Le fichier est incomplet. Relance le téléchargement.");
    const file = new Blob(parts, { type: response.headers.get("Content-Type") || "application/octet-stream" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    progress(file.size, file.size, true);
    $("done").textContent = "Terminé · " + name;
    $("done").hidden = false;
    historyItems.unshift({
      n: platforms[key].name, f: format.toUpperCase(), q: quality, s: (file.size / 1048576).toFixed(1)
    });
    saveHistory();
  } catch (e) {
    $("bar").hidden = true;
    if (transfer.signal.aborted) {
      $("done").textContent = "Téléchargement annulé.";
      $("done").hidden = false;
    } else {
      error(e.message, "download");
    }
  } finally {
    transfer = null;
    refreshActions();
  }
}

// Conserver le format de stockage de la V2 pour relire l’historique existant.
function renderHistory() {
  const count = historyItems.length;
  $("hist-count").textContent = count + (count === 1 ? " téléchargement" : " téléchargements");
  $("clr").hidden = !count;
  $("hist").replaceChildren();
  if (!count) {
    $("hist").textContent = "Aucun téléchargement pour l’instant.";
    return;
  }
  for (const entry of historyItems) {
    const row = document.createElement("div");
    const title = document.createElement("strong");
    const size = document.createElement("span");
    const key = Object.keys(platforms).find(k => platforms[k].name === entry.n);
    if (key) row.append(platformIcon(key));
    title.textContent = entry.n;
    size.textContent = String(entry.s).replace(".", ",") + " Mo";
    row.append(title, entry.f + " · " + entry.q, size);
    $("hist").append(row);
  }
}
function saveHistory() {
  try { localStorage.setItem("vg_hist", JSON.stringify(historyItems)); } catch {}
  renderHistory();
}

$("go").onclick = analyse;
$("fv").onclick = () => setFormat("mp4");
$("fa").onclick = () => setFormat("mp3");
$("q").onchange = resetProgress;
$("dl").onclick = () => transfer ? transfer.abort() : download();
$("url").addEventListener("input", refreshInput);
$("url").addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.isComposing) analyse();
});
$("paste").onclick = async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (transfer || $("url").value.trim()) return;
    $("url").value = text.trim();
    analyse();
  } catch {
    $("url").focus();
    error("Accès au presse-papiers refusé. Colle le lien directement dans le champ.");
  }
};
$("clear").onclick = () => {
  $("url").value = "";
  refreshInput();
  $("url").focus();
};
$("clr").onclick = () => {
  historyItems = [];
  saveHistory();
  document.querySelector("summary").focus();
};
function showHint(visible) {
  $("explanation").hidden = !visible;
  $("hint").setAttribute("aria-expanded", String(visible));
}
document.addEventListener("click", e => showHint($("hint").contains(e.target) && $("explanation").hidden));
document.addEventListener("keydown", e => {
  if (e.key === "Escape") showHint(false);
});
$("hint").onblur = () => showHint(false);
$("auto").onchange = () => {
  try { localStorage.setItem("vg_auto", $("auto").checked ? "1" : "0"); } catch {}
  refreshActions();
};
try {
  $("auto").checked = localStorage.getItem("vg_auto") !== "0";
  const saved = JSON.parse(localStorage.getItem("vg_hist"));
  if (Array.isArray(saved)) historyItems = saved.filter(entry => entry && typeof entry.n === "string");
} catch {}
refreshInput();
renderHistory();
if (!isLocal) fetch(MEDIA_API + "/health").catch(() => {});
