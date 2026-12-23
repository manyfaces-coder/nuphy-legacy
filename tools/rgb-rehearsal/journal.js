// SPDX-License-Identifier: GPL-3.0-or-later
// Plain display coordinates only. The build verifies them against the Static builder.
(() => {
    "use strict";
    const projection = PROJECTION;
    const $ = (id) => document.getElementById(id);
    let ru = document.documentElement.lang === "ru";
    const t = (pair) => pair[Number(ru)];
    const pairs = [],
        limit = 12;
    const cases = ["A", "B"];
    const texts = {
        offline: ["OFFLINE ONLY", "ТОЛЬКО АВТОНОМНО"],
        title: ["Static color rehearsal", "Сравнение цветов"],
        intro: [
            "Plan a comparison or describe existing observations. This page cannot reach a keyboard. No physical experiment is authorized.",
            "Планируй сравнение или опиши имеющиеся наблюдения. Страница не имеет доступа к клавиатуре. Физический эксперимент не разрешён.",
        ],
        worked: [
            "Worked simulations • replace current inputs",
            "Примеры • заменяют текущие поля",
        ],
        same: ["Same purple", "Одинаковый фиолетовый"],
        different: ["Two appearances", "Два разных оттенка"],
        step1: ["01  /  Plan the contrast", "01  /  План сравнения"],
        only: [
            "Static in both cases. Vary only requested sRGB. Swatches preview the request, never a measurement.",
            "Постоянный свет в обоих случаях. Меняется только запрошенный цвет sRGB. Образцы показывают запрос, а не измерение.",
        ],
        step2: [
            "02  /  Describe the host outcome",
            "02  /  Результат на компьютере",
        ],
        step3: [
            "03  /  Record perceived light",
            "03  /  Визуальные наблюдения",
        ],
        eyes: [
            "Choose broad visual categories. Leave missing observations unknown. The flash is optional.",
            "Выбери примерные оттенки. Неизвестные наблюдения оставь пустыми. Вспышку отмечать необязательно.",
        ],
        step4: [
            "04  /  Compare stable appearances",
            "04  /  Сравнение устойчивых оттенков",
        ],
        limits: [
            "Matching sizes, completed calls and unchanged keymaps cannot establish LED color. Matching appearances cannot identify a profile, palette, cell or final activation. There is no verified RGB backup or rollback.",
            "Совпадение размеров и раскладок и завершение вызовов не подтверждают цвет света. Сходство оттенков не указывает на профиль, палитру, ячейку или активацию. Проверенного способа сохранить или вернуть состояние RGB нет.",
        ],
        save: ["Add pair to journal", "Добавить пару в журнал"],
        memory: [
            "In memory only. Export saves a local JSON file. Clear removes all entries and resets the form. Reopening starts empty.",
            "Только в памяти. Экспорт сохраняет локальный файл JSON. Очистка удалит все записи и сбросит поля. При новом открытии журнал пуст.",
        ],
        export: ["Export JSON", "Экспорт JSON"],
        clear: ["Clear all", "Очистить всё"],
        footer: [
            "Unofficial NuPhy Legacy • 14F8A • No device control or automatic data collection",
            "Неофициальный проект NuPhy Legacy • 14F8A • Без управления устройством и автоматического сбора данных",
        ],
    };
    const unknown = ["Unknown", "Неизвестно"];
    const sources = {
        simulation: ["Simulation", "Симуляция"],
        manual: ["Manual observation", "Ручное наблюдение"],
        historical: ["Historical reference", "Архивные данные"],
    };
    const outcome = {
        none: ["No attempt", "Без попытки"],
        complete: ["Four calls completed", "Завершены четыре вызова"],
        final: ["Final call failed", "Ошибка последнего вызова"],
        interrupted: [
            "Interrupted after two calls",
            "Прервано после двух вызовов",
        ],
        unknown,
    };
    const visual = {
        unknown,
        off: ["Dark", "Нет света"],
        white: ["White", "Белый"],
        purple: ["Purple", "Фиолетовый"],
        blue: ["Blue", "Синий"],
        red: ["Red", "Красный"],
        green: ["Green", "Зелёный"],
        orange: ["Orange", "Оранжевый"],
        cyan: ["Cyan", "Голубой"],
        yellow: ["Yellow", "Жёлтый"],
        mixed: ["Mixed", "Смешанный"],
    };
    const controls = {
        mode: [
            ["Lighting mode", "Режим света"],
            {
                unknown,
                static: ["Static", "Постоянный"],
                other: ["Other", "Другой"],
            },
        ],
        brightness: [
            ["Brightness", "Яркость"],
            {
                unknown,
                low: ["Low", "Низкая"],
                medium: ["Medium", "Средняя"],
                high: ["High", "Высокая"],
            },
        ],
        profile: [
            ["Profile label", "Метка профиля"],
            { unknown, one: ["1", "1"], two: ["2", "2"], three: ["3", "3"] },
        ],
        position: [
            ["Switch position", "Положение переключателя"],
            { unknown, mac: ["Mac", "Mac"], win: ["Windows", "Windows"] },
        ],
        prior: [
            ["Prior state", "Предыдущее состояние"],
            {
                unknown,
                off: ["Off", "Выключено"],
                steady: ["Steady", "Ровный свет"],
                animated: ["Animated", "Анимация"],
            },
        ],
        variation: [
            ["Color variation", "Смена цветов"],
            {
                unknown,
                fixed: ["Fixed", "Один цвет"],
                varying: ["Variable", "Меняется"],
            },
        ],
    };
    const maps = {
        unknown,
        match: ["Matched", "Совпали"],
        different: ["Differed", "Различались"],
    };
    const readings = {
        before: [["Before", "До"], visual],
        flash: [
            ["During flash", "При вспышке"],
            { ...visual, absent: ["No flash", "Без вспышки"] },
        ],
        stable: [["After settling", "После стабилизации"], visual],
    };
    const bindings = [];
    function el(parent, tag, label) {
        const node = document.createElement(tag);
        if (label) bindings.push([node, label]);
        parent.append(node);
        return node;
    }
    function field(parent, id, [label, options], type) {
        const wrap = el(parent, "label");
        el(wrap, "span", label);
        const input = el(wrap, type ? "input" : "select");
        input.id = id;
        if (type) input.type = type;
        else
            for (const [value, text] of Object.entries(options))
                el(input, "option", text).value = value;
        return input;
    }
    const origin = field($("origin"), "source", [
        [
            "Source for both cases • changing clears inputs",
            "Источник пары • смена сбросит поля",
        ],
        sources,
    ]);
    for (const c of cases) {
        const heading =
            c === "A"
                ? ["A · Baseline", "A · Исходный случай"]
                : ["B · Comparison", "B · Сравнение"];
        function card(id) {
            const box = el($(id), "div");
            box.className = "case";
            el(box, "h3", heading);
            return box;
        }
        const box = card("colors"),
            swatch = el(box, "div");
        swatch.id = c + "swatch";
        swatch.className = "swatch";
        const inputs = el(box, "div");
        inputs.className = "color-input";
        const text = field(
            inputs,
            c + "color",
            [[c + " · sRGB #RRGGBB", c + " · sRGB #RRGGBB"]],
            "text",
        );
        text.spellcheck = false;
        const pick = field(
            inputs,
            c + "pick",
            [[c + " · Preview", c + " · Образец"]],
            "color",
        );
        pick.oninput = () => {
            text.value = pick.value.toUpperCase();
        };
        const run = card("runs"),
            fields = el(run, "div");
        fields.className = "fields";
        field(fields, c + "outcome", [
            ["Host outcome", "Итог вызовов"],
            outcome,
        ]);
        field(fields, c + "maps", [
            ["Keymap comparison", "Сравнение раскладок"],
            maps,
        ]);
        const gap = field(
            fields,
            c + "gap",
            [["Measured gap (ms)", "Измеренная пауза (мс)"]],
            "text",
        );
        gap.inputMode = "numeric";
        gap.placeholder = "0 – 60000";
        for (const [name, def] of Object.entries(controls))
            field(fields, c + name, def);
        const summary = el(run, "div");
        summary.className = "summary";
        summary.id = c + "summary";
        const obs = card("observations");
        for (const [name, def] of Object.entries(readings))
            field(obs, c + name, def);
        const hint = el(obs, "p");
        hint.id = c + "initial";
        for (const name of ["prior", "before"])
            $(c + name).setAttribute("aria-describedby", hint.id);
    }
    const progress = {
        none: [null, 0, "not-attempted", "none"],
        complete: [4, 4, "complete", "none"],
        final: [4, 3, "final", "failed"],
        interrupted: [2, 2, "after-second", "interrupted"],
        unknown: [null, null, "unknown", "unknown"],
    };
    function choice(id, dict) {
        const value = $(id).value;
        if (!Object.hasOwn(dict, value)) throw Error();
        return value;
    }
    function collect(c, source) {
        const state = choice(c + "outcome", outcome);
        const [attemptedPhase, completedCalls, stage, reason] = progress[state];
        const sim = source === "simulation";
        const reached = attemptedPhase === 4;
        const measured = $(c + "gap");
        measured.parentElement.hidden = sim;
        measured.disabled = sim || !reached;
        if (measured.disabled) measured.value = "";
        const validGap =
            measured.value === "" ||
            (/^(0|[1-9][0-9]{0,4})$/.test(measured.value) &&
                Number(measured.value) <= 60000);
        measured.setAttribute("aria-invalid", String(!validGap));
        const gap =
            sim && reached
                ? { basis: "simulated", ms: 300 }
                : measured.value && validGap
                  ? { basis: "measured", ms: Number(measured.value) }
                  : { basis: "unknown", ms: null };
        for (const name of ["maps", "flash", "stable"]) {
            const control = $(c + name);
            control.disabled =
                name === "maps" ? state !== "complete" : state === "none";
            if (control.disabled) control.value = "unknown";
        }
        const keymaps = choice(c + "maps", maps);
        const get = (defs) =>
            Object.fromEntries(
                Object.entries(defs).map(([name, [, dict]]) => [
                    name,
                    choice(c + name, dict),
                ]),
            );
        const observation = get(readings);
        const requested = $(c + "color").value;
        const ok = /^#[0-9a-fA-F]{6}$/.test(requested);
        $(c + "color").setAttribute("aria-invalid", String(!ok));
        $(c + "swatch").style.backgroundColor = ok ? requested : "transparent";
        if (ok) $(c + "pick").value = requested;
        const note = {
            complete: [
                "Host completion leaves the light unknown without observation.",
                "Завершение вызовов не определяет цвет.",
            ],
            none: ["No transfer evidence.", "Нет данных о передаче."],
            interrupted: [
                "Partial progress. State uncertain. Stop.",
                "Частичное выполнение. Состояние неясно. Стоп.",
            ],
            final: ["Final result uncertain. Stop.", "Итог неизвестен. Стоп."],
            unknown: [
                "No reliable host outcome.",
                "Нет достоверного итога вызовов.",
            ],
        };
        const timing =
            gap.basis === "unknown"
                ? t(unknown)
                : gap.ms +
                  t([" ms", " мс"]) +
                  t(
                      gap.basis === "simulated"
                          ? [" simulated", " по модели"]
                          : [
                                " reported measurement",
                                " по указанному измерению",
                            ],
                  );
        $(c + "summary").textContent = [
            t(sources[source]),
            t(["Last phase attempted", "Последняя попытка"]) +
                " · " +
                (attemptedPhase
                    ? attemptedPhase + "/4"
                    : state === "none"
                      ? "—"
                      : t(unknown)),
            t(["Completed calls", "Завершено вызовов"]) +
                " · " +
                (completedCalls ?? "?") +
                "/4",
            t(["Frame to final call", "От кадра до последнего вызова"]) +
                " · " +
                timing,
            t(note[state]),
        ].join("\n");
        if (!ok || !validGap) return null;
        return {
            source,
            case: c,
            request: { effect: "static", color: requested.toUpperCase() },
            controls: get(controls),
            host: {
                outcome: state,
                stage,
                reason,
                attemptedPhase,
                completedCalls,
                gap,
                keymaps,
            },
            observation,
        };
    }
    // Both fields describe the main backlight at the same initial instant.
    // A dark phase is possible during animation. No single phase is a stable baseline.
    function checkInitial(c) {
        const prior = choice(c + "prior", controls.prior[1]);
        const before = choice(c + "before", visual);
        const conflict =
            before !== "unknown" &&
            ((prior === "off" && before !== "off") ||
                (prior === "steady" && before === "off"));
        const hint = $(c + "initial");
        for (const name of ["prior", "before"])
            $(c + name).setAttribute("aria-invalid", String(conflict));
        hint.className = conflict ? "error" : "";
        hint.hidden = !conflict && prior !== "animated";
        if (conflict) {
            const state = t(controls.prior[1][prior]);
            const light = t(visual[before]);
            hint.textContent =
                c +
                " · " +
                t([
                    `Prior state (${state}) conflicts with Before (${light}).`,
                    `«Предыдущее состояние» (${state}) и «До» (${light}) противоречат друг другу.`,
                ]);
            return hint.textContent;
        }
        hint.textContent =
            prior === "animated"
                ? t([
                      "An animation can go dark. One phase cannot establish a stable starting state.",
                      "В ходе анимации свет может гаснуть. Одна фаза не определяет устойчивое исходное состояние.",
                  ])
                : "";
        return "";
    }
    function compare(a, b) {
        if (
            [a, b].some(
                (x) =>
                    x.host.outcome !== "complete" ||
                    x.host.keymaps === "different",
            )
        )
            return "uncertain";
        if (
            [a, b].some(
                (x) =>
                    x.controls.prior === "animated" ||
                    Object.values(x.controls).includes("unknown") ||
                    x.observation.before === "unknown" ||
                    x.observation.stable === "unknown",
            )
        )
            return "missing";
        if (
            a.controls.mode !== "static" ||
            a.controls.variation !== "fixed" ||
            Object.keys(controls).some(
                (k) => a.controls[k] !== b.controls[k],
            ) ||
            a.observation.before !== b.observation.before ||
            a.host.gap.ms !== b.host.gap.ms
        )
            return "controls";
        if (
            a.observation.before === "mixed" ||
            a.observation.stable === "mixed" ||
            b.observation.stable === "mixed"
        )
            return "missing";
        return a.observation.stable === b.observation.stable
            ? "same"
            : "different";
    }
    const verdict = {
        uncertain: [
            "Inconclusive. Host completion is missing or keymaps differed.",
            "Вывод невозможен. Нет подтверждения завершения или раскладки различаются.",
        ],
        missing: [
            "Inconclusive. A control, initial appearance or stable shade is unknown or unclear.",
            "Вывод невозможен. Неясны условия, начальный или устойчивый оттенок.",
        ],
        controls: [
            "Inconclusive. Conditions differ or fixed Static is unconfirmed.",
            "Вывод невозможен. Условия различаются или постоянный цвет не подтверждён.",
        ],
        same: [
            "Same perceived shade. These observations do not distinguish the two requests.",
            "Одинаковый видимый оттенок. Наблюдения не позволяют различить запросы.",
        ],
        different: [
            "Different stable appearances were recorded. This alone cannot verify exact color or cause.",
            "Указаны разные устойчивые оттенки. Этого недостаточно для проверки точного цвета или причины.",
        ],
    };
    function evaluate() {
        $("save").disabled = true;
        $("delta").className = "error";
        $("result").textContent = t([
            "Inconclusive. Check both inputs.",
            "Вывод невозможен. Проверь оба случая.",
        ]);
        let a, b, conflicts;
        $("result").className = "";
        try {
            conflicts = cases.map(checkInitial).filter(Boolean);
            if (conflicts.length) {
                $("result").className = "error";
                $("result").textContent = conflicts.join("\n");
            }
            const source = choice("source", sources);
            [a, b] = cases.map((c) => collect(c, source));
        } catch {
            a = null;
        }
        if (!a || !b) {
            $("delta").textContent = t([
                "Use #RRGGBB and a blank or whole gap from 0 to 60000 ms. Check the marked fields.",
                "Введи #RRGGBB и целую паузу 0–60000 мс или оставь её пустой. Проверь отмеченные поля.",
            ]);
            return;
        }
        const delta = projection.rgb.flatMap((offset, i) => {
            const channel = (x) => x.request.color.slice(1 + 2 * i, 3 + 2 * i);
            return channel(a) === channel(b)
                ? []
                : [{ channel: "RGB"[i], withId: offset, payload: offset - 1 }];
        });
        if (!delta.length) {
            $("delta").textContent = t([
                "Identical control · zero changes. Choose distinct requests to record a pair.",
                "Одинаковый запрос · нет отличий. Для записи нужны разные цвета.",
            ]);
            return;
        }
        $("delta").className = "";
        $("delta").textContent = [
            t([
                "Static frame · report ID ",
                "Кадр постоянного света · ID отчёта ",
            ]) +
                projection.id +
                t([
                    " · Only R/G/B can vary. Other calls unchanged.",
                    " · Могут меняться только R/G/B. Остальные вызовы одинаковы.",
                ]),
            t([
                "Changed offsets (zero-based, with ID → payload)",
                "Изменённые позиции (от нуля, с ID → данные)",
            ]) +
                " · " +
                delta
                    .map((d) => d.channel + " " + d.withId + " → " + d.payload)
                    .join("   /   "),
            t(["Control A vs A · 0 changes", "Контроль A и A · 0 отличий"]),
        ].join("\n");
        if (conflicts.length) return;
        const result = compare(a, b);
        $("result").textContent =
            t(sources[a.source]) + " · " + t(verdict[result]);
        $("save").disabled = pairs.length >= limit;
        return { result, cases: [a, b], delta };
    }
    function journal() {
        $("entries").replaceChildren();
        $("journal").textContent =
            t(["Journal", "Журнал"]) + " · " + pairs.length + " / " + limit;
        $("export").disabled = !pairs.length;
        for (const pair of pairs) {
            const row = el($("entries"), "li");
            el(row, "strong").textContent =
                "#" + pair.sequence + " · " + t(sources[pair.cases[0].source]);
            for (const x of pair.cases)
                el(row, "div").textContent = [
                    x.case,
                    x.request.color,
                    t(outcome[x.host.outcome]),
                    t(visual[x.observation.stable]),
                ].join(" · ");
            el(row, "p").textContent = t(verdict[pair.result]);
        }
        if (pairs.length === limit)
            $("notice").textContent = t([
                "Journal full. Export or clear it.",
                "Журнал заполнен. Экспортируй или очисти его.",
            ]);
    }
    function display() {
        document.documentElement.lang = ru ? "ru" : "en";
        for (const [id, label] of Object.entries(texts))
            $(id).textContent = t(label);
        for (const [el, label] of bindings) el.textContent = t(label);
        $("lang").textContent = ru ? "English" : "Русский";
        $("theme").textContent = t(
            document.documentElement.classList.contains("dark")
                ? ["Light theme", "Светлая тема"]
                : ["Dark theme", "Тёмная тема"],
        );
        $("context").textContent =
            origin.value === "simulation"
                ? t([
                      "All values are simulated. The model uses a 300 ms target when phase four is reached.",
                      "Все значения условны. Для четвёртого этапа модель использует целевую паузу 300 мс.",
                  ])
                : t([
                      "Describe only existing records. A measured gap must come from that record. Leave it blank if unknown.",
                      "Описывай только имеющиеся записи. Укажи паузу лишь при наличии измерения в записи. Иначе оставь поле пустым.",
                  ]);
        $("notice").textContent = "";
        journal();
        evaluate();
    }
    function reset(source = "simulation") {
        $("plan").reset();
        origin.value = source;
        for (const c of cases) {
            $(c + "color").value =
                source === "simulation"
                    ? c === "A"
                        ? "#FF4000"
                        : "#0040FF"
                    : "";
            $(c + "pick").value = "#000000";
            $(c + "outcome").value =
                source === "simulation" ? "complete" : "unknown";
        }
        display();
    }
    function example(same) {
        reset();
        for (const c of cases) {
            const values = {
                mode: "static",
                brightness: "medium",
                profile: "one",
                position: "mac",
                prior: "steady",
                variation: "fixed",
                before: "white",
                flash: "white",
                stable: same ? "purple" : c === "A" ? "orange" : "blue",
                maps: "match",
            };
            for (const [name, value] of Object.entries(values))
                $(c + name).value = value;
        }
        evaluate();
    }
    origin.onchange = () => reset(origin.value);
    $("plan").oninput = () => {
        $("notice").textContent = "";
        evaluate();
    };
    $("plan").onsubmit = (e) => e.preventDefault();
    $("lang").onclick = () => {
        ru = !ru;
        display();
    };
    $("theme").onclick = () => {
        document.documentElement.classList.toggle("dark");
        display();
    };
    $("same").onclick = () => example(true);
    $("different").onclick = () => example(false);
    $("save").onclick = () => {
        const pair = evaluate();
        if (!pair || pairs.length >= limit) return;
        pairs.push({ sequence: pairs.length + 1, ...pair });
        $("notice").textContent = t([
            "Pair saved in memory.",
            "Пара добавлена в память.",
        ]);
        journal();
        evaluate();
    };
    $("export").onclick = () => {
        if (!pairs.length) return;
        const data = JSON.stringify(
            { format: "static-observations-v1", pairs },
            null,
            2,
        );
        const url = URL.createObjectURL(
            new Blob([data], { type: "application/json" }),
        );
        const link = document.createElement("a");
        link.href = url;
        link.download = "static-observations.json";
        link.click();
        URL.revokeObjectURL(url);
    };
    const clear = () => {
        pairs.length = 0;
        reset();
    };
    $("clear").onclick = clear;
    window.addEventListener("pagehide", clear);
    window.addEventListener("pageshow", clear);
    clear();
})();
