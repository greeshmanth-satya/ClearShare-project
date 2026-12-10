# ClearShare — consent-based screen sharing

One laptop and one phone connect through the same website. The laptop user must approve each new viewing session and select the screen in the browser permission dialog. Closing the laptop sharing page ends capture. No audio, remote input, background service or monitoring-control bypass.

## Local Windows demo
Install Node.js 22 or newer on the signaling server (no packages required). If the server is hosted elsewhere, neither device needs Node.js installed. Extract the ZIP and open the screenshare_app folder in VS Code. In PowerShell set two distinct strong passwords (12+ characters):

```powershell
$env:HOST_PASSWORD = 'replace-with-a-strong-host-password'
$env:VIEWER_PASSWORD = 'replace-with-a-different-viewer-password'
node server.js
```

Open http://localhost:8080 in two desktop browser tabs. Choose Laptop and sign in with the host password in one; choose Phone and use the viewer password in the other. Press Start sharing / Approve viewer on the laptop tab and select a screen or window. This is a local demo only.

## Different networks
Deploy the included Dockerfile on an authorized HTTPS-capable hosting service, using one instance only (sessions are in memory). Set the passwords as service secrets, BIND_HOST=0.0.0.0, and expose the service via HTTPS (port 8080 by default, or platform PORT). Do not expose the plain HTTP port directly. Both devices open the same stable HTTPS URL. The ZIP does not provide a public URL, fixed IP, hosting or a relay account.

WebRTC may connect directly, but different networks frequently require an authorized TURN relay. Configure these environment variables with your own service details:
- STUN_URL: optional STUN endpoint.
- TURN_URL: TURN or TURNS endpoint, preferably TLS.
- TURN_USERNAME and TURN_PASSWORD: credentials for your authorized relay. Use restricted and preferably short-lived credentials; rotate as needed. A production service should issue ephemeral per-session credentials.

After logout use the same URL again; the laptop must approve and start a new capture. Unexpectedly closed sessions expire after about 25 seconds. A stable domain is preferable to a raw IP for HTTPS. Browser or network suspension can interrupt sharing.

## Files and limits
- server.js: dependency-free Node signaling server and authentication.
- public/: responsive browser UI and WebRTC logic.
- Dockerfile: deployment recipe.

Two-device prototype, not a production remote administration platform. No EXE, silent capture or unattended viewing. WebRTC media is encrypted in transit; HTTPS protects login and signaling on public networks. Keep the laptop sharing page open. Use only for authorized screen sharing; follow applicable device and network rules, including examination rules. Do not log credentials or tokens. Login limits apply per server-observed source address, which can be shared behind a proxy. Not independently security audited.
