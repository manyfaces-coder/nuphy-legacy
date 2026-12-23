// SPDX-License-Identifier: GPL-3.0-or-later
// Air75 V1 only. See docs/guide-air75-v1-coverage.md for PDF provenance and
// the ambiguous battery chord. These entries describe, never execute, actions.
export const guideEntries = [
    {
        id: "system-mode",
        section: "1",
        en: {
            title: "Mac or Windows",
            description:
                "Use the two-position system switch. In the guide’s rear-edge diagram, left selects Windows and right selects Mac. Changing the map in the editor does not move this switch.",
            aliases: ["OS", "layout", "Win", "macOS", "system selector"],
        },
        ru: {
            title: "Mac или Windows",
            description:
                "На схеме задней кромки у переключателя системы два положения: слева Windows, справа Mac. Выбор раскладки в редакторе не меняет положение переключателя.",
            aliases: [
                "ОС",
                "раскладка",
                "виндовс",
                "мак",
                "переключатель системы",
            ],
        },
    },
    {
        id: "power-off",
        section: "2",
        en: {
            title: "Power off",
            description:
                "The three-position connection switch also controls power. Its leftmost position in the diagram is Off.",
            aliases: ["turn off", "power switch", "off"],
        },
        ru: {
            title: "Выключение клавиатуры",
            description:
                "У переключателя подключения три положения. Крайнее левое на схеме выключает клавиатуру.",
            aliases: ["выключить", "питание", "отключение"],
        },
    },
    {
        id: "wired",
        section: "2",
        en: {
            title: "Wired USB",
            description:
                "Set the connection switch to the middle position. Use a USB cable that can transfer data; a power-only cable cannot carry the keyboard connection.",
            aliases: ["wired cable", "USB-C", "data cable"],
        },
        ru: {
            title: "Подключение по USB",
            description:
                "Среднее положение переключателя подключения включает проводной режим. Нужен USB-кабель с передачей данных: кабель только для питания не подойдёт.",
            aliases: ["провод", "проводной режим", "кабель", "USB-C"],
        },
    },
    {
        id: "wireless",
        section: "2",
        en: {
            title: "Wireless mode",
            description:
                "Set the connection switch to the rightmost position for a Bluetooth channel or the 2.4 GHz USB receiver. Select the wireless channel separately.",
            aliases: ["wireless switch", "radio"],
        },
        ru: {
            title: "Беспроводной режим",
            description:
                "Крайнее правое положение переключателя подключения включает беспроводной режим для Bluetooth или USB-приёмника 2,4 ГГц. Сам канал выбирается отдельно.",
            aliases: ["без провода", "радиорежим", "беспроводное подключение"],
        },
    },
    {
        id: "bluetooth",
        section: "3",
        keys: "Fn + 1 / 2 / 3",
        en: {
            title: "Select or pair a Bluetooth channel",
            description:
                "In wireless mode, tap Fn with 1, 2 or 3 to select Bluetooth channel 1, 2 or 3 respectively. Hold the same combination for 3 seconds to enter pairing. The guide identifies Air75 3.0 as Bluetooth 3.0 and Air75 5.0 as Bluetooth 5.0.",
            aliases: [
                "BT",
                "Bluetooth slots",
                "pairing",
                "wireless devices",
                "Fn+1",
                "Fn+2",
                "Fn+3",
            ],
        },
        ru: {
            title: "Каналы и сопряжение Bluetooth",
            description:
                "В беспроводном режиме короткое нажатие Fn с 1, 2 или 3 выбирает соответственно первый, второй или третий канал Bluetooth. Для сопряжения удерживай то же сочетание 3 секунды. Имена Air75 3.0 и Air75 5.0 в инструкции соответствуют Bluetooth 3.0 и 5.0.",
            aliases: [
                "блютуз",
                "блютус",
                "сопряжение",
                "спаривание",
                "устройства",
                "каналы",
            ],
        },
    },
    {
        id: "receiver",
        section: "3",
        keys: "Fn + 4",
        en: {
            title: "Select the 2.4 GHz receiver",
            description:
                "In wireless mode, plug the USB receiver into the computer before pressing Fn + 4. A short press selects the receiver. The guide gives a 3-second hold as the wireless pairing gesture; it does not specify a separate receiver recovery procedure.",
            aliases: ["dongle", "adapter", "2.4G", "2.4 GHz", "2,4"],
        },
        ru: {
            title: "Приёмник 2,4 ГГц",
            description:
                "В беспроводном режиме сначала вставь USB-приёмник в компьютер. Затем коротко нажми Fn + 4, чтобы выбрать его. Для сопряжения беспроводных устройств инструкция указывает удержание 3 секунды; отдельный порядок восстановления связи с приёмником не описан.",
            aliases: ["донгл", "адаптер", "приемник", "радиоканал", "2.4G"],
        },
    },
    {
        id: "backlight-effect",
        section: "4",
        keys: "Fn + ←",
        en: {
            title: "Key backlight effect",
            description:
                "Fn with the left arrow cycles through effects under the keys.",
            aliases: ["main lighting", "animation", "RGB", "left"],
        },
        ru: {
            title: "Эффект подсветки клавиш",
            description:
                "Fn и стрелка влево переключают эффекты основной подсветки под клавишами.",
            aliases: ["основная подсветка", "анимация", "режим", "RGB"],
        },
    },
    {
        id: "backlight-color",
        section: "4",
        keys: "Fn + →",
        en: {
            title: "Key backlight color",
            description:
                "Fn with the right arrow cycles through colors under the keys.",
            aliases: ["main lighting", "colour", "RGB", "right"],
        },
        ru: {
            title: "Цвет подсветки клавиш",
            description:
                "Fn и стрелка вправо переключают цвета основной подсветки под клавишами.",
            aliases: ["основная подсветка", "цвета", "окраска", "RGB"],
        },
    },
    {
        id: "backlight-brightness",
        section: "4",
        keys: "Fn + ↑ / ↓",
        en: {
            title: "Key backlight brightness",
            description:
                "Fn with the up arrow makes the key backlight brighter; Fn with the down arrow makes it dimmer.",
            aliases: [
                "brightness",
                "brighter",
                "dimmer",
                "lights",
                "up",
                "down",
            ],
        },
        ru: {
            title: "Яркость подсветки клавиш",
            description:
                "Fn и стрелка вверх увеличивают яркость основной подсветки. Fn и стрелка вниз уменьшают её.",
            aliases: [
                "яркость",
                "ярче",
                "тусклее",
                "темнее",
                "основная подсветка",
            ],
        },
    },
    {
        id: "sidelight-effect",
        section: "5",
        keys: "Fn + ? + ←",
        en: {
            title: "Sidelight effect",
            description:
                "Hold Fn and the key marked ? and /, then press the left arrow to cycle the side-light effects. The diagram shows the physical ?/ key, not an extra Shift key.",
            aliases: [
                "sidelight",
                "side lighting",
                "side lights",
                "sidebars",
                "animation",
                "slash",
            ],
        },
        ru: {
            title: "Эффект боковой подсветки",
            description:
                "Удерживай Fn и клавишу с символами ? и /, затем нажми стрелку влево для смены бокового эффекта. На схеме показана сама клавиша ?/, без дополнительной Shift.",
            aliases: ["боковая подсветка", "боковые огни", "анимация", "слеш"],
        },
    },
    {
        id: "sidelight-color",
        section: "5",
        keys: "Fn + ? + →",
        en: {
            title: "Sidelight color",
            description:
                "Hold Fn and the ?/ key, then press the right arrow to change the color at the sides, not the color under the keys.",
            aliases: [
                "sidelight",
                "side lighting",
                "side lights",
                "colour",
                "slash",
            ],
        },
        ru: {
            title: "Цвет боковой подсветки",
            description:
                "Удерживай Fn и клавишу ?/, затем нажми стрелку вправо. Изменится цвет подсветки по бокам, а не под клавишами.",
            aliases: ["боковая подсветка", "боковые огни", "цвет", "слеш"],
        },
    },
    {
        id: "sidelight-brightness",
        section: "5",
        keys: "Fn + ? + ↑ / ↓",
        en: {
            title: "Sidelight brightness",
            description:
                "Hold Fn and the ?/ key. The up arrow increases brightness at the sides; the down arrow decreases it.",
            aliases: [
                "sidelight",
                "side lights",
                "side lighting",
                "brighter",
                "dimmer",
                "slash",
            ],
        },
        ru: {
            title: "Яркость боковой подсветки",
            description:
                "Удерживай Fn и клавишу ?/. Стрелка вверх увеличивает яркость подсветки по бокам, а стрелка вниз уменьшает.",
            aliases: [
                "боковая подсветка",
                "боковые огни",
                "яркость",
                "ярче",
                "тусклее",
                "слеш",
            ],
        },
    },
    {
        id: "battery-check",
        section: "6",
        keys: "Fn + |",
        en: {
            title: "Check remaining charge once",
            description:
                "The right LED briefly shows the battery level. Section 6 prints Fn + |, on the key marked | and \\, for both this check and turning the persistent gauge off. It gives no different timing or modifier to distinguish them.",
            aliases: [
                "battery",
                "charge",
                "power level",
                "check battery",
                "backslash",
                "pipe",
            ],
        },
        ru: {
            title: "Разовая проверка заряда",
            description:
                "Правый индикатор кратко показывает уровень батареи. В разделе 6 для проверки и для отключения постоянной индикации напечатано одно сочетание: Fn + | (клавиша с | и \\). Разное время нажатия или дополнительная клавиша не указаны.",
            aliases: [
                "заряд",
                "батарея",
                "аккумулятор",
                "уровень",
                "обратная косая",
                "разово",
            ],
        },
    },
    {
        id: "battery-indicator",
        section: "6",
        keys: "Fn + ]",
        en: {
            title: "Keep the battery gauge on",
            description:
                "The guide assigns Fn with the right square bracket to keeping the battery indication visible on the right. The keycap carries } and ]; the shortcut line specifies ].",
            aliases: [
                "battery",
                "charge",
                "always on",
                "persistent gauge",
                "right bracket",
            ],
        },
        ru: {
            title: "Постоянная индикация заряда",
            description:
                "Чтобы правый индикатор постоянно показывал заряд, инструкция указывает Fn и правую квадратную скобку. На клавише стоят } и ], а в сочетании указан символ ].",
            aliases: [
                "заряд",
                "батарея",
                "аккумулятор",
                "постоянно",
                "правая скобка",
            ],
        },
    },
    {
        id: "battery-indicator-off",
        section: "6",
        keys: "Fn + |",
        en: {
            title: "Turn off the persistent battery gauge",
            description:
                "The printed shortcut is Fn + | on the | / backslash key. The very same chord is printed for a one-time charge check. The guide does not say how to select one behavior rather than the other.",
            aliases: [
                "battery",
                "charge",
                "always off",
                "disable battery indicator",
                "pipe",
                "backslash",
            ],
        },
        ru: {
            title: "Отключение постоянной индикации заряда",
            description:
                "Указано Fn + | на клавише с вертикальной чертой и обратной косой чертой. Точно так же обозначена разовая проверка заряда. По руководству нельзя определить, чем различаются эти два действия.",
            aliases: [
                "заряд",
                "батарея",
                "аккумулятор",
                "погасить",
                "отключить индикатор",
            ],
        },
    },
    {
        id: "screenshot",
        section: "7",
        keys: "✂",
        mode: "Mac",
        en: {
            title: "Capture part of the screen on Mac",
            description:
                "In Mac mode, the scissors key on its own starts a capture of a selected area. It is the key immediately to the right of F12 on the original layout.",
            aliases: [
                "screenshot",
                "screen capture",
                "scissors",
                "partial",
                "snip",
            ],
        },
        ru: {
            title: "Скриншот области на Mac",
            description:
                "В режиме Mac клавиша с ножницами без Fn вызывает снимок выбранной области. На штатной раскладке она находится сразу справа от F12.",
            aliases: ["скриншот", "снимок экрана", "ножницы", "фрагмент"],
        },
    },
    {
        id: "screenshot-mac-full",
        section: "7",
        keys: "Fn + ✂",
        mode: "Mac",
        en: {
            title: "Capture the full screen on Mac",
            description:
                "In Mac mode, use Fn with the scissors key (right of F12) for the full screen instead of selecting an area.",
            aliases: [
                "screenshot",
                "full screen",
                "screen capture",
                "scissors",
            ],
        },
        ru: {
            title: "Скриншот всего экрана на Mac",
            description:
                "В режиме Mac Fn и клавиша с ножницами справа от F12 делают снимок всего экрана, а не отдельной области.",
            aliases: ["скриншот", "снимок экрана", "целиком", "ножницы"],
        },
    },
    {
        id: "screenshot-win",
        section: "7",
        keys: "✂",
        mode: "Windows",
        en: {
            title: "Capture the full screen on Windows",
            description:
                "In Windows mode, the scissors key immediately to the right of F12 is the full-screen capture shortcut in the original guide. Fn is not shown.",
            aliases: [
                "screenshot",
                "screen capture",
                "print screen",
                "scissors",
            ],
        },
        ru: {
            title: "Скриншот всего экрана в Windows",
            description:
                "В режиме Windows инструкция назначает снимок всего экрана клавише с ножницами справа от F12. Fn для этого не указана.",
            aliases: ["скриншот", "снимок экрана", "принтскрин", "ножницы"],
        },
    },
    {
        id: "assistant",
        section: "7",
        en: {
            title: "Voice assistant key",
            description:
                "The icon key between the scissors and Del opens the configured assistant. For Siri, the original Mac setup selected the Fn + Space shortcut in System Preferences → Siri. For Cortana, the original Windows setup used Start → Settings → Cortana and assigned Win + C. These are historical OS settings, not a promise that the assistant or its shortcut exists today.",
            aliases: [
                "Siri",
                "Cortana",
                "voice assistant",
                "Fn+Space",
                "Win+C",
            ],
        },
        ru: {
            title: "Клавиша голосового помощника",
            description:
                "Клавиша со значком между ножницами и Del вызывает настроенного помощника. Для Siri в старых настройках Mac выбирали Fn + пробел в разделе Siri. Для Cortana в Windows открывали Пуск → Параметры → Cortana и задавали Win + C. Это настройки из оригинальной инструкции: в современных версиях системы помощника или этих пунктов может не быть.",
            aliases: [
                "голосовой помощник",
                "ассистент",
                "Сири",
                "Кортана",
                "Fn+пробел",
            ],
        },
    },
    {
        id: "sleep-off",
        section: "8",
        keys: "Fn + Tab + S",
        en: {
            title: "Turn sleep off",
            description:
                "Fn, Tab and S disable sleep mode. The confirmation shown in the guide is two pink flashes.",
            aliases: ["sleep", "standby", "stay awake", "disable sleep"],
        },
        ru: {
            title: "Выключить сон",
            description:
                "Fn, Tab и S отключают спящий режим. Подтверждение в инструкции: две розовые вспышки.",
            aliases: ["сон", "спящий режим", "не засыпать", "отключить сон"],
        },
    },
    {
        id: "sleep-on",
        section: "8",
        keys: "Fn + Tab + W",
        en: {
            title: "Turn sleep on",
            description:
                "Fn, Tab and W enable sleep mode. The confirmation shown in the guide is two green flashes.",
            aliases: ["sleep", "standby", "power saving", "enable sleep"],
        },
        ru: {
            title: "Включить сон",
            description:
                "Fn, Tab и W включают спящий режим. Подтверждение в инструкции: две зелёные вспышки.",
            aliases: ["сон", "спящий режим", "энергосбережение", "засыпание"],
        },
    },
    {
        id: "factory-reset",
        section: "9",
        keys: "Fn + Tab + R",
        risk: "destructive",
        en: {
            title: "Factory reset: settings can be lost",
            description:
                "This combination restores factory settings on the keyboard and can erase custom settings. It is documented for reference, not as a test. Nothing in this guide runs a reset or provides a recovery backup.",
            aliases: ["reset", "factory defaults", "erase", "restore"],
        },
        ru: {
            title: "Заводской сброс: возможна потеря настроек",
            description:
                "Это сочетание возвращает клавиатуру к заводским настройкам и может стереть пользовательские параметры. Оно приведено для справки, а не для проверки. Справочник не запускает сброс и не создаёт резервную копию для восстановления.",
            aliases: ["сброс", "заводские настройки", "сбросить", "обнуление"],
        },
    },
    {
        id: "indicator-left",
        section: "indicators",
        en: {
            title: "Left LED: Caps Lock and connection",
            description:
                "Turquoise indicates Caps Lock. Yellow indicates a wired connection, blue indicates Bluetooth, and green indicates the 2.4 GHz receiver.",
            aliases: [
                "left indicator",
                "LED legend",
                "status light",
                "wired",
                "Bluetooth",
                "2.4G",
            ],
        },
        ru: {
            title: "Левый индикатор: Caps Lock и подключение",
            description:
                "Бирюзовый означает Caps Lock. Жёлтый означает подключение по кабелю, синий соответствует Bluetooth, а зелёный показывает связь через приёмник 2,4 ГГц.",
            aliases: [
                "легенда",
                "левый светодиод",
                "индикаторы",
                "капс",
                "лампочка",
            ],
        },
    },
    {
        id: "indicator-right",
        section: "indicators",
        en: {
            title: "Right LED: battery level and system",
            description:
                "For charge level: red below 20%, orange from 20% through 80%, green above 80%. For the system: one blue flash means Windows; one pink flash means Mac.",
            aliases: [
                "battery",
                "charge",
                "right indicator",
                "LED legend",
                "power",
                "system mode",
            ],
        },
        ru: {
            title: "Правый индикатор: заряд и система",
            description:
                "Заряд меньше 20% обозначен красным, от 20% до 80% включительно оранжевым, выше 80% зелёным. Для системы сигнал другой: одна синяя вспышка означает Windows, одна розовая означает Mac.",
            aliases: [
                "батарея",
                "заряд",
                "аккумулятор",
                "правый светодиод",
                "индикаторы",
                "легенда",
            ],
        },
    },
];
