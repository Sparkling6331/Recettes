# Recettes

Livre de recettes familial : React, TypeScript, Vite, PWA sur GitHub Pages (`/Recettes/`). Répondre en français.
La base et les photos sont dans le Drive d'une seule personne, derrière un script Google (`apps-script/`).

- Conception : `docs/superpowers/specs/2026-12-26-recettes-design.md`
- Plan : `docs/superpowers/plans/2026-12-26-recettes.md`

## Vérification, avant tout commit

    npm test && npm run lint && npm run build
    npm run e2e   # si un écran a changé ; captures dans e2e/captures

## Règles

- Interface en français, tutoiement.
- Dépôt public : aucun secret, code familial, adresse de script, recette réelle ni donnée personnelle.
- Imports TypeScript avec l'extension `.ts` : les tests Node chargent les sources directement.
- Changer `apps-script/Code.gs` oblige à le redéployer à la main. Si l'app en dépend, augmenter `SCRIPT_VERSION` et `EXPECTED_SCRIPT` (`src/sync/api.ts`).
- Mettre en ligne : augmenter `version` dans `package.json`, sinon le bandeau de mise à jour ne s'affiche pas.
