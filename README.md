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

### Recettes 1.13

Mettre tous les appareils à jour avant le premier partage de menus ou de réserves.
Ce premier partage active le format 3 de la base familiale. Les versions antérieures
cessent alors de synchroniser jusqu’à leur mise à jour. Le script de partage habituel
reste compatible. Aucune sauvegarde automatique à activer.

- Dans **Menus**, choisir **Reprendre mes anciens menus et réserves** sur le téléphone
  qui détient le planning local. Les créneaux occupés sont préservés. Les produits
  repris deviennent des réserves à volonté. Vérifier les doublons en cas de reprise sur plusieurs appareils.
- Le planning et les lots se synchronisent indépendamment. Si deux appareils modifient
  le même créneau, la modification la plus récente l’emporte.
- **Générer ma semaine** complète les jours libres à partir d’aujourd’hui selon les portions,
  la durée active et les ingrédients disponibles. **Prévoir aussi pour demain midi**
  double les portions et crée un repas de restes indépendant le lendemain.
- Dans **Garde-manger**, renseigner les quantités, le rangement et les dates. Les produits
  sans quantité couvrent tout le besoin. Les quantités en masse ou en volume sont converties.
  Les dates déclenchent un signalement dans l’app. Mettre à jour les stocks manuellement après usage.
- **Ajouter aux courses** recalcule les besoins d’une semaine avec les lots encore valables
  à la date des repas. Chaque semaine est calculée séparément. Les articles manuels et ceux
  des versions antérieures restent distincts. Les lignes cochées restent cochées si la quantité
  est identique. Un article retiré peut réapparaître au recalcul.
- **Filtres** enregistre localement une recherche. **Accueil** permet de masquer et réordonner
  les rubriques et de choisir la page de démarrage. Par défaut, le livre reste visible.
- **Importer depuis une adresse web** lit les données Recipe JSON-LD d’une page HTTPS autorisant
  l’accès direct depuis le navigateur. Sinon charger le HTML enregistré (5 Mo maximum).
  Vérifier la catégorie, les portions (4 par défaut), les quantités et le texte des étapes
  avant de sauvegarder. Les quantités écrites dans le texte du site restent fixes.
- Dans **Cuisiner**, **Écouter l’étape** utilise la synthèse vocale du navigateur.
  La disponibilité de la voix française et du mode hors ligne dépend du téléphone.

Le ZIP manuel reste limité au livre, aux photos, aux catégories et aux notes.
Le bouton Rappel exporte un événement à importer dans le calendrier du téléphone.

La fiche affiche jusqu'à dix versions locales lors des éditions, imports de sauvegarde
et conflits de synchronisation. Restaurer récupère le contenu et conserve les photos
actuelles. Changer de base familiale efface ces versions. Pour compter chaque cuisson
hors ligne, mettre à jour tous les appareils. Les totaux antérieurs ne permettent pas
de distinguer rétrospectivement deux cuissons simultanées.

Pour programmer les copies Drive, voir [Installation](apps-script/INSTALLATION.md).
Pour les tests avec un Chromium déjà installé, définir CHROMIUM_PATH.

### Ajout rapide au garde-manger (1.14)

Dans **Menus → Garde-manger**, prendre une photo du texte d’un ticket, d’une étiquette
ou d’une liste, choisir une photo existante, ou saisir par exemple « 6 œufs, lait 1 L, 500 g de farine ».
Les suggestions tiennent compte des courses, des réserves et des recettes. Les courses cochées
hors Alexa peuvent aussi être reprises dans la liste à vérifier.

Touche un produit pour le corriger, le dater ou changer son rangement. Écarte les lignes
inutiles avec ×. Seul **Ajouter aux réserves** crée les nouveaux lots partagés. Une quantité
vide indique que le produit est disponible à volonté. Vérifie les abréviations, les unités
et les quantités des tickets. Les dates restent à renseigner manuellement.

La lecture de texte imprimé utilise Tesseract.js et son modèle français sur l’appareil.
Elle fonctionne après installation complète du cache hors ligne. Les images ne sont pas
enregistrées dans le livre ni envoyées au serveur. Les produits sans inscription lisible
doivent être saisis manuellement.

### Recettes 1.15 — dictionnaire familial

Mettre tous les appareils à jour avant la première correction ou le premier signalement.
Le premier partage du dictionnaire active le format 4. Les versions antérieures
suspendent alors la synchronisation jusqu’à leur mise à jour. Le script de partage reste compatible.

Dans une étape, toucher **Corriger la voix** et choisir un mot ou saisir une expression
telle qu’elle est lue, après conversion des quantités. Laisser **À prononcer** vide pour
signaler un nouveau mot ou saisir puis tester la prononciation. Le dictionnaire en bas
de la fenêtre permet de reprendre les signalements, modifier ou supprimer les corrections.
Les changements concernent la lecture de toutes les recettes de la base. Ils fonctionnent
hors ligne et se partagent à la prochaine synchronisation si la base familiale est connectée.
