# Optical Shop WhatsApp Tab

WhatsApp Web sends Cross-Origin-Opener-Policy: same-origin. This disconnects a CRM page from its WhatsApp window after navigation and prevents normal page code from reusing it reliably. The optional Chrome/Edge extension performs the same direct chat navigation using the browser tab API, with no injected code on WhatsApp, no messages sent, and no access to chat contents. A chat switch still navigates to WhatsApp's direct-chat URL, so WhatsApp may show its own loading UI.

## Local installation

1. In Chrome open chrome://extensions, or in Edge open edge://extensions.
2. Turn on **Developer mode**. Select **Load unpacked** and select this folder, which contains manifest.json.
3. Reload the Optical Shop CRM browser tab. On Customers, select a customer with a valid phone number and click WhatsApp.

Install in the same Chrome/Edge profile in which WhatsApp Web is signed in. The extension handles clicks only on the production shop origin or supported local development/test origins. It prefers a WhatsApp tab in the current browser window, then another window in the same profile. It opens one tab if none exists. Existing tabs are not closed. Another browser profile is out of scope.

Without the extension, the CRM still opens the direct-chat URL, but cannot reliably reuse an isolated WhatsApp tab. For a rollout to staff, distribute the extension via your browser's supported managed deployment or store process. Do not ask staff to disable browser protections.
