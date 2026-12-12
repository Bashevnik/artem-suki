# artem-suki

Концепт интернет-магазина кожаных сумок ручной работы (рабочее название бренда
**A.B. & Sons**). Сайт на английском, тексты и структура страниц взяты из ТЗ без изменений.

**Онлайн-превью:** https://claude.ai/artifact/7ucpNiwq5B9rkA2Ws8Ht5g

## Как открыть локально

```bash
node tools/build-index.js     # если правили concept/page.html
```

Затем открыть `concept/index.html`. Нужен интернет: шрифты, GSAP и Lenis грузятся с CDN.
Для страниц товара нужен локальный сервер — с `file://` не работает перекраска.

## Структура

```
concept/         сайт: page.html (исходник) → index.html, site.css, data.js, app.js, recolor.js, img/
assets/cutouts/  вырезанные сумки 2400×1600 — исходники веб-версий
tools/           обработка фото и проверка сайта в браузере
docs/            документация проекта
tz/              тексты ТЗ (не в git)
```

## Документация

Начинать с [CLAUDE.md](CLAUDE.md) — там правила работы, карта файлов и команды.
Подробности:

- [docs/01-project.md](docs/01-project.md) — заказчик, ТЗ, договорённости
- [docs/02-site.md](docs/02-site.md) — устройство сайта
- [docs/03-photos.md](docs/03-photos.md) — конвейер фотографий
- [docs/04-check.md](docs/04-check.md) — проверка в браузере и публикация превью
- [docs/05-status.md](docs/05-status.md) — что сделано, что ждём, что дальше
