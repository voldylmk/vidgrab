"""Accept a bounded problem report and relay it to the configured maintainer."""
import json
import os
import re
from datetime import datetime, timedelta, timezone
from uuid import uuid4
from urllib.error import URLError
from urllib.request import Request as MailRequest, urlopen

from fastapi import Request
from starlette.concurrency import run_in_threadpool

from .errors import ApiError

TYPES = {
    "page": "Page qui ne charge pas",
    "download": "Téléchargement échoué",
    "analysis": "Analyse du lien échouée",
    "other": "Autre problème",
}
MAX_BODY = 8192
KINSHASA = timezone(timedelta(hours=1), "Kinshasa")


def build_report_email(category: str, message: str, contact: str) -> dict[str, str]:
    key = os.getenv("REPORT_WEB3FORMS_KEY", "").strip()
    if not key:
        raise ApiError(503, "Les signalements sont temporairement indisponibles.")
    reference = f"VG-{uuid4().hex[:12].upper()}"
    received = datetime.now(KINSHASA).strftime("%d/%m/%Y à %H:%M")
    kind = TYPES[category]
    return {
        "access_key": key,
        "from_name": "VidGrab",
        "subject": f"VidGrab Signalement | {kind} | {reference}",
        "message": (
            "Nouveau signalement VidGrab\n\n"
            f"Type : {kind}\n"
            f"Reçu le : {received} (Kinshasa, UTC+1)\n"
            f"Référence : {reference}\n"
            f"Contact : {contact or 'Non renseigné'}\n\n"
            f"Description de l’utilisateur :\n{message}"
        ),
    }


def send_report(category: str, message: str, contact: str) -> None:
    email = build_report_email(category, message, contact)
    req = MailRequest("https://api.web3forms.com/submit", method="POST",
                      data=json.dumps(email).encode(), headers={
                          "Accept": "application/json", "Content-Type": "application/json",
                      })
    try:
        with urlopen(req, timeout=8) as response:
            payload = json.loads(response.read(16_384))
            accepted = 200 <= response.status < 300 and isinstance(payload, dict) and payload.get("success") is True
    except (URLError, OSError, ValueError, RecursionError) as exc:
        raise ApiError(502, "Envoi non confirmé. Réessaie dans un instant.") from exc
    if not accepted:
        raise ApiError(502, "Envoi non confirmé. Réessaie dans un instant.")


async def read_report(request: Request) -> tuple[str, str, str]:
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
        raise ApiError(415, "Format du signalement non pris en charge.")
    content = bytearray()
    async for chunk in request.stream():
        if len(content) + len(chunk) > MAX_BODY:
            raise ApiError(413, "Signalement trop volumineux.")
        content.extend(chunk)
    try:
        data = json.loads(content)
    except (UnicodeError, ValueError, RecursionError):
        raise ApiError(422, "Signalement invalide.") from None
    if not isinstance(data, dict) or set(data) - {"category", "message", "contact"}:
        raise ApiError(422, "Signalement invalide.")
    category, message, contact = (data.get(k, "") for k in ("category", "message", "contact"))
    if not all(isinstance(x, str) for x in (category, message, contact)):
        raise ApiError(422, "Signalement invalide.")
    message, contact = message.strip(), contact.strip()
    if category not in TYPES or not 10 <= len(message) <= 2000:
        raise ApiError(422, "Choisis un problème et saisis entre 10 et 2 000 caractères.")
    if contact and (len(contact) > 254 or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", contact)):
        raise ApiError(422, "Vérifie l’adresse de contact.")
    return category, message, contact


async def submit_report(request: Request) -> dict[str, bool]:
    await run_in_threadpool(send_report, *(await read_report(request)))
    return {"ok": True}


async def prepare_report(request: Request) -> dict[str, dict[str, str]]:
    # Web3Forms form IDs are public identifiers intended for browser submissions.
    form = build_report_email(*(await read_report(request)))
    if not re.fullmatch(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", form["access_key"], re.IGNORECASE):
        raise ApiError(503, "Les signalements sont temporairement indisponibles.")
    return {"form": form}
