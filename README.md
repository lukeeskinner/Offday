# Offday

Run `npm ci` and `npm run dev`, then open [localhost:3000](http://localhost:3000).
Run `npm run lint`, `npx tsc --noEmit`, and `npm run build` to check the app.

Today starts with a sample briefing. Confirm your weekend, try “live jazz under $60”
in Find now, or use Keep looking to create a recurring watch. Explore combines
delegation with category and budget filters. Watches supports edits, pause and
resume, deletion, and one-off runs. Activity shows completed simulated steps.

The browser stores watches, activity, availability, saves, and dismissals. The
demo checks due watches while the page is open. Scheduled times use Mountain
Time for the sample Salt Lake City profile. Search matches typed sample listings
locally, and simulated notifications appear in Activity. Browser offline mode
can be used to exercise search and watch retry states.

## Backend integration

The typed discovery contract and mock runner live in `app/agent-service.ts`.
Replace the local runner and browser store with authenticated discovery, watch,
and activity APIs. Recurrence should run in a server scheduler. Calendar consent
and availability, travel and event providers, source verification, notification
delivery, and booking handoffs will need real integrations. The frontend demo
uses sample data for all of these and simulates booking options only.
