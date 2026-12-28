// Входящая почта по IMAP → уведомление в Telegram. Запускается по расписанию (wrangler.jsonc → triggers).
// Ящик открывается только на чтение (EXAMINE, BODY.PEEK): письма не помечаются прочитанными и не трогаются.
// Без IMAP_USER, IMAP_PASSWORD и настроенного Telegram ничего не делает.
import { connect } from 'cloudflare:sockets';
import { messageCard } from './cards.js';
import { tgReady, tgSend } from './telegram.js';

const PER_RUN = 5, PAUSE = 30 * 60e3;
const note = text => ({ text }); // служебное сообщение без картинки
const HEADERS = 'FROM SUBJECT MESSAGE-ID CONTENT-TYPE CONTENT-TRANSFER-ENCODING LIST-UNSUBSCRIBE PRECEDENCE AUTO-SUBMITTED';

// Всё читаем как «байт = символ», кодировку разбираем потом по заголовкам письма
const latin = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
const bytes = s => Uint8Array.from(s, ch => ch.charCodeAt(0) & 255);
const decode = (s, charset = 'utf-8') => { try { return new TextDecoder(charset).decode(bytes(s)); } catch { return new TextDecoder().decode(bytes(s)); } };

async function open(env) {
  const hostname = env.IMAP_HOST || 'imap.gmail.com';
  const local = hostname === 'localhost' || hostname === '127.0.0.1'; // без TLS только для имитации в тестах
  const sock = connect({ hostname, port: Number(env.IMAP_PORT) || 993 }, { secureTransport: local ? 'off' : 'on' });
  const reader = sock.readable.getReader(), writer = sock.writable.getWriter(), enc = new TextEncoder();
  let buf = '', n = 0;
  const timer = setTimeout(() => sock.close().catch(() => {}), 25000);
  const more = async () => { const { value, done } = await reader.read(); if (done) throw new Error('imap: соединение закрыто'); buf += latin(value); };
  const line = async () => { let i; while ((i = buf.indexOf('\r\n')) < 0) await more(); const s = buf.slice(0, i); buf = buf.slice(i + 2); return s; };
  const take = async k => { while (buf.length < k) await more(); const s = buf.slice(0, k); buf = buf.slice(k); return s; };
  await line(); // приветствие сервера
  return {
    async cmd(command) {
      const tag = 'A' + ++n;
      await writer.write(enc.encode(`${tag} ${command}\r\n`));
      const lines = [], literals = [];
      for (;;) {
        let s = await line(), m;
        if (s.startsWith(tag + ' ')) return { ok: s.startsWith(tag + ' OK'), status: s.slice(tag.length + 1), lines, literals };
        while ((m = /\{(\d+)\}$/.exec(s))) { literals.push({ before: s, data: await take(Number(m[1])) }); s = await line(); }
        lines.push(s);
      }
    },
    close() { clearTimeout(timer); sock.close().catch(() => {}); },
  };
}

function headersOf(raw) {
  const h = {};
  for (const l of decode(raw).replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) { const i = l.indexOf(':'); if (i > 0) h[l.slice(0, i).toLowerCase()] ??= l.slice(i + 1).trim(); }
  return h;
}

const qp = s => s.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16)));
const b64 = s => { s = s.replace(/[^A-Za-z0-9+/=]/g, ''); try { return atob(s.slice(0, s.length - s.length % 4)); } catch { return ''; } };
// =?UTF-8?B?…?= в теме и имени отправителя
const words = s => String(s || '').replace(/\?=\s+=\?/g, '?==?').replace(/=\?([^?*]+)(?:\*[^?]*)?\?([bq])\?([^?]*)\?=/gi,
  (_, cs, e, t) => decode(e.toLowerCase() === 'b' ? b64(t) : qp(t.replace(/_/g, ' ')), cs));

const unhtml = s => s.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]*>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

// Возвращает { plain?, html? } из письма или его части
function parts(headers, body, depth = 0) {
  const type = headers['content-type'] || 'text/plain';
  const boundary = /boundary="?([^";]+)"?/i.exec(type)?.[1];
  if (/^multipart\//i.test(type) && boundary && depth < 4) {
    const out = {};
    for (const p of body.split('--' + boundary).slice(1)) {
      if (p.startsWith('--')) break;
      const i = p.indexOf('\r\n\r\n');
      if (i < 0) continue;
      const inner = parts(headersOf(p.slice(0, i)), p.slice(i + 4), depth + 1);
      out.plain ||= inner.plain; out.html ||= inner.html;
    }
    return out;
  }
  if (!/^text\//i.test(type)) return {};
  const enc = (headers['content-transfer-encoding'] || '').toLowerCase();
  const text = decode(enc === 'base64' ? b64(body) : enc === 'quoted-printable' ? qp(body) : body, /charset="?([\w-]+)/i.exec(type)?.[1]);
  return /^text\/html/i.test(type) ? { html: unhtml(text) } : { plain: text };
}

// Начало письма без цитаты прошлой переписки
const excerpt = s => String(s || '').split(/\r?\n(?=>|On .{5,120}wrote:|-----Original Message|.{5,120}(?:пишет|писал\(а\)|написал\(а\)?):)/)[0].replace(/\s+/g, ' ').trim();

export function readLetter(head, body) {
  const h = headersOf(head), p = parts(h, body);
  return { from: words(h.from), subject: words(h.subject), id: (h['message-id'] || '').replace(/[<>]/g, ''), text: excerpt(p.plain || p.html), headers: h };
}

// Рассылки, автоответы и письма самого сайта (о них бот уже сообщил) не повторяем
export function skip(m, env) {
  const own = /@([^\s>]+)/.exec(env.MAIL_FROM || '')?.[1]?.toLowerCase();
  const h = m.headers;
  return (own && m.from.toLowerCase().includes('@' + own)) || !!h['list-unsubscribe'] || /bulk|list|junk/i.test(h.precedence || '') || /^auto-/i.test(h['auto-submitted'] || '');
}

export async function checkInbox(env, box) {
  if (!env.IMAP_USER || !env.IMAP_PASSWORD || !tgReady(env)) return 'off';
  const state = await box.inbox() || {};
  if (state.pause > Date.now()) return 'pause';
  const host = env.IMAP_HOST || 'imap.gmail.com', gmailHost = /gmail|google/i.test(host);
  const q = s => '"' + String(s).replace(/[\\"]/g, '\\$&') + '"';
  let imap;
  try {
    imap = await open(env);
    // пароль приложения Google показывает группами с пробелами
    const login = await imap.cmd(`LOGIN ${q(env.IMAP_USER)} ${q(gmailHost ? env.IMAP_PASSWORD.replace(/\s/g, '') : env.IMAP_PASSWORD)}`);
    if (!login.ok) {
      console.error('imap login', login.status.slice(0, 120));
      if (!state.warned) await tgSend(env, 'mail', note('⚠️ <b>Не получается зайти в почту</b>\nПроверьте IMAP_USER и IMAP_PASSWORD (нужен пароль приложения). Пробую раз в полчаса.'));
      await box.setInbox({ ...state, warned: true, pause: Date.now() + PAUSE });
      return 'login';
    }
    const ex = await imap.cmd('EXAMINE INBOX');
    const all = ex.lines.join('\n') + ex.status;
    const validity = Number(/UIDVALIDITY (\d+)/.exec(all)?.[1]), next = Number(/UIDNEXT (\d+)/.exec(all)?.[1]);
    if (!ex.ok || !validity || !next) throw new Error('imap: нет INBOX');
    // первый запуск: старые письма не пересылаем, начинаем с этого места
    if (state.validity !== validity) {
      await box.setInbox({ validity, last: next - 1 });
      await tgSend(env, 'mail', note('📬 <b>Почта подключена</b>\nТеперь буду сообщать о новых письмах.'));
      return 'connected';
    }
    let last = state.last, sent = 0;
    if (next - 1 > last) {
      const found = await imap.cmd(`UID SEARCH UID ${last + 1}:*`);
      const uids = found.lines.filter(l => l.startsWith('* SEARCH')).flatMap(l => l.slice(8).trim().split(/\s+/)).map(Number).filter(u => u > last).sort((a, b) => a - b);
      for (const uid of uids.slice(0, PER_RUN)) {
        const f = await imap.cmd(`UID FETCH ${uid} (BODY.PEEK[HEADER.FIELDS (${HEADERS})] BODY.PEEK[TEXT]<0.20000>)`);
        if (!f.ok) throw new Error('imap: письмо не читается');
        const head = f.literals.find(l => /HEADER/i.test(l.before))?.data || '', body = f.literals.find(l => /BODY\[TEXT\]/i.test(l.before))?.data || '';
        const m = head && readLetter(head, body);
        if (m && !skip(m, env)) {
          const n = await box.addMessage('mail', { from: m.from, subject: m.subject, id: m.id, text: m.text.slice(0, 3000), gmail: gmailHost }, `mail-${validity}-${uid}`);
          const r = await tgSend(env, 'mail', messageCard(env, await box.message(n), true));
          if (!r.ok && !r.done.length) break; // никто не получил — повторим в следующий раз
          sent++;
        }
        last = uid;
      }
    }
    if (last !== state.last || state.warned || state.pause) await box.setInbox({ validity, last });
    await imap.cmd('LOGOUT').catch(() => {});
    return 'sent ' + sent;
  } catch (e) {
    console.error('imap', e.message);
    return 'error';
  } finally {
    imap?.close();
  }
}
