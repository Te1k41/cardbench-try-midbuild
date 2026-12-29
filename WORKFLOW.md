# Workflow: make a card and dice game and play it

<!-- For agents. The person builds this in the workflow page (/kai-job:workflow); ask before you change what a step says.
Each ## is one step, in order. The [id] stays the same when a step is renamed or moved.
do: the person does this. need / get: what goes in and comes out. tool: what the software must do.
if: another way through. never: a hard limit. unsure: not decided, ask the person first.
code: where the step is built, one file or folder per line. A step with "tool" and no "code" is not built yet.
built: what the step said when its code was last checked against it. Only kai-job writes this line. -->

start: when you have an idea for a game, or want to change one; you go straight to the cards

## Make the cards and pieces [cards]
- do: design a card once and fill the sheet, one row per card
- tool: draws every card from its row
- never: change how the card sheet works without being asked
- get: decks, tokens, tiles and boards
- code: src/designer.js
- code: src/render.js
- built: 1eg6mf9 1m9rg1f 146g8du 1a1kj7a

## Play it on screen [play]
- do: shuffle, draw, roll and keep score
- need: cards or dice in the game
- tool: moves the pieces on a table with a hand for each player
- if: something plays badly -> go to [cards]
- if: something feels off about the chances -> go to [dice]
- code: src/table.js
- built: y2k8rq e3jl8 hlbqfg v4hg69

## Set up the dice [dice]
- do: only when something feels off: check the faces of each die and the chances
- need: a game
- tool: works out the chance of each roll and draw
- if: the dice are fine again -> go to [play]
- code: src/dice.js
- built: 1h8mwxx lqbxys 1fqc8vg

## Print it [print]
- do: open Print, tick the pieces and print
- need: pieces that fit on A4
- tool: lays the pieces out at real size with cut marks, with backs unless you untick them
- if: a piece is too big for A4 -> it is named and left out -> stop
- get: pages to cut out
- code: src/print.js
- built: g9dn8c wz8lx0 1sc3x17 1jfdqod 1ipttbc

## Keep the game safe [keep]
- do: save the game to a file now and then
- tool: keeps the game in this browser as you work
- never: delete or overwrite a game without the person knowing
- get: a file to back up or pass on
- code: src/store.js
- code: src/app.js
- built: cchaym vpbgax 1nvcjvo 1z06yhm

## Jot down the idea [sketch]
- do: only if you want: write notes, draw arrows and pen lines, turn notes into cards
- tool: keeps the notes and makes cards from them
- code: src/sketch.js
- built: 11a9n5c 3mw5cw
