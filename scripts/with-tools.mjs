// Runs a command with the project-local Rust, C and FFmpeg tools on PATH, if they exist in .tools/.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { delimiter, join } from 'node:path';

const root = join(import.meta.dirname, '..', '.tools'), env = { ...process.env }, add = [];
const sub = (d) => (existsSync(join(root, d)) ? readdirSync(join(root, d)).map((n) => join(root, d, n, 'bin')) : []);
if (existsSync(join(root, 'cargo', 'bin'))) { add.push(join(root, 'cargo', 'bin')); env.CARGO_HOME = join(root, 'cargo'); env.RUSTUP_HOME = join(root, 'rustup'); }
add.push(...sub('mingw'), ...sub('ffmpeg'));
const key = Object.keys(env).find((k) => k.toLowerCase() === 'path') ?? 'PATH';
env[key] = [...add.filter(existsSync), env[key]].join(delimiter);
const [cmd, ...args] = process.argv.slice(2);
process.exit(spawnSync(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32' }).status ?? 1);
