# PressSahi system design

## Checkpoint 2

A test case has a language, a caller's intent, an announced key and a destination. The switchboard is the independent source of truth. It routes 1 to Refunds, 2 to Technical support and 3 to Sales.

```mermaid
flowchart TD
  A[Language and three editable keys] --> B[Build menu script]
  A --> C[Simulate one press per caller intent]
  C --> D[Fixed switchboard]
  D --> E[Compare destination with intended department]
  E --> F[Report mismatches and expected keys]
  F -->|User approves correction| A
  B -->|Generate voice| G[Local Node server]
  G -->|Validated prompt and server-side key| H[Sarvam Bulbul v4 Flash]
  H --> I[WAV playback and download]
  I --> J[Human listening check]
```

| Module | Responsibility |
| --- | --- |
| public/menu.mjs | Fixed switchboard, localized script generation, validation and simulation |
| public/app.mjs | Prompt editing, results, corrections, audio playback and JSON export |
| server.mjs | Loopback-only HTTP service, static allowlist, server-side key and Sarvam adapter |
| checkpoint.mjs | One live generation and local evidence files |
| test.mjs | Deterministic routing and HTTP contract tests with a mock speech service |

## Decisions and limits

The speech endpoint accepts a language and three integers. It constructs the prompt itself, which limits caller input to the supported scripts. It returns audio and generation metadata. It never returns the subscription key. Edits detach the old audio. Failed requests produce an error without substituting another voice. The waveform is a decorative playback progress indicator.

The score counts how many of the three caller goals reach their expected destination under the written instructions. It cannot detect an audio-only mistake. If two departments share an announced key, each still gets an independent destination check. The inverse switchboard supplies corrections because this example has one key per department.

## Next experiment

Add a separate check of what listeners actually hear. Send a generated clip to Saaras, extract the spoken numbers and compare them with the original script. Show script, transcript and actual destination side by side. Flag ambiguous or missing numbers for human review. A transcription disagreement alone cannot establish a synthesis error.

After validating that experiment, support user-defined multi-level menus. Give every simulated caller a maximum step count and track visited states so loops produce explicit findings. Keep seeded mistakes and observed provider failures separate in every report.
