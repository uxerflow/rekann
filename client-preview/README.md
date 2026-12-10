# Acme client preview

The public preview opens a fictional Amsterdam workspace without creating a session or an account. It is an assets-only Cloudflare deployment. There is no application server, database, scheduled job, email sender, private storage, or AI provider attached. Anyone with the URL can view the same synthetic company. Chat responses use local sample records. Chat edits live in memory and quick notes stay in the visitor’s browser.

The directory, company handbook, department structure, working schedules, leave events, attendance summaries and dashboard use the same sample employees. The 16 staff portraits are AI-generated and served as local WebP assets. Staff names, contact details and company records are fictional. Times use Europe/Amsterdam throughout the year. Unsupported menu items are disabled. The preview UI in `product/` is a snapshot of the reviewed application components. Its server declarations are TypeScript descriptions only. The snapshot allows this branch to be shared without publishing the development branch’s unfinished backend changes. Refresh the snapshot deliberately when promoting new screens.

## Verify locally

From the repository root run:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm check:client-preview
corepack pnpm build:client-preview
corepack pnpm exec playwright test --config client-preview/playwright.config.ts
```

To open the built preview locally, run `corepack pnpm exec wrangler dev --local --config client-preview/wrangler.jsonc --port 4388`.

## Publish the preview

Verify the Rekann profile/account and confirm the dedicated preview hostname is available. Then run the command below from this worktree. Only the contents of `dist/client-preview` are uploaded.

```sh
corepack pnpm exec wrangler deploy --profile rekann --config client-preview/wrangler.jsonc
```

The [custom domain](https://preview.rekann.app/) and the [direct Cloudflare link](https://rekann-client-preview.rekann-app.workers.dev/) serve the same static build. The preview Worker has no production or staging routes or bindings.

To verify the branded URL after deployment, run the same browser tests against the public static preview with the default DNS resolver. This command does not start a local server or redirect requests to an IP.

```sh
REKANN_VERIFY_PUBLIC_PREVIEW=1 corepack pnpm exec playwright test --config client-preview/playwright.config.ts
```

After publishing, open the dashboard and a deep link in a fresh browser session using the network’s default DNS. A public DNS lookup or a test with a forced IP can help diagnose a problem, but neither confirms a visitor can open the link. If the custom domain still fails, test the direct link and share that address until the custom domain works on the affected network.
