// Display-only English for categorical French data (machine types, places, parts, roles, statuses, common job notes).
// The source data stays French and untouched; proper names (clients, people, brands) are never translated.
const PAIRS: [string, string][] = [
  // pipeline step names stored on jobs created before the English switch
  ["Appel : l'IA pose ses questions", "Call: the AI asks its questions"], ["Email reçu (client retrouvé par le domaine de l'expéditeur)", "Email received (client found from the sender domain)"],
  ["Message vocal reçu", "Voice message received"], ["Données personnelles masquées", "Personal data masked"], ["Demande comprise", "Request understood"],
  ["Client et machine retrouvés (Paris + Lyon)", "Client and machine found (Paris + Lyon)"], ["Contrat vérifié", "Contract checked"], ["Confirmation du client", "Client confirmation"],
  ["Meilleur technicien disponible assigné", "Best available technician assigned"], ["Rapport d'intervention extrait", "Visit report extracted"], ["Facture préparée selon le contrat", "Invoice prepared per contract"],
  ["Prévision de risque et offre", "Risk forecast and offer"], ["Pièce ajoutée à la camionnette", "Part added to the van"], ["Validation humaine", "Human approval"],
  // job notes (most frequent phrasings in the history files)
  ["Réarmement sécurité HP, condenseur encrassé nettoyé. OK.", "High-pressure safety reset, dirty condenser cleaned. OK."],
  ["Rearmement securite HP, condenseur encrasse nettoye. OK.", "High-pressure safety reset, dirty condenser cleaned. OK."],
  ["Dégivrage manuel + réglage régulateur, fonctionne. Surveiller.", "Manual defrost + controller adjusted, working. Monitor."],
  ["Degivrage manuel + reglage regulateur, fonctionne. Surveiller.", "Manual defrost + controller adjusted, working. Monitor."],
  ["Problème d'utilisation (porte mal fermée / surcharge). Explications au client.", "User issue (door not closed / overloaded). Explained to the client."],
  ["Probleme d'utilisation (porte mal fermee / surcharge). Explications au client.", "User issue (door not closed / overloaded). Explained to the client."],
  ["CTRL etanch. OK. Fiche d'intervention fluide remplie.", "Leak check OK. Refrigerant job sheet filled in."],
  ["Contrôle étanchéité réglementaire fait, détecteur électronique, pas de fuite détectée. Registre mis à jour.", "Regulatory leak check done, electronic detector, no leak found. Register updated."],
  ["micro-fuite sur raccord flare, resserré, recontrôle OK", "micro-leak on flare fitting, tightened, re-checked OK"],
  ["Pas trouvé la cause. Repasser avec le manifold.", "Cause not found. Come back with the manifold."],
  ["Diag incomplet, besoin d'un technicien froid confirmé.", "Diagnosis incomplete, needs an experienced refrigeration technician."],
  ["Panne non reproduite. À revoir si récidive.", "Fault not reproduced. Re-check if it recurs."],
  ["Nettoyage condenseurs, contrôle T°, serrage bornes.", "Condensers cleaned, temperature checked, terminals tightened."],
  ["Pose et mise en service. Essais OK, client formé.", "Installed and commissioned. Tests OK, client trained."],
  ["Pose matériel + raccordements. Mise en service faite. Reste habillage à finir (prévu).", "Equipment installed + connected. Commissioned. Trim still to finish (planned)."],
  ["Installation terminée, mise en froid OK, PV de réception signé.", "Installation finished, cooling OK, acceptance report signed."],
  ["Maintenance préventive contrat.", "Contract preventive maintenance."],
  ["nettoyage condenseur + réglage. Fonctionne.", "condenser cleaned + adjusted. Working."],
  ["resserrage connexions, ok.", "connections tightened, ok."],
  ["remise en route, contrôle OK", "restarted, check OK"],
  ["retour planifié avec client", "return visit planned with the client"],
  ["Explications au client", "Explained to the client"],
  ["équipements vus", "units seen"], ["appareils", "units"], ["Visite préventive", "Preventive visit"], ["VP faite", "Preventive visit done"],
  ["Client absent au", "Client absent on"], ["passage, rien fait", "visit, nothing done"], ["Contrôle d'étanchéité", "Leak check"], ["Contrôle étanchéité", "Leak check"],
  ["Ajout", "Added"], ["Constat", "Finding"], ["Changé", "Replaced"], ["remplacé", "replaced"], ["réf", "ref"], ["Essais OK", "Tests OK"], ["Pièce", "Part"], ["reçue", "received"], ["origine", "origin"],
  // symptoms
  ["température trop haute / alarme", "temperature too high / alarm"], ["ne refroidit plus", "no longer cooling"], ["ne démarre plus", "won't start"], ["ne fait plus de glaçons", "no longer making ice"],
  ["glaçons mal formés / eau", "badly formed ice / water"], ["givre / pris en glace", "frost / iced up"], ["bruit / vibration", "noise / vibration"], ["bruit anormal", "abnormal noise"],
  ["fuite d'eau", "water leak"], ["porte / joint", "door / seal"], ["lavage / vidange", "washing / draining"], ["ne chauffe plus", "no longer heating"],
  // invoice draft lines (the PDF sent to the client keeps the French wording)
  ["Forfait déplacement hors contrat", "Travel flat fee, no contract"], ["Par demi-heure entamée, 1 h minimum", "Per half-hour started, 1 h minimum"],
  ["Pièces incluses (Premium)", "Parts included (Premium)"], ["Prix de vente catalogue", "Catalogue sale price"], ["Revisite : déplacement jamais refacturé", "Return visit: travel never re-billed"],
  ["Déplacement inclus", "Travel included"], ["Main-d'œuvre incluse", "Labour included"], ["Main-d'œuvre", "Labour"], ["Déplacement", "Travel"],
  // machine types
  ["Saladette / table réfrigérée", "Refrigerated prep table"], ["Chambre froide positive", "Cold room (chilled)"], ["Chambre froide négative", "Cold room (frozen)"],
  ["Cellule de refroidissement", "Blast chiller"], ["Groupe de condensation", "Condensing unit"], ["Lave-vaisselle à capot", "Hood dishwasher"], ["Armoire réfrigérée", "Refrigerated cabinet"],
  ["Vitrine réfrigérée", "Refrigerated display case"], ["Machine à glaçons", "Ice machine"], ["Hotte d'extraction", "Extraction hood"], ["Fourneau / plaque", "Range / hob"], ["Four mixte", "Combi oven"],
  // parts
  ["Régulateur électronique / carte de commande", "Electronic controller / control board"], ["Générateur de vapeur / résistance four", "Steam generator / oven element"],
  ["Ventilateur évaporateur", "Evaporator fan"], ["Ventilateur condenseur", "Condenser fan"], ["Compresseur hermétique", "Hermetic compressor"], ["Sonde de température", "Temperature probe"],
  ["Thermostat mécanique", "Mechanical thermostat"], ["Joint de porte magnétique", "Magnetic door seal"], ["joint de porte magnétique", "magnetic door seal"], ["Joint de porte", "Door seal"],
  ["Résistance de dégivrage", "Defrost heater"], ["Détendeur thermostatique", "Thermostatic expansion valve"], ["Recharge fluide frigorigène", "Refrigerant recharge"], ["Pompe de vidange", "Drain pump"],
  ["Électrovanne d'arrivée d'eau", "Water inlet solenoid valve"], ["Bras de lavage / rinçage", "Wash / rinse arm"], ["Surchauffeur / chaudière", "Booster heater / boiler"], ["Moteur d'extraction", "Extraction motor"],
  ["Condensateur de démarrage", "Start capacitor"], ["Contacteur / relais", "Contactor / relay"], ["contacteur / relais", "contactor / relay"], ["Charnière / poignée", "Hinge / handle"], ["Charnière", "Hinge"], ["Filtre", "Filter"],
  ["sonde de température", "temperature probe"],
  // places
  ["toit (groupe)", "roof (unit)"], ["arrière-boutique", "back room"], ["laboratoire", "prep lab"], ["sous-sol", "basement"], ["réserve", "storeroom"], ["comptoir", "counter"], ["cuisine", "kitchen"], ["cave", "cellar"], ["cour", "yard"], ["salle", "dining room"],
  // roles and statuses
  ["Technicien cuisine professionnelle", "Professional kitchen technician"], ["Technicien frigoriste", "Refrigeration technician"], ["Monteur frigoriste installation", "Refrigeration installer"],
  ["Hors contrat", "No contract"], ["planifiee", "planned"], ["confirmé", "confirmed"], ["Préventive", "Preventive"], ["Dépannage", "Breakdown"], ["Revisite", "Return visit"], ["Installation", "Installation"],
  ["Client absent", "Client absent"], ["jamais", "never"], ["HS", "faulty"], ["RAS", "nothing to report"], ["Diag", "Diagnosis"],
];
const SORTED = [...PAIRS].sort((a, b) => b[0].length - a[0].length);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const RE = new RegExp(SORTED.map(([f]) => (/^\w/.test(f) ? "\\b" : "") + esc(f) + (/\w$/.test(f) ? "(?![\\wéèàùç])" : "")).join("|"), "g");
const MAP = new Map(SORTED.map(([f, t]) => [f, t]));

/** Translate known French data phrases for display. Unknown text is returned unchanged. */
export function en(s: unknown): string {
  if (s == null) return "";
  const t = String(s);
  return t.replace(RE, (m) => MAP.get(m) ?? m);
}
