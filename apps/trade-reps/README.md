# Trade Reps (Expo app)

Daily practice app for crypto traders: level map, lessons, Daily 5 puzzles, strategy gym, ranks and streaks.
Practice only, no real money.

- Open on a phone: install **Expo Go**, then open the link posted on the latest commit (the publish workflow comments it).
- Every push that touches `apps/trade-reps/` publishes an EAS Update to the `monkey-blast300` Expo project
  (`.github/workflows/trade-reps-publish.yml`, needs the `EXPO_TOKEN` repo secret).
- Run locally: `npm install && npx expo start`.
