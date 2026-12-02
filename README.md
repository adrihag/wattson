<p align="center"><img src="docs/wattson.png" width="170" alt="Wattson, le chat expert en véhicules électriques"></p>

# Wattson

> Ton chat expert en véhicules électriques : il garde un œil sur ta batterie, te le dit avec le sourire, et se laisse relooker.

Tableau de bord **local** pour suivre et piloter une voiture électrique du groupe Volkswagen (**Škoda, Volkswagen, Cupra/Seat, Audi**) depuis un PC Windows, via les mêmes services que l'appli du constructeur : charge en direct (puissance, ETA, coût de session), localisation, préchauffage et toutes les données disponibles.

Un seul fichier à lancer : **`Wattson.exe`**. Pas d'installation, pas de Python, pas de compte administrateur.

> Projet non officiel, sans lien avec Škoda, Volkswagen, Cupra, Seat ou Audi. Il utilise les mêmes services que les applis des constructeurs ; utilise-le à tes risques.

## Aperçu

*Captures en mode démo (données simulées). Thème sombre par défaut, thème clair en un clic.*

| | |
|---|---|
| ![Charge](docs/screenshots/charge-dark.png) | ![Atelier de Wattson](docs/screenshots/wattson-dark.png) |
| ![Climat](docs/screenshots/climat-dark.png) | ![Localisation](docs/screenshots/localisation-dark.png) |
| ![Véhicule](docs/screenshots/vehicule-dark.png) | ![Charge, thème clair](docs/screenshots/charge-light.png) |

L'interface change de couleur selon l'état de la voiture : vert au repos, ambre en charge, rouge sous 15 %.

## Wattson, ta mascotte

Wattson est un chat gris qui se tient sur ses pattes arrière et commente ce qui se passe dans une bulle : charge en cours, objectif atteint, batterie basse, commande envoyée… Ses yeux suivent ta souris. Sa queue se branche à une prise quand la voiture est branchée, il met une écharpe quand le chauffage tourne et des lunettes de soleil quand la clim souffle.

**L'atelier** (onglet *Wattson*) permet de le personnaliser :
- son prénom, son pelage (gris, noir, roux, blanc, crème, chocolat, bleu), son motif (uni, tigré, chaussettes, smoking), ses yeux ;
- ses lunettes, son chapeau (casque, casquette, bonnet, couronne), son collier ;
- sa façon de parler : *jovial* (par défaut), *expert* (chiffres et conseils) ou *sobre* (le strict minimum) ;
- la possibilité de le laisser se promener dans les autres onglets, ou de le garder dans son atelier.

Le look est enregistré avec tes autres données. Un bouton « Surprends-moi » tire une tenue au hasard.

Il a aussi quelques petits secrets. Indice : il aime qu'on le caresse, il n'aime pas qu'on lui touche le ventre, et il a une passion pour les points rouges.

## Marques prises en charge

| Marque | Appli à utiliser pour te connecter | Statut |
|---|---|---|
| **Škoda** | MySkoda | ✅ Testé en conditions réelles (Enyaq Coupé) |
| **Volkswagen** | We Connect | 🧪 Bêta : jamais testé sur une vraie voiture |
| **Cupra / Seat** | My CUPRA / My SEAT | 🧪 Bêta : idem |
| **Audi** | myAudi | 🧪 Bêta : idem |

Les marques bêta passent par la bibliothèque communautaire [CarConnectivity](https://github.com/tillsteinbach/CarConnectivity). Le code est couvert par des tests sur une voiture simulée, mais pas par un compte réel : **si ça ne marche pas chez toi, ouvre un ticket avec `enyaq.log`** (jamais ton mot de passe).

**Pas encore prises en charge**
- **Volvo** : l'API officielle existe, mais elle oblige chaque utilisateur à créer sa propre application sur le portail développeur Volvo (identifiant client, secret et clé d'API). C'est trop de friction pour une app « double-clic », donc écartée pour l'instant.
- **BMW / MINI** : la bibliothèque communautaire utilisée jusqu'ici est bloquée par BMW depuis fin septembre 2025. Le remplaçant officiel, BMW CarData, semble en lecture seule (pas de préchauffage) et demande une inscription personnelle. À réévaluer si l'accès s'ouvre.
- **Mercedes** : aucune bibliothèque fiable trouvée, et l'accès à l'API officielle pour un particulier n'est pas confirmé. En attente d'une voie fiable et testable.

Ce qui change selon la marque :
- **Les boutons dépendent de la voiture.** Le tableau de bord n'affiche que les commandes réellement proposées par le constructeur pour ton véhicule (par exemple, pas de « courant AC réduit » ni de sièges chauffants séparés chez VW).
- **Fréquence de mise à jour : 3 à 5 minutes** pour VW/Cupra/Seat/Audi (contre 20 secondes en charge pour Škoda). Les serveurs du groupe limitent fortement les requêtes ; aller plus vite risquerait de faire bloquer ton compte.
- **Véhicules électriques et hybrides rechargeables uniquement.** Une voiture thermique n'apparaît pas.
- **Pas de commandes protégées par un code (S-PIN)** : verrouillage et déverrouillage restent absents, pour toutes les marques.
- Un seul compte à la fois. Pour changer de marque : Compte → Se déconnecter, puis reconnecte-toi.

## Installation (3 étapes)

1. Télécharge `Wattson.exe` depuis la page [Releases](../../releases) et place-le où tu veux (Bureau, Documents…).
2. Double-clique dessus. Le tableau de bord s'ouvre dans ton navigateur et une icône apparaît près de l'horloge.
3. Choisis ta marque et connecte-toi avec le compte de l'appli de ton constructeur (le même que sur ton téléphone).

Le mot de passe est conservé dans le **Gestionnaire d'identifiants Windows**, jamais en clair sur le disque.

### Windows affiche « Windows a protégé votre ordinateur »
Normal : l'exécutable n'est pas signé numériquement (une signature coûte plusieurs centaines d'euros par an). Clique sur **Informations complémentaires → Exécuter quand même**. Tu peux vérifier l'intégrité du fichier avec le fichier `.sha256` publié à côté :

```powershell
(Get-FileHash .\Wattson.exe -Algorithm SHA256).Hash   # doit correspondre au contenu du .sha256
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

Tout est dans `%APPDATA%\Wattson\` (colle ce chemin dans l'Explorateur) :

| Fichier | Rôle |
|---|---|
| `data\enyaq.db` | Historique + look de Wattson (SQLite) : sessions, positions, relevés, audit |
| `data\enyaq.log` | Journal technique, à joindre en cas de bug |
| `data\vag-<marque>-tokens.json` | Jeton de session VW/Cupra/Audi (évite de se reconnecter à chaque lancement) ; supprimé à la déconnexion |
| `.env` | Réglages (voir ci-dessous), créé à la première connexion |

Si tu viens de la version précédente (dossier `EnyaqMonitor`), tes données sont copiées automatiquement au premier lancement et l'ancien dossier n'est pas supprimé. Ton mot de passe enregistré et l'option « Démarrer avec Windows » sont conservés.

Pour tout effacer : quitte l'app, supprime ce dossier et l'entrée « enyaq-monitor » du Gestionnaire d'identifiants Windows. Le bouton de déconnexion du tableau de bord efface aussi le compte enregistré.

## Réglages (optionnels)

Crée ou édite `%APPDATA%\Wattson\.env` (une ligne `CLE=valeur`), puis relance l'app.

| Clé | Défaut | Rôle |
|---|---|---|
| `BRAND` | skoda | `skoda`, `volkswagen`, `cupra` ou `audi` (réglé par l'écran de connexion) |
| `SKODA_EMAIL` / `SKODA_VIN` | — | Compte et numéro de série, pour toutes les marques (noms historiques) ; en général rien à écrire à la main |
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
- Tes identifiants ne sont envoyés qu'aux serveurs de ton constructeur (MySkoda, We Connect, My CUPRA/SEAT, myAudi). La carte charge Leaflet (unpkg) et des tuiles CARTO/OpenStreetMap : ces services voient la zone affichée.
- Pas de télémétrie.

## Dépannage

| Symptôme | Piste |
|---|---|
| Rien ne se passe au double-clic | Cherche l'icône sous la flèche **^**. L'app tourne peut-être déjà ; consulte `enyaq.log` |
| « Connexion refusée » | Vérifie-le sur l'appli de ton constructeur ; accepte les nouvelles conditions d'utilisation si elle te le demande. Vérifie aussi la marque choisie |
| Icône grise « ? » | Pas de connexion au constructeur ; l'app réessaie seule |
| VW/Cupra/Audi : « trop de requêtes » | Le constructeur a limité ton compte ; l'app attend 15 minutes puis réessaie. Évite de relancer l'app en boucle |
| Un bouton manque | Le constructeur ne propose pas cette commande pour ton véhicule |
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
.\build.ps1                             # tests, puis dist\Wattson.exe + .sha256
```

Architecture : `enyaq/sources.py` (MySkoda + MQTT, démo), `vag.py` (VW/Cupra/Seat/Audi via CarConnectivity, capacités déduites des commandes de la voiture), `brands.py` (marques), `hub.py` (état, événements), `store.py` (SQLite), `alerts.py` + `notify.py` (notifications), `tray.py` (icône), `autostart.py`, `app.py` (FastAPI, SSE), `static/` (interface en JS pur). Depuis les sources, données et `.env` restent dans le dossier du projet (ou `ENYAQ_HOME` s'il est défini) ; l'exe, lui, utilise `%APPDATA%\Wattson`.

Vérifier le packaging sans compte : `Wattson.exe --selftest fichier.txt` écrit `ok` si les connecteurs de toutes les marques sont embarqués.

**Version vitrine** (démo statique avec des données simulées, sans serveur) : `python tools/build_showcase.py` produit `dist-showcase/wattson/` (la vraie interface, avec une fausse API qui tourne dans le navigateur). `tools/deploy_showcase.ps1` l'envoie en FTP (serveur et identifiant dans `tools/deploy.local.json`, non versionné, ou variables `WATTSON_FTP_HOST` / `WATTSON_FTP_USER`) : il demande le mot de passe (jamais enregistré), regarde l'état du serveur, sauvegarde l'existant, envoie fichier par fichier et relit chaque fichier pour le vérifier.

Publier une version : mettre à jour `__version__` (`enyaq/__init__.py`) et le [CHANGELOG](CHANGELOG.md), lancer `.\build.ps1`, créer le tag `vX.Y.Z` puis la release avec l'exe et son `.sha256`.
