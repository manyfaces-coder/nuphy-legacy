// SPDX-License-Identifier: GPL-3.0-or-later
// First matching selector wins. Put exceptional states before general rules.
export const controlHelp = [
    [
        ".help-button",
        "Read about the controls on this screen, including unavailable actions.",
        "Посмотри пояснения к элементам на этом экране, включая недоступные действия.",
    ],
    [
        ".nav-check, #editor-check",
        "Check a saved JSON snapshot of both layouts for errors. This works offline and cannot tell you what’s on the keyboard now.",
        "Проверь сохранённый JSON-снимок обеих раскладок на ошибки. Клавиатура не нужна. Её текущее состояние так узнать нельзя.",
    ],
    [
        ".nav-preview, #editor-compare",
        "Compare a JSON snapshot and a YAML profile offline. See which keys would change without editing the draft or keyboard.",
        "Сравни снимок JSON с профилем YAML без подключения. Узнай, какие назначения изменились бы, не меняя черновик и клавиатуру.",
    ],
    [
        "#app-language",
        "Switch between English and Russian without losing your draft.",
        "Смени язык интерфейса без потери черновика.",
    ],
    [
        "#app-theme",
        "Switch between light and dark app themes. Keyboard lighting stays the same.",
        "Смени светлую или тёмную тему приложения. Подсветка клавиатуры не изменится.",
    ],
    [
        ".landing-connect:disabled",
        "Connection is busy or stopped. Check the connection message before continuing.",
        "Подключение выполняется или остановлено. Проверь сообщение о подключении.",
    ],
    [
        ".landing-connect",
        "Use a USB data cable and wired mode. Choose your Air75 V1 to read both layouts and open the editor.",
        "Подключи Air75 V1 кабелем USB с передачей данных и включи проводной режим. Выбери клавиатуру для чтения обеих раскладок и открытия редактора.",
    ],
    [
        "#connection-details summary",
        "Find out what blocked the connection and what to check next.",
        "Узнай, что помешало подключению и что проверить дальше.",
    ],
    [
        "#connection-details button, .read-diagnostic-report + button",
        "Copy the displayed report to the clipboard. Review it before sharing.",
        "Скопируй видимый отчёт в буфер обмена. Перед отправкой просмотри его.",
    ],
    [
        ".landing-guide, .toolbar-actions > button:not([id])",
        "Find built-in shortcuts by name or key combination. No keyboard connection needed.",
        "Ищи встроенные команды по названию или сочетанию клавиш. Подключение не требуется.",
    ],
    [
        "#air75-guide-search",
        "Try Fn+2 or a word in either language to find a shortcut.",
        "Введи Fn+2 или слово на русском или английском для поиска команды.",
    ],
    [
        "#air75-guide-section",
        "Narrow the results to one topic, such as Bluetooth.",
        "Оставь результаты по одной теме, например Bluetooth.",
    ],
    [
        ".air75-guide-clear:disabled",
        "The search field is already empty.",
        "Сбрасывать нечего. Строка поиска пуста.",
    ],
    [
        ".air75-guide-clear",
        "Clear the search text to see more entries.",
        "Очисти строку поиска, чтобы увидеть больше статей.",
    ],
    [
        ".air75-guide-close",
        "Close the guide and return to the app.",
        "Закрой справочник и вернись в приложение.",
    ],
    [
        ".air75-guide-back",
        "Return to the selected guide entry.",
        "Вернись к выбранной статье.",
    ],
    [
        "[data-guide-choice]",
        "Show how the shortcut works without running it.",
        "Посмотри, как работает команда, без её выполнения.",
    ],
    [
        "#editor-mode-win, #editor-mode-mac",
        "Choose which layout to edit in your draft. This does not move the switch on the keyboard.",
        "Выбери раскладку для правки в черновике. Режим самой клавиатуры не изменится.",
    ],
    [
        "#editor-files",
        "Open profile and snapshot tools. Opening this menu does not read the keyboard.",
        "Открой инструменты для профилей и снимков. Само меню не запрашивает данные с клавиатуры.",
    ],
    [
        "#editor-tools",
        "Find presets, lighting, input testing and connection checks.",
        "Здесь доступны пресеты, подсветка, проверка ввода и диагностика подключения.",
    ],
    [
        "#editor-import",
        "Load a YAML profile in place of the current draft. Save any edits you want to keep first.",
        "Замени текущий черновик профилем YAML. Сначала сохрани нужные правки.",
    ],
    [
        "#editor-export-remaps",
        "Read the keyboard again and download named remaps as YAML. Some assignments may be missing. Use JSON for both complete layouts.",
        "Заново прочитай клавиатуру и скачай распознанные назначения в YAML. Для полной копии обеих раскладок используй JSON.",
    ],
    [
        "#editor-export-snapshot",
        "Read both layouts again and save a complete JSON copy. Draft edits and lighting are excluded.",
        "Заново прочитай обе раскладки и сохрани полную копию в JSON. В неё не входят правки черновика и подсветка.",
    ],
    [
        "#editor-save",
        "Download the draft assignments as YAML to edit or import later. This saves a file on your computer.",
        "Скачай назначения черновика в YAML. Файл можно отредактировать или импортировать позже.",
    ],
    [
        "#editor-undo-all:disabled",
        "There are no local edits to undo.",
        "В черновике нет правок для отмены.",
    ],
    [
        "#editor-undo-all, #editor-confirm-undo-all",
        "Discard edits to both draft layouts and return to the last data read from the keyboard.",
        "Удали правки обеих раскладок в черновике и вернись к последним прочитанным данным.",
    ],
    [
        "#editor-cancel-undo-all",
        "Keep both draft layouts as they are.",
        "Оставь обе раскладки черновика как есть.",
    ],
    [
        "#editor-apply, .editor-write-note button",
        "This edition can only read the keyboard. Download a YAML profile to keep your edits.",
        "Эта версия только читает клавиатуру. Чтобы сохранить правки, скачай профиль YAML.",
    ],
    [
        "[aria-labelledby='compare-label-snapshot']",
        "Choose the JSON copy of both layouts to use as the starting point.",
        "Выбери JSON-снимок обеих раскладок как основу для сравнения.",
    ],
    [
        "[aria-labelledby='compare-label-profile']",
        "Choose a YAML file with the assignments you want to preview.",
        "Выбери файл YAML с назначениями, которые хочешь проверить.",
    ],
    [
        ".snapshot-preview select[data-comparison='convention']",
        "Start with the file setting. Old Nupsi profiles swap the names of the [ and ] keys. Use literal names for standard profiles.",
        "Начни с настройки файла. В старых профилях Nupsi названия клавиш [ и ] поменяны местами. Для обычных профилей выбери буквальные коды.",
    ],
    [
        ".snapshot-preview select[data-comparison='strategy']",
        "Merge keeps unlisted keys as in the snapshot. Replace previews defaults for omitted configurable keys in the selected layouts.",
        "При объединении пропущенные клавиши сохраняют значения снимка. При замене для них показываются базовые назначения в выбранных раскладках.",
    ],
    [
        ".snapshot-preview .primary",
        "Compare the two files locally. The results show possible changes only.",
        "Сравни выбранные файлы на компьютере. Результат показывает только возможные изменения.",
    ],
    [
        ".choice-action:nth-child(2)",
        "Use the older Nupsi bracket positions for both layouts when replacing the draft.",
        "Замени черновик, используя старые обозначения скобок Nupsi для обеих раскладок.",
    ],
    [
        ".choice-action",
        "Read lbracket as [ and rbracket as ] in both layouts when replacing the draft.",
        "При замене черновика считай lbracket клавишей [, а rbracket клавишей ] в обеих раскладках.",
    ],
    [
        "#presets-opener, .preset-option",
        "Choosing a preset changes a group of draft assignments immediately. Review the affected keys before saving.",
        "Выбор пресета сразу меняет группу назначений в черновике. Проверь затронутые клавиши перед сохранением.",
    ],
    [
        "#editor-lighting, .effect-item, .lighting-color",
        "Explore effects and colors locally. This edition cannot change the keyboard lighting.",
        "Посмотри варианты эффектов и цветов. Эта версия не меняет подсветку клавиатуры.",
    ],
    [
        ".lighting-row + .modal-buttons button:disabled",
        "Lighting is for preview only in this edition.",
        "В этой версии доступен только просмотр настроек подсветки.",
    ],
    [
        "#editor-diagnostics",
        "Choose a sequence of keyboard reads to investigate inconsistent results. The check starts separately.",
        "Выбери порядок чтения клавиатуры, чтобы разобраться в расхождениях. Проверка запускается отдельно.",
    ],
    [
        "#editor-rgb-sizes",
        "Compare the lighting data sizes reported by the browser with the expected sizes. No USB request is sent.",
        "Сравни размеры данных подсветки по сведениям браузера с ожидаемыми. Запросов по USB не будет.",
    ],
    [
        ".diagnostic-choice input:disabled, .read-run:disabled",
        "A combined check sets its own order. Each window allows one run with the same keyboard.",
        "Для общей проверки порядок задан заранее. После запуска или отключения повторный запуск в этом окне недоступен.",
    ],
    [
        "#read-diagnostic-start-mac",
        "Read the Mac layout first to check whether the order affects results.",
        "Начни с раскладки Mac, чтобы проверить влияние порядка чтения.",
    ],
    [
        "#read-diagnostic-both",
        "Compare both reading orders in one eight-read check.",
        "Сравни оба порядка за одну проверку из восьми чтений.",
    ],
    [
        ".read-run",
        "Request four or eight reads from the connected keyboard. Close the window to stop further requests.",
        "Запроси четыре или восемь чтений с подключённой клавиатуры. Закрой окно, чтобы остановить дальнейшие запросы.",
    ],
    [
        ".read-diagnostic-report",
        "Inspect or select the report text for troubleshooting.",
        "Просмотри или выдели текст отчёта для диагностики.",
    ],
    [
        "#editor-test, .test-input",
        "Try a key to see what the browser receives. Unsaved draft assignments do not affect typing.",
        "Нажми клавишу и посмотри, что получает браузер. Правки в черновике не меняют ввод.",
    ],
    [
        "#tester-close",
        "Hide the input test and return to Tools.",
        "Скрой проверку ввода и вернись к инструментам.",
    ],
    [
        ".keycode-picker-button.raw",
        "This code is unrecognized. Choose a named key to replace it in the draft.",
        "Код не распознан. Выбери клавишу из списка, чтобы заменить его в черновике.",
    ],
    [
        ".keycode-picker-button",
        "Choose the output for this layer in the draft. Existing modifiers are kept.",
        "Выбери действие клавиши на этом слое черновика. Выбранные модификаторы сохранятся.",
    ],
    [
        ".picker-search",
        "Search by key name or code. Use the arrow keys and Enter to choose.",
        "Ищи по имени или коду клавиши. Для выбора используй стрелки и Enter.",
    ],
    [
        ".editor-capture-control",
        "Press a key or chord to assign it in the draft. Esc cancels capture.",
        "Нажми клавишу или сочетание для назначения в черновике. Esc отменяет захват.",
    ],
    [
        ".modifier-chip:disabled",
        "Choose a named key first. This assignment has an unrecognized code.",
        "Сначала выбери клавишу из списка. Текущий код не распознан.",
    ],
    [
        ".single-chip",
        "Remove all modifiers from this assignment and keep just the output key.",
        "Убери все модификаторы этого назначения и оставь только выбранную клавишу.",
    ],
    [
        ".modifier-chip",
        "Add or remove this modifier. Combine several to make a shortcut.",
        "Добавь или убери модификатор. Выбери несколько для сочетания клавиш.",
    ],
    [
        "[id^='editor-reset']:disabled",
        "This layer already uses its base assignment.",
        "На этом слое уже действует базовое назначение.",
    ],
    [
        "[id^='editor-reset'][data-undo]",
        "Restore the assignment you just removed before making another edit.",
        "Верни только что удалённое назначение до следующей правки.",
    ],
    [
        "[id^='editor-reset']",
        "Remove this layer’s assignment from the draft to use its base function.",
        "Удали назначение этого слоя в черновике, чтобы вернуть базовую функцию.",
    ],
    [
        ".preview-notices-link a[href$='preview-notices.html']",
        "Find source code information and licenses for the app and its components.",
        "Посмотри сведения об исходном коде и лицензиях приложения и его компонентов.",
    ],
];
