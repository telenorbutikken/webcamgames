# Jungle Dash Cam 🌴🏃

An endless jungle runner that you control with your body through the webcam.

- **Step left / right** to switch between the 3 lanes
- **Jump** over logs
- **Duck / squat** under beams
- Dodge rocks and collect coins. The run keeps getting faster.

Stand about 2 m from the camera. The game calibrates your neutral position, lets you practice each move, and pauses automatically if you leave the picture.
Keyboard fallback: ← → for lanes, ↑ or Space to jump, ↓ to duck, P to pause. On touch screens, swipe.

Static site with no build step. It uses Three.js (3D), MediaPipe Pose Landmarker (body tracking, runs locally), Web Audio (music and sound effects) and speechSynthesis (English voice coach). The best score is saved in localStorage.
