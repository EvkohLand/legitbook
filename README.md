# Legitbook

Des fiches simples pour regarder un vêtement de marque avant de l'acheter d'occasion.

- **Une fiche = un repère.** Un seul repère ne suffit jamais à conclure.
- **Chaque fiche cite ses sources** et dit si elles sont d'accord.
- **Un robot contrôle la forme** de chaque fiche. Il ne sait pas si une information est vraie.

Ce projet est indépendant. Il n'est lié à aucune des marques citées et n'authentifie aucune pièce.

**À savoir :** les premiers guides ont été préparés avec une IA et ne sont **pas encore relus**. Ils peuvent contenir des erreurs. Une fiche relue porte une date dans la case `relu`, sinon elle dit `non`. Vos corrections sont les bienvenues.

## Contribuer

Tout le monde peut proposer une modification. **Un mainteneur l'approuve toujours avant publication.** Nous préférons peu de fiches, bien prouvées, à beaucoup de fiches fragiles. Le guide : [CONTRIBUTING.md](CONTRIBUTING.md).

## Où trouver quoi

| Dossier | Contenu |
|---|---|
| `marques/` | Les fiches et les photos, marque par marque |
| `sources/` | Les guides et les vidéos cités |
| `regles/` | Les valeurs permises |
| `outils/` | Le robot contrôleur |

## Vérifier

Avec Node.js 22 ou plus : `npm ci --ignore-scripts`, puis `npm run controle`.

## Licences

Textes et photos : CC BY-SA 4.0. Outils : MIT. Les marques et logos restent à leurs propriétaires.
