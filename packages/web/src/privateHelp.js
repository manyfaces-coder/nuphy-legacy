// SPDX-License-Identifier: GPL-3.0-or-later
// Imported only by the local edition.
export const privateHelp = [
    [
        "#private-backup-download:disabled",
        "A backup download needs an active session with no operation in progress.",
        "Для скачивания копии нужен активный сеанс без текущих операций.",
    ],
    [
        "#rgb-red:disabled",
        "Selecting the original red requires the USB checks and an available session.",
        "Для выбора исходного красного подтверди условия USB. Сеанс должен быть доступен.",
    ],
    [
        "#editor-export-snapshot, #private-backup-download",
        "Save the two original keyboard layouts captured in this session as a JSON backup. Keep the file unchanged for verification. It contains neither draft edits nor lighting settings.",
        "Сохрани обе исходные раскладки, прочитанные в этом сеансе, как резервную копию JSON. Не изменяй файл: он нужен для проверки. Правок черновика и настроек подсветки в нём нет.",
    ],
    [
        "#editor-apply:disabled",
        "Review is blocked while busy, after a stop or while a restore is pending. Check the session message.",
        "Проверка недоступна во время операции, после остановки или пока доступен возврат. Проверь сообщение сеанса.",
    ],
    [
        "#editor-apply",
        "Review one layout against a verified JSON backup. Writing to the keyboard needs separate confirmation.",
        "Проверь одну раскладку по резервной копии JSON. Запись в клавиатуру требует отдельного подтверждения.",
    ],
    [
        "#editor-restore:disabled",
        "Restore requires a verified change in this session, the same layout with no pending edits and an available keyboard.",
        "Для возврата нужны подтверждённое изменение в этом сеансе, та же раскладка без новых правок и доступная клавиатура.",
    ],
    [
        "#editor-restore",
        "Review a return to the assignments first read in this session. Factory settings are separate.",
        "Проверь возврат к исходным назначениям этого сеанса. Заводские настройки не используются.",
    ],
    [
        "#private-backup-file:disabled, #private-review:disabled",
        "Download the original backup and select that JSON file. Review needs an active, idle session.",
        "Скачай исходную копию и выбери этот файл JSON. Для проверки нужен активный сеанс без текущих операций.",
    ],
    [
        "#private-backup-file, #private-review",
        "Use the original JSON from this session to verify both layouts before reviewing the changes.",
        "Для сверки обеих раскладок перед просмотром изменений используй исходный JSON этого сеанса.",
    ],
    [
        "#private-confirm:disabled",
        "Writing requires a verified backup and a current review in an available session.",
        "Для записи нужны проверенная копия и актуальная проверка изменений в доступном сеансе.",
    ],
    [
        "#private-confirm",
        "Authorize writing the whole selected layout to the keyboard. Keep the USB cable connected.",
        "Разреши запись всей выбранной раскладки в клавиатуру. Не отключай USB.",
    ],
    [
        "#private-cancel",
        "Close the review. Closing cannot undo a write already sent.",
        "Закрой окно проверки. Закрытие не отменит уже отправленную запись.",
    ],
    [
        "#rgb-open, #editor-lighting",
        "Preview lighting on screen or prepare a static color for a separate confirmation.",
        "Посмотри подсветку на экране или подготовь постоянный цвет для отдельного подтверждения.",
    ],
    [
        ".rgb-controls :disabled, #rgb-observed:disabled",
        "Editing is paused while the operation is running.",
        "Во время операции редактирование приостановлено.",
    ],
    [
        "#rgb-static",
        "Choose a steady color for the draft. Preparing it is a separate step.",
        "Выбери постоянный цвет черновика. Подготовка запускается отдельно.",
    ],
    [
        "#rgb-reaction, #rgb-demo",
        "Preview a key lighting up on screen only.",
        "Посмотри реакцию подсветки клавиши только на экране.",
    ],
    [
        "#rgb-color, .rgb-swatches button",
        "Choose a draft color. The preview cannot show the current keyboard state.",
        "Выбери цвет черновика. Предпросмотр не показывает текущее состояние клавиатуры.",
    ],
    [
        "#rgb-hex",
        "Enter # and six hexadecimal digits, for example #FFDD97. This edits the draft.",
        "Введи # и шесть шестнадцатеричных цифр, например #FFDD97. Изменится черновик.",
    ],
    [
        ".rgb-setup summary",
        "Check the connection requirements and choose how to save palette backups.",
        "Проверь условия подключения и выбери способ сохранения палитры.",
    ],
    [
        "#rgb-ready:disabled, #rgb-auto:disabled",
        "These settings require a connected keyboard and cannot change during a prepared review.",
        "Нужно подключение. Во время проверки подготовленной операции эти параметры недоступны.",
    ],
    [
        "#rgb-ready",
        "Confirm only if every listed USB condition is true. Reading can affect the keyboard.",
        "Подтверждай только при выполнении всех условий USB. Чтение может повлиять на клавиатуру.",
    ],
    [
        "#rgb-auto",
        "Allow automatic backup checks in this browser profile while the window is open. Others using it can read the copies.",
        "Разреши автосохранение и проверку копий в этом окне. Копии видны другим пользователям профиля браузера.",
    ],
    [
        "#rgb-apply:disabled",
        "Confirm the USB setup and enter a valid color. Preparation requires an available session.",
        "Проверь условия USB, подключение и постоянный цвет. Для подготовки нужны корректный цвет и доступный сеанс.",
    ],
    [
        "#rgb-apply",
        "Read the keyboard to prepare preset 2. Review the operation before confirming a write.",
        "Прочитай данные клавиатуры для подготовки цвета №2. Проверь операцию перед подтверждением записи.",
    ],
    [
        "#rgb-red",
        "Prepare selection of the original red in position 1 without replacing a palette color.",
        "Подготовь выбор исходного красного на позиции 1 без замены цвета в палитре.",
    ],
    [
        "#rgb-options summary",
        "Inspect the last reading and the original red option. Readings cannot confirm visible light.",
        "Посмотри последнее чтение и вариант исходного красного. Чтение не подтверждает видимый цвет.",
    ],
    [
        "#rgb-observed",
        "Record the color you see as a local note.",
        "Запиши видимый цвет как локальную заметку.",
    ],
    [
        "#rgb-local:disabled, #rgb-download:disabled, #rgb-file:disabled",
        "Follow the active backup step. These choices lock during verification or after choosing a file backup.",
        "Следуй текущему шагу. Выбор ограничен во время проверки или после перехода к копии в файле.",
    ],
    [
        "#rgb-local",
        "Save and verify a palette copy in this browser profile.",
        "Сохрани и проверь копию палитры в этом профиле браузера.",
    ],
    [
        "#rgb-download, #rgb-file",
        "Download the original .palette file and select it again to verify the bytes locally.",
        "Скачай исходный файл .palette и выбери его повторно для локальной сверки.",
    ],
    [
        "#rgb-confirm:disabled",
        "Confirmation requires a valid preparation, USB setup and any required backup verification.",
        "Для подтверждения нужны актуальная подготовка, выполненные условия USB и проверка требуемой копии.",
    ],
    [
        "#rgb-confirm",
        "Authorize the listed lighting writes to the keyboard. This replaces the latest receipt.",
        "Разреши указанные операции записи подсветки в клавиатуру. Последний отчёт будет заменён.",
    ],
    [
        "#rgb-cancel",
        "Discard preparation before writing settings.",
        "Отмени подготовку до записи настроек.",
    ],
    [
        "#rgb-stop",
        "Request a stop. A write may already have reached the keyboard. Check the result.",
        "Запроси остановку. Запись уже могла дойти до клавиатуры. Проверь результат.",
    ],
    [
        "#rgb-backups summary",
        "Manage palette copies saved in this browser profile.",
        "Управляй копиями палитры в этом профиле браузера.",
    ],
    [
        "[id^='rgb-export-']:disabled",
        "Export is blocked during checking or if the original checksum is missing.",
        "Экспорт недоступен во время проверки или при отсутствии исходной контрольной суммы.",
    ],
    [
        "[id^='rgb-export-']",
        "Check and download this saved palette copy.",
        "Проверь и скачай сохранённую копию палитры.",
    ],
    [
        "[id^='rgb-delete-']",
        "Confirm deletion to remove this browser copy permanently.",
        "Подтверждение навсегда удалит эту копию из браузера.",
    ],
    [
        ".rgb-receipt summary, #rgb-receipt-export",
        "The JSON receipt records an earlier operation. It cannot verify the current lighting.",
        "В отчёте JSON сохранена прошлая операция. Он не подтверждает текущую подсветку.",
    ],
    [
        ".rgb-diffs summary",
        "Inspect the planned changes before deciding whether to write.",
        "Изучи подготовленные изменения перед решением о записи.",
    ],
];
