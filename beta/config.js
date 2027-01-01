// Beta Notebook settings. Both start empty, and the notebook works without them:
// with no endpoint, whatever a tester sends waits in their outbox (this browser)
// and goes out the next time they open the notebook after an endpoint is set.

// The Google Apps Script web app that writes reports into the response sheet.
// Set it after deploying beta/apps-script/Code.gs (see beta/README.md).
export const ENDPOINT = 'https://script.google.com/macros/s/AKfycbwWu45Lg8AM76NHD4-TUlDpXD7mF_Y8b_MGyppFY0-sw4ZMGd5wI6DuyOhjniVPAyRJ/exec';

// A public place to talk about the beta, shown as a link on the Hand in page.
// Empty hides the link (GitHub Discussions are not switched on yet).
export const DISCUSSIONS_URL = '';
