# Optional Google AdSense integration

> Portfolio context. The public simulator runs with advertising disabled. This guide documents the retained optional consent and advertising adapter for the separately configured Supabase runtime. The current project scope and setup live in the [README](../README.md).

Default: `ADS_ENABLED=false`, `ADS_CMP_ENABLED=false`. Preview and demo never load an advertising provider. The product must remain useful with zero ad revenue.

## Prepared implementation

Manual banner placements exist only on the substantive public home page and original guide articles. Authenticated visitors are excluded. Forms, account/admin pages, charging flows, maps and the fictional simulator are excluded. Public-to-private navigation uses document navigation so advertising scripts do not carry into private pages.

A validated publisher ID (`ca-pub-` plus 16 digits), two numeric slot IDs, a real privacy contact, Supabase mode, and both enable flags are required before advertising can render. Publisher identifiers are public configuration, not secret API credentials. `/ads.txt` returns 404 while ads are disabled; it publishes the configured Google DIRECT record when enabled.

The visitor must first allow advertising controls. The implementation then loads Google's Funding Choices CMP and waits for its TCF event. Advertising waits for a settled, loaded CMP response with either GDPR-not-applicable or Google vendor and device-storage consent. Requests are non-personalized. Withholding/withdrawing the site preference prevents provider loading; withdrawing reloads the document. A missing/blocked/failed CMP fails closed. Blocked/unfilled ads must never gate product use or fabricate earnings.

**The small VoltNest preference control is not a certified CMP and is not represented as one.** You must configure Google Privacy & Messaging correctly, test signals for the audiences you serve, and follow the current publisher requirements before enabling the flags. Non-personalized ads can still use cookies for frequency capping and reporting.

## Activation is future operator work

1. Publish useful original content, accurate privacy/contact information, and complete the AdSense site/account review yourself. Approval and earnings are not guaranteed.
2. Create the manual display units and configure Google's certified consent messaging for the regions served. Do not enable Auto Ads that would place banners in excluded flows.
3. Enter publisher and slot identifiers securely in hosting configuration. Set the CMP flag only after that configuration has been verified.
4. Recheck CSP against actual provider requests without broad wildcards or disabling security. Test consent reject/accept/withdraw, blockers, unfilled inventory and navigation into private screens.
5. Only then enable advertising. No activation or account setup was performed by the coding release.

Official references: https://support.google.com/adsense/answer/7299563 and https://support.google.com/adsense/answer/9007336 . Recheck current requirements at activation time.
