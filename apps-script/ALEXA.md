# Envoyer les courses à Alexa

Recettes dépose les articles auprès du script Google. Toutes les 5 minutes, Home Assistant vient les prendre et les ajoute à la liste Alexa. Home Assistant n'a pas besoin d'être accessible depuis Internet.

Il faut Home Assistant 2026.7 ou plus récent, avec l'intégration **Alexa Devices** qui affiche déjà ta liste de courses.

## 1. Le script Google

1. Mets le script à jour : [Mettre à jour le script](INSTALLATION.md#mettre-à-jour-le-script).
2. Dans l'éditeur, choisis la fonction **relierMaison** dans la barre du haut, puis **Exécuter**.
3. Le journal affiche `Code de la maison : …`. Copie ce code.

Ce code ne permet que de prendre les articles à acheter. Il ne donne pas accès aux recettes.

## 2. La demande, dans `configuration.yaml`

Colle ce bloc à la fin du fichier, avec l'adresse du script (elle finit par `/exec`) et le code de la maison. S'il y a déjà une ligne `rest_command:`, n'ajoute que la suite en dessous.

```yaml
rest_command:
  recettes_alexa:
    url: "ADRESSE_DU_SCRIPT"
    method: post
    content_type: "application/json"
    timeout: 60
    payload: '{"code": "CODE_DE_LA_MAISON", "action": "{{ demande }}", "ids": {{ ids | default([]) | to_json }}}'
```

Vérifie la configuration (**Outils de développement** > **YAML**), puis redémarre Home Assistant.

## 3. L'automatisation

**Paramètres** > **Automatisations et scènes** > **Créer une automatisation**, puis menu ⋮ > **Modifier en YAML**. Remplace tout par ce bloc, avec l'identifiant de ta liste à la ligne `liste:`.

```yaml
alias: Recettes vers Alexa
mode: single
max_exceeded: silent
variables:
  liste: todo.liste_alexa
triggers:
  - trigger: time_pattern
    minutes: "/5"
conditions:
  - condition: template
    value_template: "{{ states(liste) not in ['unavailable', 'unknown'] }}"
actions:
  - action: rest_command.recettes_alexa
    data:
      demande: listTake
    response_variable: reponse
  - condition: template
    value_template: "{{ reponse.content is mapping and reponse.content.articles | default([]) | length > 0 }}"
  - action: todo.get_items
    target:
      entity_id: "{{ liste }}"
    data:
      status: needs_action
    response_variable: presents
  - variables:
      deja: "{{ presents[liste]['items'] | map(attribute='summary') | map('lower') | list }}"
  - repeat:
      for_each: "{{ reponse.content.articles | map(attribute='nom') | unique | list }}"
      sequence:
        - if: "{{ repeat.item | lower not in deja }}"
          then:
            - action: todo.add_item
              target:
                entity_id: "{{ liste }}"
              data:
                item: "{{ repeat.item }}"
            - delay: 1
  - action: rest_command.recettes_alexa
    data:
      demande: listDone
      ids: "{{ reponse.content.articles | map(attribute='id') | list }}"
```

Un article déjà présent sous le même nom n'est pas ajouté. Si Alexa refuse un ajout, rien n'est confirmé : tout ce qui manque repart 5 minutes plus tard.

## 4. Essayer

1. Dans Recettes, ouvre **Courses**, ajoute « test » et touche **Envoyer à Alexa**.
2. Dans Home Assistant, ouvre l'automatisation, menu ⋮ > **Exécuter les actions** pour ne pas attendre.
3. L'article apparaît dans l'app Alexa. Dans Recettes, « En attente d'Alexa » devient « Dans Alexa » en une minute environ.

Si rien n'arrive, l'automatisation garde le détail de chaque passage : menu ⋮ > **Traces**.

## Changer le code de la maison

Exécute de nouveau **relierMaison** : l'ancien code ne marche plus. Mets le nouveau dans `configuration.yaml` et redémarre.
