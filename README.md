<p align="center">
  <img src="assets/transport-icon.png" alt="Toronto Transport app icon" width="88">
</p>

# Toronto Transport

See when your TTC or YRT/Viva ride is coming, plan trips across Toronto and York Region, and put your regular stop's arrivals on your Android home screen. Built with React Native and Expo.

![Illustrated rider workflow: check arrivals, plan a trip, save an exact stop, and check the Android widget.](rider-workflow.svg)

## What you can do

| Screen | How to use it |
| --- | --- |
| **Arrivals** | Search for a route or stop. Open a route to see its direction and stops. Tap a stop to see up to three upcoming arrivals. |
| **Plan** | Choose a starting point and destination. Compare trips and see where to walk, board, transfer and get off. Try **Finch Station → Union Station**. |
| **Saved** | Star a route at a specific stop and in the direction you take. Open Saved to check that same departure board again. |
| **Android widget** | Long-press your home screen, select **Widgets → Toronto Transport → Bus arrivals**, and choose up to three saved buses. |

> [!NOTE]
> Live times depend on agency coverage. Scheduled times are labeled when available; a different branch's countdown isn't a substitute for your saved branch. GO Transit is not integrated.

## Run locally

For Android, install Node.js, JDK 17 and the Android SDK. Start an Android emulator or connect an Android test device, then run from the project root:

```sh
npm ci
npm run android
```

The checked-in Android project includes the home-screen widget. This project has been tested on Android; building the iOS target locally requires a Mac and Xcode, and does not include the Android widget.

The app can show a route diagram without a Google Maps key. To enable the native Google map, copy [.env.example](.env.example) to `.env.local` and configure an appropriately restricted Maps SDK key for your platform. Never commit key values or signing material. Android debug builds use the standard local debug keystore; this repository does not supply a release-signed APK.

## How it works

- [Arrivals](src/arrivalBoard.js) combines live predictions with labeled timetable entries. [Feed integration](src/feeds.js) handles agency data.
- [Trip planning](src/router.js) runs on-device using bundled transit data. Live arrivals still require an internet connection.
- [Saved routes](src/savedBuses.mjs) retain the route, stop and direction so branches are kept separate. The [Android widget](android/app/src/main/java/ca/torontonext/transit/mapspreview/ArrivalWidget.kt) shows arrivals for user-selected favorites.

Run a few focused checks from the project root:

```sh
node scripts/arrival-board-test.cjs
node scripts/regional-planner-test.cjs
node scripts/favorite-star-test.cjs
```

## Data and attribution

- TTC and City of Toronto: contains information licensed under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/).
- YRT/Viva: contains public transit information made available under [YRT's Open Data Licence](https://www.yrt.ca/about-yrt/open-data/).
- Ontario roads: contains information licensed under the [Open Government Licence – Ontario](https://www.ontario.ca/page/open-government-licence-ontario).

Toronto Transport is an independent app, not affiliated with the transit agencies. Ninox Leathercraft artwork is a sponsor asset. Public source visibility does not grant an open-source license.
