# NuPhy Legacy roadmap

[English overview](README.md) · [Обзор на русском](README.ru.md)

Our focus is the original **NuPhy Air75 V1** over wired USB. These are development goals, with no promised dates or firmware support.

## Available today

The public app can read both keyboard layouts, export a JSON snapshot and check it offline. You can compare layouts, edit a local draft and exchange YAML profiles without writing to the keyboard. The searchable English and Russian guide works without a connection to the keyboard.

**Уже доступно.** В публичной версии можно читать раскладки, сохранять и проверять снимки JSON, сравнивать раскладки и работать с черновиками и профилями YAML. Записи на клавиатуру нет. Справочник работает без клавиатуры.

## Experimental features

The separate private build can apply a reviewed layout, restore original assignments under limited conditions in the same session and set a single static lighting color. These operations require preparation and explicit confirmation. A keymap snapshot does not back up lighting.

**Экспериментальные функции.** Только в отдельной частной сборке после подготовки и подтверждения можно записать раскладку, при определённых условиях вернуть исходные назначения в том же сеансе или задать один цвет статической подсветки. Снимок раскладок не сохраняет подсветку.

## Planned improvements

### RGB Studio

We want to make lighting easy to design in the browser. In a visual keyboard editor you could choose HEX or RGB colors, paint individual keys or select several keys to form lighting groups. You could build custom animations, adjust speed and direction, and preview the effect interactively before saving, importing or sharing a lighting profile.

This is a proposal for a browser editor. A preview would show the design on screen without establishing that the keyboard can reproduce it.

**В планах.** Главная идея RGB Studio — визуальный редактор подсветки в браузере. Хотим дать возможность выбирать цвета в HEX и RGB, раскрашивать отдельные клавиши и объединять несколько клавиш в группы. Для своих анимаций можно было бы менять скорость и направление и сразу видеть результат на экране. Профили подсветки можно было бы сохранять, импортировать и передавать другим пользователям.

### Other priorities / Другие задачи

- Make backup checks and recovery steps easier to follow. Упростить проверку резервных копий и сделать понятнее шаги восстановления.
- Improve keyboard navigation, accessibility and everyday usability. Улучшить навигацию с клавиатуры, доступность и удобство работы.
- Use [community requests](https://github.com/manyfaces-coder/nuphy-legacy/issues) to help set priorities. Учитывать предложения сообщества при выборе следующих задач.

## Future research

- **Lighting on the device.** Per-key colors and custom animations are unverified on the original Air75 V1. Whether either can run on the keyboard depends on firmware capabilities and further USB protocol research. Neither is guaranteed.
- **Configuration writes.** Investigate which settings could be changed safely, how to verify the result and what could be recovered after an interruption.
- **Platform compatibility.** Validate wired operation on physical Windows and Linux systems. Emulator checks alone cannot establish compatibility.

**Что ещё предстоит проверить.** На оригинальной Air75 V1 не подтверждена поддержка отдельных цветов клавиш и пользовательских анимаций. Предпросмотр в браузере её не гарантирует. Нужно изучить возможности прошивки и протокола USB, проверить условия безопасной записи и восстановления настроек, а также работу с реальной клавиатурой в Windows и Linux.
