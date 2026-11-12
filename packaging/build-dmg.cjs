#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const destination = os.homedir();
function run(command, args, env = process.env) {
  const result = spawnSync(command, args, { cwd: root, env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed (${result.status ?? result.signal})`);
}

let work;
try {
  if (process.platform !== "darwin") throw new Error("Este fluxo requer macOS.");
  if (!["arm64", "x64"].includes(process.arch)) throw new Error("Arquitetura não suportada.");
  fs.accessSync(destination, fs.constants.W_OK);
  const outputRoot = path.join(__dirname, ".build.noindex");
  fs.mkdirSync(outputRoot, { recursive: true });
  work = fs.mkdtempSync(path.join(outputRoot, "dmg-"));

  // Keep all three required native preparation steps in one canonical workflow.
  for (const script of [
    "build-globe-listener.js",
    "download-whisper-cpp.js",
    "download-sherpa-onnx.js",
  ]) {
    run(process.execPath, [path.join(root, "scripts", script), "--current"]);
  }
  run("npm", ["run", "test:regression"]);
  run("npm", ["run", "build:renderer"]);
  run(
    process.execPath,
    [
      require.resolve("electron-builder/cli.js"),
      "--mac",
      "dmg",
      `--${process.arch}`,
      "--publish",
      "never",
      `--config.directories.output=${work}`,
      "--config.artifactName=OpenWhispr-${version}-${arch}.dmg",
    ],
    { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: "false" }
  );

  const images = fs.readdirSync(work).filter((name) => name.endsWith(".dmg"));
  if (images.length !== 1) throw new Error(`Esperado um DMG, encontrados ${images.length}.`);
  const source = path.join(work, images[0]);
  run("hdiutil", ["verify", source]);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const target = path.join(destination, images[0].replace(/\.dmg$/, `-${stamp}.dmg`));
  // Copy exclusively, then remove the staging tree; also works across volumes.
  fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
  fs.rmSync(work, { recursive: true, force: true });
  console.log(`\nDMG pronto: ${target}\nArraste OpenWhispr.app para /Applications para instalar.`);
} catch (error) {
  console.error(`\nFalha: ${error.message}`);
  if (work) console.error(`Arquivos de diagnóstico preservados em: ${work}`);
  process.exitCode = 1;
}
