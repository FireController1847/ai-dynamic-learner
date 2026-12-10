# Automatic workspace synchronization

The account-level shell schedules linked workspaces after 30 seconds from the first unsynced durable IndexedDB commit. IndexedDB remains authoritative for immediate edits; this is not a periodic upload or a new workspace format. First-time unlinked workspaces still require the existing explicit Sync/handoff. Matching local and cloud digests can establish the link without transferring data.

- Full snapshots are still chunked in 64 KiB units. Automatic upload starts are limited to 12 within a rolling hour per account/browser, counting manual upload attempts too, with at least 30 seconds between starts and a longer spacing of five seconds per chunk for large workspaces. The Worker independently enforces its existing upload limit. Multiple devices do not share the browser budget.
- Web Locks serialize transfers in tabs of the same origin. If Web Locks or durable browser preferences are unavailable, automatic transfers are disabled and manual synchronization remains available.
- Startup, focus, visibility, reconnect and return to Home/Profile request manifest checks; follow-up clean checks are throttled to one per minute per browser/account. No regular network poll runs while idle.
- Remote changes automatically replace a clean linked workspace only on Home/Profile while visible and not studying; elsewhere they are surfaced as pending, with manual Sync available. Existing local and remote revision checks prevent replacing edits made during a download. Conflicts stop automatic transfers and preserve the existing explicit handoff.
- Transient failures retry with exponential backoff (30 seconds to 15 minutes); HTTP 429 waits an hour; other client errors pause until manual retry. Offline work stays local.
- The new Worker returns the authenticated account ID in its manifest and checks the expected account on all sync requests. Deploy the Worker before expecting automatic sync: older Workers remain compatible with manual sync but never enable automatic transfers.

This is account/workspace infrastructure shared across all apps, not a versioned change to an individual learning app. No per-app versions or changelogs are changed.
