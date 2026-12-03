#!/usr/bin/env node
// Set the Sanctum access password.
//
//   npm run set-password            (ID defaults to "Sparsh")
//   npm run set-password -- --id Name
//
// The password is typed with hidden input and never written anywhere. Only a
// salted PBKDF2 verifier goes to public/auth/verifier.json, which is safe to
// commit. Note that the verifier is public once deployed, so a long,
// unique password is what keeps it from being guessed offline.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createVerifier, DEFAULT_ITERATIONS } from './verifier-lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'auth', 'verifier.json');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

function askHidden(question) {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const cleanup = () => {
      stdin.removeListener('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
    };
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          cleanup();
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          cleanup();
          process.stdout.write('\nCancelled. Nothing was written.\n');
          process.exit(130);
        }
        if (ch === '\u007f' || ch === '\b') {
          if (value.length) {
            value = [...value].slice(0, -1).join('');
            process.stdout.write('\b \b');
          }
          continue;
        }
        if (ch >= ' ') {
          value += ch;
          process.stdout.write('*');
        }
      }
    };
    stdin.on('data', onData);
  });
}

async function main() {
  if (!process.stdin.isTTY) {
    console.error('Run this in an interactive terminal: the password is typed, never passed as an argument.');
    process.exit(1);
  }
  const id = arg('id', 'Sparsh');
  const iterations = Number(arg('iterations', DEFAULT_ITERATIONS));
  console.log(`\nSanctum access gate: set the password for ID "${id}".`);
  console.log('Typing is hidden. Nothing you type is stored, only a salted verifier.\n');

  for (;;) {
    const first = await askHidden('Password: ');
    if ([...first].length < 8) {
      console.log('Use at least 8 characters (12 or more is much safer). Try again.\n');
      continue;
    }
    const second = await askHidden('Repeat:   ');
    if (first !== second) {
      console.log('Those did not match. Try again.\n');
      continue;
    }
    if ([...first].length < 12) console.log('Note: shorter than 12 characters. It works, but a longer one resists guessing better.');
    process.stdout.write('Deriving verifier… ');
    const verifier = createVerifier(id, first, { iterations });
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(verifier, null, 2) + '\n');
    console.log('done.');
    console.log(`Saved public/auth/verifier.json (PBKDF2-SHA256, ${iterations.toLocaleString('en')} iterations).`);
    console.log('You can close this tab now.\n');
    return;
  }
}

main();
