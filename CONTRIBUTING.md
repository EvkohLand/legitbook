# Contribuer à Legitbook

Tout le monde peut proposer une correction, une photo ou une nouvelle fiche. Voici comment faire, et ce que nous attendons.

## La règle d'or : des preuves

**Une affirmation sans preuve n'est pas publiée.** « Je le sais » ou « on m'a dit » ne suffit pas.

| D'où vient l'information | Ce qu'il faut |
|---|---|
| De sites, de livres, de vidéos | Le plus de sources possible, et au moins une photo |
| De votre expérience | Au moins deux photos, et la case `argument` remplie |

Dans `argument`, expliquez comment vous le savez : quelles pièces vous avez en main, combien, achetées où et quand, et ce que chaque photo montre. Une fiche sans source reste `a-croiser`.

Une fiche « `accord` » demande au moins deux sources de sites différents. Deux sites qui se recopient comptent pour un seul.

**De bonnes photos :** nettes, de près, sans reflet, prises par vous. Montrez le détail, puis l'endroit où il se trouve. Pas de visage, d'adresse ni de numéro personnel.

## Sans connaître Git

Ouvrez un ticket avec l'un des trois formulaires de l'onglet **Issues** : corriger, ajouter un repère, signaler un problème. Un mainteneur écrira la fiche si elle est retenue.

## Avec Git

1. Cliquez sur **Fork** pour avoir votre copie du projet.
2. Créez une branche : `git checkout -b lacoste-bouton`.
3. Copiez une fiche du même dossier et prenez le numéro libre suivant.
4. Remplissez toutes les cases. Mettez `relu: non`.
5. Ajoutez le repère au sommaire, dans `marque.yml`.
6. Lancez `npm ci --ignore-scripts`, puis `npm run controle`.
7. Enregistrez avec `git commit -s`, puis envoyez votre branche.
8. Ouvrez une **pull request** et remplissez le modèle.

Une demande contient **une seule marque** et **dix fiches au plus**. Plusieurs petites demandes valent mieux qu'une grande.

## Ce qui se passe ensuite

1. Le robot contrôle la forme. S'il refuse, il dit pourquoi : corrigez et renvoyez.
2. Un mainteneur lit, vérifie les preuves et pose ses questions.
3. Il **approuve**, demande des changements, ou refuse en expliquant.

**Rien n'est publié sans l'accord d'un mainteneur.** Il n'y a aucune urgence : une bonne fiche peut attendre. Un long silence n'est pas un refus, vous pouvez relancer poliment.

Sans nouvelle activité, une demande reçoit un rappel après 30 jours, puis se ferme 15 jours plus tard. Elle peut être rouverte.

## Respecter le travail des autres

- On ne supprime pas une fiche. On la retire avec `etat: { retire: "la raison" }`, et on le prouve.
- Pour contredire une fiche, apportez vos preuves. Si les sources s'opposent, utilisez `desaccord`.
- Restez courtois. Voir les [règles de vie](CODE_OF_CONDUCT.md).

## Ce que nous refusons

- les affirmations sans preuve et les textes inventés, y compris par une IA ;
- les verdicts sur une pièce et les attaques contre un vendeur ;
- les textes ou les photos recopiés ;
- les liens vers un article en vente et la publicité ;
- les données personnelles.

## Vos droits

- Vos textes et photos sont publiés sous CC BY-SA 4.0. Ils doivent être à vous.
- `git commit -s` certifie le texte de https://developercertificate.org.
- Votre nom GitHub et l'adresse de vos commits restent publics. Activez l'adresse masquée de GitHub.
- Une copie déjà faite par quelqu'un ne peut pas être reprise.
