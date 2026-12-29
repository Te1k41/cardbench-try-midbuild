# Cardbench: what an agent needs to know

Make a card and dice game, play it on screen, change it, all in the browser on your own computer.
Before a feature or a plan: `docs/PRODUCT.md`
Before you change what the app does: `WORKFLOW.md`

## Tools
Use these instead of doing the work by hand. Read a script only to change it.
- `npm run check`: after every change; builds, then the three checks under Test. Try: `node scripts/check.js`
- Browser try: to use the app and look at it, `sandbox.js try . "<name>"` of kai-job, see `.claude/skills/verify/SKILL.md`. Tried: opened the sample game, its cards and the play table, and found it again after a reload.

## Test
All must pass before a push.
- `node --test`: 42 tests pass. They cover `src/core.js`, `src/rules.js`, `scripts/check.js`, and that sizes in the README and the app have no decimals.
- `npm run lint`: passes. Needs `npm install` once.
- `node scripts/check-structure.mjs`: passes.

## Start
Open `Cardbench.html` in Chrome or Edge. Ready when the "New game" button shows. No server.

## Prove a change
Use the verify skill: `.claude/skills/verify/SKILL.md`.

## Built with
Plain JavaScript without packages, put into one file by `node build.js`, so that it opens with a double click. npm is for the linter only. Outside services: none. A push to `master` publishes the app on GitHub Pages (`.github/workflows/pages.yml`), and the repository is public.

## Where things are
- `src/`: the app. `index.html` lists the scripts in load order. `core.js` pure helpers, `store.js` saving and the sample game, `app.js` home, tabs, undo and dialogs, `designer.js`, `dice.js`, `sketch.js`, `table.js`, `print.js`, `playtest.js` one page each, `rules.js` the engine that plays block rules (no page in it), `render.js` drawing, `icons.js`, `app.css`.
- `test/`: tests, new ones go here.
- `scripts/`: the structure test, `check.js`, and `try-arrange.js`, `try-styles.js`, `try-playtest.js` and `try-phone.js` (tries in a real browser, through `browser.js`: arranging layers; styles and reuse; the playtest; the pages at a phone’s width).
- `docs/`: what the product is for.
- `build.js`: makes `Cardbench.html`. Run it after every change in `src/` and commit the result.
- `TODO.md`: what is left to do.

The scripts share names without imports. A new name used across files goes into `globals` in `.oxlintrc.json`.

## Keep out
- `Cardbench.html`: built by `build.js`; change `src/` instead.

## Never
- Never edit `Cardbench.html` by hand.
- Never show a piece size with decimals: whole millimetres (64 × 89 mm), in the app and in texts. Sizes are shown in whole millimetres because nobody cuts half a millimetre. Printing keeps the exact size, so a poker card prints at 63.5 × 88.9 mm.
- Never add a package the app needs to run.
- Never change how the card sheet works (one row is one card) unless the person asks. They mostly make cards and play the sample game.
