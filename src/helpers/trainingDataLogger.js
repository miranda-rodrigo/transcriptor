const { app } = require("electron");
const fs = require("fs");
const path = require("path");

function getFilePath() {
  return path.join(app.getPath("userData"), "training-data.jsonl");
}

function append(rawText, refinedText, source) {
  const raw = rawText?.trim();
  const refined = refinedText?.trim();
  if (!raw || !refined || raw === refined) return;
  const entry = JSON.stringify({
    prompt: raw,
    completion: refined,
    source: source || "unknown",
    timestamp: new Date().toISOString(),
  });
  fs.appendFileSync(getFilePath(), entry + "\n", "utf8");
}

function getCount() {
  try {
    const content = fs.readFileSync(getFilePath(), "utf8");
    return content.split("\n").filter(Boolean).length;
  } catch {
    return 0;
  }
}

function clear() {
  fs.rmSync(getFilePath(), { force: true });
}

function removeText(text) {
  if (!text) return;
  const file = getFilePath();
  let content;
  try {
    content = fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  const target = text.trim();
  const remaining = content.split("\n").filter((line) => {
    if (!line.trim()) return false;
    const entry = JSON.parse(line);
    return entry.prompt?.trim() !== target && entry.completion?.trim() !== target;
  });
  // Atomic replacement avoids leaving a partially rewritten training file.
  const temporary = `${file}.tmp`;
  try {
    fs.writeFileSync(temporary, remaining.length ? remaining.join("\n") + "\n" : "", {
      mode: 0o600,
    });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

module.exports = { append, getCount, getFilePath, clear, removeText };
