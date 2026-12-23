# Astrolabe

Compagnon Windows pour Dofus 3 : il conseille ton équipement, ta classe, tes métiers et tes zones, et trace le chemin vers chaque Dofus. (Il s'appelait Couvée jusqu'à la version 1.4 : les mises à jour continuent toutes seules.)

- **Accueil** : les conseils du moment pour ton personnage (prochain objet, points à placer, donjon, métier, abonnement), l'Almanax et les prochaines quêtes.
- **Zones** : les quêtes triées par zone avec un pourcentage. Une zone peut être finie à 100 % avant de passer à la suivante ; Incarnam est proposée en premier aux débutants.
- **Dofus** : où tu en es, l'ordre conseillé, toutes les quêtes de chaque Dofus dans l'ordre, les objets et donjons à prévoir.
- **Stuff** : le meilleur équipement accessible à ton niveau selon ton élément et ton style, bonus de panoplie compris, dans quel ordre l'obtenir et comment.
- **Ma classe** : élément conseillé, répartition des points, sorts et rôles.
- **Métiers** : où récolter, quoi fabriquer pour monter, prochaines recettes.
- **Kamas** : ce qu'il manque pour payer ton mois d'abonnement, zones de combat et de récolte à ton niveau, offrandes de l'Almanax à préparer, calcul du gain d'une fabrication avec tes prix.
- **Carte** : les vraies cartes du jeu avec les quêtes à prendre, les donjons et les zaaps.
- **Guides** : des conseils par palier de niveau, et le guide intégré au jeu avec une recherche.
- **Analyse du personnage** : nom, classe, niveau, quêtes en cours et terminées sont lus dans la fenêtre du jeu, rien à recopier.
- **Suivi automatique** (au choix) : lit le chat et le niveau à l'écran avec l'OCR de Windows. Ni mémoire, ni réseau, ni clavier.

Les quêtes, cartes, images et polices sont lues sur ton PC, dans le jeu installé : ce dépôt n'en contient aucune. Le jeu n'indique pas quel dialogue appartient à quelle étape : Astrolabe le reconstitue à partir de l'ordre de ses textes, et affiche « Réponses possibles » quand l'ordre n'est pas certain.

Installation : `Couvee-Setup.exe` dans la [dernière version](https://github.com/Deccibel/couvee-dofus/releases/latest). Développement : `npm install`, `npm test`, `node scripts/check-places.js` (toutes les positions mènent à une vraie carte), `npx electron scripts/popup-test.js` (étapes et popup), `npx electron scripts/guide-test.js` (guide, avec Internet), `npm run dist:win`.

Installation : `Couvee-Setup.exe` dans la [dernière version](https://github.com/Deccibel/couvee-dofus/releases/latest). Développement : `npm install`, `npm test`, `npx electron scripts/shots.js` (tous les écrans, hors écran), `node scripts/check-places.js` (toutes les positions mènent à une vraie carte), `npm run dist:win`.

Projet de fan, sans lien avec Ankama. Dofus est une marque d'Ankama. Les conditions d'utilisation du jeu n'autorisent officiellement aucun logiciel tiers.
