// "Pourquoi ce chiffre ?" — the definition, formula and source of every figure shown on the CEO cockpit.
// Shown in the right-hand panel when the CEO clicks a figure. The jury checks figures: each one must be reproducible from here.
export type Def = { title: string; definition: string; formula: string; source: string };

export const DEFS: Record<string, Def> = {
  dso: {
    title: "DSO : délai moyen d'encaissement",
    definition: "Le nombre de jours de ventes que représentent les créances encore ouvertes. Le chiffre d'environ 50 jours de la note de la DAF mesure le délai des factures déjà payées ; il ne compte pas celles qui ne le sont pas encore, ce qui le sous-estime.",
    formula: "Créances ouvertes TTC ÷ ventes TTC des 12 derniers mois × 365. Les 12 mois se terminent à la date de la dernière facture (8 décembre 2026), pas à aujourd'hui.",
    source: "data/receivables.json, calculé par pipeline/receivables.py sur les factures Sage (Paris) et EBP (Lyon).",
  },
  result_effect: {
    title: "Effet sur le résultat",
    definition: "L'objectif du tribunal est un résultat, pas un chiffre d'affaires. Chaque levier est donc converti : montant brut × part qui arrive au résultat (la marge) × part réellement obtenue (le taux de réalisation).",
    formula: "Facturer des visites déjà faites, réclamer des garanties, remettre des contrats à perte au juste prix : marge de 100 % (le coût est déjà payé). Reconquérir des contrats : marge mesurée sur les contrats actifs de Paris au coût complet (12,5 %). Vendre des contrôles : prix de 145 € moins une heure de technicien au coût complet. Réalisation : de 30 % à 100 % selon le levier.",
    source: "Hypothèses signées par la DAF (table « Hypothèses de résultat »), comptes simplifiés 2024-2026. Tant qu'elles ne sont pas signées, l'écran l'affiche.",
  },
  target: {
    title: "Objectif du plan de sauvegarde",
    definition: "Le tribunal attend un plan de retour à l'équilibre : environ 1 M€ de résultat en plus par an, avant le 30 juin 2027.",
    formula: "Objectif fixé par le jugement de sauvegarde (octobre 2026).",
    source: "Compte rendu du comité de direction du 19 novembre, dossier de l'administratrice.",
  },
  plan: {
    title: "Potentiel identifié par an",
    definition: "Somme des 4 leviers chiffrés ci-dessous, ramenée à un an. C'est un potentiel, pas une promesse : seuls les euros signés comptent comme réalisés.",
    formula: "Facturation (pertes sur 24 mois ÷ 2) + contrats échus (valeur annuelle) + contrôles d'étanchéité à vendre + garanties (sur 24 mois ÷ 2).",
    source: "data/actions.json, calculé par pipeline/backoffice.py sur les fichiers bruts.",
  },
  signed: {
    title: "Euros signés",
    definition: "Montant HT des actions validées par une personne dans la file d'actions, ni refusées, ni annulées, ni en attente d'une deuxième signature.",
    formula: "Σ montant des décisions au statut validé ou modifié.",
    source: "Journal des décisions (onglet Journal à droite).",
  },
  leak_month: {
    title: "Fuite encore ouverte, par mois",
    definition: "Ce que Brévane perd chaque mois en visites terminées jamais facturées, si rien ne change.",
    formula: "Montant des visites terminées sans facture, sans contrat qui les couvre, sur 24 mois ÷ 24. Chaque visite est chiffrée avec la grille 2026 (déplacement + main-d'œuvre par demi-heure + pièces).",
    source: "data/actions.json › invoices (3 930 visites, Paris et Lyon).",
  },
  cash: {
    title: "Trésorerie bloquée",
    definition: "Factures échues que personne n'a jamais relancées. Ce n'est pas un gain de résultat : c'est de l'argent déjà gagné qui n'est pas encore encaissé.",
    formula: "Σ montant TTC des factures échues, non payées, avec 0 relance.",
    source: "data/actions.json › reminders (never_reminded).",
  },
  now_total: {
    title: "Récupérable maintenant",
    definition: "Ce qui peut encore être facturé ou réclamé aujourd'hui, sans lever aucune règle.",
    formula: "Visites de moins de 6 semaines non facturées + garanties encore dans le délai de 60 jours.",
    source: "data/actions.json › invoices.still_billable_eur, warranties.claimable_now_eur.",
  },
  lever_bill: {
    title: "Levier : facturer chaque visite",
    definition: "Valeur annuelle des visites terminées qui n'ont jamais été facturées. Une visite est comptée si elle est terminée, sans facture liée et sans contrat actif qui la couvre.",
    formula: "764 989 € HT sur 24 mois ÷ 2. À Lyon, le contrat est apprécié par code client (approximatif).",
    source: "data/actions.json › invoices ; règle late_billing_weeks = 6.",
  },
  lever_contracts: {
    title: "Levier : contrats échus",
    definition: "Contrats de maintenance arrivés à échéance et non renouvelés : depuis 2023, un contrat ne se renouvelle plus tout seul.",
    formula: "Σ prix annuel des 223 contrats au statut « échu non renouvelé », au tarif du contrat.",
    source: "data/actions.json › contracts.",
  },
  lever_leak: {
    title: "Levier : contrôles d'étanchéité",
    definition: "Machines dont le contrôle réglementaire des fluides frigorigènes est dû, chez des clients dont le contrat ne l'inclut pas : c'est une vente possible. Les contrôles déjà dus au titre d'un contrat sont des obligations, pas des ventes, et ne sont pas comptés.",
    formula: "3 333 contrôles × forfait de l'agence (145 € Paris, 135 € Lyon).",
    source: "data/actions.json › leak_checks (sales) ; mémo QHSE.",
  },
  lever_warranty: {
    title: "Levier : garanties constructeur",
    definition: "Pièces posées sur une machine encore sous garantie constructeur, hors consommables, jamais réclamées.",
    formula: "Prix d'achat de la pièce + 65 € de main-d'œuvre forfaitaire, sur 24 mois ÷ 2.",
    source: "data/actions.json › warranties ; durée de garantie par marque dans rules/rates_2026.json.",
  },
  lost_invoices: {
    title: "Perdu : visites au-delà de 6 semaines",
    definition: "Brévane applique la règle « un rapport non facturé après 6 semaines n'est jamais facturé ». Ces visites sont perdues, sauf si la direction lève la règle.",
    formula: "Visites non facturées − celles de moins de 42 jours.",
    source: "data/actions.json › invoices.",
  },
  lost_warranties: {
    title: "Perdu : garanties hors délai",
    definition: "Pièces sous garantie dont le délai de réclamation de 60 jours est dépassé.",
    formula: "Σ (prix d'achat + 65 €) des garanties hors délai.",
    source: "data/actions.json › warranties.lost_eur.",
  },
  lost_underbilled: {
    title: "Perdu : facturé sous la grille",
    definition: "Factures de Paris dont le montant est inférieur de plus de 10 % à ce que la grille tarifaire donne pour la même visite.",
    formula: "Mode ombre : la grille est rejouée sur 28 347 factures réelles de Paris.",
    source: "data/shadow.json.",
  },
  now_invoices: {
    title: "Visites encore facturables",
    definition: "Visites terminées depuis moins de 6 semaines, sans facture et sans contrat qui les couvre.",
    formula: "Âge ≤ 42 jours, montant calculé avec la grille 2026.",
    source: "data/actions.json › invoices.still_billable_*.",
  },
  now_warranties: {
    title: "Garanties encore réclamables",
    definition: "Pièces sous garantie posées il y a moins de 60 jours.",
    formula: "Prix d'achat + 65 €.",
    source: "data/actions.json › warranties.claimable_now*.",
  },
  flow_request: { title: "Délai d'intervention", definition: "Temps médian entre une demande urgente (P1) et l'arrivée du technicien.", formula: "Médiane de date_demande → début d'intervention.", source: "Interventions Paris, bons Lyon (à Lyon, la date seule est connue)." },
  flow_visit: { title: "Revisites", definition: "Part des visites qui sont un retour chez le client pour finir le travail. Le déplacement d'une revisite n'est jamais refacturé.", formula: "Visites de type revisite / RETOUR ÷ toutes les visites.", source: "data/losses.json › bottlenecks, van_kit." },
  flow_report: { title: "Saisie du rapport", definition: "Délai médian entre la visite et la saisie du rapport. À Lyon, les bons papier sont retapés dans Excel.", formula: "Médiane de la colonne « Saisi le » − date de visite.", source: "Bons papier de Lyon." },
  flow_invoice: { title: "Facturation : le goulot", definition: "Délai médian entre la visite et la facture, et visites jamais facturées. C'est l'étape la plus lente de la chaîne, et la règle des 6 semaines transforme ce retard en perte définitive.", formula: "Médiane visite → facture ; visites terminées sans facture ni contrat.", source: "28 347 factures Paris, 6 902 factures Lyon." },
  flow_payment: { title: "Encaissement", definition: "Factures échues jamais relancées. Aujourd'hui, seules les grosses factures sont relancées.", formula: "Factures échues, non payées, 0 relance.", source: "data/actions.json › reminders." },
};
