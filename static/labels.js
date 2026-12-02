'use strict';
/* Human-readable layer over MySkoda's raw API slugs: French labels, units, translated enum values. */

const escH = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/* ---------- endpoints (names shown in the "en détail" tab) ---------- */
const ENDPOINTS = {
  charging: ['🔌', 'Charge'], air_conditioning: ['❄️', 'Climatisation'], status: ['🔒', 'État du véhicule'],
  connection_status: ['📶', 'Connexion'], driving_range: ['🛣️', 'Autonomie'], positions: ['📍', 'Position'],
  parking_position: ['🅿️', 'Stationnement'], health: ['🩺', 'Santé'], maintenance: ['🔧', 'Entretien & garage'],
  maintenance_report: ['🛠️', "Rapport d'entretien"], info: ['🪪', 'Fiche véhicule'], vehicle_renders: ['🖼️', 'Photos'],
  vehicle_equipment: ['🧰', 'Équipements'], software_update_status: ['💾', 'Logiciel'], departure_timers: ['⏰', 'Départs programmés'],
  auxiliary_heating: ['🔥', 'Chauffage auxiliaire'], charging_profiles: ['📋', 'Profils de charge'],
  trip_statistics: ['🗓️', 'Statistiques de trajets'], single_trips: ['🛤️', 'Trajets détaillés'],
  charging_history: ['🗂️', 'Historique de charge'], driving_score: ['🏁', 'Score de conduite'],
  carconnectivity: ['🧬', 'Toutes les données du véhicule'],
};

/* ---------- field labels (leaf keys and section keys) ---------- */
const KEYS = {
  acceleration: 'Accélération', acceleration_bonus: 'Bonus accélération', ad_blue_range: 'Autonomie AdBlue', address: 'Adresse',
  air_conditioning_at_unlock: 'Clim au déverrouillage', air_conditioning_without_external_power: 'Clim sans prise',
  arrival_state_of_charge_in_percent: "Batterie à l'arrivée", arrival_time: "Heure d'arrivée", auto_unlock_plug_when_charged: 'Déverrouillage auto de la prise',
  available_charge_modes: 'Modes de charge disponibles', average_consumption: 'Consommation moyenne', average_consumption_bonus: 'Bonus consommation',
  average_electric_consumption: 'Conso. électrique moyenne', average_fuel_consumption: 'Conso. carburant moyenne', average_speed_in_kmph: 'Vitesse moyenne',
  battery_protection_limit_on: 'Protection de la batterie', battery_support: 'Soutien batterie', body: 'Carrosserie', bonnet: 'Capot',
  braking: 'Freinage', braking_bonus: 'Bonus freinage', brand: 'Marque', capacity: 'Capacité', capacity_in_liters: 'Cylindrée',
  captured_at: 'Relevé le', car_captured_timestamp: 'Relevé par la voiture le', car_type: 'Motorisation', category: 'Catégorie',
  charge_power_in_kw: 'Puissance de charge', charge_type: 'Type de charge', charged_here: 'Rechargé ici', charger_connection_state: 'Prise',
  charger_lock_state: 'Verrouillage de la prise', charging_care_mode: 'Mode soin batterie', charging_rate_in_kilometers_per_hour: 'Vitesse de charge',
  city: 'Ville', coordinates: 'Coordonnées', cost: 'Coût', country: 'Pays', country_code: 'Code pays', current_fuel_level_in_percent: 'Niveau de carburant',
  current_soc_in_percent: 'Batterie', current_software_version: 'Version installée', current_vehicle_position_profile: 'Profil de position',
  customer_service: 'Service client', date: 'Date', departure_state_of_charge_in_percent: 'Batterie au départ', departure_time: 'Heure de départ',
  device_platform: 'Plateforme', distance_to_next_waypoint_in_km: "Distance jusqu'à l'étape", doors: 'Portes', doors_locked: 'Portes verrouillées',
  driving_time_in_min: 'Temps de conduite', duration_in_seconds: 'Durée', electric_consumption: 'Conso. électrique', email: 'Email', enabled: 'Activé',
  end: 'Fin', end_battery_state_of_charge_in_percent: "Batterie à l'arrivée", end_location_name: "Lieu d'arrivée", end_mileage_in_km: "Compteur à l'arrivée",
  end_time: 'Heure de fin', end_time_utc: 'Heure de fin (UTC)', ends_at: 'Se termine à', energy_level: 'Énergie', energy_level_bonus: 'Bonus énergie',
  engine_type: 'Type de moteur', errors: 'Erreurs', estimated_date_time_to_reach_target_temperature: 'Température atteinte vers',
  excessive_trip: 'Longs trajets', excessive_trip_bonus: 'Bonus longs trajets', exterior_colour: 'Couleur extérieure',
  favorable_conditions: 'Conditions favorables', favorable_conditions_bonus: 'Bonus conditions', formatted_address: 'Adresse',
  front: 'Avant', front_left: 'Avant gauche', front_right: 'Avant droit', has_vehicle_reported_values: 'Valeurs fournies par la voiture',
  heater_source: 'Source de chauffe', height: 'Hauteur', house_number: 'N°', icon: 'Icône', id: 'Identifiant', ignition_on: 'Contact mis',
  in_flow: 'Fluidité', in_flow_bonus: 'Bonus fluidité', in_motion: 'En mouvement', inspection_due_in_days: 'Prochaine inspection',
  inspection_due_in_km: 'Prochaine inspection', is_short_trip: 'Trajet court', is_vehicle_in_saved_location: 'Dans un lieu enregistré',
  last_calculation_date: 'Dernier calcul', latitude: 'Latitude', longitude: 'Longitude', length: 'Longueur', license_plate: 'Plaque',
  lights: 'Feux', location_name: 'Lieu', locked: 'Verrouillée', main: 'Score global', main_bonus: 'Bonus global',
  manufacturing_date: 'Date de fabrication', mastered: 'Maîtrisé', mastered_total: 'Total maîtrisé', max_charge_current_ac: 'Courant de charge AC',
  max_charging_power: 'Puissance de charge max', max_score: 'Score maximum', mileage_in_km: 'Kilométrage', model: 'Modèle', model_year: 'Année modèle',
  name: 'Nom', oil_service_due_in_days: 'Prochain service', oil_service_due_in_km: 'Prochain service', order: 'Ordre',
  outside_temperature: 'Température extérieure', overall_average_electric_consumption: 'Conso. électrique moyenne',
  overall_average_mileage_in_km: 'Distance moyenne', overall_average_speed_in_kmph: 'Vitesse moyenne', overall_average_travel_time_in_min: 'Durée moyenne',
  overall_cost: 'Coût total', overall_mileage: 'Distance totale', overall_mileage_in_km: 'Distance totale', overall_travel_time_in_min: 'Temps au volant',
  partner_number: 'N° de partenaire', period_end: "Jusqu'à", period_start: 'À partir de', phone: 'Téléphone', power: 'Puissance',
  preferred_channel: 'Canal préféré', preferred_charge_mode: 'Mode de charge préféré', priority: 'Priorité', rear: 'Arrière',
  release_notes_url: 'Notes de version', reliable_lock_status: 'Verrouillage fiable', remaining_cruising_range_in_meters: 'Autonomie restante',
  remaining_range_in_km: 'Autonomie restante', remaining_time_to_fully_charged_in_minutes: 'Temps avant charge complète',
  secondary_engine_range: 'Moteur secondaire', selected_days: 'Jours', service_activated: 'Service activé',
  short_trip_threshold_in_km: 'Seuil de trajet court', short_trip_threshold_in_mi: 'Seuil de trajet court', software_version: 'Version logicielle',
  start: 'Début', start_battery_state_of_charge_in_percent: 'Batterie au départ', start_location_name: 'Lieu de départ',
  start_mileage_in_km: 'Compteur au départ', start_mode: 'Mode de démarrage', start_time: 'Heure de début', start_time_utc: 'Heure de début (UTC)',
  state: 'État', state_of_charge_in_percent: 'Batterie', status: 'Statut', steering_wheel_position: 'Position du volant', street: 'Rue',
  sunroof: 'Toit ouvrant', system_code: 'Code système', system_model_id: 'ID du modèle', target_state_of_charge_in_percent: 'Objectif de charge',
  temperature_value: 'Température', text: 'Message', time: 'Heure', timestamp: 'Dernière synchro', title: 'Titre', total_range_in_km: 'Autonomie totale',
  travel_time_in_min: 'Temps de trajet', trim_level: 'Finition', trip_ids: 'Identifiants de trajets', trunk: 'Coffre', type: 'Type',
  unit_in_car: 'Unité dans la voiture', unreachable: 'Injoignable', unspecified: 'Non spécifié', update_status: 'État de mise à jour', url: 'Lien',
  vehicle_type: 'Type de véhicule', view_point: 'Vue', view_type: 'Vue', vin: 'VIN', width: 'Largeur', window_heating_enabled: 'Dégivrage vitres activé',
  windows: 'Fenêtres', workshop_mode_enabled: 'Mode atelier', zip_code: 'Code postal',
  /* section keys */
  specification: 'Fiche technique', engine: 'Moteur', battery: 'Batterie', exterior_dimensions: 'Dimensions', gearbox: 'Boîte de vitesses',
  settings: 'Réglages', setting: 'Réglage', capabilities: 'Fonctions du véhicule', detailed_statistics: 'Détail par jour',
  daily_score: "Score d'aujourd'hui", weekly_score: 'Score de la semaine', monthly_score: 'Score du mois', quarterly_score: 'Score du trimestre',
  primary_engine_range: 'Moteur principal', preferred_service_partner: 'Garage préféré', opening_hours: "Horaires d'ouverture",
  opening_times: 'Plages horaires', predictive_maintenance: 'Maintenance prédictive', contact: 'Contact', location: 'Position',
  service_partner: 'Garage', seat_heating_activated: 'Sièges chauffants', window_heating_state: 'Dégivrage des vitres',
  target_temperature: 'Température cible', periods: 'Périodes', sessions: 'Sessions', waypoints: 'Étapes', overall: 'Vue globale',
  detail: 'Détail', timers: 'Programmations', positions: 'Positions', parking_position: 'Stationnement', gps_coordinates: 'Coordonnées GPS',
  maintenance_report: "Rapport d'entretien", camping_mode: 'Mode camping', composite_renders: 'Photos composées', renders: 'Photos',
  layers: 'Calques', warning_lights: 'Voyants', defects: 'Défauts', equipment: 'Équipements', daily_trips: 'Trajets du jour', trips: 'Trajets',
  statuses: 'Restrictions', time_to_next_waypoint_in_min: "Temps jusqu'à l'étape",
};

const WORDS = {soc: 'SoC', ac: 'AC', dc: 'DC', kw: 'kW', kwh: 'kWh', km: 'km', id: 'ID', vin: 'VIN', url: 'lien', utc: 'UTC', gps: 'GPS', mi: 'mi', ev: 'VE'};
const UNIT_SUFFIX = /_in_(percent|km|kw|kwh|min|minutes|meters|days|kmph|seconds|mi|liters|kilometers_per_hour)$/;
const capFirst = s => s.charAt(0).toUpperCase() + s.slice(1);
const autoLabel = k => capFirst(k.replace(UNIT_SUFFIX, '').split('_').map(w => WORDS[w] ?? w).join(' '));
const labelOf = k => KEYS[k] ?? autoLabel(k);

/* ---------- translated enum values ---------- */
const ENUM = {
  CHARGING: 'En charge', READY_FOR_CHARGING: 'Prête à charger', CONNECT_CABLE: 'Câble non branché', CONSERVING: 'Maintien',
  CHARGING_INTERRUPTED: 'Charge interrompue', CHARGING_ERROR: 'Erreur de charge', ERROR: 'Erreur',
  UPDATE_AVAILABLE: 'Mise à jour disponible', UP_TO_DATE: 'À jour', ACTIVATED: 'Activé', DEACTIVATED: 'Désactivé', ACTIVE: 'Actif', INACTIVE: 'Inactif',
  ON: 'Activé', OFF: 'Éteint', YES: 'Oui', NO: 'Non', CLOSED: 'Fermé', OPEN: 'Ouvert', LOCKED: 'Verrouillé', UNLOCKED: 'Déverrouillé',
  CONNECTED: 'Branchée', DISCONNECTED: 'Débranchée', UNSUPPORTED: 'Non disponible', UNKNOWN: 'Inconnu', INVALID: 'Invalide',
  ELECTRIC: 'Électrique', ELECTRIC_ENGINE: 'Moteur électrique', MAXIMUM: 'Maximum', REDUCED: 'Réduit', MANUAL: 'Manuel', TIMER: 'Programmé',
  PREFERRED_CHARGING_TIMES: 'Heures préférées', ONLY_OWN_CURRENT: 'Courant propre seulement', OTHER: 'Autre', AC: 'Courant alternatif (AC)',
  DC: 'Courant continu (DC)', LEFT: 'Gauche', RIGHT: 'Droite', HOME: 'Domicile', REAL: 'Réel', VEHICLE: 'Véhicule', CELSIUS: '°C',
  COMFORT: 'Confort', PERMANENT: 'Permanent', ONE_OFF: 'Une fois', COOLING: 'Rafraîchit', HEATING: 'Chauffe', VENTILATION: 'Ventile',
  MONDAY: 'Lundi', TUESDAY: 'Mardi', WEDNESDAY: 'Mercredi', THURSDAY: 'Jeudi', FRIDAY: 'Vendredi', SATURDAY: 'Samedi', SUNDAY: 'Dimanche',
  EXTERIOR_SIDE: 'Extérieur, côté', EXTERIOR_FRONT: 'Extérieur, avant', EXTERIOR_REAR: 'Extérieur, arrière', INTERIOR_FRONT: 'Intérieur, avant',
  INTERIOR_SIDE: 'Intérieur, côté', INTERIOR_BOOT: 'Intérieur, coffre', MAIN: 'Vue principale',
  CHARGING_LIGHT: 'Charge (clair)', CHARGING_DARK: 'Charge (sombre)', PLUGGED_IN_LIGHT: 'Branchée (clair)', PLUGGED_IN_DARK: 'Branchée (sombre)',
  /* capabilities */
  ACCESS: 'Accès', ASSISTANCE: 'Assistance', AUTOMATION: 'Automatisation', BATTERY_CHARGING_CARE: 'Soin de la batterie', BATTERY_SUPPORT: 'Soutien batterie',
  BRAKE: 'Freins', CAMPING_MODE: 'Mode camping', CHARGE_MODE_SELECTION: 'Choix du mode de charge', CHARGING_MEB: 'Charge (plateforme MEB)',
  CHARGING_PROFILES: 'Profils de charge', CHARGING_PROFILES_CREATE: 'Création de profils de charge', CHARGING_STATIONS: 'Bornes de recharge',
  DEALER_APPOINTMENT: 'Rendez-vous concession', DESTINATIONS: 'Destinations', DRIVING_SCORE_WITH_BONUS: 'Score de conduite (bonus)',
  E_PRIVACY: 'Confidentialité', EV_ROUTE_PLANNING: 'Itinéraires pour VE', EV_SERVICE_BOOKING: 'Réservation de service VE',
  EXTENDED_CHARGING_SETTINGS: 'Réglages de charge avancés', FLEET_SUPPORTED: 'Compatible flottes', GUEST_USER_MANAGEMENT: 'Utilisateurs invités',
  LIGHTING: 'Éclairage', MAP_UPDATE: 'Mise à jour des cartes', MEASUREMENTS: 'Mesures', ONLINE_REMOTE_UPDATE: 'Mise à jour à distance',
  ONLINE_SPEECH_GPS: 'GPS à commande vocale', OUTSIDE_TEMPERATURE: 'Température extérieure', PARKING_INFORMATION: 'Infos de stationnement',
  PARKING_POSITION: 'Position de stationnement', PAY_TO_PARK: 'Paiement du stationnement', PLUG_AND_CHARGE: 'Plug & Charge',
  POI_SEARCH: "Recherche de points d'intérêt", POWERPASS_TARIFFS: 'Tarifs PowerPass', PREDICTIVE_MAINTENANCE: 'Maintenance prédictive',
  PREDICTIVE_WAKE_UP: 'Réveil prédictif', READINESS: 'Disponibilité', ROADSIDE_ASSISTANT: 'Assistance routière', ROUTE_IMPORT: "Import d'itinéraires",
  ROUTE_PLANNING_10_CHARGERS: 'Itinéraire (10 bornes)', ROUTING: 'Navigation', SERVICE_PARTNER: 'Garage partenaire', STATE: 'État',
  SUBSCRIPTIONS: 'Abonnements', TIRE: 'Pneus', TRAFFIC_INFORMATION: 'Info trafic', TRIP_STATISTICS_MEB: 'Statistiques de trajets',
  UNAVAILABILITY_STATUSES: 'Indisponibilités', VEHICLE_HEALTH_INSPECTION: 'Inspection de santé', VEHICLE_HEALTH_WARNINGS: 'Alertes de santé',
  VEHICLE_SERVICES_BACKUPS: 'Sauvegardes des services', VEHICLE_WAKE_UP_TRIGGER: 'Déclencheur de réveil', WARNING_LIGHTS: 'Voyants',
  WINDOW_HEATING: 'Dégivrage des vitres', AIR_CONDITIONING: 'Climatisation', AIR_CONDITIONING_SAVE_AND_ACTIVATE: 'Clim : enregistrer et activer',
  AIR_CONDITIONING_SMART_SETTINGS: 'Clim : réglages intelligents', AIR_CONDITIONING_TIMERS: 'Clim : programmations',
  LAURA_INITIAL_PROMPTS_BEV: 'Assistant vocal (Laura)',
  /* codes & acronyms that must not be "humanized" into odd words */
  WCAR: 'WCAR', CUBIC: 'Cubic', DIGICERT: 'DigiCert', BEL: 'Belgique', FRA: 'France', LUX: 'Luxembourg', DEU: 'Allemagne', NLD: 'Pays-Bas',
  CHE: 'Suisse', ITA: 'Italie', ESP: 'Espagne', GBR: 'Royaume-Uni',
};
function enumLabel(v) {
  if (v == null) return '—';
  const s = String(v);
  if (ENUM[s]) return ENUM[s];
  if (s.startsWith('UNMODIFIED_')) return enumLabel(s.slice(11)) + " (d'origine)";
  return capFirst(s.toLowerCase().split('_').join(' '));
}
const STATE_LABEL = {CHARGING: 'En charge', READY_FOR_CHARGING: 'Prête à charger', CONNECT_CABLE: 'Non branchée', CONSERVING: 'Maintien',
  CHARGING_INTERRUPTED: 'Charge interrompue', CHARGING_ERROR: 'Erreur de charge', ERROR: 'Erreur', UNKNOWN: 'État inconnu'};
const stateLabel = s => STATE_LABEL[s] ?? enumLabel(s);

/* ---------- MQTT events (class names -> sentences) ---------- */
const EVENTS = {
  ChangeSoc: 'Niveau de batterie mis à jour', ChargingStatusChanged: 'État de charge modifié', ChargingCompleted: 'Charge terminée',
  ChangeRemainingTime: 'Temps restant mis à jour', ChangeChargeMode: 'Mode de charge modifié', ChargingError: 'Erreur de charge',
};
function eventText(t) {
  const m = /^([A-Za-z]+): ?([\s\S]*)$/.exec(t);
  if (!m) return escH(t);
  const name = m[1].replace(/^(ServiceEvent|OperationEvent|AccountEvent|VehicleEvent|Event)/, '');
  const nice = EVENTS[name] ?? capFirst(name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase());
  return `<b>${escH(nice)}</b>${m[2] ? ` <span class="dim">${escH(m[2].slice(0, 120))}</span>` : ''}`;
}

/* ---------- units & number formatting ---------- */
const nf = (v, d = 0) => v.toLocaleString('fr-FR', {maximumFractionDigits: d});
const hmm = m => `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')}`;
function unitValue(path, key, v) {
  const m = UNIT_SUFFIX.exec(key);
  if (m) {
    switch (m[1]) {
      case 'percent': return `${nf(v)} %`;
      case 'km': return `${nf(v, 1)} km`;
      case 'mi': return `${nf(v, 1)} mi`;
      case 'kw': return `${nf(v, 1)} kW`;
      case 'kwh': return `${nf(v, 1)} kWh`;
      case 'kmph': case 'kilometers_per_hour': return `${nf(v)} km/h`;
      case 'min': case 'minutes': return hmm(v);
      case 'seconds': return v >= 60 ? hmm(v / 60) : `${v} s`;
      case 'days': return v < 0 ? `en retard de ${-v} j` : `${nf(v)} j`;
      case 'meters': return v >= 1000 ? `${nf(v / 1000, 1)} km` : `${nf(v)} m`;
      case 'liters': return `${nf(v, 1)} L`;
    }
  }
  if (/(^|\.)battery\.capacity$/.test(path)) return `${nf(v, 1)} kWh`;
  if (/(^|\.)(engine\.power|max_charging_power)$/.test(path)) return `${nf(v)} kW`;
  if (/exterior_dimensions\.(length|width|height)$/.test(path)) return `${nf(v)} mm`;
  if (key === 'temperature_value') return `${nf(v, 1)} °C`;
  if (/electric_consumption$/.test(key)) return `${nf(v, 1)} kWh/100 km`;
  if (/(^|_)mileage$/.test(key)) return `${nf(v, 1)} km`;
  if (/year|number|id$|code/.test(key)) return String(v);
  return Number.isInteger(v) ? nf(v) : nf(v, 2);
}

/* ---------- value formatting ---------- */
const DATA_IMG_RE = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/;
function fmtValue(path, key, v) {
  if (v === null || v === undefined) return '<span class="dim">—</span>';
  if (typeof v === 'boolean') return `<span class="yn ${v ? 'y' : 'n'}">${v ? 'Oui' : 'Non'}</span>`;
  if (typeof v === 'number') return escH(unitValue(path, key, v));
  if (Array.isArray(v)) return v.length ? v.map(x => fmtValue(path, key, x)).join(', ') : '<span class="dim">aucun</span>';
  const s = String(v);
  if (DATA_IMG_RE.test(s)) return `<img src="${s}" width="28" height="28" alt="">`;
  if (/^https:\/\//.test(s)) { let h = s; try { h = new URL(s).hostname; } catch { /* keep raw */ } return `<a href="${escH(s)}" target="_blank" rel="noopener">🔗 ${escH(h)}</a>`; }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return escH(new Date(s).toLocaleString('fr-FR'));
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return escH(new Date(s + 'T12:00:00').toLocaleDateString('fr-FR', {day: 'numeric', month: 'long', year: 'numeric'}));
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(s)) return escH(s.slice(0, 5));
  if (/^[A-Z][A-Z_]+$/.test(s)) return escH(enumLabel(s));
  if (s.length > 160) return `<span title="${escH(s)}">${escH(s.slice(0, 120))}…</span>`;
  return escH(s);
}

/* ---------- structured renderer ---------- */
const isScalar = v => v === null || typeof v !== 'object';
const NOISE_KEYS = new Set(['timestamp', 'car_captured_timestamp']);
const TITLE_KEYS = ['name', 'title', 'view_type', 'date', 'category'];
function friendly(obj, skip = []) {
  const out = [];
  const skipped = p => skip.some(s => p === s || p.startsWith(s + '.') || p.startsWith(s + '['));
  const row = (path, key, html, titleHtml) => out.push(`<span title="${escH(path)}">${titleHtml ?? escH(labelOf(key))}</span><span>${html}</span>`);
  const section = title => out.push(`<span class="sec">${escH(title)}</span><span class="sec-x"></span>`);
  // inline summary of one array element: "Label: valeur · Label: valeur"
  const inline = (o, path, exclude) => {
    const bits = [];
    (function go(x, p, k) {
      if (bits.length >= 6) return;
      if (p === exclude || (/\.layers\[/.test(p) && (k === 'order' || k === 'type'))) return;
      if (isScalar(x)) { if (x != null && !NOISE_KEYS.has(k) && !(Array.isArray(x) && !x.length)) bits.push(`<span class="dim">${escH(labelOf(k))}</span> ${fmtValue(p, k, x)}`); }
      else if (Array.isArray(x)) { if (x.every(isScalar)) { if (x.length) bits.push(`<span class="dim">${escH(labelOf(k))}</span> ${fmtValue(p, k, x)}`); } else x.forEach((y, i) => go(y, `${p}[${i + 1}]`, k)); }
      else Object.entries(x).forEach(([kk, vv]) => go(vv, `${p}.${kk}`, kk));
    })(o, path, '');
    return bits.join(' · ') || '<span class="dim">—</span>';
  };
  (function walk(o, path, key, depth) {
    const entries = Object.entries(o);
    for (const [k, v] of entries) {   // scalars and scalar lists first
      const p = path ? `${path}.${k}` : k;
      if (skipped(p) || NOISE_KEYS.has(k)) continue;
      if (isScalar(v) || (Array.isArray(v) && v.every(isScalar))) row(p, k, fmtValue(p, k, v));
    }
    for (const [k, v] of entries) {   // then nested objects / lists of objects as sections
      const p = path ? `${path}.${k}` : k;
      if (skipped(p) || isScalar(v) || (Array.isArray(v) && v.every(isScalar))) continue;
      if (Array.isArray(v)) {
        section(`${labelOf(k)} (${v.length})`);
        v.forEach((el, i) => {
          const ep = `${p}[${i + 1}]`, tk = el && !Array.isArray(el) && TITLE_KEYS.find(t => isScalar(el[t]) && el[t] != null);
          row(ep, k, inline(el, ep, tk ? `${ep}.${tk}` : null), tk ? fmtValue(`${ep}.${tk}`, tk, el[tk]) : `#${i + 1}`);
        });
      } else if (Object.keys(v).length) { section(labelOf(k)); walk(v, p, k, depth + 1); }
    }
  })(obj ?? {}, '', '', 0);
  return out.length ? out.join('') : '<span class="dim">pas de données</span><span></span>';
}
