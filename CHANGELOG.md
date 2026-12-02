# Changelog

## 2.0.0 — 2026-12-02

### Nouveau nom : Wattson, avec sa mascotte
- L'app s'appelle désormais **Wattson** (fichier `Wattson.exe`) : un chat gris expert en véhicules électriques.
- Wattson se tient debout, respire, cligne des yeux, agite la queue ; **ses yeux suivent la souris** ; une **bulle** montre ce qu'il dit (charge, objectif atteint, batterie basse, commandes, conseils).
- Humeurs et poses : normal, content, en charge (queue branchée), inquiet, endormi, amoureux, cool, surpris ; écharpe quand le chauffage tourne, lunettes de soleil quand la clim souffle.
- **Atelier de Wattson** (onglet *Wattson*) : prénom, pelage, motif, yeux, lunettes, chapeau, collier, façon de parler (jovial, expert, sobre), promenade dans les autres onglets, tenue au hasard. Enregistré avec les données.
- Quelques petits secrets à découvrir.
- Nouveau logo, favicon, icône de l'exe et icône de la zone de notification (avec des oreilles).

### Corrigé
- Animation du chauffage et de la clim refaite : lueur dans l'habitacle, ondes de chaleur fines ou flocons discrets (à la place de vapeurs floues). Un badge de température démesuré a aussi été corrigé.

### Migration
- Les données du dossier `%APPDATA%\EnyaqMonitor` sont copiées vers `%APPDATA%\Wattson` au premier lancement (l'ancien dossier reste en place). Le mot de passe enregistré et l'entrée « Démarrer avec Windows » sont conservés.

## 1.2.0 — 2026-12-02

### Refonte visuelle « cockpit nocturne »
- Thème sombre par défaut (le thème clair reste disponible), cartes en verre dépoli, gros chiffres, typographie plus fine.
- La couleur d'accent suit l'état de la voiture : repos, charge, préchauffage, clim, batterie faible, hors ligne.
- Héros : pourcentage géant animé, voiture redessinée (coupé SUV) qui se remplit selon la batterie, particules d'énergie en charge.
- Jeu d'icônes SVG intégré à la place des emojis de structure (les emojis restent dans les phrases, pour le ton).
- Anneau de batterie lumineux, carte sombre, interface adaptée au mobile, mouvement qui respecte « réduire les animations ».
- Un clic sur la voiture la fait sauter, avec un petit message.
- Favicon.

## 1.1.0 — 2026-12-02

### Ajouté
- **Volkswagen, Cupra/Seat et Audi** (en plus de Škoda) via CarConnectivity : charge, climat/préchauffage, position, ouvrants, kilométrage, toutes les données brutes.
- Choix de la marque sur l'écran de connexion ; libellés adaptés (We Connect, My CUPRA/SEAT, myAudi).
- Le tableau de bord n'affiche que les commandes réellement proposées par la voiture (capacités).
- `EnyaqMonitor.exe --selftest fichier.txt` : contrôle du packaging.
- Variable `ENYAQ_HOME` pour déplacer le dossier de données.

### À savoir
- Les marques autres que Škoda sont en **bêta** : testées sur une voiture simulée uniquement, pas sur un vrai compte.
- Mise à jour toutes les 3 à 5 minutes pour ces marques (limites des serveurs du groupe).
- Un jeton de session `vag-<marque>-tokens.json` est conservé dans le dossier de données ; il est supprimé à la déconnexion.

## 1.0.0 — 2026-12-02

Première version publiée : exécutable Windows autonome.

### Ajouté
- `EnyaqMonitor.exe` : un seul fichier, sans Python ni installation ; données dans `%APPDATA%\EnyaqMonitor`.
- Page de connexion MySkoda (mot de passe dans le Gestionnaire d'identifiants Windows).
- Charge en direct : niveau, puissance, ETA, coût et énergie de session, courbes ; historique des sessions.
- Commandes : démarrage/arrêt de charge, limite, courant réduit, soin de la batterie, préchauffage (température, sièges, dégivrage), climatisation, réveil.
- Localisation : carte et historique des positions.
- Toutes les données MySkoda, affichées en français (vue lisible ou brute).
- Notifications Windows (tous les 10 %, fin de charge, interruption, préchauffage).
- Icône de zone de notification : batterie en direct, état de charge, menu avec « Notifications Windows » et « Démarrer avec Windows ».
- Mode démo (`DEMO=1`).

### Sécurité
- Écoute locale uniquement, contrôle Host/Origin, jeton par lancement, commandes en liste blanche avec audit.
- Pas de verrouillage/déverrouillage (S-PIN).

### Limites connues
- Seul l'Enyaq Coupé de l'auteur a été testé en conditions réelles ; les commandes de climatisation n'ont été validées qu'en mode démo.
- Les endpoints Škoda « minuteries de départ » et « historique de charge » renvoient parfois une erreur 500 côté serveur.
- Klaxon/phares absents : non pris en charge par le véhicule testé.
- Exécutable non signé : avertissement SmartScreen au premier lancement.
