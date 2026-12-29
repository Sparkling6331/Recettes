# Recettes : conception

Date : 26 décembre 2026. Statut : validée le 26 décembre 2026.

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
- Tenir une liste de courses à partir des recettes (ajouté en 1.8.0).
- Navigation fluide et animée, style « Marché ». Sur Safari, un simple fondu : une transition native inachevée y bloque tous les boutons.

## Hors périmètre

Planification de repas, autres langues que le français, appel direct d'une IA par l'app, import de vidéos, publication de recettes au public, serveur autre que le script Google décrit plus bas.

## Ce qui ferait échouer le projet

- Devoir corriger ou ressaisir une bonne partie de chaque recette importée.
- Perdre une recette, une note ou une photo lors d'une synchronisation.
- Des quantités fausses sans que rien ne le signale.
- Une navigation saccadée sur téléphone.

## Contraintes

- Site statique sur GitHub Pages : `https://sparkling6331.github.io/Recettes/`. Aucun secret dans le code.
- Le dépôt est privé. Sur un compte GitHub gratuit, Pages exige un dépôt public : à rendre public avant la première publication (le code, le script et ce document, pas les recettes).
- Toutes les données (recettes, photos, notes) sont dans le Drive d'une seule personne, propriétaire de la base.
- Les autres membres n'ont pas besoin de compte Google.
- Utilisable sur téléphone d'abord, installable, consultable hors ligne.

## Approches

### Construction de l'app

| Approche | Pour | Contre |
|---|---|---|
| **A. Base de `manger`** : React, TypeScript, Vite, PWA | Animations et écrans plus faciles à structurer ; reprise de la fusion de données | Ne reprend pas le code de `scores` |
| B. Base de `scores` : JavaScript sans compilation | Sans étape de compilation | Fluidité à écrire à la main ; fichier principal qui grossit |

**Choix : A.** Une troisième technologie a été écartée : elle ne réutiliserait rien.

### Partage familial

| Approche | Pour | Contre |
|---|---|---|
| Connexion Google et Drive, comme `scores` (`drive.file`) | Aucun serveur | Les photos d'un membre restent dans son Drive et doivent être accessibles par lien pour être vues |
| **Script Google (Apps Script) sur le compte de la personne propriétaire** | Tout dans un seul Drive ; pas de compte Google pour la famille ; pas de photos publiques ; pas de projet Google Cloud | Mini-serveur à installer et mettre à jour ; protégé par un simple code ; sans doute plus lent |

**Choix : le script Google.**

## Référence visuelle

`recettes-maquette.html`, dans ce dossier, style **Marché** uniquement : aplats de couleur par recette, typographies Gabarito et Figtree, grandes cartes, assiette ou photo qui se transforme d'un écran à l'autre, ressorts. C'est une maquette jetable : on reprend l'apparence et les gestes, pas le code. Les polices sont embarquées dans l'app pour le hors ligne.

**Relief (1.5.0)** : l'accueil est en 3D, avec trois affichages au choix dans Réglages, propres à chaque appareil.

| Affichage | Principe |
|---|---|
| **La table** (par défaut) | Cartes épaisses à faire défiler, qui se redressent en montant ; la plus rapide avec beaucoup de recettes |
| **Le présentoir** | Une grande carte à la fois, à balayer, les voisines tournées |
| **Fashion** | Des couvertures de magazine qui avancent sur un podium ; habille toute l'app (blanc, noir, rouge à lèvres, titres en Bodoni Moda, angles vifs) |

- Toucher une carte la retourne : ingrédients, nombre de personnes, **Voir la recette**, **Cuisiner**.
- L'assiette est en volume : photo de couverture, sinon un plat dessiné choisi d'après le titre (`src/dishes.ts`).
- Fiche (1.6.0) : grande assiette qui bascule au défilement, ingrédients en touches à enfoncer, deux colonnes à partir de 900 px. Cuisine (1.6.0) : étape sur une fiche posée sur les suivantes, assiette qui se remplit au fil des étapes. Les textes restent à plat, comme l'import et la saisie.
- Seules les cartes proches de l'écran portent une assiette. « Réduire les animations » remet tout à plat.
- **Paysage (1.7.0)** : à partir de 700 px de large, un volet à gauche (`Finder`) porte la recherche, les catégories, la liste des recettes et « Importer ». Il reste sur la fiche : on passe d'une recette à l'autre sans revenir à l'accueil. À droite, les cartes prennent toute la place. Sur téléphone couché, l'accueil montre les catégories sans la liste. iPad en portrait : deux colonnes de cartes. `e2e/landscape.test.cjs`.
- **Thème (1.6.0)** : Automatique (suit l'appareil), Clair ou Sombre, dans Réglages, propre à chaque appareil et valable pour les trois affichages. En sombre, les cartes gardent leur couleur ; la fiche et la cuisine prennent un fond sombre teinté. `e2e/theme.test.cjs` vérifie le contraste des textes, écran par écran.
- Safari : jamais la fonction `perspective()` (affichage faux), la propriété CSS seulement ; pas d'`overflow: clip` avec des coins arrondis autour du relief (il disparaît) ; la fermeture ne dépend jamais de la fin d'une animation.

## Écrans

1. **Accueil** : recherche (voir ci-dessous), filtres par catégorie, cartes avec temps total, difficulté, coût et photo de couverture (à défaut, un plat dessiné). Bouton **Importer**.
2. **Fiche** : photos, temps en action, difficulté, coût, barre préparation / cuisson / repos, nombre de personnes, ingrédients à cocher suivis du bouton **+ Ajouter aux courses**, étapes avec photos et notes, notes de recette, boutons **Cuisiner**, **Modifier**, **Partager**, **Imprimer**, **Copier pour Manger**. Cœur de favori, commun à la famille.
3. **Mode cuisine** : une étape par écran en grands caractères, balayage, ingrédients de l'étape à cocher, photos de l'étape, minuteur, note, aperçu de l'étape suivante, écran maintenu allumé. Un minuteur lancé continue quand on change d'étape.
4. **Import** : copier la demande, coller la réponse, corriger, enregistrer.
5. **Éditeur** : tous les champs, pour la saisie à la main et les corrections.
6. **Réglages** : invitation à la base partagée, état de la synchronisation, prénom, affichage des recettes, thème, catégories, sauvegarde, corbeille.
7. **Courses** : liste par rayon, commune à la famille quand l'appareil est relié (depuis 1.10.0, voir `2026-12-29-courses-partagees-design.md`). Les quantités d'un même ingrédient s'additionnent ; un article coché est acheté, donc un nouvel ajout repart de zéro.

L'app fonctionne sans invitation (données sur l'appareil) ; l'invitation active la synchronisation et le partage.

## Données

Un fichier `recettes-data.json` par base, fusionné ligne par ligne comme dans `manger` : la modification la plus récente gagne, les suppressions sont mémorisées.

- **recipes** : titre, catégorie, personnes de base, difficulté (Facile, Moyen, Difficile), coût (€, €€, €€€), minutes de préparation, de cuisson et de repos, source (lien ou texte), ingrédients, étapes, photos, photo de couverture.
- **Ingrédient** : identifiant, nom (singulier et pluriel), quantité (vide pour « à volonté »), unité, indivisible ou non (œufs), poids en grammes, protéines, lipides, glucides, calories.
- **Étape** : identifiant, texte avec emplacements (`{1}`), minutes, usages (ingrédient, part, libellé éventuel), photos.
- **notes** : une ligne par note, avec recette, étape éventuelle, auteur et date. Deux personnes qui annotent en même temps ne s'écrasent pas.
- **categories** : Apéro, Entrées, Plats, Accompagnements, Desserts, Petit-déjeuner, Sauces, Boissons, modifiables.

Deux personnes qui modifient la même recette en même temps : la dernière modification l'emporte. Le cœur et le compteur « cuisinée » ont leur propre date (`MARKS` dans `src/sync/merge.ts`) : un simple appui n'écrase jamais une correction, et ne fait pas remonter la recette dans le tri « Récentes ».

La sauvegarde (Réglages) est un ZIP : `recettes.json`, et un fichier par photo, rangé au nom de sa recette (`photos/tarte-au-citron/<id>.jpg`). Chaque photo est écrite et relue seule, pour ne pas charger tout le livre en mémoire. L'ancien format, un seul fichier JSON, reste lisible. Elle contient toutes les photos citées ; celles qui ne sont pas sur l'appareil viennent du Drive, et l'app dit combien manquent.

**Corbeille** : une recette supprimée garde sa ligne, avec une date (`deletedAt`), ses notes et ses photos. Elle est visible dans Réglages pour toute la famille, qui peut la restaurer ou l'effacer. Après 30 jours, elle est effacée pour de bon, mais seulement juste après une synchronisation réussie : un appareil longtemps éteint ne doit pas effacer une recette restaurée entre-temps. Une version de l'app antérieure à 1.4.0 ignore la date et affiche encore la recette.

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

## Défilement

- Accueil en portrait (table) : la recherche, le tri et les filtres restent en haut. Un nouveau filtre ramène au premier résultat.
- Accueil et fiche en paysage : le volet de gauche est fixe.
- Fiche sur deux colonnes : les ingrédients restent à côté des étapes s'ils tiennent dans la hauteur ; sinon ils défilent avec la page.

## Import

1. **Copier la demande** : l'app copie un texte qui décrit le format attendu, les catégories existantes et les règles.
2. Dans Claude ou ChatGPT, on colle la demande et on ajoute le lien, la photo ou le texte.
3. **Coller la réponse** : l'app lit un bloc JSON, même entouré de texte ou écrit avec des guillemets typographiques.

Boisson sans nombre de personnes : l'app compte les verres, soit le volume total des liquides divisé par 15 cl, et le dit. Un nombre donné par la source est gardé.

Boisson froide sans étape : l'app en écrit une (« Verse… dans un grand récipient. Ajoute aussi : … Mélange. ») et le dit. Une boisson avec un temps de cuisson, ou tout autre plat, reste à compléter.

Règles demandées à l'IA : toutes les quantités dans les emplacements et jamais en dur dans le texte ; macros et grammes estimés par ingrédient ; coût estimé ; en cas d'information introuvable, champ vide plutôt qu'inventé ; plusieurs photos lues comme une seule recette ; estimations calées sur les valeurs nutritionnelles de la source quand elle en donne.

Contrôles avant enregistrement :

- **Bloquant** : titre, catégorie, personnes, au moins un ingrédient et une étape, emplacements cohérents, parts égales à 1.
- **À compléter ou ignorer** : difficulté, coût, temps, macros, quantité écrite en dur dans une étape.

Chaque manque se corrige dans l'écran, ou par **Copier la demande de correction** à renvoyer à l'IA. Une réponse illisible n'efface rien et dit quoi faire.

Un site qui refuse la lecture par l'IA : on colle le texte de la page. La photo du site n'est pas récupérée automatiquement.

## Partage et photos

### Le script

Un script Google, déployé en application web par la personne propriétaire (« exécuter en tant que moi », accès « tout le monde »). Il range tout dans un dossier **Recettes** de son Drive : `recettes-data.json` et un sous-dossier `photos`. Son code est dans le dépôt (`apps-script/`), lisible avant de l'autoriser.

Il ne sait faire que : lire la base et son numéro de révision, l'enregistrer, ajouter une photo, lire une photo, mettre une photo à la corbeille, et garder les articles en route vers Alexa. La fusion reste dans l'app : le script refuse un enregistrement si la révision a changé entre-temps (avec un verrou), et l'app relit, fusionne et recommence.

### Accès

- Chaque demande porte le **code familial**, long et tiré au hasard, gardé dans les propriétés du script et sur les appareils. Il n'est jamais dans le code publié ni dans une adresse.
- Rejoindre la base : la personne propriétaire envoie une **invitation** (un texte qui contient l'adresse du script et le code) en privé ; on la colle dans Réglages. Un lien seul ne suffirait pas sur iPhone, où l'app installée et Safari n'ont pas le même stockage.
- Retirer un accès : changer le code et renvoyer l'invitation aux autres.
- **Conséquence à accepter** : toute personne qui a l'adresse et le code peut lire, modifier et supprimer la base. Le prénom d'un auteur n'est pas vérifié.
- Le script s'exécute avec les droits de la personne propriétaire. Il demandera si possible la seule autorisation sur les fichiers qu'il crée (`drive.file`) ; à défaut, l'autorisation couvre tout le Drive et seul son code le limite au dossier Recettes.
- Les fichiers supprimés vont à la corbeille du Drive, récupérables.

### Photos

Réduites sur l'appareil (1600 px maximum, JPEG, 300 Ko visés), envoyées au script, puis gardées en cache sur chaque appareil pour l'affichage hors ligne. Une photo prise hors ligne est envoyée au retour du réseau. Aucune photo n'est accessible par lien.

### Mise à jour du script

Une modification du script doit être redéployée à la main par la personne propriétaire. L'app annonce la version qu'elle attend et le dit clairement si le script est trop ancien.

**Premier essai, avant tout le reste** : depuis le site publié, sur iPhone avec l'app installée, lire et enregistrer la base et une photo via le script, avec l'autorisation restreinte. En cas d'échec, revenir sur cette section avant de continuer.

## Envoi vers `manger`

Un lien entre les deux apps n'est pas fiable : sur iPhone, une app installée et Safari n'ont pas le même stockage. On passe par le presse-papiers :

1. Recettes : **Copier pour Manger** (nom, personnes, ingrédients avec grammes et macros pour les personnes de base).
2. `manger`, écran Recettes : nouveau bouton **Coller une recette**, qui crée la recette et l'aliment associé.

Un ingrédient sans macros ou sans poids est signalé avant la copie. Cette partie demande une petite modification de `manger`, avec nouvelle version.

## Envoi des courses à Alexa

Amazon n'ouvre plus les listes Alexa aux autres applications ; Home Assistant y accède par son intégration Alexa Devices.

Approches comparées :
- **Par le script Google (retenue)** : l'app dépose, Home Assistant vient chercher. Rien à ouvrir sur Internet, aucun réglage par appareil, et une confirmation de l'arrivée. Jusqu'à 5 minutes de délai.
- Par une adresse de Home Assistant : immédiat, mais il faut une adresse `https` permanente (un site sécurisé ne peut pas appeler une adresse `http` locale).

Règles :
- Dans un seul sens, de Recettes vers Alexa. Au magasin, la liste à suivre est celle d'Alexa.
- « Envoyer à Alexa » coche les articles : seul un nouveau besoin repart. Le bouton n'apparaît que sur un appareil relié à la base.
- Ce qui n'a pas pu partir reste sur l'appareil et repart à l'ouverture suivante, au retour du réseau, ou dans la minute si l'app reste ouverte.
- Un article a un identifiant : renvoyé après une réponse perdue, il n'arrive qu'une fois.
- Home Assistant a son propre code, limité à la prise des articles.
- Le script 1 suffit au partage des recettes : seul cet envoi demande le script 2, et l'app le dit.

Installation : `apps-script/ALEXA.md`.

## À ta charge (guidé pas à pas)

- Coller le script dans Apps Script, l'autoriser (Google affiche un avertissement « application non vérifiée ») et le déployer.
- Rendre le dépôt public et activer Pages.
- Envoyer l'invitation à la famille.

## Vérifications attendues

- Tests automatiques : quantités, fusion, lecture et contrôle de l'import, export `manger`, refus du script (code faux, révision dépassée).
- Essai dans un navigateur au format téléphone des parcours : importer, cuisiner, annoter, ajouter une photo.
- Essais sur les vrais téléphones : invitation, synchronisation entre deux appareils, photos, installation, hors ligne.

## Choix laissés à la réalisation

Bibliothèque d'animation ou transitions natives, découpage des composants, textes d'aide, format d'affichage des fractions, illustration générique.
