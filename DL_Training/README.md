# Recorded-data model training and evaluation

## Data provenance and split

Source: [kinivi/hand-gesture-recognition-mediapipe](https://github.com/kinivi/hand-gesture-recognition-mediapipe), Apache 2.0; see DATA_LICENSE.txt. Only numerical landmark and trajectory features are used. No webcam images are stored.

- Static input: model/keypoint_classifier/keypoint.csv, Git blob e8a70f80d552752ee6c5f888da1aec225063322e. 4,787 original labeled rows.
- Motion input: model/point_history_classifier/point_history.csv, Git blob c304cdda4d1cdc1aed057f4b38f0acb8e54750ca. 5,296 original labeled rows.
- Exact duplicates removed by row. Each class is divided in recording order at 70% and 85%, with 32 discarded rows before each boundary. Dataset does not provide subject/session IDs, so adjacent-frame leakage is reduced, not eliminated. Subject-independent accuracy is unknown.
- CNN preprocessing was revised after viewing an initial exploratory result. Reported test performance is exploratory, not a pristine final blind test. No live-webcam accuracy or FPS result has been established.

## CNN architecture

Input is 21 MediaPipe hand joints, each represented by two coordinates (42 values). Translate by wrist, rotate relative to middle-finger base to standardize orientation, normalize handedness and scale. Width-three Conv1D (8 learned filters) over 21 joints produces 19 positions × 8 channels. Tanh, flatten to 152, dense 20/tanh, dense 4/softmax. Learned labels: Open palm, Fist, Point, OK. A convolution uses the same kernel across positions; flatten retains positional patterns.

## LSTM architecture

Input is 16 consecutive fingertip positions (x, y), relative to first position and normalized by maximum displacement with a 0.05 scale floor. Recurrent cells use input, forget, output and candidate gates, 12 hidden units, dense 4/softmax. Labels: Still, Clockwise, Counterclockwise, Move. Cross-entropy gradients propagate through every timestep. The motion classifier does not train on the static dataset.

## Training settings

Seed 59371. Adam learning rate 0.007, beta1 0.9, beta2 0.999, epsilon 1e-8, gradient clipping ±3, class-balanced batch size 20, cross-entropy. CNN runs 700 batch updates (14,000 sampled instances with replacement) with coordinate jitter and mirror augmentation; LSTM runs 500 (10,000 sampled instances). Validation checked every 20 updates, minimum validation loss chosen, checkpoint weights rounded to six decimals. Training and evaluation code are in neural.js. Neural.js on Node 18+ downloads the two pinned-content datasets and verifies Git blob SHA before training; writes trained.reproduced.json without changing the shipped trained.json.

## Results

| Model | Train / validation / test | Accuracy | Macro precision | Macro recall | Macro F1 | Parameters |
|---|---:|---:|---:|---:|---:|---:|
| Recorded CNN | 3221 / 590 / 720 | 87.08% | 89.92% | 89.15% | 89.09% | 3200 |
| Recorded LSTM | 3558 / 662 / 793 | 92.18% | 92.22% | 91.89% | 91.61% | 772 |

### Recorded CNN
Rows are true labels; columns are predicted labels.

| True / predicted | Open palm | Fist | Point | OK | Precision | Recall | F1 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Open palm | 193 | 5 | 30 | 1 | 100.00% | 84.28% | 91.47% |
| Fist | 0 | 232 | 4 | 0 | 80.00% | 98.31% | 88.21% |
| Point | 0 | 53 | 151 | 0 | 81.62% | 74.02% | 77.63% |
| OK | 0 | 0 | 0 | 51 | 98.08% | 100.00% | 99.03% |

Chosen validation loss 0.2888; held-out loss 0.5253.

### Recorded LSTM
Rows are true labels; columns are predicted labels.

| True / predicted | Still | Clockwise | Counterclockwise | Move | Precision | Recall | F1 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Still | 223 | 0 | 0 | 0 | 96.12% | 100.00% | 98.02% |
| Clockwise | 0 | 176 | 1 | 9 | 90.72% | 94.62% | 92.63% |
| Counterclockwise | 0 | 0 | 192 | 0 | 88.07% | 100.00% | 93.66% |
| Move | 9 | 18 | 25 | 140 | 93.96% | 72.92% | 82.11% |

Chosen validation loss 0.4820; held-out loss 0.2799.

Machine-readable full training loss, validation curves, counts and metrics are in metrics.json. All shipped checkpoint predictions were recomputed on the same held-out rows in the agent's JavaScript execution environment, matching both confusion matrices. The result measures recorded data and is not verified on the user's webcam.

## Metrics explained

Accuracy is correct predictions divided by total test samples; precision is TP/(TP+FP); recall is TP/(TP+FN); F1 is their harmonic mean. Macro averages give equal weight to each class. Low class support (especially OK) and unknown participants must be discussed in viva.
