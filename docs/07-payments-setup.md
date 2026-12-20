# Оплата: что нажать владельцу и как это устроено (20.12.2026)

Ключи в чат, в Telegram и в репозиторий не присылать. Их вставляет владелец прямо в Cloudflare.

## Владельцу, по шагам

1. **Stripe**: https://dashboard.stripe.com/register, страна бизнеса — та, где он зарегистрирован. Украины в списке стран Stripe нет, Румыния есть.
   Оставить тестовый режим. Пригласить разработчика: Settings → Team, роль Developer.
2. **Выплаты**: Stripe → Settings → Payouts, добавить IBAN в EUR. Если Stripe предлагает только RON, написать в поддержку Stripe: нужна выплата в EUR на румынский IBAN и какая комиссия.
3. **Cloudflare**: https://dash.cloudflare.com/sign-up, бесплатный тариф. Домен и DNS не переносить. Пригласить разработчика: Manage Account → Members.
4. **Resend** (письма о заказах): https://resend.com/signup, зарегистрироваться на ту же почту, куда должны приходить заказы. Без своего домена сервис шлёт только на почту владельца аккаунта.
5. Разработчик выкладывает сервер и даёт его адрес `https://abs-checkout.….workers.dev`.
6. Stripe → Developers → Webhooks → Add endpoint: адрес сервера плюс `/webhook`, события `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`.
7. Cloudflare → Workers & Pages → abs-checkout → Settings → Variables and Secrets → Add, тип **Secret**:

| Имя | Что вставить |
|---|---|
| `STRIPE_SECRET_KEY` | Stripe → Developers → API keys, сначала тестовый `sk_test_…` |
| `STRIPE_WEBHOOK_SECRET` | из созданного webhook, `whsec_…` |
| `RESEND_API_KEY` | Resend → API Keys, `re_…` |
| `ORDER_EMAIL` | почта, куда приходят заказы |

## Разработчику

```bash
cd worker && npm install
npm test                      # все проверки с имитацией Stripe и почты (нужен ws из tools/node_modules или NODE_PATH)
npx wrangler login && npm run deploy
CHECKOUT_URL=https://….workers.dev node tools/serve-pay.js   # сайт с оплатой локально, concept/ не меняется
```

- После первой выкладки вписать адрес в `PUBLIC_URL` (`worker/wrangler.jsonc`) и выложить ещё раз: на нём ссылки в письме.
- Для проверки с локального сайта на время добавить `http://localhost:8766` в `ALLOWED_ORIGINS`.
- Включить на сайте: адрес сервера в `CHECKOUT_URL` (`concept/data.js`), сборка, выкладка. Пусто — корзины и оплаты нет.
- Боевой режим: `PAYMENTS_MODE` = `live`, боевые ключи и отдельный боевой webhook. Режим и ключ должны совпадать, иначе сервер отказывает.
- Цены лежат в `concept/data.js` и `concept/pricing.js`, сервер собирается из них же. Поменял цену — выложи и сайт, и Worker. Если забыть, покупатель увидит «The price has changed», лишнего не спишется.

## Как устроено

Сайт остаётся на GitHub Pages, сервер — отдельный Cloudflare Worker. Pages Functions не нужны: пришлось бы переносить хостинг.

1. Товар → Add to bag → `/cart` (картинки и логотипы лежат в IndexedDB браузера).
2. `POST /checkout`: проверка домена, частоты, размера и полей, пересчёт цены, запись заказа, ссылка на Stripe. В metadata только номер заказа.
3. Заказ хранится в Durable Object, по одному на заказ. R2 не понадобился. Неоплаченный стирается через 3 дня, оплаченный через 400.
4. `POST /webhook`: подпись, режим, сумма, защита от повтора. Затем письмо; если почта не ответила, повторы до успеха.
5. `/thank-you` спрашивает статус у сервера и чистит корзину только после оплаты. `/payment-cancelled` корзину не трогает.

Лимиты: 10 сумок, файл 5 МБ, запрос 20 МБ, 10 попыток оплаты в минуту с адреса. Custom size онлайн не оплачивается: цена по запросу.

## Не проверено, пока нет доступа к Stripe

Настоящие тестовые карты, отказ банка, 3-D Secure, вид страницы Stripe на телефоне, доставка настоящего письма, лимит 10 мс процессора на бесплатном Worker с большими файлами.
Карты: успех `4242 4242 4242 4242`, отказ `4000 0000 0000 0002`, 3-D Secure `4000 0025 0000 3155`.

## До боевого запуска

Юридические страницы без заглушек, подтверждённые страны доставки (`EUROPE` и `WORLD` в `pricing.js`), форма бизнеса и имя на счёте, разрешение Александра.
На сайте обещана бесплатная первая гравировка за подписку, но кодов пока нет: корзина считает гравировку платной.
