import bcrypt from 'bcryptjs';

if (!process.stdin.isTTY || !process.stdin.setRawMode) {
  console.error('Run this command in an interactive terminal.');
  process.exit(1);
}

process.stderr.write('Enter a new owner password (10+ characters): ');
process.stdin.setRawMode(true);
process.stdin.resume();
process.stdin.setEncoding('utf8');
let password = '';
process.stdin.on('data', async (key) => {
  if (key === '\u0003') process.exit(130);
  if (key === '\r' || key === '\n') {
    process.stdin.setRawMode(false);
    process.stdin.pause();
    process.stderr.write('\n');
    if (password.length < 10) {
      console.error('Password must be at least 10 characters.');
      process.exit(1);
    }
    console.log(await bcrypt.hash(password, 12));
    password = '';
    return;
  }
  if (key === '\u007f' || key === '\b') password = password.slice(0, -1);
  else if (key >= ' ' && key <= '~') password += key;
});
