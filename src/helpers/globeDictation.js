// Each press owns its timer and async settings lookup. A release invalidates both.
function attachGlobeDictation(globeKeyManager, windowManager, hotkeyManager) {
  let press = null;
  const isLive = (window) => window && !window.isDestroyed();
  const canStart = () =>
    hotkeyManager.getCurrentHotkey() === "GLOBE" &&
    !hotkeyManager.isInListeningMode() &&
    isLive(windowManager.mainWindow);

  const release = (cancelled = false) => {
    if (!press) return;
    press.cancelled = cancelled;
    clearTimeout(press.timer);
    const wasRecording = press.recording;
    press = null;
    if (wasRecording) windowManager.sendStopDictation();
  };

  globeKeyManager.on("globe-down", async () => {
    // Snapshot capture mode before the renderer handles and blurs the hotkey field.
    const capturing = hotkeyManager.isInListeningMode();
    if (isLive(windowManager.controlPanelWindow)) {
      windowManager.controlPanelWindow.webContents.send("globe-key-pressed");
    }
    if (capturing || !canStart() || press) return;
    const current = { timer: null, recording: false, cancelled: false };
    press = current;
    const mode = await windowManager.getActivationMode();
    if (current.cancelled || !canStart()) return;
    if (mode === "push") {
      if (press !== current) return;
      current.timer = setTimeout(() => {
        if (press !== current || !canStart()) return;
        current.recording = true;
        windowManager.sendStartDictation();
      }, 150);
    } else {
      windowManager.showDictationPanelForDictation();
      windowManager.mainWindow.webContents.send("toggle-dictation");
    }
  });
  globeKeyManager.on("globe-up", release);
  globeKeyManager.on("error", () => release(true));
  globeKeyManager.on("exit", () => release(true));
}

module.exports = { attachGlobeDictation };
