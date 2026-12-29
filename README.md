# Recettes

Livre de recettes familial, sur téléphone : <https://sparkling6331.github.io/Recettes/>

- Importer une recette depuis un site, une photo ou un texte, avec l'aide de Claude ou ChatGPT par copier-coller
- Quantités recalculées selon le nombre de personnes, dans la liste et dans le texte des étapes
- Mode cuisine : une étape par écran, minuteurs, écran allumé
- Favoris, étiquettes, liste de courses par rayon commune à la famille (ce qui est arrivé dans Alexa s’efface après trois jours), partage, impression et sauvegarde dans un fichier
- Notes et photos, sur la recette et sur chaque étape
- Base partagée en famille, dans le Drive d'une seule personne ; l'app marche aussi seule et hors ligne

## Installer

1. Ouvrir l'adresse dans Safari ou Chrome, puis **Partager** > **Sur l'écran d'accueil**.
2. Pour partager la base : une personne [installe le script Google](apps-script/INSTALLATION.md), puis envoie l'invitation aux autres depuis **Réglages**.

## Développer

    npm ci
    npm run dev
    npm test            # règles, synchronisation, script Google (sur un Drive simulé)
    npm run e2e         # parcours dans Chromium au format téléphone ; demande Playwright sur la machine
    npm run lint && npm run build

| Dossier | Contenu |
|---|---|
| `apps-script/` | Script Google, à déployer à la main |
| `src/quantities.ts`, `src/importFormat.ts`, `src/search.ts` | Quantités, lecture de la réponse de l'IA, recherche |
| `src/db.ts`, `src/sync/` | Base de l'appareil, fusion, échanges avec le script, photos |
| `src/pages/`, `src/components/` | Écrans |
| `docs/superpowers/` | Conception, plan, maquette |

## Mettre en ligne

Augmenter `version` dans `package.json`, puis fusionner dans `main` : GitHub vérifie et publie sur `gh-pages`. Les téléphones proposent la mise à jour dans la minute.

### Menus et historique (1.11)

Depuis le livre, ouvrir **Menus** pour chercher par ingrédients, choisir un repas,
ajuster les portions et générer les courses. Une réserve exclut l'ingrédient entier
par son nom exact au singulier ou au pluriel. Chaque ajout cumule les quantités.
Les menus et les réserves restent dans ce navigateur et ne font pas partie du ZIP.
Le bouton Rappel exporte un événement à importer dans le calendrier du téléphone.

La fiche affiche jusqu'à dix versions locales lors des éditions, imports de sauvegarde
et conflits de synchronisation. Restaurer récupère le contenu et conserve les photos
actuelles. Changer de base familiale efface ces versions. Pour compter chaque cuisson
hors ligne, mettre à jour tous les appareils. Les totaux antérieurs ne permettent pas
de distinguer rétrospectivement deux cuissons simultanées.

Pour programmer les copies Drive, voir [Installation](apps-script/INSTALLATION.md).
Pour les tests avec un Chromium déjà installé, définir CHROMIUM_PATH.
