// Оформление бота и поиск chat id. Токен берётся из окружения, в коде и выводе его нет.
// Из корня репозитория: node --env-file=worker/.env.telegram tools/tg-setup.mjs
// Получатель должен заранее открыть бота и нажать Start. Найденные chat id — в значение TELEGRAM_CHAT_ID.
import { readFileSync } from 'node:fs';

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) { console.error('Нет TELEGRAM_BOT_TOKEN'); process.exit(1); }
const call = async (method, body) => {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, body instanceof FormData ? { method: 'POST', body } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const j = await r.json();
  console.log(method, j.ok ? 'ok' : `ошибка: ${j.description}`);
  return j.ok ? j.result : null;
};

await call('setMyDescription', { description: 'Всё новое с ab-and-sons.com — сразу в чат:\n\n🧾 оплаченные заказы\n💬 сообщения из формы на сайте\n✉️ письма на почту\n📮 новые подписчики\n\nБот только сообщает. Отвечайте клиенту письмом или по телефону — кнопки будут под уведомлением.' });
await call('setMyShortDescription', { short_description: 'Заказы и сообщения с ab-and-sons.com. Только уведомления.' });
const photo = new FormData();
photo.append('photo', JSON.stringify({ type: 'static', photo: 'attach://file' }));
photo.append('file', new Blob([readFileSync(new URL('./tg-art/avatar.jpg', import.meta.url))], { type: 'image/jpeg' }), 'avatar.jpg');
await call('setMyProfilePhoto', photo);

const updates = await call('getUpdates', { timeout: 0 });
const chats = new Map((updates || []).map(u => u.message?.chat).filter(c => c?.type === 'private').map(c => [c.id, [c.first_name, c.username && '@' + c.username].filter(Boolean).join(' ')]));
console.log(chats.size ? [...chats].map(([id, name]) => `chat id ${id} — ${name}`).join('\n') : 'Никто ещё не нажал Start.');
