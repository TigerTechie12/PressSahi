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

The current checker compares structured script keys with a fixed simulated IVR. The example error is intentional. Neither the score nor the screenshot proves that audio was generated or pronounced correctly. The app places no phone calls. Live speech generation requires a working API key and network access. Do not expose this local prototype on the public internet. Keep the key, local recordings and .env out of Git.
