# Recettes : conception

Date : 26 décembre 2026. Statut : en attente de validation.

## Intention

Un livre de recettes familial, au même endroit, consulté et suivi sur le téléphone pendant qu'on cuisine. Les recettes viennent de pages web, de photos (livres, magazines, fiches) et de textes. L'ajout d'une recette ne doit pas imposer de la ressaisir à la main.

## Objectifs

- Importer une recette complète avec l'aide d'une IA, avec contrôle des informations obligatoires.
- Classer par catégorie, avec difficulté, coût et temps bien visibles.
- Adapter les quantités au nombre de personnes, dans la liste **et** dans le texte des étapes.
- Annoter la recette et chaque étape.
- Ajouter des photos à la recette et à chaque étape.
- Partager la base entre les membres de la famille.
- Envoyer une recette vers l'app `manger`.
- Navigation fluide et animée, style « Marché ».

## Hors périmètre

Planification de repas, liste de courses, autres langues que le français, appel direct d'une IA par l'app, import de vidéos, publication de recettes au public, serveur.

## Ce qui ferait échouer le projet

- Devoir corriger ou ressaisir une bonne partie de chaque recette importée.
- Perdre une recette, une note ou une photo lors d'une synchronisation.
- Des quantités fausses sans que rien ne le signale.
- Une navigation saccadée sur téléphone.

## Contraintes

- Site statique sur GitHub Pages : `https://sparkling6331.github.io/Recettes/`. Aucun secret dans le code.
- Le dépôt est privé. Sur un compte GitHub gratuit, Pages exige un dépôt public : à rendre public avant la première publication (le code et ce document, pas les recettes).
- Données dans le Google Drive de la famille, autorisation `drive.file` comme `scores` et `manger`.
- Avec `drive.file`, un membre ne voit que les fichiers qu'il a créés ou choisis lui-même dans le sélecteur Google. Choisir un dossier ne donne pas accès à son contenu.
- Utilisable sur téléphone d'abord, installable, consultable hors ligne.

## Approches

| Approche | Pour | Contre |
|---|---|---|
| **A. Base de `manger`** : React, TypeScript, Vite, PWA | Animations et écrans plus faciles à structurer ; reprise de la fusion de données | Partage familial à adapter depuis `scores` |
| B. Base de `scores` : JavaScript sans compilation | Partage familial déjà en place | Fluidité à écrire à la main ; fichier principal qui grossit |

**Choix : A.** Une troisième technologie a été écartée : elle ne réutiliserait rien.

## Référence visuelle

`recettes-maquette.html`, dans ce dossier, style **Marché** uniquement : aplats de couleur par recette, typographies Gabarito et Figtree, grandes cartes, assiette ou photo qui se transforme d'un écran à l'autre, ressorts. C'est une maquette jetable : on reprend l'apparence et les gestes, pas le code. Les polices sont embarquées dans l'app pour le hors ligne.

## Écrans

1. **Accueil** : recherche (voir ci-dessous), filtres par catégorie, cartes avec temps total, difficulté, coût et photo de couverture (à défaut, une illustration générique). Bouton **Importer**.
2. **Fiche** : photos, temps en action, difficulté, coût, barre préparation / cuisson / repos, nombre de personnes, ingrédients à cocher, étapes avec photos et notes, notes de recette, boutons **Cuisiner**, **Modifier**, **Copier pour Manger**.
3. **Mode cuisine** : une étape par écran, balayage, quantités de l'étape, photos de l'étape, minuteur, note, écran maintenu allumé. Un minuteur lancé continue quand on change d'étape.
4. **Import** : copier la demande, coller la réponse, corriger, enregistrer.
5. **Éditeur** : tous les champs, pour la saisie à la main et les corrections.
6. **Réglages** : connexion Google, base partagée, prénom, catégories.

L'app fonctionne sans connexion Google (données sur l'appareil) ; la connexion active la synchronisation et le partage.

## Données

Un fichier `recettes-data.json` par base, fusionné ligne par ligne comme dans `manger` : la modification la plus récente gagne, les suppressions sont mémorisées.

- **recipes** : titre, catégorie, personnes de base, difficulté (Facile, Moyen, Difficile), coût (€, €€, €€€), minutes de préparation, de cuisson et de repos, source (lien ou texte), ingrédients, étapes, photos, photo de couverture.
- **Ingrédient** : identifiant, nom (singulier et pluriel), quantité (vide pour « à volonté »), unité, indivisible ou non (œufs), poids en grammes, protéines, lipides, glucides, calories.
- **Étape** : identifiant, texte avec emplacements (`{1}`), minutes, usages (ingrédient, part, libellé éventuel), photos.
- **notes** : une ligne par note, avec recette, étape éventuelle, auteur et date. Deux personnes qui annotent en même temps ne s'écrasent pas.
- **categories** : Apéro, Entrées, Plats, Accompagnements, Desserts, Petit-déjeuner, Sauces, Boissons, modifiables.

Deux personnes qui modifient la même recette en même temps : la dernière modification l'emporte.

### Quantités

- Quantité affichée = quantité de base × personnes ÷ personnes de base × part, arrondie selon l'unité.
- Pour un ingrédient réparti entre plusieurs étapes, le total affiché est la somme des quantités des étapes.
- Les parts d'un ingrédient font au total 1.
- Temps, températures et plat ne changent pas ; la fiche le signale dès que le nombre de personnes diffère.

## Recherche

- Porte sur le titre et les ingrédients : « tomate » trouve la ratatouille par ses « tomates mûres ».
- Sans tenir compte des accents, des majuscules ni du pluriel.
- Plusieurs mots : la recette doit tous les contenir (« tomate courgette »).
- La carte indique les ingrédients trouvés. La recherche se combine avec le filtre de catégorie.

## Import

1. **Copier la demande** : l'app copie un texte qui décrit le format attendu, les catégories existantes et les règles.
2. Dans Claude ou ChatGPT, on colle la demande et on ajoute le lien, la photo ou le texte.
3. **Coller la réponse** : l'app lit un bloc JSON, même entouré de texte.

Règles demandées à l'IA : toutes les quantités dans les emplacements et jamais en dur dans le texte ; macros et grammes estimés par ingrédient ; coût estimé ; en cas d'information introuvable, champ vide plutôt qu'inventé.

Contrôles avant enregistrement :

- **Bloquant** : titre, catégorie, personnes, au moins un ingrédient et une étape, emplacements cohérents, parts égales à 1.
- **À compléter ou ignorer** : difficulté, coût, temps, macros, quantité écrite en dur dans une étape.

Chaque manque se corrige dans l'écran, ou par **Copier la demande de correction** à renvoyer à l'IA. Une réponse illisible n'efface rien et dit quoi faire.

Un site qui refuse la lecture par l'IA : on colle le texte de la page. La photo du site n'est pas récupérée automatiquement.

## Partage et photos

- La personne qui crée la base la partage depuis Drive en « Éditeur ». Chaque membre l'ouvre une fois avec le sélecteur Google, comme dans `scores`.
- Photos réduites sur l'appareil (1600 px maximum, JPEG), puis enregistrées dans le Drive de la personne qui les ajoute, en accès **« toute personne disposant du lien »**. La base garde leur identifiant.
- Elles s'affichent avec la clé API, puis restent en cache pour le hors ligne. Une photo prise hors ligne est envoyée au retour du réseau.
- **Conséquence à accepter** : quiconque obtient le lien d'une photo peut la voir. Le lien est impossible à deviner et ne figure que dans la base familiale.
- Supprimer une photo ou une recette met ses fichiers à la corbeille quand c'est possible (seul leur auteur le peut).

**Premier essai, avant tout le reste** : avec deux comptes Google, vérifier qu'une photo ajoutée par l'un s'affiche chez l'autre. En cas d'échec, revenir sur cette section avant de continuer.

## Envoi vers `manger`

Un lien entre les deux apps n'est pas fiable : sur iPhone, une app installée et Safari n'ont pas le même stockage. On passe par le presse-papiers :

1. Recettes : **Copier pour Manger** (nom, personnes, ingrédients avec grammes et macros pour les personnes de base).
2. `manger`, écran Recettes : nouveau bouton **Coller une recette**, qui crée la recette et l'aliment associé.

Un ingrédient sans macros ou sans poids est signalé avant la copie. Cette partie demande une petite modification de `manger`, avec nouvelle version.

## À ta charge (guidé pas à pas)

- Créer le projet Google « Recettes » : identifiant OAuth, clé API limitée à l'adresse du site, sélecteur et API Drive activés.
- Publier l'écran de consentement, ou ajouter les membres comme testeurs.
- Rendre le dépôt public et activer Pages.
- Fournir un second compte Google pour l'essai de partage.

## Choix faits sans te consulter, à vérifier

- Une note est modifiable et supprimable par son auteur ; tout le monde la voit.
- Une seule base ouverte à la fois, comme dans `scores`.
- Un titre déjà présent, à l'import ici ou au collage dans `manger`, déclenche une question : remplacer ou garder les deux.
- Pas de favoris ni de mots-clés libres : les catégories suffisent au départ.
- Une nouvelle version en ligne est signalée dans l'app, comme dans `manger`.

## Vérifications attendues

- Tests automatiques : quantités, fusion, lecture et contrôle de l'import, export `manger`.
- Essai dans un navigateur au format téléphone des parcours : importer, cuisiner, annoter, ajouter une photo.
- Essais sur les vrais téléphones : connexion Google, sélecteur, partage, installation, hors ligne.

## Choix laissés à la réalisation

Bibliothèque d'animation ou transitions natives, découpage des composants, textes d'aide, format d'affichage des fractions, illustration générique.
