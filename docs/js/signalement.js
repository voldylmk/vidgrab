"use strict";
const reportForm = document.getElementById("report-form");
const reportType = document.getElementById("report-type");
const reportStatus = document.getElementById("report-status");
const reportSubmit = document.getElementById("report-submit");
const preset = new URLSearchParams(location.search).get("type");
if (["page", "download", "analysis", "other"].includes(preset)) reportType.value = preset;
reportSubmit.disabled = false;

reportForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (reportSubmit.disabled || !reportForm.reportValidity()) return;
  const fields = new FormData(reportForm);
  const message = fields.get("message").trim();
  if (message.length < 10) {
    reportStatus.textContent = "Décris le problème en au moins 10 caractères.";
    document.getElementById("report-message").focus();
    return;
  }
  reportSubmit.disabled = true;
  reportStatus.textContent = "Envoi en cours…";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await fetch(API + "/report", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({category: fields.get("category"), message, contact: fields.get("contact").trim()}),
      signal: controller.signal
    });
    if (response.status === 202 && (await response.json()).ok === true) {
      reportForm.reset();
      reportStatus.textContent = "Merci, ton signalement a été transmis pour envoi.";
    } else {
      reportStatus.textContent = response.status === 429
        ? "Trop de signalements. Réessaie plus tard."
        : "Envoi non confirmé. Ton texte est conservé : tu peux réessayer.";
    }
  } catch {
    reportStatus.textContent = "Envoi non confirmé. Ton texte est conservé : vérifie ta connexion et réessaie.";
  } finally {
    clearTimeout(timeout);
    reportSubmit.disabled = false;
  }
});
