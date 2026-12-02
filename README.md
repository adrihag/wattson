# Enyaq Monitor

Tableau de bord **local** pour suivre et piloter une Škoda Enyaq depuis un PC Windows, via l'API MySkoda : charge en direct (puissance, ETA, coût de session), localisation, préchauffage, et toutes les données de l'appli MySkoda.

Un seul fichier à lancer : **`EnyaqMonitor.exe`**. Pas d'installation, pas de Python, pas de compte administrateur.

> Projet non officiel, sans lien avec Škoda Auto. Il utilise la même API que l'appli MySkoda ; utilise-le à tes risques.

## Aperçu

*Captures en mode démo (données simulées).*

| | |
|---|---|
| ![Charge](docs/screenshots/charge-light.png) | ![Charge, thème sombre](docs/screenshots/charge-dark.png) |
| ![Climat](docs/screenshots/climat-light.png) | ![Localisation](docs/screenshots/localisation-light.png) |
| ![Véhicule](docs/screenshots/vehicule-light.png) | ![Historique](docs/screenshots/historique-light.png) |

## Installation (3 étapes)

1. Télécharge `EnyaqMonitor.exe` depuis la page [Releases](../../releases) et place-le où tu veux (Bureau, Documents…).
2. Double-clique dessus. Le tableau de bord s'ouvre dans ton navigateur et une icône apparaît près de l'horloge.
3. Connecte-toi avec ton compte MySkoda (le même que sur ton téléphone).

Le mot de passe est conservé dans le **Gestionnaire d'identifiants Windows**, jamais en clair sur le disque.

### Windows affiche « Windows a protégé votre ordinateur »
Normal : l'exécutable n'est pas signé numériquement (une signature coûte plusieurs centaines d'euros par an). Clique sur **Informations complémentaires → Exécuter quand même**. Tu peux vérifier l'intégrité du fichier avec le fichier `.sha256` publié à côté :

```powershell
(Get-FileHash .\EnyaqMonitor.exe -Algorithm SHA256).Hash   # doit correspondre au contenu du .sha256
```

Certains antivirus se méfient des exécutables créés avec PyInstaller. Le code source complet est dans ce dépôt, tu peux reconstruire l'exe toi-même (voir plus bas).

## Icône de la zone de notification

Windows 11 range les nouvelles icônes sous la flèche **^** : fais-la glisser vers la barre pour la garder visible.

| Aspect | Signification |
|---|---|
| Vert avec le % | Batterie normale |
| Orange avec un éclair | En charge |
| Rouge | Batterie sous 15 % |
| Gris « ? » | Connexion à MySkoda perdue ou connexion requise |
| Point orange / bleu en haut à droite | Préchauffage / climatisation en cours |

Survol : `47 % · en charge 5.6 kW · fin vers 20:30`. Clic gauche : ouvre le tableau de bord. Clic droit : menu.

- **Notifications Windows** : alerte tous les 10 % de charge, à la fin de la charge, si elle s'interrompt, au début/à la fin d'un préchauffage.
- **Démarrer avec Windows** : lance l'app silencieusement à l'ouverture de session (entrée de démarrage de ton compte, aucun droit admin). Décocher pour la retirer. Si tu déplaces l'exe, décoche puis recoche.
- **Quitter** : arrête l'app. Fermer l'onglet du navigateur ne l'arrête pas, c'est voulu : elle continue d'enregistrer ta charge.

Relancer l'exe alors qu'il tourne déjà ne crée pas de seconde copie : cela ouvre simplement le tableau de bord.

## Ce que fait le tableau de bord

| Onglet | Contenu |
|---|---|
| Charge | Niveau, puissance, ETA, session (kWh, coût), courbe ; démarrer/arrêter, limite de charge, courant réduit, soin de la batterie |
| Climat | État, températures, sièges, vitres ; **préchauffage** (température, sièges, dégivrage), arrêt, clim sans prise / au déverrouillage |
| Localisation | Carte, adresse, historique des positions |
| Véhicule | Ouvrants, verrouillage, connexion, santé, voyants, entretien, logiciel, trajets, équipements ; réveil du véhicule |
| Historique | Sessions de charge enregistrées, historique MySkoda |
| Tout MySkoda | Toutes les réponses brutes de l'API, en vue lisible ou JSON |
| Journal | Notifications, événements en direct, audit des commandes envoyées |

Certaines données dépendent de ton modèle : un endpoint indisponible pour ta voiture, ou en erreur côté Škoda, est simplement ignoré.

## Où sont mes données ?

Tout est dans `%APPDATA%\EnyaqMonitor\` (colle ce chemin dans l'Explorateur) :

| Fichier | Rôle |
|---|---|
| `data\enyaq.db` | Historique (SQLite) : sessions, positions, relevés, audit |
| `data\enyaq.log` | Journal technique, à joindre en cas de bug |
| `.env` | Réglages (voir ci-dessous), créé à la première connexion |

Pour tout effacer : quitte l'app, supprime ce dossier et l'entrée « enyaq-monitor » du Gestionnaire d'identifiants Windows. Le bouton de déconnexion du tableau de bord efface aussi le compte enregistré.

## Réglages (optionnels)

Crée ou édite `%APPDATA%\EnyaqMonitor\.env` (une ligne `CLE=valeur`), puis relance l'app.

| Clé | Défaut | Rôle |
|---|---|---|
| `SKODA_VIN` | auto | Numéro de série, si tu as plusieurs véhicules |
| `BATTERY_KWH` | 77 | Capacité utile : 77 (Enyaq 80/85), 58 (Enyaq 60) |
| `PRICE_EUR_KWH` | 0.25 | Prix du kWh pour le coût des sessions |
| `GRID_VOLTAGE` | 230 | Tension secteur (calcul de l'ampérage) |
| `NOTIFY` / `NOTIFY_STEP` | 1 / 10 | Notifications Windows, pas en % |
| `TRAY` | 1 | `0` pour désactiver l'icône |
| `CARTO_KEY` | vide | Clé [CARTO](https://carto.com) pour des tuiles de carte plus jolies (sinon OpenStreetMap) |
| `PORT` | 8765 | Port local du tableau de bord |
| `DEMO` | 0 | `1` : données simulées, sans compte (pour essayer) |
| `POLL_CHARGING_S` / `POLL_IDLE_S` / `POLL_CLIMATE_S` / `POLL_SLOW_S` | 20 / 120 / 60 / 900 | Fréquence d'interrogation en secondes |

## Sécurité et vie privée

- L'app n'écoute que sur `127.0.0.1` : elle n'est pas joignable depuis le réseau. Ne change pas `HOST`, elle peut commander ta voiture.
- Protection contre les pages web malveillantes : contrôle du Host et de l'Origin, jeton par lancement sur toute commande.
- Commandes en liste blanche, paramètres validés, fréquence limitée, journal d'audit.
- **Pas de verrouillage/déverrouillage** ni d'action protégée par le S-PIN : volontairement absent.
- Tes identifiants ne sont envoyés qu'aux serveurs MySkoda. La carte charge Leaflet (unpkg) et des tuiles CARTO/OpenStreetMap : ces services voient la zone affichée.
- Pas de télémétrie.

## Dépannage

| Symptôme | Piste |
|---|---|
| Rien ne se passe au double-clic | Cherche l'icône sous la flèche **^**. L'app tourne peut-être déjà ; consulte `enyaq.log` |
| « Mot de passe invalide » | Vérifie-le sur l'appli MySkoda ; accepte les conditions d'utilisation si l'appli te le demande |
| Icône grise « ? » | Pas de connexion à MySkoda ; l'app réessaie seule |
| Commande « envoyée, confirmation en attente » | La voiture est endormie ou hors réseau ; réessaie, ou utilise « Réveil » dans l'onglet Véhicule |
| Port déjà utilisé | Mets `PORT=8766` dans `.env` |
| Certains encarts vides | Škoda ne fournit pas ces données pour ton modèle, ou son serveur est en erreur (visible dans « Tout MySkoda ») |

## Développement

Python 3.14, Windows.

```powershell
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt pyinstaller pytest
.venv\Scripts\python run.py --open      # lancer depuis les sources
.venv\Scripts\python -m pytest -q       # tests
.\build.ps1                             # tests, puis dist\EnyaqMonitor.exe + .sha256
```

Architecture : `enyaq/sources.py` (API MySkoda + MQTT, sondage), `hub.py` (état, événements), `store.py` (SQLite), `alerts.py` + `notify.py` (notifications), `tray.py` (icône), `autostart.py`, `app.py` (FastAPI, SSE), `static/` (interface en JS pur). Depuis les sources, données et `.env` restent dans le dossier du projet ; l'exe, lui, utilise `%APPDATA%\EnyaqMonitor`.

Publier une version : mettre à jour `__version__` (`enyaq/__init__.py`) et le [CHANGELOG](CHANGELOG.md), lancer `.\build.ps1`, créer le tag `vX.Y.Z` puis la release avec l'exe et son `.sha256`.
