# Changelog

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
