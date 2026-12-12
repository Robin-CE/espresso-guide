# AI Projects

Three static sites, hosted together on GitHub Pages:

| Project | Live site | Source in this repo |
| --- | --- | --- |
| Espresso guide | [Open](https://robin-ce.github.io/ai-projects/) | `index.html` |
| Shoe Energy Lab | [Open](https://robin-ce.github.io/ai-projects/shoe-energy/) | [`shoe-energy/`](shoe-energy/) |
| Vaasa Keskusta beer list | [Open](https://robin-ce.github.io/ai-projects/beer-list/) | [`beer-list/`](beer-list/) |

To run locally, run `python -m http.server 8000` from the repository root and open `http://localhost:8000/`. No server-side app or secrets are needed.

The beer page uses a dated catalogue snapshot, not live store inventory. The shoe page consumes the published `shoe-energy/data.js` projection. Changes to the shoe dataset itself should start from the maintainer's current SQLite and runbook, not by patching the projection. Those inputs and the external update schedule are not part of this public repository.
