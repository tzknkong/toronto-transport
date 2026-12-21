# Toronto Transport

A React Native / Expo transit app for Toronto and York Region. Check TTC and YRT/Viva arrivals, plan trips across agencies, save route-and-stop combinations, and track arrivals in an Android home-screen widget.

## Run locally

Use Node.js, an Android SDK, and JDK 17. Run:

    npm ci
    npm run android

For the Android debug build, Gradle uses the standard local Android debug keystore. Release APKs are not signed by this repository. Production signing material, Google Maps keys, local build files, APKs, and original feed ZIPs are deliberately excluded.

The app has an offline route-diagram fallback. To enable native Google Maps, set TN_ANDROID_GOOGLE_MAPS_KEY (or TN_IOS_GOOGLE_MAPS_KEY on iOS) locally to an appropriately restricted Maps SDK key. Do not commit key values. The Android native project includes the widget; the iOS target requires the standard Expo native setup and a Mac to build locally.

## Data sources

- TTC and City of Toronto data: contains information licensed under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/).
- York Region Transit / Viva: contains public transit information made available under [YRT's Open Data Licence](https://www.yrt.ca/about-yrt/open-data/).
- Ontario road data: contains information licensed under the [Open Government Licence – Ontario](https://www.ontario.ca/page/open-government-licence-ontario).
- Generated data in src comes from public feeds; original download archives are not tracked. Neither this app nor its publisher is affiliated with the transit agencies.
- Ninox Leathercraft artwork is a sponsor asset; it is not a license to redistribute the brand.

This is a private project. No open-source license is granted.