// SPDX-License-Identifier: GPL-3.0-or-later

// UI prose only. The wire format, serializer and protocol errors stay unchanged.
export const copy = {
    close: ["Close", "Закрыть"],
    cancel: ["Cancel", "Отмена"],
    keyboardError: ["Keyboard error", "Ошибка подключения клавиатуры"],
    readError: ["Keymap read failed", "Не удалось прочитать раскладки"],
    keyboardAccess: [
        "Close other keyboard apps or tabs and reconnect one Air75 V1 over a data-capable USB cable in wired mode.",
        "Закрой другие приложения и вкладки для клавиатуры, затем подключи одну Air75 V1 в проводном режиме кабелем USB с передачей данных.",
    ],
    keyboardModel: [
        "Connect an original Air75 V1 in wired mode.",
        "Подключи оригинальную Air75 V1 в проводном режиме.",
    ],
    chooseOne: ["Select only one Air75 V1.", "Выбери только одну Air75 V1."],
    connectFirst: ["Connect a keyboard first.", "Сначала подключи клавиатуру."],
    connectToOpen: [
        "Connect a keyboard first: profiles are validated against it.",
        "Сначала подключи клавиатуру, чтобы проверить, подходит ли ей профиль.",
    ],
    unplugged: ["The keyboard was unplugged.", "Клавиатура отключена."],
    reverted: ["Local edits discarded.", "Локальные правки отменены."],
    loaded: [
        "Profile loaded locally. Keyboard writes are disabled.",
        "Профиль загружен в черновик. Запись на клавиатуру отключена.",
    ],
    saved: ["YAML download requested.", "Запрошено скачивание YAML."],
    saveFailed: [
        "Could not save the YAML draft",
        "Не удалось сохранить черновик YAML",
    ],
    downloadProblem: [
        "Allow downloads in the browser and try again. The draft is unchanged.",
        "Разреши скачивание файлов в браузере и попробуй снова. Черновик не изменился.",
    ],
    invalidYaml: ["Invalid YAML file", "Некорректный файл YAML"],
    yamlSyntax: [
        "Check the YAML syntax and indentation. The current draft was kept.",
        "Проверь синтаксис и отступы YAML. Текущий черновик не изменился.",
    ],
    yamlProfile: [
        "Use a YAML profile with valid key names under keys (Windows) or mackeys (Mac).",
        "Используй профиль YAML с допустимыми кодами в разделе keys (Windows) или mackeys (Mac).",
    ],
    yamlRead: [
        "The file could not be opened. Select a readable local YAML file.",
        "Файл не удалось открыть. Выбери доступный локальный файл YAML.",
    ],
    snapshotNotYaml: [
        "This is a keymap snapshot. Use Check snapshot with the original JSON file.",
        "Это снимок раскладок. Выбери исходный JSON через «Проверить снимок».",
    ],
    bracketChoiceFailed: [
        "The chosen bracket convention conflicts with air75BracketIds in the profile. Check the file before retrying.",
        "Выбранный формат обозначений скобок не совпадает с air75BracketIds в профиле. Проверь файл перед повтором.",
    ],
    profileFile: ["YAML profile file", "Файл профиля YAML"],
    snapshotFile: ["JSON snapshot file", "Файл снимка JSON"],
    snapshotExported: [
        "Requested a JSON snapshot download after rereading both maps and checking file integrity. Mode and freshness unverified. Draft and RGB excluded.",
        "Обе раскладки прочитаны повторно, целостность файла проверена. Запрошено скачивание снимка JSON без черновика и RGB. Режим и свежесть данных не подтверждены.",
    ],
    snapshotExportFailed: [
        "Snapshot export failed",
        "Не удалось экспортировать снимок",
    ],
    snapshotChecked: [
        "Air75 V1 JSON: file integrity checked and keymaps reconstructed in memory. Device state unverified. No settings restored or applied.",
        "Целостность JSON проверена офлайн. Обе раскладки Air75 V1 собраны из файла в памяти. Состояние клавиатуры не проверено. Настройки не восстановлены и не применены.",
    ],
    snapshotCheckFailed: [
        "Snapshot check failed",
        "Не удалось проверить снимок",
    ],
    snapshotChecksum: [
        "The snapshot checksum does not match. Try the unchanged original export.",
        "Контрольная сумма снимка не совпадает. Попробуй исходный файл экспорта без правок.",
    ],
    snapshotRead: [
        "The snapshot could not be read. Select a readable local JSON file.",
        "Снимок не удалось прочитать. Выбери доступный локальный файл JSON.",
    ],
    comparisonRead: [
        "Select readable local JSON and YAML files.",
        "Выбери доступные локальные файлы JSON и YAML.",
    ],
    snapshotFormat: [
        "Select an unchanged Air75 V1 snapshot in JSON format, not a YAML profile.",
        "Выбери неизменённый снимок Air75 V1 в формате JSON, а не профиль YAML.",
    ],
    remapsExported: [
        "Requested a YAML download of named remaps from a new read, not from the draft. Other settings may be missing; lighting cannot be restored.",
        "Запрошено скачивание YAML с именованными назначениями из нового чтения, не из черновика. В файле могут отсутствовать настройки; подсветку он не восстанавливает.",
    ],
    exportFailed: ["Export failed", "Не удалось экспортировать переназначения"],
    customPreset: [
        "Custom — these keys are mapped by hand, pick an option to replace that.",
        "Свои назначения. Выбери вариант, чтобы заменить их для этих клавиш.",
    ],
};

const snapshotFormatErrors = new Set([
    "Expected a keymap snapshot object.",
    "Missing or unexpected snapshot fields.",
    "Unsupported snapshot format, version or model.",
    "Invalid snapshot JSON.",
    "Expected canonical snapshot JSON.",
]);

/** Only classify errors; never surface raw exceptions, filenames or data. */
export function fileProblem(error, fallback) {
    const message = error?.message;
    if (message === "Snapshot checksum mismatch.") return copy.snapshotChecksum;
    if (snapshotFormatErrors.has(message)) return copy.snapshotFormat;
    if (message === "Use Check snapshot for keymap snapshots.")
        return copy.snapshotNotYaml;
    if (message === "Conflicting air75BracketIds conventions.")
        return copy.bracketChoiceFailed;
    if (error?.name === "YAMLParseError") return copy.yamlSyntax;
    return fallback;
}

export function keyboardProblem(error) {
    if (error?.name === "UnsupportedKeyboardError") return copy.keyboardModel;
    if (
        error?.message === "Ambiguous keyboard selection. Connect one Air75 V1."
    )
        return copy.chooseOne;
    return copy.keyboardAccess;
}

// Presentation only. Keys are stable IDs from the existing effect catalog.
export const effectLabelRu = {
    0: "Выкл.",
    1: "Постоянный свет",
    2: "Дыхание",
    3: "Радужное колесо",
    4: "Угасающая вспышка",
    5: "Капли дождя",
    6: "Радужная рулетка",
    7: "Световая рябь",
    8: "Мерцающие звёзды",
    9: "Исчезающая тень",
    10: "Ретро-змейка",
    11: "Неоновый поток",
    12: "Отклик",
    13: "Синусоида",
    14: "Сканирование",
    15: "Ветряная мельница",
    16: "Цветной каскад",
    17: "Цветение",
    18: "Вихрь",
    19: "Столкновение",
};

// Report fields are constructed by ConnectionAttempt. No exception text is rendered.
export function connectionMessage({ stage, reason, mode }) {
    const layout = mode === "mac" ? "Mac" : "Windows";
    const messages = {
        "insecure": [
            "USB requires a secure context. Check the local launcher address.",
            "Для USB нужна безопасная страница. Проверь локальный адрес запуска.",
        ],
        "unavailable": [
            "WebHID is unavailable. Check browser support. The guide works offline.",
            "WebHID недоступен. Проверь поддержку браузером. Справочник работает автономно.",
        ],
        "cancelled": [
            "Selection cancelled. No layout was requested.",
            "Выбор отменён. Запросов раскладок не было.",
        ],
        "empty": [
            "The chooser returned no keyboard. No layout was requested.",
            "Окно выбора не вернуло клавиатуру. Запросов раскладок не было.",
        ],
        "unsupported": [
            "Selection unsupported. Check the original wired Air75 V1 and its interface.",
            "Выбор не поддерживается. Проверь модель Air75 V1 и проводной интерфейс.",
        ],
        "ambiguous": [
            "Selection is ambiguous. Check for duplicate devices or interfaces.",
            "Выбор неоднозначен. Проверь, нет ли повторяющихся устройств или интерфейсов.",
        ],
        "disconnected": [
            "Connection lost. Check the USB connection and stop here.",
            "Связь прервана. Проверь USB-подключение и остановись.",
        ],
        "stale": [
            "Session changed. Discard this result.",
            "Сеанс изменился. Не используй этот результат.",
        ],
        "busy": [
            "Access is busy. Check for a pending operation or another tab.",
            "Доступ занят. Проверь незавершённые операции и другие вкладки.",
        ],
        "lock-unavailable": [
            "The browser cannot coordinate tabs. Check support for Web Locks.",
            "Браузер не может согласовать вкладки. Проверь поддержку Web Locks.",
        ],
        "timeout": [
            "The operation timed out and may still be pending. Stop here.",
            "Время ожидания истекло. Операция может продолжаться. Остановись.",
        ],
    };
    const steps = {
        chooser: [
            "The chooser failed. Check WebHID availability in this window.",
            "Ошибка окна выбора. Проверь доступность WebHID в этом окне.",
        ],
        selection: [
            "Could not verify the selection. Check the model and interface.",
            "Не удалось проверить выбор. Проверь модель и интерфейс.",
        ],
        reservation: [
            "Access could not be reserved. Check for another open tab.",
            "Не удалось получить доступ. Проверь другие вкладки.",
        ],
        open: [
            "Could not open the interface. Check for another keyboard app.",
            "Не удалось открыть интерфейс. Проверь другие приложения клавиатуры.",
        ],
        request: [
            `The ${layout} request failed. Check the USB connection.`,
            `Ошибка запроса раскладки ${layout}. Проверь USB-подключение.`,
        ],
        receive: [
            `Could not receive the ${layout} layout. Check the USB connection.`,
            `Не удалось получить раскладку ${layout}. Проверь USB-подключение.`,
        ],
        validation: [
            `The ${layout} layout failed validation. Check model compatibility.`,
            `Раскладка ${layout} не прошла проверку. Проверь совместимость модели.`,
        ],
        pair: [
            "Could not verify the layout pair. Keep the diagnostic for review.",
            "Не удалось проверить пару раскладок. Сохрани сведения для проверки.",
        ],
        close: [
            "Closing the interface failed. Stop and check pending operations.",
            "Ошибка закрытия интерфейса. Остановись и проверь незавершённые операции.",
        ],
        editor: [
            "The editor could not open. Check the app build and browser.",
            "Редактор не открылся. Проверь сборку и браузер.",
        ],
    };
    return (
        messages[reason] ??
        steps[stage] ?? [
            "Session unavailable. Check the local page and session status.",
            "Сеанс недоступен. Проверь локальную страницу и состояние сеанса.",
        ]
    );
}
