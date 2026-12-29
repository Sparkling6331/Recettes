# Liste de courses commune

Approuvé le 2026-12-29.

## Intention

L'un ajoute à la maison, l'autre voit au magasin ; on peut cocher à deux.

## Comportement

- Une seule liste pour la famille, dans la base partagée. Pas de liste personnelle en plus.
- Ajouter, cocher, retirer et vider se répercutent chez tous.
- Un changement arrive chez les autres en une minute environ si leur app est ouverte, sinon à son ouverture.
- Hors ligne, on continue ; tout se synchronise au retour du réseau.
- Au premier échange, les listes des appareils sont réunies. Des doublons sont possibles, à retirer à la main.
- Même article modifié par deux personnes : la dernière modification l'emporte.
- Un article envoyé à Alexa apparaît coché chez tous. Trois jours après son arrivée confirmée dans Alexa, il est retiré de la liste ; un article coché à la main reste.
- Sans base partagée, la liste reste sur l'appareil.
- Un appareil dont l'app est trop ancienne ne se synchronise plus, recettes comprises, jusqu'à sa mise à jour.

## Hors champ

Temps réel, listes multiples, liste personnelle, lecture de la liste d'Alexa, changement du script Google.

## Approches

1. **La liste dans la base partagée** (retenue). Réutilise la fusion, les suppressions et le hors-ligne existants ; le script Google ne change pas. En contrepartie, chaque coche réenregistre la base (sans les photos).
2. **Nouvelles actions du script pour la liste seule.** Échanges plus légers, mais un second mécanisme de fusion et un redéploiement manuel du script.

## Laissé au plan

Forme des lignes, reprise de la liste locale, version de la base et tests.
