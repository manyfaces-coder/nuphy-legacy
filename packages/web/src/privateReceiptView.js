// SPDX-License-Identifier: GPL-3.0-or-later
// 14F14D · 2026-12-23
import { localizedText } from "./uiLanguage.js";
import { lastReceipt } from "./privateReceipt.ts";
const text = (tag, en, ru) =>
    localizedText(document.createElement(tag), en, ru);
const messages = {
    "missing": ["No saved receipt.", "Сохранённого отчёта нет."],
    "invalid": [
        "Receipt damaged or incompatible. Result unknown.",
        "Отчёт повреждён или несовместим. Результат неизвестен.",
    ],
    "unavailable": [
        "Browser storage unavailable. Result unknown.",
        "Хранилище браузера недоступно. Результат неизвестен.",
    ],
    "unsaved": [
        "Storage error. Only this page has this copy. Export now. After restart a previous record may appear. Stop. Do not retry.",
        "Ошибка хранилища. Эта копия доступна только на странице. Экспортируй её сейчас. После перезапуска возможна старая запись. Остановись. Не повторяй.",
    ],
    "matched": ["Verified", "Проверено"],
    "incomplete": [
        "Incomplete or interrupted. Outcome unknown.",
        "Нет итоговой проверки. Возможен обрыв. Результат неизвестен.",
    ],
    "uncertain": ["Outcome uncertain", "Результат неизвестен"],
    "not-attempted": ["No settings write", "Записи настроек не было"],
};
export function receiptView() {
    const receipt = document.createElement("details");
    receipt.className = "rgb-receipt rgb-details";
    const refresh = () => {
        const { receipt: r, error } = lastReceipt();
        receipt.replaceChildren(
            text(
                "summary",
                "Saved RGB receipt · History",
                "Отчёт RGB · История",
            ),
            text(
                "p",
                "Past operation only. Current light and device state are unknown. An older receipt can survive a storage failure. Compare time, color and every field with your first export.",
                "Только история. Текущая подсветка и состояние устройства неизвестны. После сбоя хранилища мог остаться старый отчёт. Сверь время, цвет и все данные с первым экспортом.",
            ),
        );
        if (error) {
            receipt.append(text("strong", ...messages[error]));
            if (error !== "missing") receipt.open = true;
        }
        if (!r) return;
        if (r.outcome !== "matched") receipt.open = true;
        const counts = [r.planned, r.dispatched, r.verified].join(" / ");
        const heading = r.timestamp + " · " + r.requested + " · ";
        const status = messages[r.outcome];
        receipt.append(
            text(
                "p",
                heading +
                    status[0] +
                    (r.interrupted ? " · Interrupted" : "") +
                    (r.outcome === "matched" ? "" : " · Stage code " + r.stage),
                heading +
                    status[1] +
                    (r.interrupted ? " · Прервано" : "") +
                    (r.outcome === "matched" ? "" : " · Код этапа " + r.stage),
            ),
            text(
                "p",
                "Planned / dispatch attempts / verified · " + counts,
                "План / попытки отправки / проверено · " + counts,
            ),
        );
        if (r.stage === "receipt" && r.closure === "closed")
            receipt.append(
                text(
                    "p",
                    "Device checks passed. Receipt storage was not confirmed. Keep the original export.",
                    "Проверки устройства пройдены. Сохранение отчёта не подтверждено. Сохрани первый экспорт.",
                ),
            );
        if (r.stage === "armed")
            receipt.append(
                text(
                    "p",
                    "Only earlier attempts are counted. The next send is unconfirmed.",
                    "Учтены только предыдущие попытки. Следующая отправка не подтверждена.",
                ),
            );
        if (r.outcome !== "matched")
            receipt.append(
                text(
                    "strong",
                    "Stop. Keep the receipt and backup. No retry or restore.",
                    "Остановись. Сохрани отчёт и копию. Без повторов и возврата.",
                ),
            );
        for (const [i, s] of r.verifiedChanges.entries()) {
            const n = i + 1 + ". ";
            receipt.append(
                text(
                    "div",
                    n +
                        "Verified " +
                        (s.kind === "save" ? "palette " : "profile ") +
                        s.diff,
                    n +
                        "Проверено · " +
                        (s.kind === "save" ? "палитра " : "профиль ") +
                        s.diff,
                ),
            );
        }
        const closed = r.closure === "closed",
            none = r.closure === "not-opened";
        const labels = {
            matched: "совпали",
            mismatch: "расхождение",
            unconfirmed: "не подтверждено",
        };
        receipt.append(
            text(
                "p",
                "Windows + Mac (before, then after each attempt) · " +
                    r.layouts.join(" / "),
                "Windows + Mac (до записи и после каждой попытки) · " +
                    r.layouts.map((x) => labels[x]).join(" / "),
            ),
            text(
                "p",
                closed
                    ? "Connection closed."
                    : none
                      ? "Connection not opened."
                      : "Closure unconfirmed.",
                closed
                    ? "Соединение закрыто."
                    : none
                      ? "Соединение не открывалось."
                      : "Закрытие не подтверждено.",
            ),
        );
        const button = text(
            "button",
            "Export receipt JSON",
            "Экспорт отчёта JSON",
        );
        button.type = "button";
        button.className = "button";
        button.id = "rgb-receipt-export";
        button.onclick = () => {
            try {
                const url = URL.createObjectURL(
                    new Blob(
                        [JSON.stringify({ historical: true, ...r }, null, 2)],
                        { type: "application/json" },
                    ),
                );
                const a = document.createElement("a");
                a.href = url;
                a.download = "Air75-RGB-receipt.json";
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 10000);
            } catch {
                receipt.append(text("p", "Export failed.", "Ошибка экспорта."));
            }
        };
        receipt.append(button);
    };
    refresh();
    return { receipt, refresh };
}
