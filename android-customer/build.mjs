// Builds the signed customer APK with the Android SDK tools only (no Gradle, no downloads, little memory).
//
//   node android-customer/build.mjs                          build for the live site
//   node android-customer/build.mjs --site https://my.shop   build for another site (custom domain)
//   node android-customer/build.mjs --new-key                first time only: create the signing key
//
// The signing key lives outside the repo, in ~/.washdesk-keys (override with WASHDESK_KEYS). Back it up: Android
// only accepts an update that is signed with the same key as the installed app.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_SITE = "https://washdesk-tan.vercel.app";
const PLATFORM = "android-36";
const MIN_API = "24";
const PACKAGE = "app.washdesk.customer";

const here = dirname(fileURLToPath(import.meta.url));
const main = join(here, "app/src/main");
const out = join(here, "build");
const dist = join(here, "dist");
const win = process.platform === "win32";
const exe = (name) => (win ? `${name}.exe` : name);

function fail(message) {
  console.error(`\nBuild stopped: ${message}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const siteArg = args.indexOf("--site");
const site = new URL(siteArg >= 0 ? args[siteArg + 1] : DEFAULT_SITE);
if (site.protocol !== "https:" || site.port) fail("--site must be a plain https:// address");

const sdk = [
  process.env.ANDROID_HOME,
  process.env.ANDROID_SDK_ROOT,
  process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Android/Sdk"),
  join(homedir(), "Library/Android/sdk"),
  join(homedir(), "Android/Sdk"),
].find((p) => p && existsSync(join(p, "platforms", PLATFORM, "android.jar")));
if (!sdk) fail(`Android SDK with ${PLATFORM} not found. Set ANDROID_HOME.`);
const androidJar = join(sdk, "platforms", PLATFORM, "android.jar");
const toolsVersion = readdirSync(join(sdk, "build-tools"))
  .filter((v) => /^\d+\.\d+\.\d+$/.test(v))
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  .pop();
if (!toolsVersion || parseInt(toolsVersion) < 35) fail("Android build-tools 35 or newer are needed.");
const tools = join(sdk, "build-tools", toolsVersion);

const jdkBin = (name) => (process.env.JAVA_HOME ? join(process.env.JAVA_HOME, "bin", exe(name)) : name);
const run = (file, argv, opts = {}) => execFileSync(file, argv, { stdio: ["ignore", "inherit", "inherit"], ...opts });
const read = (file, argv, opts = {}) => execFileSync(file, argv, { encoding: "utf8", ...opts });
// Serial GC and small heaps: the build must also work on a laptop with little free memory.
const jvm = (heap, prefix = "") => ["-XX:+UseSerialGC", "-Xms16m", `-Xmx${heap}m`].map((f) => prefix + f);
const java = (argv, opts) => run(jdkBin("java"), [...jvm(384), ...argv], opts);
const files = (dir, ext) =>
  readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(ext)).map((f) => join(dir, f));

// ---- Signing key ----
const keys = process.env.WASHDESK_KEYS || join(homedir(), ".washdesk-keys");
const keystore = join(keys, "customer.jks");
const passFile = join(keys, "customer.password.txt");
if (!existsSync(keystore)) {
  if (!args.includes("--new-key")) {
    fail(`no signing key at ${keystore}.\nRestore it from your backup, or run with --new-key if this app was never given to anyone.`);
  }
  mkdirSync(keys, { recursive: true, mode: 0o700 });
  // A password without a key is left over from a run that stopped half way: use it.
  if (!existsSync(passFile)) writeFileSync(passFile, randomBytes(24).toString("base64url"), { mode: 0o600 });
  const pass = readFileSync(passFile, "utf8").trim();
  run(
    jdkBin("keytool"),
    [...jvm(64, "-J"), "-genkeypair", "-keystore", keystore, "-storetype", "PKCS12", "-alias", "customer", "-keyalg", "RSA", "-keysize", "2048",
      "-validity", "12000", "-dname", "CN=WashDesk Customer", "-storepass:env", "WD_PASS"],
    { env: { ...process.env, WD_PASS: pass } }
  );
  console.log(`Created signing key: ${keystore}`);
}
const signEnv = { env: { ...process.env, WD_PASS: readFileSync(passFile, "utf8").trim() } };

// ---- Compile ----
rmSync(out, { recursive: true, force: true });
for (const d of ["gen/res/values", "gen/java", "classes", "test", "dex"]) mkdirSync(join(out, d), { recursive: true });
mkdirSync(dist, { recursive: true });
writeFileSync(
  join(out, "gen/res/values/site.xml"),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources><string name="site_host" translatable="false">${site.hostname}</string></resources>\n`
);

const javac = (outDir, classpath, sources) =>
  run(jdkBin("javac"), [...jvm(256, "-J"), "-Xlint:-options", "-encoding", "UTF-8", "-source", "8", "-target", "8", ...classpath, "-d", outDir, ...sources]);

console.log("1/5 link rules test");
javac(join(out, "test"), [], [join(main, "java/app/washdesk/customer/Links.java"), ...files(join(here, "test"), ".java")]);
java(["-cp", join(out, "test"), `${PACKAGE}.LinksTest`]);

console.log("2/5 resources");
const aapt2 = join(tools, exe("aapt2"));
run(aapt2, ["compile", "--dir", join(main, "res"), "-o", join(out, "res.zip")]);
run(aapt2, ["compile", "--dir", join(out, "gen/res"), "-o", join(out, "gen.zip")]);
const raw = join(out, "raw.apk");
run(aapt2, ["link", "-I", androidJar, "--manifest", join(main, "AndroidManifest.xml"), "--java", join(out, "gen/java"),
  "-o", raw, join(out, "res.zip"), join(out, "gen.zip")]);

console.log("3/5 code");
javac(
  join(out, "classes"),
  ["-bootclasspath", androidJar, "-classpath", join(tools, "core-lambda-stubs.jar")],
  [...files(join(main, "java"), ".java"), ...files(join(out, "gen/java"), ".java")]
);
java(["-cp", join(tools, "lib/d8.jar"), "com.android.tools.r8.D8", "--release", "--min-api", MIN_API, "--lib", androidJar,
  "--output", join(out, "dex"), ...files(join(out, "classes"), ".class")]);
run(join(tools, exe("aapt")), ["add", raw, "classes.dex"], { cwd: join(out, "dex"), stdio: ["ignore", "ignore", "inherit"] });

console.log("4/5 align and sign");
const version = /versionName="([^"]+)"/.exec(readFileSync(join(main, "AndroidManifest.xml"), "utf8"))[1];
const apk = join(dist, `WashDesk-Customer-${version}.apk`);
const zipalign = join(tools, exe("zipalign"));
run(zipalign, ["-f", "4", raw, join(out, "aligned.apk")]);
const apksigner = join(tools, "lib/apksigner.jar");
java(["-jar", apksigner, "sign", "--ks", keystore, "--ks-key-alias", "customer", "--ks-pass", "env:WD_PASS",
  "--v4-signing-enabled", "false", "--out", apk, join(out, "aligned.apk")], signEnv);

console.log("5/5 verify");
run(zipalign, ["-c", "4", apk]);
const certs = read(jdkBin("java"), [...jvm(256), "-jar", apksigner, "verify", "--print-certs", apk]);
const sha = /SHA-256 digest: ([0-9a-f]{64})/.exec(certs)?.[1];
if (!sha) fail("could not read the certificate of the signed APK");
const fingerprint = sha.toUpperCase().match(/../g).join(":");

// Lets shop and tracking links open straight in the app once the site is deployed.
const linksFile = join(here, "../public/.well-known/assetlinks.json");
mkdirSync(dirname(linksFile), { recursive: true });
writeFileSync(
  linksFile,
  JSON.stringify([{ relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: PACKAGE, sha256_cert_fingerprints: [fingerprint] } }], null, 2) + "\n"
);

console.log(`\nDone: ${relative(process.cwd(), apk)}  (site: ${site.origin})`);
