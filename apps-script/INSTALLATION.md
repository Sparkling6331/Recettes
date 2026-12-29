# Installer le script Recettes

À faire une seule fois, sur un ordinateur, avec le compte Google dont le Drive gardera les recettes.

## 1. Créer le projet

1. Ouvre <https://script.google.com> et clique sur **Nouveau projet**.
2. Renomme-le « Recettes » (en haut à gauche).
3. Dans `Code.gs`, efface tout et colle le contenu de [`Code.gs`](Code.gs).
4. Ouvre **Paramètres du projet** (roue dentée) et coche **Afficher le fichier manifeste « appsscript.json » dans l'éditeur**.
5. Reviens à l'**Éditeur**, ouvre `appsscript.json`, efface tout et colle le contenu de [`appsscript.json`](appsscript.json).
6. Enregistre (Ctrl+S ou Cmd+S).

## 2. Autoriser et obtenir le code familial

1. Dans `Code.gs`, vérifie que la liste de la barre du haut affiche **installer** (sinon, choisis-la), puis **Exécuter**.
2. Google demande une autorisation. Il affiche « Google n'a pas validé cette application » : c'est normal, c'est ton propre script. Clique sur **Paramètres avancés**, puis **Accéder à Recettes**.
3. Vérifie ce qui est demandé : les fichiers **utilisés avec cette application** seulement, et la connexion à un service externe (l'adresse de Google Drive). S'il est question de **tous** tes fichiers Drive, refuse et signale-le.
4. Le **journal d'exécution** affiche `Code familial : …`. Copie ce code.

Un dossier **Recettes** est apparu dans ton Drive.

## 3. Mettre en ligne

1. **Déployer** > **Nouveau déploiement**. Avec la roue dentée, choisis **Application Web**.
2. **Exécuter en tant que** : Moi. **Qui a accès** : Tout le monde.
3. **Déployer**, puis copie l'**URL de l'application Web** (elle finit par `/exec`).

« Tout le monde » permet à la famille de s'en servir sans compte Google. Sans le code familial, le script refuse toute demande.

## 4. Relier l'app

Dans Recettes, ouvre **Réglages** > **J'ai installé le script**, colle l'adresse et le code, puis touche **Tester la connexion**. Ensuite, **Copier l'invitation** donne le texte à envoyer en privé à la famille.

Qui a cette invitation peut lire, modifier et supprimer les recettes.

## Mettre à jour le script

1. Remplace le contenu de `Code.gs` par la nouvelle version et enregistre.
2. **Déployer** > **Gérer les déploiements** > crayon > **Version : Nouvelle version** > **Déployer**.

Ne crée pas de nouveau déploiement : l'adresse changerait et il faudrait réinviter tout le monde.

## Retirer un accès

1. Exécute la fonction **changerCode** et copie le nouveau code du journal.
2. Mets-le dans tes Réglages, puis envoie une nouvelle invitation aux personnes qui gardent l'accès.

### Copie automatique du livre (facultative)

Le propriétaire remplace le contenu de Code.gs dans son projet existant, enregistre et lance
`sauvegardeHebdomadaire` une fois. Vérifier le ZIP dans Recettes/Sauvegardes en l'ouvrant
depuis Réglages → Sauvegarde puis annuler avant de confirmer l'import.
Dans Apps Script → Déclencheurs → Ajouter un déclencheur, sélectionner cette fonction,
« Déclencheur temporel », puis « Minuteur hebdomadaire ». Activer les notifications d'échec.
La fonction s'exécute sur la version enregistrée. Elle ne demande aucun nouveau droit Drive.

Chaque archive conserve les recettes synchronisées (corbeille comprise), notes, catégories
et photos référencées. Les courses, les menus locaux et les anciennes versions sont exclus.
Les archives restent dans Drive jusqu'au nettoyage manuel, même après suppression d'une recette.
Surveiller l'espace libre. Une photo absente ou les limites Apps Script (temps, taille de
requête, mémoire) peuvent interrompre la création. Garder les exports manuels pour les gros livres.
