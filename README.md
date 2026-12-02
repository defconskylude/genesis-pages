# genesis-pages

Scripts that render Genesis Health pages inside GoHighLevel. GHL holds one line; the content lives here.

## Listicle: "7 Things First-Timers Discover" (stage 2)
GHL Custom JS/HTML element (set that section to full width with 0 padding):
```html
<div id="genesis-listicle"></div><script src="https://defconskylude.github.io/genesis-pages/listicle.js"></script>
```

### How the headline testing works
- Each new visitor gets one headline from `CONFIG.headlines` (only those with `active: true`). A returning visitor keeps the same headline for 7 days.
- **Learning:** traffic is split evenly until every active headline has 100 views.
- **After that:** headlines with a higher click rate get more traffic (Thompson sampling). It only looks at the last 14 days, so when a headline's click rate dips, its traffic drops on its own. 15% of visitors always get a random headline, so a headline that lost can win back traffic.
- **Click rate** = visitors who clicked any intake button ÷ visitors who saw the headline, each counted once per visit. Bots and ad-review crawlers aren't counted.
- Every intake button says "Get Started Online Now" and links to `https://intake.trygenesis.com/?landing=listcle_t` (no UTMs). Change both with `ctaText` and `ctaQuery` in `CONFIG`. The tracker still records which headline each click came from.

### Change things (edit `CONFIG` at the top of `listicle.js`, then commit and push. Live in ~10 min.)
- **Swap or add a headline:** edit `h1`/`sub`, or copy a block and give it a new short key (lowercase letters, numbers, `-`, `_`).
- **Retire a headline:** `active: false`.
- **One headline for everyone (stop testing):** `mode: "fixed"` and set `defaultHeadline`.
- **Force a headline for one ad:** add `?h=<key>` to the GHL page URL (for example `?h=alone`). Those visits are still tracked under that key.

### One-time tracker setup (Google Sheet, free)
1. Create a new Google Sheet named "Genesis listicle tracker".
2. Extensions → Apps Script. Delete the sample code and paste in `apps-script/Code.gs`. Change `POSTBACK_KEY` to a long random string. Save.
3. Choose the `setup` function and click Run. Approve the permissions (it only touches this sheet).
4. Deploy → New deployment → type **Web app** → Execute as **Me** → Who has access **Anyone** → Deploy. Copy the web app URL (ends in `/exec`).
5. Paste that URL into `statsUrl` in `listicle.js`, then commit and push.
6. **Dashboard:** open `<web app URL>?view=dashboard` (add `&days=7` or `&days=30` to change the window). It shows views, clicks, click rate, the last 3 days, how many saw the offer box, and a status for each headline (Learning / Leading / Testing / Dipping).

If you edit `Code.gs` later: Deploy → Manage deployments → edit → Version: New version. That keeps the same URL.

### Optional: count real intakes, not just clicks
If Genesis's intake system or a GHL workflow can fire a webhook when someone finishes, have it call:
`<web app URL>?event=convert&v=<headline key>&key=<POSTBACK_KEY>`
(The intake links no longer carry the headline key, so this needs a way to know which headline the person saw, for example by adding `lp_variant` back to `ctaQuery`.)
Those show in the dashboard's "Intakes" column. The headline picker still uses clicks, because clicks come in faster and in larger numbers.

### Privacy
The tracker stores only: time, event (view/offer/click/convert), headline key, utm_source, utm_campaign and a random visit ID. No names, emails, IP addresses or health answers. Nothing is sent to Meta.

### Local test
`test.html` and `test-local.js` are not committed. Serve the folder locally and open `test.html`.
