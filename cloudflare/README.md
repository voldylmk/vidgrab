# Publication de VidGrab sur Cloudflare Pages

Le workflow GitHub Actions teste les demandes de fusion sans secret et publie les changements de main sur https://vidgrab-byvlm.pages.dev/. Une exécution manuelle depuis main permet aussi de republier le site.

Définir les secrets Actions du dépôt CLOUDFLARE_ACCOUNT_ID et CLOUDFLARE_API_TOKEN (Cloudflare Pages, modification, compte de VidGrab uniquement). Le jeton reste sur GitHub. Conserver l’origine https://vidgrab-byvlm.pages.dev dans ALLOWED_ORIGINS sur Render.

Depuis la racine du dépôt, utiliser Node 22.12 ou supérieur et un répertoire dist-pages absent. Lancer successivement les deux commandes suivantes.

    node cloudflare/build.mjs
    node cloudflare/test.mjs

Le premier script copie docs vers dist-pages et applique les adaptations Cloudflare. Le second teste la configuration et simule Render sans envoyer de requêtes. Vercel continue de servir docs. Pour changer le domaine ou l’API, mettre à jour le relais, le script de préparation et les tests ensemble.
