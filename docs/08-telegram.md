# Telegram-бот уведомлений (28.12.2026)

Бот [@ab_sons_orders_bot](https://t.me/ab_sons_orders_bot), «A.B. & Sons · Заказы». Только сообщает, команд не слушает, вебхука у него нет.

**Состояние:** код в ветке `telegram-bot`, проверен локально, **в прод не выложен** (ждёт ок Саши). Пароля почты ещё нет.

## Что и откуда

| Событие | Где в коде | Картинка |
|---|---|---|
| Оплаченный заказ | `worker/src/order.js` → `tgOrder` | кадр сумки из заказа, иначе баннер |
| Форма Contact us, подписка | `worker/src/index.js` → `contact` | баннер |
| Письмо на ящик | `worker/src/inbox.js`, раз в 2 минуты | баннер |

Тексты и кнопки карточек — `worker/src/telegram.js`. Картинки рисует `tools/tg-art.js` (из `tools/`), оформление бота ставит `tools/tg-setup.mjs`.

- Сбой Telegram не задерживает письмо и форму. Уведомление о заказе повторяется до 12 раз (~3 суток), только тем, кто его не получил. Уведомления о формах и подписках не повторяются.
- Если письмо с формы не ушло, в уведомлении об этом сказано.
- Почта открывается только на чтение. Первый запуск старые письма не пересылает. Пропускаются письма самого сайта (`MAIL_FROM`), рассылки и автоответы. Неверный пароль: одно предупреждение и пауза 30 минут.
- Улица и индекс покупателя в Telegram не уходят, они только в письме.

## Секреты (Cloudflare, в репозитории их нет)

| Имя | Что |
|---|---|
| `TELEGRAM_BOT_TOKEN` | от @BotFather |
| `TELEGRAM_CHAT_ID` | получатели через запятую |
| `IMAP_USER` | `kraftbags50@gmail.com` |
| `IMAP_PASSWORD` | пароль приложения Google, вводит владелец ящика |

Другой почтовый сервис: переменные `IMAP_HOST`, `IMAP_PORT` (по умолчанию `imap.gmail.com`, 993).

Локально токен и chat id лежат в `worker/.env.telegram` (вне git). Не переименовывать в `.dev.vars`: его подхватят тесты и начнут слать настоящие сообщения.

## Выкладка (только после ок)

```bash
git checkout main && git merge telegram-bot
cd worker
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_CHAT_ID
npx wrangler secret put IMAP_USER
npx wrangler secret put IMAP_PASSWORD
npm run deploy
```

Без почтовых секретов заказы и формы уже уведомляют, почта просто не проверяется. После добавления пароля бот пришлёт «Почта подключена».

## Ещё получатель (например, Артём)

Он открывает бота и жмёт Start, затем:

```bash
node --env-file=worker/.env.telegram tools/tg-setup.mjs   # покажет его chat id
cd worker && npx wrangler secret put TELEGRAM_CHAT_ID     # все id через запятую
```

## Не проверено

Вход в настоящий Gmail по IMAP и работа расписания на боевом Cloudflare: в тестах почтовый сервер имитируется.
