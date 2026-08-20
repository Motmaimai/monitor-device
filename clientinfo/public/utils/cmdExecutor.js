const { exec, execSync, spawnSync, spawn } = require('child_process');

const executeCmd = ({ cmd, cwd, timeout = 20000 }) => {
  return new Promise((resolve, reject) => {
    if (isBlockedCommand(cmd)) {
      return reject(new Error("Command is not allowed"));
    }

    const child = spawn("cmd.exe", ["/c", cmd], {
      cwd: cwd || process.cwd(),
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";

    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error("Command timeout"));
    }, timeout);

    child.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    child.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({
        stdout,
        stderr,
        exitCode: code,
      });
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

const isBlockedCommand = (cmd) => {
  const blacklist = [
    "format",
    "shutdown",
    "reboot",
    "rm ",
    "del /f",
    "poweroff",
  ];
  return blacklist.some((c) => cmd.toLowerCase().includes(c));
}

module.exports = {
    executeCmd, 
};