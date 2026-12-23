// SPDX-License-Identifier: GPL-3.0-or-later
// 14F14A · 2026-12-23. Render the frozen sequence, never infer extra steps.
import { localizedText } from "./uiLanguage.js";
const text = (tag, en, ru) =>
    localizedText(document.createElement(tag), en, ru);
const names = {
    red: [
        "Select original red (position 1)",
        "Выбрать исходный красный (позиция 1)",
    ],
    save: ["Replace preset 2", "Заменить цвет №2"],
    select: ["Select preset 2", "Выбрать цвет №2"],
};
function stepLabel(step, i, lang) {
    return i + 1 + ". " + names[step.kind][lang];
}
export function reviewStatic(plan, live, summary, order, warning) {
    const n = plan.steps.length;
    const from = live.index === 0 ? "#FF0000" : live.stored;
    const transition =
        from + " → " + (plan.action === "red" ? "#FF0000" : plan.draft);
    localizedText(
        summary,
        "Static · " + transition + " · " + n + (n === 1 ? " write" : " writes"),
        "Постоянный свет · " + transition + " · Записей настроек — " + n,
    );
    const replacement = " · " + live.stored + " → " + plan.draft;
    order.replaceChildren(
        ...plan.steps.map((step, i) => {
            const tail = step.kind === "save" ? replacement : "";
            return text(
                "div",
                stepLabel(step, i, 0) + tail,
                stepLabel(step, i, 1) + tail,
            );
        }),
    );
    const risk = plan.replace
        ? [
              "Preset 2 may be replaced permanently. A partial change can leave red selected.",
              "Цвет №2 может измениться навсегда. При остановке может остаться красный.",
          ]
        : ["No palette write is planned.", "Запись палитры не предусмотрена."];
    localizedText(
        warning,
        (n === 3 ? "Red may appear briefly. " : "") +
            risk[0] +
            " Other settings or input may be affected. RGB recovery is unverified.",
        (n === 3 ? "Может ненадолго загореться красный. " : "") +
            risk[1] +
            " Возможны изменения других настроек и сбои ввода. Восстановление RGB не проверено.",
    );
}
export function staticDetails(plan, verified = false) {
    const box = document.createElement("details");
    box.className = "rgb-details";
    box.append(
        text(
            "summary",
            verified ? "Verified changes" : "Exact changes and checks",
            verified ? "Проверенные изменения" : "Точные изменения и проверки",
        ),
    );
    box.append(
        text(
            "p",
            "Byte offsets start at 0 including report ID. Each write sends one full record.",
            "Байты считаются с нуля, включая ID отчёта. Каждая запись передаёт весь указанный блок.",
        ),
    );
    plan.steps.forEach(({ kind, diff }, i) => {
        const save = kind === "save";
        box.append(
            text(
                "div",
                i + 1 + ". " + (save ? "Palette " : "Profile ") + diff,
                i + 1 + ". " + (save ? "Палитра " : "Профиль ") + diff,
            ),
        );
    });
    if (verified)
        box.append(
            text(
                "p",
                (plan.replace ? "" : "Palette unchanged. ") +
                    "All other bytes unchanged. Both keymaps match after every write. Connection closed.",
                (plan.replace ? "" : "Палитра не менялась. ") +
                    "Остальные байты без изменений. Обе раскладки совпали после каждой записи. Соединение закрыто.",
            ),
        );
    else
        box.append(
            text(
                "p",
                "Both maps, profile and palette will be compared before writing and 300 ms after each send. Reads use selector SETs. No retry or undo.",
                "Обе раскладки, профиль и палитра сверяются до записи и через 300 мс после каждой отправки. Чтение использует запросы SET. Повтора и отката нет.",
            ),
        );
    return box;
}
export function stopMessage(en, ru) {
    return [
        en +
            " Stop. Keep the message and backup. No Fn, further reads or writes, retry, restore or reconnect.",
        ru +
            " Остановись. Сохрани сообщение и копию. Не нажимай Fn, не читай и не записывай снова, не запускай возврат и не переподключайся.",
    ];
}
export function uncertainMessage(result, plan) {
    if (!result.dispatched)
        return stopMessage(
            "Could not verify the device before writing. No settings write. Device state uncertain.",
            "Не удалось проверить устройство перед записью. Записи настроек не было. Состояние неизвестно.",
        );
    if (result.stage === "receipt" && result.verified === plan.steps.length)
        return stopMessage(
            "Device checks passed. Receipt storage unconfirmed. Outcome uncertain. Export the receipt.",
            "Проверки устройства пройдены. Сохранение отчёта не подтверждено. Результат неизвестен. Экспортируй отчёт.",
        );
    const details = [0, 1].map((lang) => {
        const label = (n) =>
            n && plan?.steps[n - 1]
                ? stepLabel(plan.steps[n - 1], n - 1, lang)
                : "—";
        const last = label(result.verified);
        const possible = label(
            result.dispatched > result.verified ? result.dispatched : 0,
        );
        const closure = result.stage === "close";
        return lang
            ? (closure ? "Закрытие не подтверждено. " : "") +
                  "Результат неизвестен. Последний проверенный шаг — " +
                  last +
                  ". Возможна отправка без проверки — " +
                  possible +
                  "."
            : (closure ? "Closure unconfirmed. " : "") +
                  "Outcome uncertain. Last verified step — " +
                  last +
                  ". Possibly sent without verification — " +
                  possible +
                  ".";
    });
    return stopMessage(...details);
}
