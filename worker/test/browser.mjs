import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { mails, sessions } from './mock.mjs';
export default root => new Promise(res => {
  const before = mails.length;
  execFile(process.execPath, [join(root, 'tools/cdp.js'), '9377', join(root, 'tools/check-pay.js')], { env: { ...process.env, NODE_PATH: [join(root, 'tools/node_modules'), process.env.NODE_PATH || ''].join(process.platform === 'win32' ? ';' : ':') } }, (e, out, err) => {
    console.log(out + err);
    const m = mails.slice(before), h = m[0]?.body.html || '', good = m.length === 2 && m[0].body.attachments?.length === 3 && h.includes('AB 2026');
    console.log((good ? '  OK  ' : ' FAIL ') + `из браузера ушло писем: ${m.length}, вложений в первом: ${m[0]?.body.attachments?.length}`);
    res((e ? 1 : 0) + (good ? 0 : 1));
  });
});
