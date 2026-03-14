# LexDraft Local for Word

LexDraft Local is a locally developed Word task pane add-in inspired by the workflow of tools such as Legora:

- Read the current selection or the full document
- Improve, redline, summarize, review, or draft clauses
- Write the result back into Word
- Use a local review playbook file
- Switch between `demo`, `OpenAI-compatible`, and `Ollama` providers

## Project Structure

- `manifest.xml`: Word add-in manifest
- `src/`: task pane frontend
- `server/`: local API service
- `data/review-playbook.json`: local review rules
- `data/runtime-config.json`: runtime settings generated after the first save

## Local Setup

1. Open PowerShell and move into the project folder:

```powershell
cd D:\word_addin
```

2. Install dependencies:

```powershell
npm install
```

3. Before the first sideload, install and trust the local HTTPS development certificate:

```powershell
npx office-addin-dev-certs install
```

If Windows prompts you to trust the certificate, allow it.

4. Start the local API, the frontend HTTPS server, and sideload the add-in into desktop Word:

```powershell
npm run start
```

This command will:

- start `https://localhost:3000`
- start the local API at `http://127.0.0.1:3001`
- sideload `manifest.xml` into Word

5. If you only want to inspect the frontend and backend without opening Word, run:

```powershell
npm run dev
```

Then open:

- `https://localhost:3000/taskpane.html`

## Testing in Word

1. Run `npm run start`
2. Open Word and create a blank document
3. Find `LexDraft Local` on the `Home` ribbon tab
4. Click `Launch Assistant`
5. Paste a sample contract paragraph and select part of it
6. Try these actions first:
   - `Review Risks`
   - `Redline Draft`
   - `Improve Drafting`
7. Then test the write-back actions:
   - `Replace Selection`
   - `Insert After Selection`
   - `Append to End`

## Provider Configuration

The add-in defaults to `demo` mode, so no API key is required for installation and Word integration testing.

To connect a real model:

1. Launch the add-in
2. Open `Open Settings` inside the task pane
3. Configure one of the following options

### OpenAI-compatible

- `Provider`: `OpenAI-compatible`
- `Base URL`: for example `https://api.openai.com/v1`
- `Model`: for example `gpt-4.1-mini`
- `API Key`: your key

### Ollama

- `Provider`: `Ollama`
- `Base URL`: usually `http://127.0.0.1:11434`
- `Model`: for example `llama3.1:8b` or any model available in your local Ollama instance

After saving, the settings are stored in:

- `D:\word_addin\data\runtime-config.json`

## Custom Review Rules

You can directly edit:

- `D:\word_addin\data\review-playbook.json`

The demo review mode uses this file to check for issues such as:

- governing law
- termination
- liability cap
- assignment
- overly broad damages exposure
- confidentiality duration reminders

## Useful Commands

```powershell
npm run check
npm run validate
npm run stop
```

## Notes

- This is a local prototype, not an official Legora product.
- Output quality depends on the provider and model you choose.
- `demo` mode is mainly intended to validate Word integration, UI flow, and the local rules engine.
# word-addin
