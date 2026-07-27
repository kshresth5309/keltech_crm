import { readdir, readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";

const assetsDirectory = new URL("../dist/assets/", import.meta.url);
const assetNames = (await readdir(assetsDirectory)).filter((name) =>
  name.endsWith(".js"),
);
const bundle = (
  await Promise.all(
    assetNames.map((name) => readFile(new URL(name, assetsDirectory), "utf8")),
  )
).join("\n");

const buildSha = (
  process.env.VITE_BUILD_SHA ??
  execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim()
).slice(0, 7);
const requiredContent = [
  buildSha,
  "Capability matrix",
  "Management exceptions",
  "All Lenders / branches",
  "Payment Plan",
];
const missingContent = requiredContent.filter(
  (content) => !content || !bundle.includes(content),
);

if (missingContent.length > 0) {
  console.error(
    `Incomplete application bundle. Missing: ${missingContent.join(", ")}`,
  );
  process.exit(1);
}

console.log(
  `Verified ${assetNames.length} JavaScript assets for build ${buildSha}.`,
);
