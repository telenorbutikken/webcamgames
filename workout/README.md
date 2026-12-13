# Neon Workout – webcam workout with a voice coach

Your webcam counts your reps (MediaPipe Pose, running locally in the browser), and an English voice coach counts out loud, gives form tips and tells you when each exercise is complete. Self-generated workout music (Web Audio) or your own MP3.

## Deploy to Netlify
1. Go to https://app.netlify.com/drop
2. Unzip and drag the `treningsspill` folder into the window.
3. Open the https address, press START WORKOUT and allow the camera.

## Run locally
    cd treningsspill
    python3 -m http.server 8000
Open http://localhost:8000

## Camera on Mac
System Settings → Privacy & Security → Camera → turn on Google Chrome.
