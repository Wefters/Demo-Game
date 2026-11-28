# Wefter Demo Game

**Drift**, a small landscape game that tries out what Wefter gives games: the `game` profile, multitouch,
back handling with `onBack()`, hidden system bars, gestures, edge protection, the safe area and Web Audio.

- Left thumb steers (a joystick appears where it lands), right thumb fires. Every finger is tracked on its own.
- Back pauses; back in the pause menu asks to quit; back at the title leaves the app (Android).
- The **Test panel** (title or pause menu) changes every system bar and gesture setting at runtime and shows
  what the app reports: bars, gestures and what the platform supports, the safe area and its CSS variables,
  back events, the audio state, fingers and frame rate.

## Run it

```bash
pnpm install
pnpm build
pnpm exec wefter run android   # or ios
pnpm exec wefter run android --watch   # with the dev server
```

See `wefter.config.json`: `"profile": "game"` and `"orientation": "landscape"` are all the game sets up.
