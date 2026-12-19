// Approximate centres of every commune / arrondissement in Brévane's client base (lat, lon). Used only to place dots on the CEO map.
export const GEO: Record<string, [number, number]> = {
  "Paris 1er": [48.8625, 2.3364], "Paris 2e": [48.8683, 2.344], "Paris 3e": [48.863, 2.36], "Paris 4e": [48.8545, 2.357], "Paris 5e": [48.8445, 2.35],
  "Paris 6e": [48.849, 2.333], "Paris 7e": [48.856, 2.312], "Paris 8e": [48.8745, 2.312], "Paris 9e": [48.877, 2.338], "Paris 10e": [48.8765, 2.36],
  "Paris 11e": [48.859, 2.379], "Paris 12e": [48.84, 2.395], "Paris 13e": [48.83, 2.356], "Paris 14e": [48.83, 2.326], "Paris 15e": [48.841, 2.293],
  "Paris 16e": [48.86, 2.27], "Paris 17e": [48.887, 2.305], "Paris 18e": [48.892, 2.348], "Paris 19e": [48.887, 2.383], "Paris 20e": [48.863, 2.4],
  "Versailles": [48.8014, 2.1301], "Saint-Germain-en-Laye": [48.899, 2.094], "Évry-Courcouronnes": [48.624, 2.429], "Massy": [48.726, 2.271],
  "Nanterre": [48.8924, 2.2069], "Boulogne-Billancourt": [48.8352, 2.241], "Clichy": [48.904, 2.306], "Montrouge": [48.816, 2.319],
  "Issy-les-Moulineaux": [48.824, 2.274], "Neuilly-sur-Seine": [48.8846, 2.2686], "Gennevilliers": [48.933, 2.294], "Levallois-Perret": [48.897, 2.288],
  "Courbevoie": [48.897, 2.257], "Rueil-Malmaison": [48.877, 2.189], "Asnières-sur-Seine": [48.914, 2.287], "Colombes": [48.923, 2.252],
  "Puteaux": [48.885, 2.238], "Bobigny": [48.907, 2.44], "Montreuil": [48.861, 2.443], "Saint-Denis": [48.936, 2.357], "Aubervilliers": [48.914, 2.383],
  "Saint-Ouen-sur-Seine": [48.912, 2.334], "Pantin": [48.896, 2.401], "Créteil": [48.791, 2.455], "Rungis": [48.746, 2.352], "Ivry-sur-Seine": [48.813, 2.384],
  "Vincennes": [48.848, 2.439], "Vitry-sur-Seine": [48.788, 2.403], "Cergy": [49.036, 2.076], "Argenteuil": [48.947, 2.247],
  "Lyon 1er": [45.769, 4.832], "Lyon 2e": [45.748, 4.83], "Lyon 3e": [45.76, 4.856], "Lyon 4e": [45.778, 4.827], "Lyon 5e": [45.757, 4.813],
  "Lyon 6e": [45.769, 4.85], "Lyon 7e": [45.734, 4.835], "Lyon 8e": [45.735, 4.87], "Lyon 9e": [45.779, 4.803],
  "Villeurbanne": [45.771, 4.88], "Vaulx-en-Velin": [45.779, 4.919], "Écully": [45.774, 4.777], "Rillieux-la-Pape": [45.82, 4.897], "Décines-Charpieu": [45.77, 4.961],
  "Tassin-la-Demi-Lune": [45.763, 4.75], "Vénissieux": [45.697, 4.887], "Caluire-et-Cuire": [45.795, 4.845], "Bron": [45.734, 4.91],
  "Oullins-Pierre-Bénite": [45.716, 4.81], "Givors": [45.59, 4.77], "Saint-Priest": [45.696, 4.944],
};

/** Rough river courses (lat, lon), drawn as a quiet backdrop. */
export const RIVERS: Record<"Paris" | "Lyon", [number, number][][]> = {
  Paris: [[[48.79, 2.47], [48.815, 2.415], [48.835, 2.375], [48.852, 2.355], [48.858, 2.335], [48.862, 2.3], [48.855, 2.285], [48.838, 2.255], [48.835, 2.23], [48.86, 2.215], [48.89, 2.19], [48.915, 2.17], [48.93, 2.12], [48.94, 2.06]]],
  Lyon: [[[45.84, 4.86], [45.8, 4.85], [45.77, 4.84], [45.745, 4.84], [45.73, 4.825], [45.7, 4.82], [45.66, 4.81]], [[45.84, 4.83], [45.8, 4.82], [45.775, 4.82], [45.75, 4.825], [45.73, 4.825]]],
};
