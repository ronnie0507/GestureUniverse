# How the models are integrated

1. Browser loads index.html and JavaScript from a localhost Python HTTP server. MediaPipe and Three.js are pinned vendor dependencies cached locally on first run. The backend checks SQLite and model artifacts, serves immutable model weights and provides GET /api/health, GET /api/events and POST /api/events.
2. Enable camera starts local video with getUserMedia. MediaPipe Hand Landmarker processes one hand for actions; cameras never upload frames. View the overlaid hand joints. Browser normalizes the coordinates and calls the trained CNN (poseCNN).
3. CNN evaluates frame-by-frame at a practical sampling interval (63ms target). Confidence threshold is 0.80 plus a three-frame stable-pose requirement. Palm drags orbit, fist toggles pause, OK sign zooms in, and point holds select a highlighted planet. Manual buttons and zoom-out key remain available.
4. While pointing, retain 16 frames of the index-fingertip trajectory. LSTM evaluates the sequence and accepts a gesture only with confidence above 0.82, adequate movement and cooldown. Clockwise/counterclockwise changes planet. The Move classifier is paired with displacement-based direction gating, not a separately trained left/right classifier. No-hand and multiple-hand input reset tracking.
5. Recognized semantic commands call Three.js view functions for camera transition, orbit, zoom, animation pause or selection. Status, confidence and timing appear in the UI. Keyboard and mouse operate independently.
6. Accepted events are sent to SQLite via the REST API. Logs contain model name, action, confidence, latency and selected planet. Model runs persist metadata in model_runs. The dashboard reads history and displays saved metrics, confusion matrices, and loss curves.
7. System Check confirms model inference probabilities, database read/write startup, rendered WebGL pixel and webcam/landmark detection. Live tests remain pending until Windows access is restored.

## Key design decisions

Parallel landmark CNN and trajectory LSTM were chosen to reduce dependencies and train time. The original 64x64 image CNN and V sign are outside the current implementation; manual supernova and zoom-out remain. No claim is made that either model was tested with a real webcam in this development environment. The UI must be checked on Windows and at 1366x768 before presentation.
