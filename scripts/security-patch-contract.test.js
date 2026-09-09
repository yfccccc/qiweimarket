"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const baseline = "ec578a8e9c6d1a21254806e12e01525a4e806ef1";
const readBaseline = name => JSON.parse(execFileSync("git", ["show", `${baseline}:${name}`], {cwd: root, encoding: "utf8"}));
const previousPackage = readBaseline("package.json");
const previousLock = readBaseline("package-lock.json");
const currentPackage = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const currentLock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));
const clone = value => JSON.parse(JSON.stringify(value));
const versions = new Map();
for (const name of Object.keys(previousLock.packages)) {
  const pkg = name.replace(/^node_modules\//, "");
  if (pkg === "next" || pkg.startsWith("@next/")) versions.set(pkg, "16.3.3");
  else if (pkg === "sharp" || pkg.startsWith("@img/sharp-")) versions.set(pkg, pkg.startsWith("@img/sharp-libvips-") ? "1.3.3" : "0.35.4");
}

function verify(pkg, lock) {
  const expectedPackage = clone(previousPackage);
  expectedPackage.dependencies.next = "16.3.3";
  expectedPackage.overrides = {sharp: "0.35.4"};
  assert.deepEqual(pkg, expectedPackage, "only the two exact security pins may change the package manifest");
  assert.equal(lock.lockfileVersion, previousLock.lockfileVersion);
  assert.deepEqual(Object.keys(lock).sort(), Object.keys(previousLock).sort());
  assert.deepEqual(Object.keys(lock.packages).sort(), Object.keys(previousLock.packages).sort(), "no new or removed dependency packages");
  for (const [location, before] of Object.entries(previousLock.packages)) {
    const actual = lock.packages[location], expected = clone(before);
    const name = location.replace(/^node_modules\//, ""), version = versions.get(name);
    if (location === "") expected.dependencies.next = "16.3.3";
    if (version) {
      expected.version = version;
      const source = new URL(actual.resolved);
      assert.equal(source.origin, "https://registry.npmjs.org");
      assert.equal(source.pathname, `/${name}/-/${name.split("/").pop()}-${version}.tgz`);
      assert.equal(source.search + source.hash + source.username + source.password, "");
      assert.match(actual.integrity, /^sha512-[A-Za-z0-9+/]{86}==$/);
      expected.resolved = actual.resolved;
      expected.integrity = actual.integrity;
      for (const section of ["dependencies", "optionalDependencies"]) {
        for (const [dependency, declared] of Object.entries(expected[section] || {})) {
          const previous = previousLock.packages[`node_modules/${dependency}`]?.version;
          if (versions.has(dependency) && declared === previous) expected[section][dependency] = versions.get(dependency);
        }
      }
      // Official sharp 0.35.4 WASM metadata raises this range; the already
      // locked runtime version and its entire package record remain unchanged.
      if (name === "@img/sharp-wasm32") expected.dependencies["@emnapi/runtime"] = "^1.11.3";
    }
    assert.deepEqual(actual, expected, `unreviewed lockfile drift: ${location}`);
  }
  for (const key of Object.keys(previousLock).filter(key => key !== "packages")) assert.deepEqual(lock[key], previousLock[key]);
}

async function main() {
  verify(currentPackage, currentLock);
  const mutations = [
    (pkg) => {pkg.dependencies.next = "16.3.1";},
    (pkg) => {pkg.overrides.sharp = "^0.35.4";},
    (_, lock) => {lock.packages["node_modules/react"].version = "0.0.0";},
    (_, lock) => {lock.packages["node_modules/unapproved"] = {version: "1.0.0"};},
    (_, lock) => {lock.packages["node_modules/sharp"].resolved = "https://example.invalid/sharp.tgz";},
    (_, lock) => {lock.packages["node_modules/next"].integrity = "unverified";},
  ];
  for (const mutate of mutations) {
    const pkg = clone(currentPackage), lock = clone(currentLock); mutate(pkg, lock);
    assert.throws(() => verify(pkg, lock));
  }
  const nextVersion = require("next/package.json").version;
  const sharpVersion = JSON.parse(fs.readFileSync(path.join(root, "node_modules/sharp/package.json"), "utf8")).version;
  assert.equal(nextVersion, "16.3.3"); assert.equal(sharpVersion, "0.35.4");
  const sharp = require("sharp");
  const png = await sharp({create: {width: 8, height: 8, channels: 3, background: {r: 12, g: 34, b: 56}}}).png().toBuffer();
  const avif = await sharp(png).avif().toBuffer();
  const metadata = await sharp(avif).metadata();
  assert.equal(metadata.width, 8); assert.equal(metadata.height, 8);
  assert.ok((await sharp(avif).png().toBuffer()).length > 0);
  console.log(`securityPatchContract=PASS next=${nextVersion} sharp=${sharpVersion} reviewedPackageCount=${versions.size} negative=${mutations.length} officialRegistry=true unrelatedDependencyDrift=false nativePngAvifRoundTrip=true`);
}
main().catch(error => {console.error(error); process.exitCode = 1;});
