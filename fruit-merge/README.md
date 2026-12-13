# Fruit Merge Cam 🍒➡️🍉

A fruit merging game (Suika / Watermelon style) that you control with your **webcam**:

- Hold **one hand** up in front of the camera, palm facing it.
- Move the hand **left / right** to move the fruit.
- **Close your hand into a fist** to drop. Open it again for the next fruit.
- Two identical fruits merge: cherry → strawberry → grape → dekopon → persimmon → apple → pear → peach → pineapple → melon → watermelon.
- Game over when fruits stay above the dashed line for a few seconds.

**Dance Mode** (optional): the camera also tracks your body, and you have to keep dancing to keep the game running. If you stop, the game pauses until you dance again.

There is also a mouse/keyboard mode (move + click, or ← → and Space, P = pause).

## Tech
Static site with no build step. Uses Matter.js (physics) and MediaPipe Hand + Pose Landmarker (hand and body tracking, runs locally in the browser), both loaded from jsDelivr. The music and sound effects are synthesized with Web Audio. Your best score and settings are saved in localStorage.

## Deploy
Drag the folder onto https://app.netlify.com/drop, or run `netlify deploy --prod --dir .`. The camera needs HTTPS, which Netlify provides, or localhost.

Local: `python3 -m http.server 8000`, then open http://localhost:8000

## Music
8 generated tracks: Fruit Pop, Chill Lo-Fi, Pixel Party, Neon Drive, Island Marimba, Fruit Jazz Café, Zen Garden and Dance Floor, plus Random (shuffles every ~2.5 min) and Off. Choose one in Settings; in-game press M (or the music button) for the next track, Shift+M for on/off. Tracks crossfade and the choice is saved.
