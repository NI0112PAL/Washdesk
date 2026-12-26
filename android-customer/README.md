# WashDesk customer app (Android)

A small native Android app for a laundry's **customers**: order a pickup, track clothes, order again.
One APK works for every shop. On first start the customer pastes the shop link (or types the shop code); the app checks
that the shop exists and opens it directly from then on. *Change shop* in the top bar switches.

The screens are the web app's own `/order/<shop>` and `/track/<shop>/<token>` pages, so rate lists, prices and new
features reach customers with a normal site deploy. A new APK is only needed when something in this folder changes.
The app itself adds: the remembered shop, WhatsApp / dialer / UPI / maps hand-off, the location permission, camera and gallery
for item photos, the Back button and an offline screen. Staff pages and other sites never open inside it (`Links.java`).

## Build

Needs Node, a JDK (11+) and the Android SDK (platform 36, build-tools 35+). No Gradle.

```bash
node android-customer/build.mjs                          # live site
node android-customer/build.mjs --site https://my.shop   # another domain
```

Result: `android-customer/dist/WashDesk-Customer-<version>.apk`. For an update, raise `versionCode` and `versionName`
in `app/src/main/AndroidManifest.xml` first.

## Signing key: back it up

The key is in `~/.washdesk-keys` (`customer.jks` and `customer.password.txt`), never in the repo. Android only installs an
update signed with the same key, so losing it means every customer has to uninstall and reinstall.

## Links open in the app

The build writes `public/.well-known/assetlinks.json`. Once that file is deployed on the site, tapping an order or
tracking link (WhatsApp, QR scan) opens the app instead of the browser. Until then, customers can paste the link.

If the site moves to a new domain, build again with `--site` and give customers the new APK.
