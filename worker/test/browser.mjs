import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { mails, sessions } from './mock.mjs';
export default root => new Promise(res => {
  const before = mails.length;
  execFile(process.execPath, [join(root, 'tools/cdp.js'), '9377', join(root, 'tools/check-pay.js')], { env: { ...process.env, NODE_PATH: [join(root, 'tools/node_modules'), process.env.NODE_PATH || ''].join(process.platform === 'win32' ? ';' : ':') } }, (e, out, err) => {
    console.log(out + err);
    const m = mails.slice(before), h = m[0]?.body.html || '', good = m.length === 2 && m[0].body.attachments?.length === 3 && h.includes('AB 2026');
    console.log((good ? '  OK  ' : ' FAIL ') + `из браузера ушло писем: ${m.length}, вложений в первом: ${m[0]?.body.attachments?.length}`);
    const n = mails.length;
    execFile(process.execPath, [join(root, 'tools/cdp.js'), '9377', join(root, 'tools/check-form.js')], { env: { ...process.env, NODE_PATH: join(root, 'tools/node_modules') } }, (e2, out2, err2) => {
      console.log(out2 + err2);
      const f = mails.slice(n), fine = f.length === 3 && f[0].body.text.includes('Line one\nLine two') && f[2].body.text.includes('+39 333');
      console.log((fine ? '  OK  ' : ' FAIL ') + 'писем с форм: ' + f.length);
      res((e ? 1 : 0) + (good ? 0 : 1) + (e2 ? 1 : 0) + (fine ? 0 : 1));
    });
  });
});
