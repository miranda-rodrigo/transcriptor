const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

test("history deletion removes corresponding training copies and clear removes the file", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "openwhispr-training-test-"));
  try {
    const context = {
      module: { exports: {} },
      require: (name) => (name === "electron" ? { app: { getPath: () => dir } } : require(name)),
    };
    vm.runInNewContext(
      fs.readFileSync(require.resolve("../src/helpers/trainingDataLogger"), "utf8"),
      context
    );
    const logger = context.module.exports;
    logger.append("private original", "private refined", "local");
    logger.append("keep original", "keep refined", "local");
    logger.removeText("private refined");
    assert.equal(logger.getCount(), 1);
    assert.equal(fs.readFileSync(logger.getFilePath(), "utf8").includes("private"), false);
    logger.clear();
    assert.equal(fs.existsSync(logger.getFilePath()), false);
    logger.clear();
    logger.removeText("missing");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
