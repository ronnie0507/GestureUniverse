# AstroVerse AI / Orbit
Start.cmd runs the local Python server. Use System check to verify the database, neural inference and visible 3D frame; use Test webcam, show your hand, then dismiss the diagnostics to navigate. First launch requires Internet for Three.js and MediaPipe; assets are cached. Python 3.11+ and a WebGL-enabled browser required. No pip dependencies. Browser processing avoids recording or sending camera images.

## Models and dataset
Two trained networks use recorded MediaPipe landmark trajectories published in kinivi/hand-gesture-recognition-mediapipe (Apache-2.0). Source paths and exact blob SHA are in neural.js. DATA_LICENSE.txt is reproduced from the upstream repository. Model development used a label-wise ordered split after removal of exact duplicates, skipping 32 rows at each boundary to reduce adjacent-frame leakage. Session/participant IDs are unavailable and the CNN preprocessing was revised after an exploratory first run. Treat held-out scores as exploratory dataset performance, not independent-person or live-camera accuracy.

- CNN: 21 normalized (x,y) landmarks, canonical wrist-to-middle-finger rotation and chirality, width-3 shared convolution with 8 filters, tanh, flattened features, 20-unit dense layer, four output labels. Adam, 700 updates of batch 20. Train/validation/test: 3221/590/720. Test accuracy 87.08%, macro F1 89.09%.
- LSTM: 16 relative fingertip (x,y) positions, scaled by max absolute displacement (floor 0.05), 12 recurrent units, four output classes. Adam, 500 updates of batch 20. Train/validation/test: 3558/662/793. Test accuracy 92.18%, macro F1 91.61%. Real classes: Still, Clockwise, Counterclockwise, Move.
- Models are parallel, not a single CNN-LSTM. The CNN processes landmark arrays rather than raw hand images. The original handoff's victory gesture is not in the source dataset; the button provides that action manually. Direction of the LSTM Move gesture is gated by actual horizontal displacement, with idle release and cooldown.
- The training algorithms, loss and validation history, selected checkpoint, test confusion matrix and metrics are in neural.js and trained.json. Run node neural.js (Node 18+ and network access) to reproduce weights using verified dataset blob hashes. It writes trained.reproduced.json, leaving the shipped checkpoint intact. The two original datasets need not be present to run inference.

## Demo controls
Open palm: orbit. Fist: pause, release and repeat. OK: zoom in, release and repeat. Point: hold still to select. Draw clockwise/counterclockwise circles or point and move sideways to navigate. Mouse and keyboard remain available.

## Dependencies
Three.js r160 (MIT) https://github.com/mrdoob/three.js
MediaPipe Tasks Vision 0.10.14 (Apache-2.0) https://github.com/google-ai-edge/mediapipe
Recorded datasets https://github.com/kinivi/hand-gesture-recognition-mediapipe
The installer and live webcam still require a local Windows test. Test scores are measured on recorded data; real-world demo must be tested separately.


## Development stages
The Git history records source recovery, trained models, backend, frontend and verification. Details are in `DL_Training/`. Windows and live webcam acceptance are pending.

## Local startup

Clone this repository into `D:\GestureUniverse` (or open that existing checkout), install Python 3.11 or newer if needed, then double-click `Start.cmd`. The server prints a localhost URL and opens the browser. Ctrl+C stops it. `CacheAssets.cmd` downloads vendor assets ahead of a demonstration. Node is optional for running the included model tests and retraining.

See [DL training and metrics](DL_Training/README.md), [integration](DL_Training/Integration.md), and [development stages and tests](DL_Training/Development_Stages.md).

Start.cmd now prefers Brave on Windows and opens a camera permission request immediately. On first run the webcam preview can become visible while the hand-tracking engine downloads. If Brave has denied permission previously, allow the Camera permission for the localhost origin using the address-bar site controls, then retry.
