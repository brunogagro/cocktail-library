# Cocktail Library

Oppskrifter, barskap og handleliste. Ingen server, ingen innlogging: appen er vanlige filer på GitHub Pages.

| Fil | Innhold |
|---|---|
| `recipes.json` | Oppskriftene. Nye legges til her, så dukker de opp i appen. `meny` er `classic` eller `special`. |
| `arsenal.json` | Flaskene appen starter med. Nye flasker får en ny `id`. `always` er det du alltid har. |
| `index.html` | Selve appen |
| `store.js` | Lagringen på telefonen |
| `sw.js` | Gjør at appen virker uten nett |

**Når du endrer en oppskrift i `recipes.json`:** oppdater også `oppdatert` til nåværende tidspunkt. Er samme oppskrift endret på telefonen, vinner den nyeste.

**På telefonen lagres:** egne oppskrifter, favoritter, feltester, flaskenivå, avkryssinger og handleliste. Ta sikkerhetskopi under «⋯» i appen.

Prøv lokalt: `python3 -m http.server` i mappen, og åpne http://localhost:8000

Skrifttypene Jost, Courier Prime, Caveat, Orbitron og Share Tech Mono er lisensiert under SIL Open Font License.
