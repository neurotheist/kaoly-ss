"""
Brévane 2.0 — Step 1: merge Paris (Sellsy/Sage/app) and Lyon (EBP/paper) into one ontology.

Usage:  python3 pipeline/merge.py <path-to-kaoly-data-room>/data
Output: data/*.json (read by the app server-side) + data/merge_report.json

Layers:
  1. Clean      — delimiters, French decimals, mixed dates, ID formats (deterministic)
  2. Exact link — SIRET, phone+postcode for clients; site+date roster for tech initials (deterministic)
  3. Fuzzy link — Lyon free-text machines ("le frigo cuisine") -> EQ-ids via a synonym rule matcher.
                  Unique match = auto-linked; ambiguous = sent to the Matcher agent / human review queue.
Every link records HOW it was made (method + confidence) for traceability.
"""
import json, re, sys, unicodedata
from pathlib import Path
import pandas as pd

D = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / "data"
OUT.mkdir(parents=True, exist_ok=True)


def num(s):
    return pd.to_numeric(s.astype(str).str.replace(r"\s", "", regex=True).str.replace(",", "."), errors="coerce")


def date(s):
    return pd.to_datetime(s, dayfirst=True, format="mixed", errors="coerce")


def digits(s):
    return s.astype(str).str.replace(r"\D", "", regex=True).replace("", pd.NA)


def norm(t):
    t = unicodedata.normalize("NFKD", str(t)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9 ]+", " ", t).strip()


report = {}

# ---------------------------------------------------------------- clients
p = pd.read_csv(D / "crm/clients_idf_sellsy.csv")
l = pd.read_csv(D / "crm/clients_lyon_ebp.csv", sep=";", encoding="utf-8-sig")
cp = pd.DataFrame({
    "source_id": p.id_client, "source": "Sellsy (Paris)", "branch": "Paris",
    "name": p.raison_sociale, "group": p.enseigne_groupe, "segment": p.segment,
    "address": p.adresse, "postcode": p.code_postal.astype(str).str.zfill(5), "city": p.ville,
    "siret": digits(p.siret), "phone": digits(p.telephone), "contact": p.contact_principal, "email": p.email,
    "active": p.statut.eq("actif"),
})
cl = pd.DataFrame({
    "source_id": l.Code, "source": "EBP (Lyon)", "branch": "Lyon",
    "name": l.Nom, "group": pd.NA, "segment": l["Catégorie"].str.capitalize(),
    "address": l["Adresse 1"], "postcode": l.CP.astype(str).str.zfill(5), "city": l.Ville,
    "siret": digits(l.Siret), "phone": digits(l["Tél"]), "contact": pd.NA, "email": pd.NA,
    "active": l.Actif.eq("Oui"),
})
allc = pd.concat([cp, cl], ignore_index=True)

# Golden client id: same SIRET => same company; otherwise same phone+postcode; otherwise itself.
key = allc.siret.where(allc.siret.str.len() == 14)
key = key.fillna(("tel:" + allc.phone + ":" + allc.postcode).where(allc.phone.notna()))
key = key.fillna("src:" + allc.source_id)
allc["key"] = key
gold = {k: f"C-{i:05d}" for i, k in enumerate(pd.unique(key), start=1)}
allc["client_id"] = allc.key.map(gold)
allc["match_method"] = allc.key.str.slice(0, 4).map({"tel:": "phone+postcode", "src:": "unique"}).fillna("SIRET")
src_to_gold = dict(zip(allc.source_id, allc.client_id))

clients = []
for cid, g in allc.groupby("client_id", sort=False):
    first = g.iloc[0]
    clients.append({
        "id": cid,
        "name": str(first["name"]).title() if str(first["name"]).isupper() else first["name"],
        "group": None if pd.isna(first["group"]) else first["group"],
        "segment": None if pd.isna(first["segment"]) else first["segment"],
        "address": f'{first.address}, {first.postcode} {first.city}',
        "branches": sorted(g.branch.unique().tolist()),
        "source_ids": g.source_id.tolist(),
        "sources": g.source.tolist(),
        "match": first.match_method if len(g) > 1 else "unique",
        "contact": None if pd.isna(first.contact) else first.contact,
        "phone": None if pd.isna(first.phone) else first.phone,
    })
report["clients"] = {
    "source_rows": len(allc), "paris_rows": len(cp), "lyon_rows": len(cl),
    "golden_clients": len(clients),
    "merged_duplicates": len(allc) - len(clients),
    "cross_branch_clients": sum(1 for c in clients if len(c["branches"]) > 1),
}

# ---------------------------------------------------------------- staff (+ initials disambiguation)
s = pd.read_csv(D / "rh/salaries.csv")
staff = s.rename(columns={"matricule": "id", "prenom": "first", "nom": "last", "initiales": "initials", "poste": "role", "site": "site"})
staff_out = staff[["id", "first", "last", "initials", "role", "site"]].assign(
    branch=staff.site.map({"Gennevilliers": "Paris", "Vénissieux": "Lyon"}),
    active=staff.date_sortie.isna(),
).to_dict("records")
roster = pd.read_csv(D / "rh/planning_techniciens.csv")
roster["date"] = pd.to_datetime(roster.date)
working = roster[roster.statut == "travail"].merge(staff[["id", "initials", "site"]], left_on="matricule", right_on="id")

# ---------------------------------------------------------------- contracts
ct = pd.read_csv(D / "contrats/contrats_maintenance.csv")
contracts = [{
    "id": r.contrat_id, "client_id": src_to_gold.get(r.client_ref), "tier": r.formule,
    "start": str(r.date_debut), "end": None if pd.isna(r.date_fin) else str(r.date_fin),
    "renewal": r.reconduction, "annual_fee": float(r.prix_annuel_ht), "status": r.statut,
} for r in ct.itertuples()]

# ---------------------------------------------------------------- machines
eq = pd.read_csv(D / "parc/parc_equipements.csv")
eq["client_id"] = eq.client_ref.map(src_to_gold)
eq["charge_kg"] = num(eq.charge_kg)

# ---------------------------------------------------------------- visits (unified)
vi = pd.read_csv(D / "interventions/interventions_idf.csv")
dup_rows = vi[vi.duplicated(keep="first")]
report["paris_export_duplicates"] = {
    "rows": int(len(dup_rows)), "kind": "exact duplicate rows (same id, every column identical): kept once, listed here",
    "ids": sorted(dup_rows.intervention_id.unique().tolist()),
}
vi = vi.drop_duplicates("intervention_id")
vl = pd.read_csv(D / "interventions/interventions_lyon.csv", sep=";")


def minutes(x):
    x = str(x).strip()
    m = re.match(r"(\d+)h(\d*)", x)
    if m:
        return int(m.group(1)) * 60 + int(m.group(2) or 0)
    try:
        return int(float(x))
    except ValueError:
        return None


lyon_type = {"DEP": "breakdown", "RETOUR": "return", "CTRL FLUIDE": "leak_check", "PREV": "preventive", "INSTAL": "installation", "VISITE": "quote_visit"}
idf_type = {"depannage": "breakdown", "revisite": "return", "controle_etancheite": "leak_check", "preventive": "preventive", "installation": "installation", "visite_devis": "quote_visit"}

# --- Layer 3: Lyon free-text machine -> EQ id
SYN = [  # (pattern in free text, equipment type)
    (r"machine a glace|glacon", "Machine à glaçons"),
    (r"cf neg|chambre froide neg|congel|negative", "Chambre froide négative"),
    (r"cf pos|chambre froide|chambre positive", "Chambre froide positive"),
    (r"saladette|table refrig|table froide", "Saladette / table réfrigérée"),
    (r"vitrine", "Vitrine réfrigérée"),
    (r"armoire|frigo|frigidaire|refrigerateur", "Armoire réfrigérée"),
    (r"lave vaisselle|plonge", "Lave-vaisselle à capot"),
    (r"four", "Four mixte"),
    (r"groupe", "Groupe de condensation"),
    (r"hotte", "Hotte d'extraction"),
    (r"fourneau|plaque|piano", "Fourneau / plaque"),
    (r"cellule", "Cellule de refroidissement"),
]
LOCS = sorted(eq.localisation.dropna().unique(), key=len, reverse=True)
eq_by_client = {k: g for k, g in eq.groupby("client_ref")}


def link_machine(code_client, text):
    t = norm(text)
    if str(text).startswith("EQ-"):
        return str(text), "id_on_slip", 1.0
    etype = next((ty for pat, ty in SYN if re.search(pat, t)), None)
    loc = next((lc for lc in LOCS if norm(lc) in t), None)
    cand = eq_by_client.get(code_client)
    if cand is None or etype is None:
        return None, "unmatched", 0.0
    c = cand[cand.type == etype]
    if loc is not None and len(c) > 1:
        c2 = c[c.localisation == loc]
        c = c2 if len(c2) else c
    if len(c) == 1:
        return c.equipement_id.iloc[0], "rule:type+location", 0.95 if loc else 0.85
    if len(c) > 1:
        return None, "ambiguous->matcher_agent", 0.5
    return None, "unmatched", 0.0


vl["d"] = date(vl["Date interv"])
links = [link_machine(cc, m) for cc, m in zip(vl["Code client"], vl["Matériel"])]
vl["equipement_id"] = [x[0] for x in links]
vl["link_method"] = [x[1] for x in links]
vl["link_conf"] = [x[2] for x in links]

# tech initials -> matricule using who was working at Vénissieux that day
w = working[working.site == "Vénissieux"][["date", "initials", "id"]]
vl = vl.merge(w, left_on=["d", "Tech"], right_on=["date", "initials"], how="left")
amb = vl[vl.duplicated("N° bon", keep=False)]
report["lyon_ambiguous_initials"] = {"slips": int(amb["N° bon"].nunique()), "kind": "same initials, two technicians on shift: first match kept, flagged", "ids": sorted(amb["N° bon"].unique().tolist())[:500]}
vl = vl.drop_duplicates("N° bon")
init_unique = staff[staff.site == "Vénissieux"].groupby("initials").id.agg(lambda x: x.iloc[0] if len(x) == 1 else None)
vl["tech_id"] = vl["id"].fillna(vl.Tech.map(init_unique))

free = vl[~vl["Matériel"].astype(str).str.startswith("EQ-")]
report["lyon_machine_linking"] = {
    "lyon_visits": len(vl),
    "free_text_machine_visits": int(len(free)),
    "auto_linked": int(free.link_method.str.startswith("rule").sum()),
    "sent_to_matcher_agent": int((free.link_method == "ambiguous->matcher_agent").sum()),
    "unmatched": int((free.link_method == "unmatched").sum()),
    "tech_initials_resolved": int(vl.tech_id.notna().sum()),
}

visits = pd.concat([
    pd.DataFrame({
        "id": vi.intervention_id, "branch": "Paris", "source": "Mobile app / paper (Paris)",
        "client_id": vi.client_ref.map(src_to_gold), "machine_id": vi.equipement_id,
        "date": pd.to_datetime(vi.debut_intervention, errors="coerce").dt.strftime("%Y-%m-%d"),
        "type": vi.type.map(idf_type), "priority": vi.priorite, "tech_id": vi.technicien,
        "minutes": vi.duree_sur_site_min, "status": vi.statut, "outcome": vi.resultat,
        "fault_code": vi.code_panne, "report": vi.compte_rendu, "symptom": vi.symptome_client,
        "link": "id_in_source",
    }),
    pd.DataFrame({
        "id": vl["N° bon"], "branch": "Lyon", "source": "Paper slip re-keyed (Lyon)",
        "client_id": vl["Code client"].map(src_to_gold), "machine_id": vl.equipement_id,
        "date": vl.d.dt.strftime("%Y-%m-%d"),
        "type": vl.Type.map(lyon_type), "priority": vl.Prio, "tech_id": vl.tech_id,
        "minutes": vl["Durée"].map(minutes), "status": vl.Etat.str.lower().str.replace(" ", "_"),
        "outcome": vl["Résultat"].str.replace(" ", "_"), "fault_code": pd.NA,
        "report": vl.Observations, "symptom": vl["Panne signalée"],
        "link": vl.link_method,
    }),
], ignore_index=True)

# per-machine history summary (for briefings + forecasting)
hist = visits.dropna(subset=["machine_id"]).groupby("machine_id").agg(
    visits=("id", "size"),
    breakdowns=("type", lambda x: int((x == "breakdown").sum())),
    returns=("type", lambda x: int((x == "return").sum())),
    last_visit=("date", "max"),
)
last_reports = visits.dropna(subset=["machine_id", "report"]).sort_values("date").groupby("machine_id").tail(2)
last_by_m = last_reports.groupby("machine_id").apply(
    lambda g: [[d, t, str(r)[:110]] for d, t, r in zip(g.date, g.type, g.report)], include_groups=False
).to_dict()

machines = []
for r in eq.itertuples():
    h = hist.loc[r.equipement_id] if r.equipement_id in hist.index else None
    machines.append({
        "id": r.equipement_id, "client_id": r.client_id, "branch": "Paris" if r.agence == "Gennevilliers" else "Lyon",
        "type": r.type, "brand": r.marque, "model": r.modele, "installed": None if pd.isna(r.date_mise_en_service) else str(r.date_mise_en_service),
        "refrigerant": None if pd.isna(r.fluide) else r.fluide, "charge_kg": None if pd.isna(r.charge_kg) else float(r.charge_kg),
        "contract_id": None if pd.isna(r.contrat_id) else r.contrat_id,
        "last_leak_check": None if pd.isna(r.dernier_controle_etancheite) else str(r.dernier_controle_etancheite),
        "location": r.localisation,
        "visits": 0 if h is None else int(h.visits), "breakdowns": 0 if h is None else int(h.breakdowns),
        "returns": 0 if h is None else int(h.returns), "last_visit": None if h is None else h.last_visit,
    })

# ---------------------------------------------------------------- parts catalog + live schedule
cat = pd.read_csv(D / "stock/catalogue_pieces.csv")
parts = cat.rename(columns={"ref": "ref", "libelle": "label", "famille": "family", "marque": "brand", "prix_vente_ht": "price", "prix_achat_ht": "cost"})[["ref", "label", "family", "brand", "price", "cost"]]
parts = parts.astype(object).where(parts.notna(), None).to_dict("records")
pl = pd.read_csv(D / "interventions/interventions_planifiees.csv")
schedule = [{
    "id": r.planif_id, "date": r.date_prevue, "slot": r.creneau_prevu, "branch": "Paris" if r.agence == "Gennevilliers" else "Lyon",
    "client_id": src_to_gold.get(r.client_ref), "client_name": r.client_nom, "machine_id": r.equipement_id,
    "type": idf_type.get(r.type, r.type), "priority": r.priorite, "tech_id": r.technicien, "status": r.statut,
    "awaiting_part": None if pd.isna(r.piece_attendue) else r.piece_attendue, "note": None if pd.isna(r.notes_dispatch) else r.notes_dispatch,
} for r in pl.itertuples()]

report["totals"] = {"machines": len(machines), "contracts": len(contracts), "visits": len(visits), "staff": len(staff_out), "parts": len(parts), "scheduled_jobs": len(schedule)}


def dump(name, obj):
    with open(OUT / f"{name}.json", "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"), default=lambda o: None if pd.isna(o) else str(o))


for name, obj in [("history", last_by_m), ("clients", clients), ("machines", machines), ("contracts", contracts), ("staff", staff_out),
                  ("parts", parts), ("schedule", schedule), ("merge_report", report),
                  ("lyon_links", vl.dropna(subset=["equipement_id"]).set_index("N° bon").equipement_id.to_dict())]:
    dump(name, obj)

print(json.dumps(report, indent=2, ensure_ascii=False))
for f in sorted(OUT.glob("*.json")):
    print(f.name, round(f.stat().st_size / 1e6, 2), "MB")
