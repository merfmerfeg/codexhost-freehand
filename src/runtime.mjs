import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const cliOptions = { windowsHide: true, timeout: 60000, maxBuffer: 1024 * 1024 };

export async function runtime(environment, platform, savedDistro) {
  const env = { ...environment };
  for (const key of Object.keys(env)) {
    if (key.startsWith('CODEXHOST_')) delete env[key];
  }
  const executable = env.FREEHAND_EXECUTABLE || 'freehand';
  let distro;
  if (platform === 'win32') {
    env.WSL_UTF8 = '1';
    distro = savedDistro || env.FREEHAND_WSL_DISTRO;
    if (!distro) {
      const { stdout } = await exec('wsl.exe', ['--list', '--quiet'], { ...cliOptions, env });
      const names = stdout.replaceAll('\0', '').split(/\r?\n/).map(s => s.trim())
        .filter(s => s && !/^docker-desktop(?:-data)?$/i.test(s));
      distro = names.find(name => name.toLowerCase() === 'freehand');
      if (!distro && names.length === 1) distro = names[0];
      if (!distro) throw new Error('Select a user WSL distribution with FREEHAND_WSL_DISTRO.');
    }
  }

  function invocation(args, cwd, program = executable) {
    if (!distro) return [program, args];
    const prefix = ['-d', distro];
    if (cwd) prefix.push('--cd', cwd);
    return ['wsl.exe', [...prefix, '--exec', program, ...args]];
  }
  return {
    distro, executable,
    inputCommand(program, args, input) {
      const [file, argv] = invocation(args, undefined, program);
      return new Promise((resolve, reject) => {
        const child = execFile(file, argv, { ...cliOptions, env }, (error, stdout) => {
          if (error) reject(new Error('Could not start the helper in the FreeHand runtime.'));
          else resolve(stdout);
        });
        child.stdin.on('error', () => {});
        child.stdin.end(input);
      });
    },
    async command(args, cwd, program) {
      const [file, argv] = invocation(args, cwd, program);
      const result = await exec(file, argv, { ...cliOptions, env, cwd });
      return result.stdout.trim();
    },
    async workingDirectory(cwd) {
      return distro ? this.command(['-P'], cwd, '/bin/pwd') : cwd;
    },
    start(args, cwd, program) {
      const [file, argv] = invocation(args, cwd, program);
      return spawn(file, argv, { cwd, env, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    },
  };
}

export function parseModels(output) {
  const models = new Map();
  for (const line of output.split(/\r?\n/)) {
    const match = /^(\S+?)(?:\s+\((.+)\))?$/.exec(line.trim());
    if (match) models.set(match[1], { ref: { id: match[1] }, label: match[2] || match[1] });
  }
  if (!models.size) throw new Error('FreeHand returned no models for the configured provider.');
  return { models: [...models.values()], thinkingOptions: [] };
}
