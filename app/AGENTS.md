# InternSignal iPhone app

- Expo SDK 58: read https://docs.expo.dev/versions/v58.0.0/ before touching an Expo API. `npm run check` must pass.
- Gabe is on Windows PowerShell: give him `npm.cmd` and `npx.cmd`.
- Look: same as the website (`docs/site.css`). Tokens in `src/theme.ts`, shared pieces in `src/components/ui.tsx`. Drawings come from `docs/art`: after `art.py` runs, `node art.js` copies them into `src/art.ts`. Partner faces in `src/lib/faces.ts` are a copy of `docs/account/skills.js`. No small labels above headings. Few words.
- Server shapes: `src/lib/types.ts` mirrors `delivery/match/index.ts`. Saving replaces the whole profile, so always send back the fields a screen doesn't show.
- **No price, upgrade button or checkout link** until Apple in-app purchase is built (Gabe's pick, Dec 24 2026; Apple guideline 3.1.1).
- **A plan is changed only where it was bought** (Gabe, Dec 24 2026). Website plans: the app shows them and links to the website; it never sends `cancel`, `keep` or `portal`, and sends `delete` only when no website plan is live. Apple plans: managed in Apple's subscriptions list, from the app and the website alike.
- To build with Apple purchases: a table of Apple subscriptions checked with Apple's server; `billing` returns `store` (`website` or `apple`, see `src/lib/types.ts`); `planOn` counts both; `cancel`, `keep` and `portal` refuse Apple plans; the website's Account menu says "manage in Apple subscriptions"; neither side sells a second plan to someone who has one; deleting an account with an Apple plan warns that Apple keeps charging until it's cancelled there.
- Playbook: the server decides who gets it (`book`). The free chapter is read from the public page. Never put the full text in this repo.
- Skills: the tab shows only when `practice` answers `show: true`, like the website. Never send `upgrade` or `downgrade`. Words and pictures in `src/lib/talks.ts` copy `docs/account/skills.js`. Out loud uses `react-native-webrtc`, so it needs a real build, not Expo Go. `src/lib/rtc.web.ts` is the browser stand-in.
- Ask before anything goes to an outside AI, through `agreed` in `src/components/Consent.tsx`: once for Anthropic, and again, naming OpenAI, before voice (Apple 5.1.2(i)); keep Delete my account in the app (5.1.1(v)); Open roles works without a login.
- Field names in `src/lib/fields.ts` are a copy: `python fields.py` from the repo root checks them.
- `EXPO_PUBLIC_DEMO=1` = made-up student, no network (`src/lib/demo.ts`), left out of normal builds.
- Session token: iOS keychain, key `internsignal.session`.
