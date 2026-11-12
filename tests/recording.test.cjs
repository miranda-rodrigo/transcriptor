const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { EventEmitter } = require("node:events");
const { attachGlobeDictation } = require("../src/helpers/globeDictation");
const deferred = () => {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
};
const tick = () => new Promise((resolve) => setImmediate(resolve));
function audioHarness() {
  const pending = deferred();
  let calls = 0,
    starts = 0,
    stopped = 0;
  const stream = { getTracks: () => [{ stop: () => stopped++ }] };
  const context = {
    localStorage: { getItem: () => "false" },
    navigator: {
      mediaDevices: {
        getUserMedia: () => {
          calls++;
          return pending.promise;
        },
      },
    },
    MediaRecorder: class {
      constructor(s) {
        this.stream = s;
        this.state = "inactive";
      }
      start() {
        starts++;
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
      }
    },
    logger: { debug() {} },
  };
  vm.createContext(context);
  const source = fs
    .readFileSync(require.resolve("../src/helpers/audioManager.js"), "utf8")
    .replace(/^import .*;\n/gm, "")
    .replace("export default AudioManager;", "globalThis.AudioManager = AudioManager;");
  vm.runInContext(source, context);
  return {
    manager: new context.AudioManager(),
    pending,
    stream,
    counts: () => ({ calls, starts, stopped }),
  };
}
for (const action of ["stopRecording", "cancelRecording", "cleanup"]) {
  test(`${action} invalidates pending microphone access`, async () => {
    const h = audioHarness();
    const start = h.manager.startRecording();
    await tick();
    h.manager[action]();
    h.pending.resolve(h.stream);
    assert.equal(await start, false);
    assert.deepEqual(h.counts(), { calls: 1, starts: 0, stopped: 1 });
    assert.equal(h.manager.getState().isRecording, false);
  });
}
test("concurrent starts acquire one stream and stop releases it", async () => {
  const h = audioHarness();
  const first = h.manager.startRecording();
  assert.equal(await h.manager.startRecording(), false);
  await tick();
  h.pending.resolve(h.stream);
  assert.equal(await first, true);
  h.manager.stopRecording();
  assert.deepEqual(h.counts(), { calls: 1, starts: 1, stopped: 1 });
});
test("stop before constraints resolve never opens microphone", async () => {
  const h = audioHarness();
  const constraints = deferred();
  h.manager.getAudioConstraints = () => constraints.promise;
  const first = h.manager.startRecording();
  h.manager.stopRecording();
  constraints.resolve({ audio: true });
  assert.equal(await first, false);
  assert.equal(h.counts().calls, 0);
});
function globeHarness(mode = "push") {
  const emitter = new EventEmitter();
  const events = [];
  let capturing = false;
  const window = { isDestroyed: () => false, webContents: { send: (e) => events.push(e) } };
  const wm = {
    mainWindow: window,
    controlPanelWindow: window,
    getActivationMode: async () => mode,
    showDictationPanelForDictation() {},
    sendStartDictation: () => events.push("start"),
    sendStopDictation: () => events.push("stop"),
  };
  attachGlobeDictation(emitter, wm, {
    getCurrentHotkey: () => "GLOBE",
    isInListeningMode: () => capturing,
  });
  return {
    emitter,
    events,
    wm,
    capture: () => {
      capturing = true;
    },
  };
}
test("Globe capture does not toggle dictation", async () => {
  const h = globeHarness("tap");
  h.capture();
  h.emitter.emit("globe-down");
  await tick();
  assert.deepEqual(h.events, ["globe-key-pressed"]);
});
test("release during async mode lookup cannot start recording", async () => {
  const h = globeHarness();
  const mode = deferred();
  h.wm.getActivationMode = () => mode.promise;
  h.emitter.emit("globe-down");
  h.emitter.emit("globe-up");
  mode.resolve("push");
  await tick();
  assert.deepEqual(h.events, ["globe-key-pressed"]);
});
test("each Globe press must meet its own hold threshold", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = globeHarness();
  h.emitter.emit("globe-down");
  await tick();
  t.mock.timers.tick(50);
  h.emitter.emit("globe-up");
  t.mock.timers.tick(50);
  h.emitter.emit("globe-down");
  await tick();
  t.mock.timers.tick(50);
  assert.equal(h.events.includes("start"), false);
  t.mock.timers.tick(100);
  assert.equal(h.events.filter((e) => e === "start").length, 1);
  h.capture();
  h.emitter.emit("globe-up");
  assert.equal(h.events.at(-1), "stop");
});
test("listener exit stops an active hold", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = globeHarness();
  h.emitter.emit("globe-down");
  await tick();
  t.mock.timers.tick(150);
  h.emitter.emit("exit");
  assert.equal(h.events.at(-1), "stop");
});

test("tap mode still toggles when released before mode lookup finishes", async () => {
  const h = globeHarness("tap");
  const mode = deferred();
  h.wm.getActivationMode = () => mode.promise;
  h.emitter.emit("globe-down");
  h.emitter.emit("globe-up");
  mode.resolve("tap");
  await tick();
  assert.equal(h.events.at(-1), "toggle-dictation");
});
