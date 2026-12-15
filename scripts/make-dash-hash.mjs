// Makes the line for the server .env that locks the hidden dashboard.
// Run it on YOUR computer:   node scripts/make-dash-hash.mjs
// You type the password (it is not shown). Only a scrambled version is printed - the password itself is never saved anywhere.
import crypto from 'node:crypto';

function askHidden(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let pw = '';
    const onData = (chunk) => {
      for (const c of chunk) {
        if (c === '\r' || c === '\n' || c === '\u0004') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          process.stdout.write('\n');
          resolve(pw);
          return;
        }
        if (c === '\u0003') process.exit(1);
        if (c === '\u007f' || c === '\b') pw = pw.slice(0, -1);
        else pw += c;
      }
    };
    stdin.on('data', onData);
  });
}

const a = await askHidden('New dashboard password: ');
if (a.length < 8) {
  console.log('Use at least 8 characters.');
  process.exit(1);
}
const b = await askHidden('Type it again:            ');
if (a !== b) {
  console.log('The two did not match. Nothing made.');
  process.exit(1);
}
const iter = 200000;
const salt = crypto.randomBytes(16);
const hash = crypto.pbkdf2Sync(a, salt, iter, 32, 'sha256');
console.log('\nPut this ONE line in the server .env (Hostinger), nothing else:\n');
console.log(`DASHBOARD_HASH=pbkdf2:${iter}:${salt.toString('hex')}:${hash.toString('hex')}\n`);
