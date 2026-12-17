// SPDX-License-Identifier: GPL-3.0-or-later

// UI prose only. The wire format, serializer and protocol errors stay unchanged.
export const copy = {
    close: ["Close", "Закрыть"],
    cancel: ["Cancel", "Отмена"],
    keyboardError: ["Keyboard error", "Ошибка подключения клавиатуры"],
    readError: ["Keymap read failed", "Не удалось прочитать раскладки"],
    keyboardAccess: [
        "Close other keyboard apps or tabs and reconnect one Air75 V1 over a data-capable USB cable in wired mode. On Linux, you may need a udev rule.",
        "Закрой другие приложения и вкладки для клавиатуры, затем подключи одну Air75 V1 в проводном режиме кабелем USB с передачей данных. В Linux может понадобиться правило udev.",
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
        "File integrity checked offline. Mode and freshness unverified. Snapshot download requested. RGB excluded.",
        "Целостность файла проверена офлайн. Режим и свежесть данных не подтверждены. Запрошено скачивание снимка. RGB в него не входит.",
    ],
    snapshotExportFailed: [
        "Snapshot export failed",
        "Не удалось экспортировать снимок",
    ],
    snapshotChecked: [
        "Air75 V1 file integrity and reconstruction checked offline. Device state unverified. Nothing applied.",
        "Целостность снимка Air75 V1 и восстановление данных проверены офлайн. Состояние клавиатуры не проверено. Ничего не применено.",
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
        "Exported named remaps only. This file may omit settings and cannot restore lighting.",
        "Экспортированы только именованные переназначения. Файл может содержать не все настройки и не восстанавливает подсветку.",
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
