# Development stages and test status

| Stage | Commit | Contents |
|---|---|---|
| 1 | [fabc97e1](https://github.com/ronnie0507/GestureUniverse/commit/fabc97e18627d0f336bf3ba0f8257764932f65fe) | Repository initialization |
| 2 | [ccaffe5c](https://github.com/ronnie0507/GestureUniverse/commit/ccaffe5cb8d162830b3d76413142890d5a575153) | feat(ml): add trained CNN and LSTM checkpoints and reproducible training |
| 3 | [83ab3cd4](https://github.com/ronnie0507/GestureUniverse/commit/83ab3cd4b4f5164c7f8d6ccd647b652df7a1c3ce) | docs(ml): record dataset provenance, metrics, confusion matrices and integration |
| 4 | [e9f1ffe3](https://github.com/ronnie0507/GestureUniverse/commit/e9f1ffe3cc14ea3d4994976b9b416ea6ec5137fa) | feat(backend): add local HTTP API, SQLite storage and Windows launcher |
| 5 | [fb7fe56a](https://github.com/ronnie0507/GestureUniverse/commit/fb7fe56a8b8116426bff6d9cd23bb67f3ec3ea8c) | feat(ui): implement premium interactive 3D solar system |

## Verification

- PASS: both trained models evaluated again on recorded held-out rows, with confusion matrices matching saved checkpoints.
- PASS: isolated JavaScript test with simulated DOM and renderer, covering model initialization, all eight planet selections, next/previous wrapping, overview, reset, supernova button and no-hand suppression.
- Tests added: HTTP endpoints and SQLite writes/validation, neural inference shape and probability checks, metrics consistency and recorded-data re-evaluation. Run `python -m unittest discover -s tests -p "test_*.py" -v` and `node tests/test_models.cjs --recorded`. Tests use temporary SQLite storage.
- Pending: actual Windows installation and UI render, webcam start/stop, gesture reliability, camera recovery, layout on laptop display, actual FPS and latency. Use Start.cmd, System Check and the acceptance list below. The local execution service currently fails with CreateProcessWithLogonW error 3; this is an environment blocker, not a recorded test result for the app.

## Local acceptance checklist

1. Clone repository into the requested D: folder using an authorized local Codex session.
2. Run Windows Start.cmd. Allow the first launch to cache dependencies. Verify health and database, model inference and 3D frame in System Check.
3. Test webcam, show one palm and check detected landmarks; dismiss the diagnostic panel and test each gesture. Close and restart camera; verify no commands on hand loss.
4. Test all eight manual selections, zoom, reset, pause, supernova, keyboard and mouse. Ensure the user can read Model Lab at 1366×768.
5. Validate logs persist across restart and report observed results, actual FPS/latency where available. Record failed cases instead of inventing success.
6. Commit local fixes as separate stages with brief descriptive body and push. Never commit webcam photos, assets cache, tokens, personal data or runtime database.
