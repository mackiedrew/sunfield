# Sunfield

[Open the study](https://mackiedrew.github.io/sunfield/) to explore shadows, room daylight, sightlines, house placement and the estate plan.

## Run locally

Open `index.html` in a browser, or run `python -m http.server 8000 --bind 127.0.0.1` from this folder and visit [localhost](http://127.0.0.1:8000/). Saved study settings live in browser storage. Export a placement record before changing browsers or moving between the local and hosted versions.

## Versions

- **main** contains the current house placement, estate mesh, paddocks and survey. GitHub Pages serves the repository root.
- **[local-study](https://github.com/mackiedrew/sunfield/tree/local-study)** preserves the earlier standalone study, which started the placement search automatically. To open it alongside the current version, run `git worktree add --detach ../sunfield-study local-study`.

The site uses the scripts and data files alongside `index.html` and the map resources in `assets/`. Keep those paths together.
