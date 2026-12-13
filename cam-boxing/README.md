# Cam Boxing 🥊

A webcam boxing game for 2 players. Two people stand side by side in front of one webcam and punch the air. Their 3D boxers (Three.js) fight in the ring. Body tracking uses MediaPipe Pose (2 people) and runs entirely in the browser.

## Controls
- **Camera:** Jab means punching straight at the camera. Hook means swinging sideways. Uppercut means punching upward. Put both fists in front of your face to block (you still take 15% damage). Lean left or right to dodge.
- **Ready / rematch:** both players raise both hands.
- **Keyboard:**
  - P1: A/S jab, D hook, W uppercut, E block, Z/X dodge.
  - P2: J/K jab, L hook, I uppercut, O block, N/M dodge.
  - P/Esc pauses.
- Player 2 can be a human or the computer (easy/normal/hard).

## Tips
Stand about 2 m from the camera and keep your upper bodies in the frame. Player 1 stands on the left of the screen. If someone leaves the frame, the game pauses.

## Deploy
Static site with no build step: `netlify deploy --prod --dir .`. The file `_headers` sets `Permissions-Policy: camera=(self)`.
