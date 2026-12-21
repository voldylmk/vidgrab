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
  if (fields.has("botcheck")) return;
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
    const prepared = await fetch(API + "/report/prepare", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({category: fields.get("category"), message, contact: fields.get("contact").trim()}),
      signal: controller.signal
    });
    if (prepared.status === 429) {
      reportStatus.textContent = "Trop de signalements. Réessaie plus tard.";
      return;
    }
    if (!prepared.ok) {
      reportStatus.textContent = "Envoi indisponible pour le moment. Ton texte reste dans le formulaire.";
      return;
    }
    const {form} = await prepared.json();
    if (!form || typeof form.access_key !== "string") throw new Error("Formulaire indisponible");
    const sent = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: {"Accept": "application/json", "Content-Type": "application/json"},
      body: JSON.stringify(form),
      signal: controller.signal
    });
    if (sent.ok && (await sent.json()).success === true) {
      reportForm.reset();
      reportStatus.textContent = "Merci, ton signalement a été transmis.";
    } else {
      reportStatus.textContent = sent.status === 429
        ? "Trop de signalements. Réessaie plus tard."
        : "Le service de réception n’a pas confirmé l’envoi. Ton texte reste dans le formulaire.";
    }
  } catch {
    reportStatus.textContent = "Envoi non confirmé. Ton texte reste dans le formulaire.";
  } finally {
    clearTimeout(timeout);
    reportSubmit.disabled = false;
  }
});
