# DeepSeek V4.1 Flash 1214: пять тестов / five tests

**📺 YouTube-канал / YouTube channel:** [Ботанутый Костя](https://www.youtube.com/@kosti_neuro)

[Играть и скачать результаты (RU)](https://kostikoneuro.github.io/deepseek-v4-1-flash-1214-solo/?lang=ru) · [Play the results (EN)](https://kostikoneuro.github.io/deepseek-v4-1-flash-1214-solo/?lang=en)

[Смотреть ролик на YouTube](https://youtu.be/xST9UXgomyA) · [Watch the video (in Russian)](https://youtu.be/xST9UXgomyA)

DeepSeek V4.1 Flash 1214 в Claude Code через официальный API DeepSeek, максимальный уровень размышлений: пять заданий, по одному промпту, без правок. Все модели канала в одной таблице: https://rating.kostya.app

| # | Тест / Test | Время | Токены | Цена по API |
|---|---|---:|---:|---:|
| 01 | [Снежный шар с йети / The yeti's snow globe](https://kostikoneuro.github.io/deepseek-v4-1-flash-1214-solo/1-snow-globe/?lang=ru) | 26:58 | 62.0 млн | $0.416 |
| 02 | [Snowfall: снег на рабочем столе / Snowfall: snow on your desktop](https://kostikoneuro.github.io/deepseek-v4-1-flash-1214-solo/2-desktop-snow/?lang=ru) | 36:40 | 74.8 млн | $0.441 |
| 03 | [Снеговик, который хотел увидеть лето / The snowman who wanted to see summer](https://kostikoneuro.github.io/deepseek-v4-1-flash-1214-solo/3-cartoon/?lang=ru) | 46:58 | 101.7 млн | $0.530 |
| 04 | [Бот Permafrost против чемпиона / Permafrost vs the champion](https://kostikoneuro.github.io/deepseek-v4-1-flash-1214-solo/4-snowball-bot/?lang=ru) | 1:33:34 | 70.2 млн | $0.448 |
| 05 | [Mirage Bay: Overdrive / Mirage Bay: Overdrive](https://kostikoneuro.github.io/deepseek-v4-1-flash-1214-solo/5-gta/?lang=ru) | 1:05:05 | 78.0 млн | $0.566 |
| | **Итого / Total** | **4:29:15** | **386.7 млн** | **$2.40** |

<details>
<summary>Оценки (спойлер: сначала посмотрите ролик) / Scores (spoiler: watch the video first)</summary>

| # | Тест | Оценка |
|---|---|---:|
| 01 | Снежный шар | 8,5/10 |
| 02 | Снег на рабочем столе | 9/10 |
| 03 | Мультфильм | 9/10 |
| 04 | Бот против чемпиона | 10/10 |
| 05 | Своя GTA | 8/10 |
| | **Итого / Total** | **44,5/50** |

Официальный бой снежками (seed 1): Permafrost обыграл чемпиона Crossfire 3:0.

</details>

Цена по токенам официального API DeepSeek вне пиковых часов ($0,15 вход, $0,003 из кэша, $0,60 выход за 1 млн токенов). Из 386.7 млн токенов 383.9 млн взяты из кэша. Музыка и 6 картинок для мультфильма заказаны через kie.ai, отдельно $0,24. Тесты 04 и 05 шли одновременно, поэтому их время завышено.

Файлы модели лежат без изменений: `*/game/`, бот `4-snowball-bot/arena/bots/my-bot.js`, программа снега в `2-desktop-snow/source`. Добавлена только проверка адреса сайта в HTML, а в `Snowfall.exe` заменено имя пользователя компьютера в путях сборки. Snowfall для Windows 11: распакуйте [snowfall.zip](2-desktop-snow/snowfall.zip) и запустите `Snowfall.exe`. Three.js в тесте 01 грузится с CDN.

The model files are unchanged, except for a site address check added to the HTML pages and the PC user name replaced inside the build paths of `Snowfall.exe`. Snowfall needs Windows 11: unzip `snowfall.zip` and run `Snowfall.exe`. Tests 04 and 05 ran at the same time, so their times are inflated.

## Лицензия / License

Играть, смотреть код и запускать у себя можно. Перезаливать игры на другие сайты и продавать нельзя без письменного разрешения автора, подробности в [LICENSE](LICENSE).

You may play, read the code and run it locally. Re-uploading or selling the games needs the author's written permission, see [LICENSE](LICENSE).

[Telegram](https://t.me/kostik_neuro) · [YouTube](https://www.youtube.com/@kosti_neuro) · [Рейтинг / Rating](https://rating.kostya.app)
