# Privacy Policy

**Effective Date:** December 30, 2026

This policy describes the data Promptimizer handles when you use the editor, voice dictation, or feedback.

## 1. Browser storage

The app saves preferences, personal API keys, prompt history, saved library items, and Test Bench choices in browser storage. Personal API keys are saved in plaintext. Clear this site's browser data to remove the locally saved information.

## 2. Model and audio requests

Cloudflare Pages Functions forward the data required for each model request to the selected provider or custom endpoint. Depending on the action, that data can include prompt text, test inputs, images, and your personal API key. Shared keys are loaded from Cloudflare Pages secrets. The provider's own terms and privacy policy apply to data it receives.

Voice dictation can use browser speech recognition. Your browser may use a remote speech service. When dictation uses the Whisper fallback, the app sends the audio clip to a Pages Function, which forwards it to Groq for transcription.

## 3. Usage analytics

Usage events are optional and off by default. To opt in or withdraw, open Guide → Privacy Policy and change “Share usage analytics.” Opting in sends event names, random browser and session identifiers, and paste-to-copy timing to Cloudflare Analytics Engine. The events omit prompt text and API keys. Turning the option off stops future usage events and deletes the analytics identifiers from this browser. The operator dashboard displays aggregates for the past 30 days.

The hosted site also uses Cloudflare Web Analytics to measure page performance, including page load timing. See [Cloudflare Web Analytics data collection](https://developers.cloudflare.com/web-analytics/data-metrics/data-origin-and-collection/).

The browser requests fonts from Google Fonts. Extracting text from an image loads Tesseract code and language data from jsDelivr. The text extraction runs in the browser.

## 4. Feedback

When you submit feedback, the app sends your message, any email address you entered, and the available Cloudflare Turnstile verification token to Formspree. Cloudflare Turnstile processes browser and interaction data as part of verification. See the [Cloudflare Privacy Policy](https://www.cloudflare.com/privacypolicy/) and the [Formspree Privacy Policy](https://formspree.io/legal/privacy-policy/).

## 5. Contact & Open Source

Promptimizer is an open-source project. You can inspect the source code, trace data flows, or file issues directly on our [GitHub Repository](https://github.com/OptiLabResearch/promptimizer).
