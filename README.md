# Cardbench

> **This is a test project.** It may change or disappear, and nobody promises to keep it working. Save any game you care about to a file.

Try it in your browser: <https://te1k41.github.io/cardbench-try-midbuild/>. Games made there stay in that browser.

Make a card and dice game, play it on a table on your screen, change it. It runs on your own computer: no account, no internet, nothing to install.

**Start:** double-click `Cardbench.html`. It opens in your browser (Chrome or Edge work best).

| Page | What you do there |
| --- | --- |
| Sketch | Notes, arrows and a pen. Notes can become cards. |
| Cards & pieces | Design a card once and fill it from a sheet, one row per card. Start from a ready-made layout, line layers up, save a text style and use it on many texts, and copy layers to another deck. Also tokens, tiles and boards. Excel and CSV files can be imported. |
| Dice & odds | Any number of dice with any faces: numbers, words or icons. See the chance of each result, and of drawing a card. |
| Play | Shuffle, draw, deal, hold and reroll dice, keep score, a hand for each player. |
| Playtest | Snap rule blocks together and watch the app play them, one step at a time, with 2 to 4 players. Play 1000 games to see who wins how often and how long a game takes. |
| Print | Cards and tokens at real size on A4, with cut marks and matching backs, to play at a real table. |

## Designing

On **Cards & pieces**:

- **Start from a layout** when you add a piece: title and text, picture and text, full picture with a name strip, big number, or a plain one.
- **Arrange layers:** Shift-click or drag a box to pick several, then move them together, line them up or space them evenly. A dragged layer snaps to the others; hold Alt to stop that.
- **Order and lock:** drag a name up or down the list. The padlock keeps a layer where it is.
- **Text styles:** save the look of one text and give it to others. Change one and they all change, in every deck of the game.
- **Copy to another deck:** pick layers and press **Copy to…**.

## Playtest

Say how your game is played by snapping blocks together, without typing code: draw, roll, choose a card, change a score or money, if, repeat, and when the game ends. The blocks can read your card sheet.

- **Play** shows one game step by step, for 2 to 4 players, with your shuffled cards and your dice.
- **Play 1000 games** shows how often each player wins and how long a game takes. You can watch the shortest, the longest, or one of each result.
- Rules that never end are stopped, and the app says why.
- Each player chooses cards by a habit you set, so the numbers show how those habits do, not how people would.

The rules are saved with your game. The sample game has ready-made rules to start from. They are a shortened version: they leave out the Weather die and most special card texts.

## Printing

Pieces print at real size on A4 (210 × 297 mm):

| Piece | Size |
| --- | --- |
| Poker card | 64 × 89 mm |
| Bridge card | 57 × 89 mm |
| Mini card | 44 × 63 mm |
| Tarot card | 70 × 120 mm |
| Square card | 70 × 70 mm |
| Round token | 25 mm |
| Square tile | 45 mm |
| Hex tile | 60 × 52 mm |
| Small board | 200 × 200 mm |

A size you set yourself prints too, if it fits on the page. An A3 board (420 × 297 mm) is too big for A4.

## Good to know

- On a phone, **Play**, **Playtest** and **Dice & odds** fit the screen. The other pages need a wider one.
- Games are kept inside the browser you use. Clearing that browser's site data deletes them, so use **Save to a file** now and then. That file is also how you move a game to another computer.
- `{Name}` on a card shows the column "Name" of the sheet. `[sword]` shows an icon. `**word**` is bold.

## Changing the app

The code is in `src/`, plain JavaScript without packages. `node build.js` puts it together into `Cardbench.html`. `node --test` runs the tests.
