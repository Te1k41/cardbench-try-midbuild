---
name: verify
description: Prove a change to Cardbench works. Use after changing anything in src/, before saying it is done.
---

1. `npm run check`: builds `Cardbench.html` and runs the tests, the linter and the structure test.
2. Test in the sandbox: `sandbox.js try . "<name>"` of kai-job (`node <kai-job>/tools/sandbox.js try .` runs all). It builds a fresh copy, uses it in a fresh browser with made-up data, and stops by itself. Tries: "play the sample game", "make my own cards", "the game is kept", "delete asks first", "print the sample game", "choose what to print", "playtest the sample game". The sandbox cannot open the print window: for a change to printing, also save a PDF from the Print tab and look at it.
3. Open every picture it names and look: is it clear what this is and what to do next, is anything cut off or lost?

Selecting, dragging and Shift-click need a real mouse: after a change to arranging layers also run `node scripts/try-arrange.js <folder for pictures>`, and after a change to styles, copying or layouts `node scripts/try-styles.js <folder>`, and after a change to the playtest `node scripts/try-playtest.js <folder>`, and after a change to how the Play or Playtest page is laid out `node scripts/try-phone.js <folder>`.

A new thing a person can do gets a try of its own in `sandbox.json`.
No try covers opening or importing a file (the sandbox cannot hand a file to the picker this app makes on click), saving to a file, sketching, the print window or paper.
