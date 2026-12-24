const PRODUCTION_API = "https://vidgrab-api-t9o7.onrender.com";
const isLocal = ["localhost", "127.0.0.1", ""].includes(location.hostname);
const API = isLocal ? `http://${location.hostname || "localhost"}:8000` : PRODUCTION_API;

// Seule la prévisualisation V3 passe par les trois routes de lecture de Vercel.
// Les signalements conservent l’adresse et la vérification d’origine de Render.
const isV3Preview = location.hostname === "vidgrab-git-codex-vidgrab-v3-dypro.vercel.app";
const MEDIA_API = isV3Preview ? "/preview-api" : API;
