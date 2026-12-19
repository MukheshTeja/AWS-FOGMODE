import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const web = join(root, "apps", "web");
const python = join(root, ".venv", "Scripts", "python.exe");
const vite = join(web, "node_modules", "vite", "bin", "vite.js");
const frontendInstallStamp = join(web, "node_modules", ".rail-relay-install");
const host = "127.0.0.1";
const apiPort = 8014;
const webPort = 5173;
const apiUrl = `http://${host}:${apiPort}`;
const webUrl = `http://${host}:${webPort}`;
const children = [];
let stopping = false;

function install(command, args, cwd, failure) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit", windowsHide: true });
  if (result.error || result.status !== 0) throw new Error(failure);
}

function stop(exitCode) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      // The Windows Python launcher can spawn a separate interpreter.
      spawnSync("taskkill.exe", ["/pid", String(child.pid), "/t", "/f"], {
        stdio: "ignore",
        windowsHide: true,
      });
    }
  }
  process.exitCode = exitCode;
}

function start(name, command, args, cwd, env = process.env) {
  const child = spawn(command, args, { cwd, env, stdio: "inherit", windowsHide: true });
  children.push(child);
  child.once("error", (error) => {
    if (stopping) return;
    console.error(`${name} could not start. ${error.message}`);
    stop(1);
  });
  child.once("exit", (code, signal) => {
    if (stopping) return;
    if (signal === "SIGINT" || code === 3221225786) {
      stop(0);
      return;
    }
    console.error(`${name} stopped. See the server output above.`);
    stop(1);
  });
}

function checkPort(port) {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", (error) => {
      reject(error.code === "EADDRINUSE"
        ? new Error(`Port ${port} is already in use. Stop the existing server and run start-dev.cmd again.`)
        : error);
    });
    server.listen(port, host, () => server.close(resolve));
  });
}

async function waitForHealth(baseUrl, failure) {
  const deadline = Date.now() + 30_000;
  while (!stopping && Date.now() < deadline) {
    try {
      const response = await fetch(baseUrl + "/api/health", { signal: AbortSignal.timeout(1000) });
      if (response.ok && typeof (await response.json()).mode === "string") return;
    } catch {
      // The server may still be starting.
    }
    await delay(300);
  }
  if (!stopping) throw new Error(failure);
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

try {
  await checkPort(apiPort);
  await checkPort(webPort);
  const backendReady = existsSync(python) && spawnSync(
    python, ["-c", "import uvicorn, fastapi, boto3, dotenv, httpx, mangum"],
    { cwd: root, stdio: "ignore", windowsHide: true },
  ).status === 0;
  if (!stopping && !backendReady) {
    install("uv.exe", ["sync", "--frozen", "--link-mode=copy"], root,
      "Backend setup failed. Install uv and check the output above.");
  }
  if (!stopping) {
    // Vite can still be installed after a pull changes the dependencies.
    const dependencyHash = createHash("sha256")
      .update(readFileSync(join(web, "package.json")))
      .update(readFileSync(join(web, "package-lock.json")))
      .digest("hex");
    const frontendReady = existsSync(vite) && existsSync(frontendInstallStamp)
      && readFileSync(frontendInstallStamp, "utf8") === dependencyHash;
    if (!frontendReady) {
      install("cmd.exe", ["/d", "/c", "npm ci"], web,
        "Frontend setup failed. Install npm and check the output above.");
      writeFileSync(frontendInstallStamp, dependencyHash);
    }
  }
  if (!stopping) {
    start("Backend", python, ["-m", "uvicorn", "backend.rail_relay.main:app", "--host", host, "--port", String(apiPort)], root);
    await waitForHealth(apiUrl, "The API did not become ready. See the server output above.");
  }
  if (!stopping) {
    start("Frontend", process.execPath, [vite, "--host", host, "--port", String(webPort), "--strictPort", "--clearScreen", "false"], web,
      { ...process.env, TEST_API: apiUrl, VITE_API_URL: "" });
    await waitForHealth(webUrl, "The app did not become ready. See the server output above.");
    if (!stopping) console.log(`\nRail Relay is ready at ${webUrl}\nPress Ctrl+C to stop both servers.\n`);
  }
} catch (error) {
  console.error(error.message);
  stop(1);
}
