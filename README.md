# VidGrab by VLM

Télécharge une vidéo X, Instagram, Facebook ou TikTok à partir de son lien.
Interface web statique + API Python (FastAPI, yt-dlp, ffmpeg).

```
vidgrab/
├── api/                  API (hébergée sur Render)
│   ├── app/
│   │   ├── main.py       routes, middlewares, gestion des erreurs
│   │   ├── security.py   validation des liens, limitation de débit
│   │   ├── downloader.py extraction et téléchargement (yt-dlp)
│   │   ├── errors.py     messages d'erreur clairs
│   │   └── config.py     réglages (variables d'environnement)
│   ├── tests/            tests automatiques (pytest)
│   ├── Dockerfile
│   └── lancer.bat        lancement local (Windows)
└── docs/                 interface (hébergée sur GitHub Pages)
    ├── index.html
    ├── css/style.css
    ├── js/config.js      adresse de l'API (à modifier)
    ├── js/app.js
    └── assets/           logo et icônes
```

## En local (Windows)
Python et ffmpeg doivent être installés. Double-clique sur `api/lancer.bat` :
l'interface s'ouvre sur http://localhost:8000.

## Tests
```
cd api
python -m pip install -r requirements-dev.txt
python -m pytest
```

## Mise en ligne
1. **API sur Render** (Web Service, Docker, Root Directory `api`).
2. Variables d'environnement Render : `ALLOWED_ORIGINS` = `https://*******.github.io`
3. **Interface sur GitHub Pages** : Settings > Pages > branche `main`, dossier `/docs`.

## Réglages de l'API (variables d'environnement)
| Variable | Défaut | Rôle |
|---|---|---|
| `ALLOWED_ORIGINS` | localhost | Origines autorisées (séparées par des virgules, `*` refusé) |
| `TRUSTED_PROXY_HOPS` | 0 (1 dans le Dockerfile) | Nombre de proxys devant l'API |
| `MAX_DURATION` | 900 | Durée maximale d'une vidéo (secondes) |
| `MAX_FILESIZE_MB` | 200 | Taille maximale d'un fichier |
| `MAX_CONCURRENT` | 2 | Téléchargements simultanés |
| `RATE_INFO_PER_MIN` / `RATE_DOWNLOAD_PER_MIN` | 20 / 5 | Limites par IP et par minute |
| `GLOBAL_DOWNLOADS_PER_HOUR` | 150 | Plafond global par heure |

## Sécurité
- Liste blanche de domaines, refus des IP, ports, identifiants et caractères suspects dans les liens.
- Liens raccourcis résolus côté serveur, chaque redirection étant revalidée.
- Extracteur « générique » de yt-dlp désactivé.
- Origines (CORS) restreintes, requêtes d'origine inconnue refusées.
- Limites par IP, plafond global, nombre de téléchargements simultanés, durée et taille maximales.
- Aucun détail interne dans les erreurs, `/docs` désactivé, conteneur sans droits root.
- Interface : CSP stricte, aucun script ni style en ligne, données affichées via `textContent`.

Télécharge uniquement des contenus dont tu as le droit de conserver une copie.

## VidGrab 2.5 : signalements

Le formulaire est accessible à la page signalement.html, depuis le pied de page,
le guide et les erreurs d’analyse/de téléchargement. Il ne joint ni URL de vidéo,
ni historique, ni diagnostic automatique. Pour une page inaccessible, le lien direct
est utile tant que l’hébergement du formulaire et l’API sont joignables.

Le relais e-mail reste désactivé tant que REPORT_WEB3FORMS_KEY n’est pas
configurée sur le serveur de l’API. Crée et vérifie un formulaire Web3Forms
lié à la boîte de réception de l’équipe. Configure l’identifiant public de formulaire
côté Render, sans le commiter sur GitHub. L’API prépare et valide l’enveloppe ;
la page la transmet directement à Web3Forms selon son mode d’intégration prévu.
L’identifiant de formulaire n’est pas un secret. Le destinataire n’est pas fourni
au navigateur : il est configuré chez Web3Forms.

Le serveur applique une limite par adresse IP et une limite horaire globale,
en mémoire et par instance. En production, vérifier les origines CORS du site
et la configuration du proxy de confiance avant d’activer le relais. Un statut
succès n’est affiché qu’après confirmation par Web3Forms, sans garantie de
réception dans la boîte. Les limites VidGrab s’appliquent à la préparation ;
Web3Forms applique ses propres protections aux appels directs. Les tests automatisés simulent le prestataire et n’envoient aucun mail.

Les notifications commencent par « VidGrab Signalement », suivi du type de problème
et d’une référence unique. Le corps indique l’heure de réception serveur à Kinshasa,
la référence, le contact facultatif et la description. Le préfixe est indépendant
de la version de VidGrab : il peut servir de filtre Gmail.
