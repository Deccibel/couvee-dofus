# Couvée

Compagnon Windows pour Dofus 3 : il suit tes quêtes, conseille quoi faire pour monter de niveau et trace le chemin complet vers chaque Dofus.

- **Analyse du personnage** : nom, classe, niveau, quêtes en cours et terminées sont lus dans la fenêtre du jeu, rien à recopier.
- **Maintenant** : la quête à faire, ses étapes illustrées et sa carte (un clic copie `/travel x,y`), l'Almanax du jour, les donjons à ton niveau.
- **Étapes détaillées** : pour chaque objectif, le trajet depuis le zaap, les réponses à choisir face au personnage, où trouver ou fabriquer l'objet, où est le monstre, son niveau et sa faiblesse, et la consigne du jeu.
- **Guide Dofus pour les Noobs** : un bouton ouvre la page de la quête sur [dofuspourlesnoobs.com](https://www.dofuspourlesnoobs.com), dans une fenêtre de Couvée. C'est le vrai site, rien n'en est copié (ses textes et images sont protégés).
- **Suivi au premier plan** : une petite fenêtre au-dessus du jeu avec l'étape en cours. On clique dessus sans que le jeu perde le clavier ; elle n'envoie rien au jeu.
- **Objectif** : où tu en es vers tous les Dofus et toutes les quêtes, si tes dernières quêtes vont dans la bonne direction, et l'ordre conseillé.
- **Kamas** : ce qu'il manque pour payer ton mois d'abonnement, zones de combat et de récolte à ton niveau, offrandes de l'Almanax à préparer, calcul du gain d'une fabrication avec tes prix.
- **Carte** : les vraies cartes du jeu avec les quêtes à prendre, les donjons et les zaaps.
- **Mes Dofus** : pour chaque œuf, toutes les quêtes nécessaires dans l'ordre, prérequis compris.
- **Préparer** : objets, donjons et monstres demandés par les Dofus visés.
- **Mode compact** : toute la fenêtre, en petit, au-dessus du jeu.
- **Suivi automatique** (au choix) : lit le chat et le niveau à l'écran avec l'OCR de Windows. Ni mémoire, ni réseau, ni clavier.

Les quêtes, cartes, images et polices sont lues sur ton PC, dans le jeu installé : ce dépôt n'en contient aucune. Le jeu n'indique pas quel dialogue appartient à quelle étape : Couvée le reconstitue à partir de l'ordre de ses textes, et affiche « Réponses possibles » quand l'ordre n'est pas certain.

Installation : `Couvee-Setup.exe` dans la [dernière version](https://github.com/Deccibel/couvee-dofus/releases/latest). Développement : `npm install`, `npm test`, `node scripts/check-places.js` (toutes les positions mènent à une vraie carte), `npx electron scripts/popup-test.js` (étapes et popup), `npx electron scripts/guide-test.js` (guide, avec Internet), `npm run dist:win`.

Projet de fan, sans lien avec Ankama. Dofus est une marque d'Ankama. Les conditions d'utilisation du jeu n'autorisent officiellement aucun logiciel tiers.
