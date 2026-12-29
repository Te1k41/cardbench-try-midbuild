# What a review of Cardbench checks

## Always check
- No way to lose a game: nothing deletes or writes over one without the person knowing; an opened file cannot break a saved game.
- Nothing is sent anywhere, and the app needs no account, internet or package.
- Text from a game or an opened file is escaped before it reaches the page.
- The card sheet works as before (one row is one card), unless the change was asked for.
- Printing keeps the exact size; sizes shown to people are whole millimetres.
- After a change in `src/`, `Cardbench.html` was rebuilt.

## Do not report
- What `npm run check` finds: failing tests, linter findings, guides that are no longer true.
- Line-ending differences in `Cardbench.html`.
