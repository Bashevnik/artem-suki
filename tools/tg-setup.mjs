// Аватар бота и поиск chat id владельца. Токен берётся из окружения, в коде и выводе его нет.
// Из корня репозитория: node --env-file=worker/.env.telegram tools/tg-setup.mjs
// Команды, кнопку «Меню», описание и адрес для обновлений бот ставит себе сам после выкладки (worker/src/bot.js → setupBot).
import { readFileSync } from 'node:fs';

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) { console.error('Нет TELEGRAM_BOT_TOKEN'); process.exit(1); }
const call = async (method, body) => {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, body instanceof FormData ? { method: 'POST', body } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const j = await r.json();
  console.log(method, j.ok ? 'ok' : `ошибка: ${j.description}`);
  return j.ok ? j.result : null;
};

const photo = new FormData();
photo.append('photo', JSON.stringify({ type: 'static', photo: 'attach://file' }));
photo.append('file', new Blob([readFileSync(new URL('./tg-art/avatar.jpg', import.meta.url))], { type: 'image/jpeg' }), 'avatar.jpg');
await call('setMyProfilePhoto', photo);

// Работает только пока бот не выложен: после установки адреса для обновлений getUpdates недоступен
const updates = await call('getUpdates', { timeout: 0 });
const chats = new Map((updates || []).map(u => u.message?.chat).filter(c => c?.type === 'private').map(c => [c.id, [c.first_name, c.username && '@' + c.username].filter(Boolean).join(' ')]));
if (chats.size) console.log([...chats].map(([id, name]) => `chat id ${id} — ${name}`).join('\n'));
