# InternSignal for iPhone

Expo SDK 58. Uses the website's own server (`delivery/match`, `delivery/practice`) and the public `docs/jobs.json`. No server code lives here.

## See it in a browser, with made-up data (Windows PowerShell)

```
cd internsignal\app
npm.cmd install
$env:EXPO_PUBLIC_DEMO="1"; npx.cmd expo start --web
```

The demo login code is 123456. Practicing out loud doesn't work in the demo. Live data works on a phone only: the server answers browsers on internsignal.com and nowhere else.

## Build to TestFlight

Needs an Apple developer account that can make certificates. Clear the demo setting first, or use a new window.

```
cd internsignal\app
npm.cmd install
npx.cmd eas-cli@latest build -p ios --submit
```
