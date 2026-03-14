# Install Report: LexDraft Local for Word

Date: 2026-03-09

## Purpose

This document is a practical installation report and reference playbook for bringing the `LexDraft Local` Word add-in onto a target device that has Microsoft Word installed and little else.

It is written so that a Codex-style agent, or a human operator following agent-like steps, can execute the installation path directly.

Important: this is a reference path, not a guaranteed universal script. Real devices vary. If a step fails because of policy, networking, certificates, account restrictions, or Office build differences, the operator should diagnose the specific blocker and adapt instead of forcing the exact sequence below.

## What This Project Is

`LexDraft Local` is a local-first Microsoft Word task pane add-in.

Project-specific behavior:

- The Word add-in manifest currently points to `https://localhost:3000`.
- The frontend is served by Vite on port `3000`.
- The local API runs on `http://127.0.0.1:3001`.
- The frontend proxies `/api` requests to the local API.
- The default provider is `demo`, so basic Word integration tests do not require an external AI API key.

Because of that architecture, the installation path is very different on Windows versus iOS/iPad.

## Reference Validation Completed on Windows

The following reference installation was completed successfully on a Windows device:

- Confirmed desktop Word was installed.
- Installed Node.js LTS because the machine did not initially have `node` or `npm`.
- Trusted the local Office development certificate.
- Added the Edge WebView localhost loopback exemption required for desktop Word add-ins served from `localhost`.
- Ran `npm run check`.
- Ran `npm run validate`.
- Started the add-in and successfully sideloaded it into Word.
- Confirmed the local UI and API endpoints responded correctly.

## Windows Reference Path

### When to Use This Path

Use this path when the recipient has:

- Windows 10 or Windows 11
- desktop Microsoft Word
- the project folder copied locally
- permission to install Node.js and trust a local certificate

This is the best path for this repository in its current form.

### Recommended Assumptions

- PowerShell is available.
- `winget` is available. If not, use the direct Node.js installer instead.
- The operator can reopen PowerShell after installation if PATH changes do not apply immediately.

### Installation Steps

1. Open PowerShell in the project root.

2. Install Node.js LTS.

```powershell
winget install OpenJS.NodeJS.LTS --scope user --accept-package-agreements --accept-source-agreements
```

Fallback if `winget` is unavailable:

- Download and install Node.js LTS from [nodejs.org](https://nodejs.org/).
- Reopen PowerShell after installation.

3. Verify the runtime.

```powershell
node -v
npm -v
```

4. Install project dependencies.

```powershell
npm install
```

5. Install and trust the Office development certificate.

```powershell
npx office-addin-dev-certs install
```

6. Validate the project before launching Word.

```powershell
npm run check
npm run validate
```

7. Start the local frontend, local API, and Word sideload flow.

```powershell
npm run start
```

8. If desktop Word or the Office tooling reports that the add-in cannot open from `localhost`, add the WebView loopback exemption and run the start command again.

```powershell
CheckNetIsolation.exe LoopbackExempt -a -n="Microsoft.win32webviewhost_cw5n1h2txyewy"
npm run start
```

9. In Word, confirm that:

- the `LexDraft Local` group appears on the `Home` tab
- the `Launch Assistant` button opens the task pane
- the task pane loads without certificate or network errors

10. Run a basic smoke test in Word.

- Select sample text.
- Run `Review Risks` or `Improve Drafting`.
- Confirm output is generated.
- Test `Replace Selection` or `Insert After Selection`.

### Expected Result on Windows

If the installation succeeds:

- Word loads the add-in from `https://localhost:3000/taskpane.html`
- the add-in can call the local API on `http://127.0.0.1:3001`
- `demo` mode works without external credentials
- the user can read text from Word and write results back into the document

### Useful Windows Commands

```powershell
npm run dev
npm run start
npm run stop
npm run check
npm run validate
```

### Windows Troubleshooting Notes

- If `node` or `npm` is still not found after installation, close and reopen PowerShell.
- If port `3000` or `3001` is already in use, stop the conflicting process or update the project configuration consistently.
- If certificate trust fails, rerun the cert install step and approve the trust prompt.
- If Word opens but the task pane does not load from `localhost`, the loopback exemption is the first thing to check.
- If sideload succeeds but the UI is blank, inspect the runtime log at `%LOCALAPPDATA%\Temp\OfficeAddins.log.txt`.

## iOS / iPad Reference Path

### Important Limitation

An iPad-only device with just Microsoft Word is not enough to run this repository as a fully local installation in its current form.

Why:

- iPad cannot run the local Node.js development stack used by this project.
- this project currently depends on `localhost`
- Microsoft documents that Office add-ins on iPad cannot be sideloaded when the add-in is running on `localhost`
- sideload testing on iPad requires a separate Windows or Mac computer plus iTunes or Finder

So the correct agent behavior is:

- do not promise a direct iPad-only local install
- convert the add-in to a non-local deployment path first

### Minimum Viable iOS Path

Use this path when the target user mainly uses Word on iPad, but a helper Windows or Mac machine is available for packaging, hosting, and sideloading.

### Installation Steps for iOS / iPad

1. Prepare a non-local HTTPS host for the add-in.

The current project cannot stay on `localhost` for iPad testing. Move the frontend and API to a reachable HTTPS domain, VM, or internal server.

2. Update the project so that all manifest URLs point to the non-local host.

At minimum, replace the `https://localhost:3000/...` URLs in `manifest.xml`.

3. Update the frontend/backend routing as needed so the iPad can reach the API.

The current local proxy and API assumptions are designed for a Windows development machine, not for iPad-only execution.

4. Test the hosted version from a desktop browser first.

Before touching the iPad, confirm the hosted UI and API are reachable over HTTPS from a normal browser outside the development machine.

5. Use a helper Windows or Mac machine to sideload the add-in manifest onto the iPad.

- On Windows, use iTunes.
- On macOS Catalina or later, use Finder.

6. Connect the iPad to the helper machine and sideload the `manifest.xml` file into Word on iPad.

7. Open Word on the iPad and verify the add-in loads from the non-local HTTPS host.

8. Run the same smoke test as on Windows.

- open the task pane
- run a `demo` action
- confirm result rendering
- confirm Word-side behavior is acceptable on the mobile UI

### If the Recipient Truly Has Only an iPad and Word

If there is no helper computer and no managed deployment channel, this local prototype is not a realistic installation candidate on that device.

The operator should choose one of these alternatives:

- move the add-in to a hosted environment and use an organization-managed deployment path
- give the user a Windows machine for local development-style installation
- treat iPad as a test client only, not as the installation host

### Organization-Managed Alternative for iOS

If the recipient is inside a Microsoft 365 organization, a better long-term path is usually:

1. host the add-in on a non-local HTTPS environment
2. publish or deploy it through Microsoft 365 admin tooling
3. verify tenant policy, account type, and client build support on the iPad

This is usually a better distribution model than repeated manual sideloading, but it still requires non-local hosting and tenant-level setup.

## Recommended Agent Mindset

For a Codex-style agent, the correct operating model is:

- treat this document as a starting path, not as a rigid script
- verify the machine state before each major step
- prefer the Windows path for this repository as-is
- treat the iOS path as a hosted deployment workflow, not a local one
- if the environment differs from the assumptions here, adapt early instead of retrying the same failing step

## Short Decision Summary

- Windows desktop Word: supported and practical for this repository now
- iPad / iOS Word with a helper computer and non-local hosting: possible as a testing or deployment path
- iPad / iOS Word with no helper computer and no hosted environment: not practical for this local prototype

## Official References

- Microsoft Learn: [Sideload Office Add-ins on iPad for testing](https://learn.microsoft.com/en-us/office/dev/add-ins/testing/sideload-an-office-add-in-on-ipad)
- Microsoft Learn: [Test and debug Office Add-ins on a non-local server](https://learn.microsoft.com/en-us/office/dev/add-ins/testing/test-debug-non-local-server)
- Microsoft Learn: [We can't open this add-in from localhost](https://learn.microsoft.com/en-us/troubleshoot/microsoft-365-apps/office-suite-issues/cannot-open-add-in-from-localhost)
- Microsoft Learn: [Deploy and publish Office Add-ins](https://learn.microsoft.com/en-us/office/dev/add-ins/publish/publish)
