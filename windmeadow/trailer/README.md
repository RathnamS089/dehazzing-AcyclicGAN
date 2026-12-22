# Filming the trailer

Renders the real game frame by frame, so the result is smooth however slow the machine is.

1. `node windmeadow/serve.mjs 5190` and `node windmeadow/trailer/recv.mjs` (saves frames; port 5197, accepts only the page on port 5190).
2. Open `http://localhost:5190/?fresh&hour=14` at 1920x1080. When `window.thrennel` exists, add `/trailer/film.js` and then `/trailer/shots.js` as scripts and `await ready()`.
3. `roll(Object.keys(SHOTS), 26)` saves every 26th frame to `p/` as a preview. `roll(names)` saves every frame to `f/` as `<shot>_0000.jpg`, with `<shot>.json` listing the game's sound cues as `[frame, name, strength, pitch]`. Progress is in `rolled`, errors in `rollErr`.

30 fps, 90 beats a minute: 20 frames to a beat, 80 to a bar. Shots: a = the country, b and c = the cast, d = gliding, e = storm, f = Crookgate fights, g = the ringer, h = sunset and title.

The end card must credit the knight: "knight" by sanyaork, CC BY 4.0.
