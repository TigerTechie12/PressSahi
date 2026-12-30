# PressSahi

**When the Hindi menu says “press three for refunds”, where does the caller land?**

PressSahi checks the numbers in a multilingual phone menu against a simulated switchboard. In the example, pressing 3 sends the caller to Sales. Switch to English, compare the scripts, then fix the Hindi prompt and rerun the check.

[Desktop preview](docs/desktop.png) · [Mobile preview](docs/mobile.png) · [System design](docs/design.md)

![Hindi script with an intentionally incorrect refund key, detected in the routing report](docs/desktop.png)

## Run locally

Use Node.js 22.13 or newer. No package install is needed. From the project folder run the following in PowerShell.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Set `SARVAM_API_KEY` in that local file with a key from [Sarvam Indus](https://indus.sarvam.ai/key-management). Save it privately. Script checks work without a key. The server reads the key from the process environment first, then from the local file on each request.

```powershell
node server.mjs
```

Open [the local app](http://127.0.0.1:4173). If it is already running, just reload the page.

## Try the checkpoint demo

1. Select **Hindi** and **Reset example**. The preloaded prompt has a deliberately wrong number for Refunds. The expected result is 2/3.
2. Click **Generate voice** to send the displayed menu to [Sarvam Bulbul v4 Flash](https://docs.sarvam.ai/api-reference/text-to-speech/convert). Listen for “तीन” in the first instruction. Save the WAV for evidence.
3. Choose **Correct script & retest**. The result changes to 3/3. Generate again to hear “एक”. New synthesis requests use Sarvam credits. The running server caches successful clips by script.
4. Switch to English or change any announced key. **Export report** downloads JSON for both current menus. Each generated prompt includes a synthesis timestamp and model name. Untested prompts have null synthesis metadata.

### Verification

```powershell
node --test
```

Offline tests cover all 54 menu combinations, bad input, missing credentials, simulated provider responses, audio caching and transcription retries.

After generating a menu WAV, select **Transcribe recording** to send that exact clip to Saaras v4. Compare the returned text with the menu while listening. Export report includes the transcript and recording ID. Changing an announced key selects a different script. The routing score continues to use the scripted keys.

```powershell
node checkpoint.mjs
```

This separate live smoke test starts a temporary local server, requests one Hindi WAV using your credits, and writes it with a before/after routing report into a timestamped folder under `recordings/`. It exits with a failure if credentials are missing or the request fails. Listen to the recording before presenting it. The checkpoint command generates only the original prompt.

## Scope

### Test your own recording

Open **Test my recording** on the home page. Select a mono or stereo PCM WAV up to 30 seconds and 8 MiB. Pick Hindi or English and assign Refunds, Technical support and Sales once each across keys 1, 2 and 3. Click **Test recording** to submit the clip to Saaras. The local server forwards the audio in memory. New tests use API credits.

The parser recognizes the short menu templates shown in the sample, including digit and number-word variants. For unfamiliar or ambiguous phrasing it asks for review. **Play phrase** appears when the recognized clause has a unique match in Saaras's word timings. You can always preview a valid uploaded WAV in the audio player. Changing the switchboard rechecks the current transcript locally. **Export recording report** saves the mapping, transcript, per-department results and available time ranges.

### Manual test checklist

| Test | Steps | Expected result |
| --- | --- | --- |
| Known Hindi mismatch | On the sample page select Hindi, reset the example, generate voice and download WAV. On the upload page choose that file and Hindi, leave the default mapping and click Test recording. | With the standard transcription, Refunds reaches Sales on key 3. Support and Sales are correct. |
| Phrase replay | Click Play phrase beside Refunds, then beside Sales. Open Read transcript. | Each click plays the corresponding instruction and stops. The two buttons select different parts of the same recording even though both instructions say 3. |
| Custom mapping | For that same upload change key 1 to Sales and then key 3 to Refunds. | During the duplicate assignment, the page asks for different departments. Once valid, Refunds is correct and Sales is misrouted. |
| Export | Click Export recording report after changing the mapping. Open the downloaded JSON. | It contains the selected filename and language, the new mapping, transcript, findings and phrase times in seconds where available. |
| Clean English menu | On the home page select English, reset the example, generate its WAV and download it. Upload that WAV, select English, restore the default mapping and run the test. | For the standard transcript, all three destinations are correct. Switching language or choosing a new file clears the previous findings. |
| Missing instruction | Record a short English PCM WAV saying only “For refunds, press one.” Test it with the default mapping. | If Saaras recognizes that line, Refunds is correct. Technical support and Sales need review. |
| File errors | Try a non-WAV file via the file picker's All files option, or a PCM WAV longer than 30 seconds. Then choose a valid short WAV. | The invalid upload shows a format or duration message. Selecting the valid replacement allows another test. |
| Existing sample workflow | Go to Sample menu, select Hindi, reset, then Correct script & retest. Generate and transcribe the corrected menu. | The script improves from 2/3 to 3/3. The transcript can be reviewed and replayed independently. |

Run `node --test` for offline regression coverage of the original simulator, upload validation, custom mapping and timing alignment.

The current checker compares structured script keys with a fixed simulated IVR. The example error is intentional. Neither the score nor the screenshot proves that audio was generated or pronounced correctly. The app places no phone calls. Live speech generation requires a working API key and network access. Do not expose this local prototype on the public internet. Keep the key, local recordings and .env out of Git.
