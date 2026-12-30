# FAQ & Security Threat Model

## Frequently Asked Questions

### How is my API key stored and handled?
Promptimizer saves your key in browser `localStorage`. For each model request, a Cloudflare Pages Function receives the key and forwards it to the selected provider.

### Can I use the app without bringing my own key?
Yes. If the site administrator has configured shared hosted keys, you can select the "Use shared hosted key" option in API Settings. Shared keys have request limits, and providers can impose their own usage caps.

### How do variables / placeholders work?
If your raw prompt contains variables like `{{data}}` or bracketed placeholders like `[INSERT QUERY]`, the optimizer will detect them and render them as interactive tags. The UI allows you to input values into a form to compile the final prompt instantly.

---

## Security Threat Model & BYO Key Security

```mermaid
graph TD
    User([User Browser]) -->|1. Stores key locally| LocalStore[(Browser LocalStorage)]
    User -->|2. Sends query + key| CF[Cloudflare Pages Functions]
    CF -->|3. Forwards directly| ProviderAPI[LLM Provider API: OpenAI/Anthropic/NVIDIA]
    ProviderAPI -->|4. Stream response| CF
    CF -->|5. Render rewrite| User
```

### 1. Browser Storage

Keys are saved in plaintext in this site's browser storage. Clear the site's browser data to remove its saved keys, history, and preferences.

### 2. Request Routing

The browser sends the key in the JSON request body to a Pages Function over HTTPS. The function forwards the request to the selected provider, including a configured custom base URL. Provider data handling is governed by the provider's own policies.

### 3. Shared Hosted Keys

Administrators configure shared keys as Cloudflare Pages secrets. The Pages Function uses the keys server-side to call the selected provider.
