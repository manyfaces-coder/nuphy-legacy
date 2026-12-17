// SPDX-License-Identifier: GPL-3.0-or-later
import { afterEach, expect, it, vi } from "vitest";
import {
    AIR75,
    createSnapshot,
    parseYamlProfile,
    serializeSnapshot,
    serializeKeymapWords,
} from "@nuphy-legacy/core";

// Minimal DOM for the actual app callbacks. No browser or hardware access.
function setup() {
    const nodes: HTMLElement[] = [];
    function element(tagName: string) {
        const attrs = new Map<string, string>();
        const node = {
            tagName,
            style: {},
            appendChild: vi.fn(),
            append: vi.fn(),
            setAttribute: (name: string, value: string) =>
                attrs.set(name, value),
            getAttribute: (name: string) => attrs.get(name) ?? null,
            removeAttribute: (name: string) => attrs.delete(name),
            classList: {
                add: vi.fn(),
                remove: vi.fn(),
                toggle(name: string) {
                    const classes = new Set(node.className.split(" "));
                    if (!classes.delete(name)) classes.add(name);
                    node.className = [...classes].join(" ");
                },
            },
            click: vi.fn(),
            remove: vi.fn(),
        } as unknown as HTMLElement;
        nodes.push(node);
        return node;
    }
    const app = element("div");
    app.className = "app";
    const latest = (match: (node: HTMLElement) => boolean) =>
        nodes.slice().reverse().find(match);
    const button = (label: string) =>
        latest(
            (n) => n.tagName === "button" && n.innerHTML === label,
        ) as HTMLButtonElement;
    const click = (label: string) => {
        const target = button(label);
        return target.onclick!.call(target, {
            currentTarget: target,
        } as unknown as PointerEvent);
    };
    const byId = (id: string) => latest((n) => n.id === id)!;
    const select = (id: string) => {
        const node = byId(id);
        node.onclick!.call(node, {
            currentTarget: node,
        } as unknown as PointerEvent);
    };
    let keydown!: (event: unknown) => void;
    const capture = (code: string) => {
        click("⌨");
        keydown({ code, preventDefault: vi.fn(), stopPropagation: vi.fn() });
    };
    const doc = {
        addEventListener: (type: string, callback: typeof keydown) => {
            if (type === "keydown") keydown = callback;
        },
        removeEventListener: vi.fn(),
        body: element("body"),
        createElement: element,
        createTextNode: (text: string) => text,
        querySelector: (selector: string) =>
            selector.startsWith("#")
                ? byId(selector.slice(1))
                : latest((n) =>
                      n.className?.split(" ").includes(selector.slice(1)),
                  ),
    };
    const state = {
        keyboardInfo: null,
        config: {} as { marshall: () => unknown },
    };
    vi.stubGlobal("window", state);
    vi.stubGlobal("document", doc);
    const report = new Uint8Array(1032);
    report[0] = 6;
    report.set(serializeKeymapWords(AIR75.defaultKeymap.win), 8);
    const response = new DataView(report.buffer);
    const fake = () => ({
        vendorId: 0x05ac,
        productId: 0x024f,
        productName: "Air75",
        collections: [{ usagePage: 0xff00, usage: 1 }],
        opened: false,
        open: vi.fn(),
        close: vi.fn(),
        sendFeatureReport: vi.fn(),
        receiveFeatureReport: vi.fn().mockResolvedValue(response),
    });
    const a = fake(),
        b = fake();
    let disconnect!: (event: { device: typeof a }) => void;
    const hid = {
        requestDevice: vi
            .fn()
            .mockResolvedValueOnce([a])
            .mockResolvedValueOnce([b]),
        getDevices: vi.fn(),
        addEventListener: (type: string, handler: typeof disconnect) => {
            if (type === "disconnect") disconnect = handler;
        },
    };
    vi.stubGlobal("navigator", { hid });
    const loadProfile = async (text: string) => {
        click("Open");
        const input = latest((n) => n.tagName === "input") as HTMLInputElement;
        Object.assign(input, { files: [{ text: async () => text }] });
        await input.onchange!.call(input, {} as Event);
    };
    return {
        a,
        b,
        response,
        hid,
        click,
        button,
        state,
        loadProfile,
        byId,
        select,
        capture,
        disconnect: () => disconnect({ device: a }),
        latest,
    };
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    vi.useRealTimers();
});

it.each(["success", "failure"])(
    "ignores late initial read %s after a replacement connects",
    async (outcome) => {
        const ui = setup();
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        expect(ui.hid.getDevices).not.toHaveBeenCalled();
        expect(ui.hid.requestDevice).not.toHaveBeenCalled();
        expect(ui.a.open).not.toHaveBeenCalled();
        let settle!: () => void;
        ui.a.receiveFeatureReport.mockImplementationOnce(
            () =>
                new Promise((resolve, reject) => {
                    settle = () =>
                        outcome === "failure"
                            ? reject(new Error("old session"))
                            : resolve(ui.response);
                }),
        );
        const old = ui.click("Connect keyboard");
        await vi.waitFor(() =>
            expect(ui.a.receiveFeatureReport).toHaveBeenCalledOnce(),
        );
        ui.disconnect();
        await ui.click("Connect keyboard");
        const connected = ui.state.keyboardInfo;
        settle();
        await old;
        expect(connected).toMatchObject({ kind: "Air75" });
        expect(ui.state.keyboardInfo).toBe(connected);
        expect(
            ui.latest((n) => n.className === "modal-overlay"),
        ).toBeUndefined();
        expect(ui.b.close).toHaveBeenCalledTimes(2);
        expect(ui.a.close).toHaveBeenCalledTimes(1);
    },
);

it("keeps the local draft on invalid import and provides no Write or Apply handlers", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    await ui.loadProfile("keys: {capslock: esc}");
    const draft = ui.state.config.marshall();
    expect(draft).toMatchObject({ keys: { capslock: { key: "esc" } } });
    await ui.loadProfile('{"win":[],"mac":[],"sha256":"broken"}');
    expect(ui.state.config.marshall()).toEqual(draft);
    expect(
        ui.latest((n) => n.textContent === "Invalid YAML file"),
    ).toBeDefined();
    ui.click("Lighting");
    for (const label of ["Write", "Apply"]) {
        expect(ui.button(label).disabled).toBe(true);
        expect(ui.button(label).onclick).toBeNull();
    }
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
    await ui.loadProfile("");
    expect(ui.state.config.marshall()).toEqual({ keys: {}, mackeys: {} });
});

it("discards a delayed profile import from the previous keyboard", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    ui.click("Open");
    const input = ui.latest((n) => n.tagName === "input") as HTMLInputElement;
    let finish!: (text: string) => void;
    const delayed = new Promise<string>((resolve) => {
        finish = resolve;
    });
    Object.assign(input, { files: [{ text: () => delayed }] });
    const pending = input.onchange!.call(input, {} as Event);
    ui.disconnect();
    await ui.click("Connect keyboard");
    const current = ui.state.config.marshall();
    finish("keys: {capslock: esc}");
    await pending;
    expect(ui.state.config.marshall()).toEqual(current);
});

it("checks files without WebHID and reports the limits of offline verification", async () => {
    vi.useFakeTimers();
    const ui = setup();
    vi.stubGlobal("navigator", {});
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const maps = AIR75.defaultKeymap;
    const text = await serializeSnapshot(
        await createSnapshot(maps.win, maps.mac),
    );
    expect(ui.button("Connect keyboard")).toBeUndefined();
    ui.click("Check snapshot");
    const input = ui.latest((n) => n.tagName === "input") as HTMLInputElement;
    Object.assign(input, { files: [{ text: async () => text }] });
    await input.onchange!.call(input, {} as Event);
    expect(
        ui.latest((n) => n.className === "toast success")?.innerHTML,
    ).toMatch(/Device state unverified/);
    expect(ui.state.keyboardInfo).toBeNull();
});

it("rejects a stale chooser before opening and lets the editor reconnect", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const pending = ui.click("Connect keyboard");
    ui.disconnect();
    await pending;
    expect(ui.a.open).not.toHaveBeenCalled();
    expect(ui.a.sendFeatureReport).not.toHaveBeenCalled();
    expect(ui.state.keyboardInfo).toBeNull();
    expect(ui.button("Connect keyboard").disabled).not.toBe(true);
    await ui.click("Connect keyboard");
    expect(ui.b.open).toHaveBeenCalledTimes(2);
    expect(ui.state.keyboardInfo).toMatchObject({ kind: "Air75" });
});

it("preserves a metadata-bearing draft after nested snapshot import attempts", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    await ui.loadProfile("model: Air75\nversion: 1\nkeys: {capslock: esc}");
    const draft = structuredClone(ui.state.config.marshall());
    expect(draft).toEqual({ keys: { capslock: { key: "esc" } }, mackeys: {} });
    const maps = AIR75.defaultKeymap;
    const { format: _, ...damaged } = await createSnapshot(maps.win, maps.mac);
    for (const text of [
        "keys: {}\nsnapshot: " + JSON.stringify(damaged),
        "keys: {}\nextra: &loop [*loop, {history: [{mac: [42]}]}]",
    ]) {
        await ui.loadProfile(text);
        expect(ui.state.config.marshall()).toEqual(draft);
    }
});

it("keeps the draft on invalid names, cancellation and stale bracket choices", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    await ui.loadProfile("keys: {capslock: esc}");
    const draft = structuredClone(ui.state.config.marshall());
    for (const bad of [
        "keys: {__proto__: a}",
        "mackeys: {up: constructor}",
        "keys: {esc: {key: a, modifiers: [prototype]}}",
        "keys: {lbracket: esc}\nmackeys: {left: toString}",
        "air75BracketIds: future\nkeys: {rbracket: esc}",
    ]) {
        await ui.loadProfile(bad);
        expect(ui.state.config.marshall()).toEqual(draft);
        expect(ui.button("Old Nupsi")).toBeUndefined();
    }
    const text = "keys: {rbracket: esc}";
    await ui.loadProfile(text);
    expect(ui.state.config.marshall()).toEqual(draft);
    ui.click("Cancel");
    expect(ui.state.config.marshall()).toEqual(draft);
    await ui.loadProfile(text);
    ui.disconnect();
    await ui.click("Connect keyboard");
    const replacement = structuredClone(ui.state.config.marshall());
    ui.click("Old Nupsi");
    expect(ui.state.config.marshall()).toEqual(replacement);
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
    expect(ui.b.sendFeatureReport).toHaveBeenCalledTimes(2);
});

it("opens both interpretations, saves marked YAML and reopens without another choice", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    const text = "keys: {rbracket: lbracket}\nmackeys: {lbracket: {raw: 42}}";
    await ui.loadProfile(text);
    ui.click("Literal IDs");
    expect(ui.state.config.marshall()).toEqual({
        keys: { rbracket: { key: "lbracket" } },
        mackeys: { lbracket: { raw: 42 } },
    });
    await ui.loadProfile(text);
    ui.click("Old Nupsi");
    const migrated = {
        keys: { lbracket: { key: "lbracket" } },
        mackeys: { rbracket: { raw: 42 } },
    };
    expect(ui.state.config.marshall()).toEqual(migrated);
    const download = vi
        .spyOn(URL, "createObjectURL")
        .mockReturnValue("blob:test");
    try {
        ui.click("Save");
        const saved = await (download.mock.calls[0]![0] as Blob).text();
        expect(saved).toContain("air75BracketIds: literal");
        await ui.loadProfile("");
        await ui.loadProfile(saved);
        expect(ui.state.config.marshall()).toEqual(migrated);
        expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);

        ui.response.setUint32(8 + 68 * 4, 0x29000000, true);
        await ui.click("Export remaps");
        const exported = await (download.mock.calls[1]![0] as Blob).text();
        expect(parseYamlProfile(AIR75, exported).keys.lbracket).toEqual({
            key: "esc",
        });
        expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(4);
    } finally {
        download.mockRestore();
    }
});

it("selects physical brackets, captures outputs, toggles modifiers and clears exact defaults", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    await ui.loadProfile("");
    ui.select("screenshot");
    expect(ui.byId("keycode-selector").textContent).toMatch(/Print Screen/);
    expect(ui.byId("modifier-shift").className).not.toContain("selected");
    ui.capture("KeyS");
    ui.select("modifier-shift");
    ui.select("modifier-meta");
    expect(ui.state.config.marshall()).toMatchObject({
        keys: { screenshot: { key: "s", modifiers: ["shift", "meta"] } },
    });
    ui.capture("PrintScreen");
    ui.select("modifier-shift");
    ui.select("modifier-meta");
    expect(ui.state.config.marshall()).toEqual({ keys: {}, mackeys: {} });
    ui.select("lbracket");
    ui.capture("BracketRight");
    ui.click("Mac");
    ui.select("up");
    ui.capture("BracketLeft");
    ui.select("modifier-ctrl");
    ui.select("rbracket");
    ui.capture("ArrowLeft");
    expect(ui.state.config.marshall()).toEqual({
        keys: { lbracket: { key: "rbracket" } },
        mackeys: {
            up: { key: "lbracket", modifiers: ["ctrl"] },
            rbracket: { key: "left" },
        },
    });
    ui.select("screenshot");
    expect(ui.byId("keycode-selector").getAttribute("data-value")).toBe("num4");
    for (const id of ["meta", "shift"])
        expect(ui.byId("modifier-" + id).className).toContain("selected");
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
});

it("ignores an older file read after opening another profile on the same keyboard", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    ui.click("Open");
    const older = ui.latest(
        (node) => node.tagName === "input",
    ) as HTMLInputElement;
    let finish!: (text: string) => void;
    Object.assign(older, {
        files: [
            {
                text: () =>
                    new Promise<string>((resolve) => {
                        finish = resolve;
                    }),
            },
        ],
    });
    const pending = older.onchange!.call(older, {} as Event);
    await ui.loadProfile("keys: {capslock: a}");
    finish("keys: {rbracket: esc}");
    await pending;
    expect(ui.button("Old Nupsi")).toBeUndefined();
    expect(ui.state.config.marshall()).toEqual({
        keys: { capslock: { key: "a" } },
        mackeys: {},
    });
});

it("ignores an older bracket choice after another profile is opened", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    await ui.loadProfile("keys: {rbracket: esc}");
    expect(ui.button("Old Nupsi")).toBeDefined();
    await ui.loadProfile("keys: {capslock: a}");
    ui.click("Old Nupsi");
    expect(ui.state.config.marshall()).toEqual({
        keys: { capslock: { key: "a" } },
        mackeys: {},
    });
});

it("previews both modes from local files without WebHID or draft edits", async () => {
    const ui = setup();
    vi.stubGlobal("navigator", { language: "en-US" });
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const original = ui.state.config.marshall();
    ui.click("Preview changes");
    const snapshot = ui.latest(
        (node) => (node as HTMLInputElement).accept === ".json",
    )!;
    const profile = ui.latest(
        (node) => (node as HTMLInputElement).accept === ".yml,.yaml",
    )!;
    const text = await serializeSnapshot(
        await createSnapshot(AIR75.defaultKeymap.win, AIR75.defaultKeymap.mac),
    );
    Object.assign(snapshot, { files: [{ text: async () => text }] });
    Object.assign(profile, {
        files: [
            {
                text: async () =>
                    "keys: {capslock: esc, screenshot: {key: s, modifiers: [shift, meta]}, up: {raw: 4294967295}, missioncontrol: {key: enter, modifiers: [ctrl, shift]}}\nmackeys: {screenshot: {key: s, modifiers: [shift, meta]}, f5: f5}",
            },
        ],
    });
    await ui.click("Compare files");
    expect(
        ui.latest((node) => node.textContent === "Windows (4)"),
    ).toBeDefined();
    expect(ui.latest((node) => node.textContent === "Mac (2)")).toBeDefined();
    expect(
        ui.latest(
            (node) =>
                node.textContent ===
                "Caps Lock (" + AIR75.indicesByKeyName.win.capslock + ")",
        ),
    ).toBeDefined();
    for (const value of [
        "Caps Lock",
        "Esc",
        "Ctrl + Shift + Enter",
        "F5",
        "Backlight Down",
        "Print Screen",
        "Shift + Win + S",
        "Shift + Cmd + 4",
        "Shift + Cmd + S",
        "0xffffffff",
    ]) {
        expect(ui.latest((node) => node.textContent === value)).toBeDefined();
    }
    expect(ui.state.config.marshall()).toEqual(original);
    expect(ui.hid.getDevices).not.toHaveBeenCalled();
    expect(ui.a.sendFeatureReport).not.toHaveBeenCalled();
});

it("shows replacement resets only for the chosen mode and invalidates stale comparisons without HID", async () => {
    const ui = setup();
    vi.stubGlobal("navigator", { language: "ru-RU", hid: ui.hid });
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const draft = ui.state.config.marshall();
    ui.click("Предпросмотр изменений");
    const control = ui.latest(
        (node) =>
            node.tagName === "select" &&
            node.getAttribute("aria-describedby") === "preview-policy",
    ) as HTMLSelectElement;
    const change = (value: string) => {
        control.value = value;
        control.onchange!.call(control, {} as Event);
    };
    const results = ui.latest(
        (n) => n.className === "snapshot-preview-results",
    )!;
    const snapshot = ui.latest(
        (n) => (n as HTMLInputElement).accept === ".json",
    )!;
    const profile = ui.latest(
        (n) => (n as HTMLInputElement).accept === ".yml,.yaml",
    )!;
    const win = [...AIR75.defaultKeymap.win];
    win[AIR75.indicesByKeyName.win.capslock!] = AIR75.keycodesByKeyName.b!;
    const text = await serializeSnapshot(
        await createSnapshot(win, AIR75.defaultKeymap.mac),
    );
    Object.assign(snapshot, { files: [{ text: async () => text }] });
    Object.assign(profile, { files: [{ text: async () => "keys: {}" }] });
    expect(control.value).toBe("merge");
    change("replace-both");
    await ui.click("Сравнить файлы");
    expect(results.textContent).toContain("«mackeys»");
    change("replace-win");
    expect(results.textContent).toBe("");
    expect(ui.byId("preview-policy").textContent).toContain("Пустой раздел");
    await ui.click("Сравнить файлы");
    for (const label of [
        "Windows (1)",
        "Результат",
        "Caps Lock (по умолчанию)",
        "Не выбрана · остаётся как в снимке",
    ]) {
        expect(ui.latest((n) => n.textContent === label)).toBeDefined();
    }
    let finish!: (yaml: string) => void;
    const delayed = new Promise<string>((resolve) => {
        finish = resolve;
    });
    Object.assign(profile, { files: [{ text: () => delayed }] });
    const pending = ui.click("Сравнить файлы");
    change("replace-mac");
    finish("keys: {capslock: bad}");
    await pending;
    expect(results.textContent).toBe("");
    profile.onchange!.call(profile, {} as Event);
    expect(control.value).toBe("merge");
    expect(ui.byId("preview-policy").textContent).toContain(
        "только клавиши из профиля",
    );
    expect(ui.state.config.marshall()).toEqual(draft);
    for (const mock of [
        ui.hid.getDevices,
        ui.hid.requestDevice,
        ui.a.open,
        ui.a.receiveFeatureReport,
        ui.a.sendFeatureReport,
    ]) {
        expect(mock).not.toHaveBeenCalled();
    }
});

it("removes one alternate-layer assignment, previews the newly saved sparse draft, and undoes exactly that removal", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    await ui.loadProfile(
        "keys: {f5: a, backlightdown: {raw: 0}, capslock: b}\nmackeys: {f5: esc}",
    );
    const original = structuredClone(ui.state.config.marshall());
    ui.select("f5");
    const clickReset = (id: string) => {
        const control = ui.byId(id);
        control.onclick!.call(control, {} as PointerEvent);
    };
    expect(ui.byId("editor-reset-alt").getAttribute("aria-label")).toBe(
        "Remove remap: Backlight Down",
    );
    clickReset("editor-reset-alt");
    expect(ui.state.config.marshall()).toEqual({
        keys: { f5: { key: "a" }, capslock: { key: "b" } },
        mackeys: { f5: { key: "esc" } },
    });
    expect(ui.byId("editor-reset-alt").innerHTML).toBe("Undo removal");

    const download = vi
        .spyOn(URL, "createObjectURL")
        .mockReturnValue("blob:test");
    try {
        ui.click("Save");
        const saved = await (download.mock.calls[0]![0] as Blob).text();
        expect(parseYamlProfile(AIR75, saved)).toEqual(
            ui.state.config.marshall(),
        );
        const win = [...AIR75.defaultKeymap.win];
        const slot = AIR75.indicesByKeyName.win.backlightdown!;
        win[slot] = 0xffffffff; // Not the factory word; an omission must keep it.
        const snapshot = await serializeSnapshot(
            await createSnapshot(win, AIR75.defaultKeymap.mac),
        );
        ui.click("Preview changes");
        const json = ui.latest(
            (n) => (n as HTMLInputElement).accept === ".json",
        )!;
        const yaml = ui.latest(
            (n) => (n as HTMLInputElement).accept === ".yml,.yaml",
        )!;
        Object.assign(json, { files: [{ text: async () => snapshot }] });
        Object.assign(yaml, { files: [{ text: async () => saved }] });
        await ui.click("Compare files");
        expect(ui.latest((n) => n.textContent === "Windows (2)")).toBeDefined();
        expect(ui.latest((n) => n.textContent === "Mac (1)")).toBeDefined();
        expect(
            ui.latest((n) => n.textContent === `Backlight Down (${slot})`),
        ).toBeUndefined();
        ui.click("Close");
    } finally {
        download.mockRestore();
    }
    clickReset("editor-reset-alt");
    expect(ui.state.config.marshall()).toEqual(original);
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
    expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(2);
    expect(ui.button("Write").disabled).toBe(true);
    expect(ui.button("Write").onclick).toBeNull();
});

it("does not remove a missing or protected override and never revives stale undo after an edit or import", async () => {
    vi.useFakeTimers();
    const ui = setup();
    vi.stubGlobal("navigator", { language: "ru-RU", hid: ui.hid });
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    await ui.loadProfile("keys: {capslock: esc, fn: {raw: 42}}");
    const initial = structuredClone(ui.state.config.marshall());
    ui.select("q");
    expect((ui.byId("editor-reset") as HTMLButtonElement).disabled).toBe(true);
    ui.click("Снять переназначение"); // Even if invoked directly despite disabled.
    expect(ui.state.config.marshall()).toEqual(initial);
    ui.select("fn");
    expect(
        ui.latest(
            (n) =>
                n.id === "editor-reset" &&
                n.getAttribute("aria-label")?.endsWith("Function") === true,
        ),
    ).toBeUndefined();
    expect(ui.state.config.marshall()).toEqual(initial);

    ui.select("capslock");
    ui.click("Снять переназначение");
    const oldUndo = ui.byId("editor-reset");
    expect(oldUndo.innerHTML).toBe("Вернуть переназначение");
    ui.capture("KeyA");
    expect(ui.byId("editor-reset").innerHTML).toBe("Снять переназначение");
    // Same key and session: the draft edit itself must invalidate the handle.
    oldUndo.onclick!.call(oldUndo, {} as PointerEvent);
    expect(ui.state.config.marshall()).toEqual({
        keys: { capslock: { key: "a" }, fn: { raw: 42 } },
        mackeys: {},
    });

    ui.click("Снять переназначение");
    const preImportUndo = ui.byId("editor-reset");
    await ui.loadProfile("keys: {capslock: b}");
    ui.select("capslock");
    ui.click("Снять переназначение");
    preImportUndo.onclick!.call(preImportUndo, {} as PointerEvent);
    expect(ui.state.config.marshall()).toEqual({ keys: {}, mackeys: {} });
    ui.click("Вернуть переназначение");
    expect(ui.state.config.marshall()).toEqual({
        keys: { capslock: { key: "b" } },
        mackeys: {},
    });
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
});

const getReadReport = (ui: ReturnType<typeof setup>) =>
    ui.latest(
        (node) =>
            node.tagName === "textarea" &&
            [
                "Sanitized read diagnostic report",
                "Обезличенный отчёт диагностики чтения",
            ].includes(node.getAttribute("aria-label") ?? ""),
    ) as HTMLTextAreaElement | undefined;

it("explicitly reads both request orders and copies only sanitized equality classes", async () => {
    const ui = setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", {
        language: "ru-RU",
        hid: ui.hid,
        clipboard: { writeText },
    });
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    expect(ui.a.sendFeatureReport).not.toHaveBeenCalled();
    expect(ui.button("Диагностика чтения")).toBeUndefined();
    await ui.click("Connect keyboard");
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
    ui.click("Диагностика чтения");
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
    const windows = new DataView(ui.response.buffer.slice(0));
    const mac = new DataView(ui.response.buffer.slice(0));
    // Unequal only in the last payload word. Header values are deliberately
    // unrelated to the request byte; only equality information may survive.
    windows.setUint8(2, 187);
    mac.setUint8(2, 238);
    mac.setUint32(1028, 0xdeadbeef, true);
    for (const value of [windows, mac, mac, windows])
        ui.a.receiveFeatureReport.mockResolvedValueOnce(value);
    await ui.click("Запустить 4 чтения");
    const report = getReadReport(ui)!;
    expect(JSON.parse(report.value)).toEqual({
        format: "air75-read-diagnostics-v1",
        requestOrder: ["win", "mac", "mac", "win"],
        modeIdentity: "unverified",
        freshness: "unverified",
        completed: 4,
        frame: "valid",
        payloadGroups: "ABBA",
        headerGroups: "ABBA",
        varyingHeaderOffsets: [2],
    });
    expect(report.readOnly).toBe(true);
    expect(report.value).not.toMatch(/187|238|3735928559|deadbeef|sha256/);
    expect(writeText).not.toHaveBeenCalled();
    await ui.click("Скопировать отчёт");
    expect(writeText).toHaveBeenCalledExactlyOnceWith(report.value);
    expect(ui.hid.getDevices).not.toHaveBeenCalled();
    expect(ui.hid.requestDevice).toHaveBeenCalledOnce();
    expect(ui.a.open).toHaveBeenCalledTimes(6);
    expect(ui.a.close).toHaveBeenCalledTimes(6);
    expect(
        ui.a.sendFeatureReport.mock.calls
            .slice(2)
            .map(([id, bytes]) => [id, ...bytes]),
    ).toEqual([
        [5, 0x84, 0xd8, 0, 0, 0],
        [5, 0x84, 0xd4, 0, 0, 0],
        [5, 0x84, 0xd4, 0, 0, 0],
        [5, 0x84, 0xd8, 0, 0, 0],
    ]);
    expect(ui.a.receiveFeatureReport.mock.calls.slice(2)).toEqual([
        [6],
        [6],
        [6],
        [6],
    ]);
    expect(ui.button("Write").onclick).toBeNull();
});

it("labels equal responses as unverified and does not start diagnostics twice", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    ui.click("Read diagnostics");
    const pending = ui.click("Run four reads");
    await ui.click("Run four reads");
    await pending;
    expect(JSON.parse(getReadReport(ui)!.value)).toMatchObject({
        payloadGroups: "AAAA",
        headerGroups: "AAAA",
        modeIdentity: "unverified",
        freshness: "unverified",
    });
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(6);
});

it.each(["invalid-frame", "read-failed", "session-ended"])(
    "stops diagnostics without leaking private output on %s",
    async (error) => {
        const ui = setup();
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        await ui.click("Connect keyboard");
        ui.click("Read diagnostics");
        ui.a.receiveFeatureReport.mockResolvedValueOnce(ui.response);
        ui.a.receiveFeatureReport.mockImplementationOnce(async () => {
            if (error === "read-failed")
                throw new Error("PRIVATE serial 239922 and /path/to/input");
            if (error === "session-ended") {
                // Stale eligible metadata without a browser disconnect event.
                ui.a.productName = "PRIVATE different model";
                return ui.response;
            }
            return new DataView(new ArrayBuffer(16));
        });
        await ui.click("Run four reads");
        const report = getReadReport(ui)!.value;
        expect(JSON.parse(report)).toEqual({
            format: "air75-read-diagnostics-v1",
            requestOrder: ["win", "mac", "mac", "win"],
            modeIdentity: "unverified",
            freshness: "unverified",
            completed: 1,
            error,
        });
        expect(report).not.toMatch(/PRIVATE|239922|path|payloadGroups/);
        expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(4);
        expect(ui.a.close).toHaveBeenCalledTimes(4);
    },
);

it("shares the read lock and cancels future requests when the diagnostics dialog is dismissed", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const bridge = await import("../src/bridge.js");
    await ui.click("Connect keyboard");
    ui.click("Read diagnostics");
    let finish!: () => void;
    ui.a.sendFeatureReport.mockImplementationOnce(
        () =>
            new Promise<void>((resolve) => {
                finish = resolve;
            }),
    );
    const pending = ui.click("Run four reads");
    await vi.waitFor(() =>
        expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(3),
    );
    await expect(bridge.exportSnapshot()).rejects.toThrow(
        /already in progress/,
    );
    expect(
        await bridge.diagnoseReads(new AbortController().signal),
    ).toMatchObject({ error: "busy", completed: 0 });
    ui.click("Close");
    finish();
    await pending;
    expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(2);
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(3);
    expect(ui.a.close).toHaveBeenCalledTimes(3);
    expect(getReadReport(ui)).toBeUndefined();
});

it("discards an in-flight diagnostic result on a real session transition in the fake adapter", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    ui.click("Read diagnostics");
    let finish!: (value: DataView) => void;
    ui.a.receiveFeatureReport.mockImplementationOnce(
        () =>
            new Promise<DataView>((resolve) => {
                finish = resolve;
            }),
    );
    const pending = ui.click("Run four reads");
    await vi.waitFor(() =>
        expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(3),
    );
    ui.disconnect();
    await ui.click("Connect keyboard");
    finish(ui.response);
    await pending;
    expect(JSON.parse(getReadReport(ui)!.value)).toMatchObject({
        error: "session-ended",
        completed: 0,
        freshness: "unverified",
    });
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(3);
    expect(ui.b.sendFeatureReport).toHaveBeenCalledTimes(2);
});

it.each([false, true])(
    "runs exactly four approved reads in the explicitly picked order (Mac first: %s)",
    async (macFirst) => {
        const ui = setup();
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        await ui.click("Connect keyboard");
        ui.click("Read diagnostics");
        const startMac = ui.byId(
            "read-diagnostic-start-mac",
        ) as HTMLInputElement;
        expect(startMac.checked).toBe(false);
        startMac.checked = macFirst;
        startMac.onchange!.call(startMac, {} as Event);
        expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
        const requestOrder = macFirst
            ? ["mac", "win", "win", "mac"]
            : ["win", "mac", "mac", "win"];
        expect(
            ui.latest(
                (n) =>
                    n.textContent ===
                    (macFirst
                        ? "Request order: Mac → Windows → Windows → Mac"
                        : "Request order: Windows → Mac → Mac → Windows"),
            ),
        ).toBeDefined();

        const windows = new DataView(ui.response.buffer.slice(0));
        const mac = new DataView(ui.response.buffer.slice(0));
        mac.setUint8(2, 243); // Never expose this header byte.
        mac.setUint32(1028, 0xdeadbeef, true);
        for (const mode of requestOrder)
            ui.a.receiveFeatureReport.mockResolvedValueOnce(
                mode === "mac" ? mac : windows,
            );
        await ui.click("Run four reads");
        expect(
            ui.a.sendFeatureReport.mock.calls
                .slice(2)
                .map(([id, bytes]) => [id, ...bytes]),
        ).toEqual(
            requestOrder.map((mode) => [
                5,
                0x84,
                mode === "mac" ? 0xd4 : 0xd8,
                0,
                0,
                0,
            ]),
        );
        expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(6);
        expect(JSON.parse(getReadReport(ui)!.value)).toEqual({
            format: "air75-read-diagnostics-v1",
            requestOrder,
            completed: 4,
            frame: "valid",
            modeIdentity: "unverified",
            freshness: "unverified",
            // Same within-run pattern in both orders, even though the first
            // ("A") response comes from a different fixture.
            payloadGroups: "ABBA",
            headerGroups: "ABBA",
            varyingHeaderOffsets: [2],
        });
        expect(startMac.disabled).toBe(true);
    },
);

it("preserves the reverse order in a sanitized failure and does not try a second GET", async () => {
    const ui = setup();
    vi.stubGlobal("navigator", { language: "ru-RU", hid: ui.hid });
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    ui.click("Диагностика чтения");
    const startMac = ui.byId("read-diagnostic-start-mac") as HTMLInputElement;
    startMac.checked = true;
    startMac.onchange!.call(startMac, {} as Event);
    expect(
        ui.latest(
            (n) =>
                n.textContent ===
                "Порядок запросов: Mac → Windows → Windows → Mac",
        ),
    ).toBeDefined();
    ui.a.receiveFeatureReport.mockRejectedValueOnce(
        new Error("PRIVATE reverse read failure"),
    );
    await ui.click("Запустить 4 чтения");
    expect(JSON.parse(getReadReport(ui)!.value)).toEqual({
        format: "air75-read-diagnostics-v1",
        requestOrder: ["mac", "win", "win", "mac"],
        completed: 0,
        modeIdentity: "unverified",
        freshness: "unverified",
        error: "read-failed",
    });
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(3);
    expect(ui.a.sendFeatureReport).toHaveBeenLastCalledWith(
        5,
        Uint8Array.from([0x84, 0xd4, 0, 0, 0]),
    );
});

it.each(["ABBABAAB", "ABBAABBA"])(
    "reports %s in one shared comparison across both orders",
    async (pattern) => {
        const ui = setup();
        const writeText = vi.fn();
        vi.stubGlobal("navigator", { hid: ui.hid, clipboard: { writeText } });
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        await ui.click("Connect keyboard");
        ui.click("Read diagnostics");
        const both = ui.byId("read-diagnostic-both") as HTMLInputElement;
        const startMac = ui.byId(
            "read-diagnostic-start-mac",
        ) as HTMLInputElement;
        expect(both.checked).toBe(false);
        expect(ui.button("Run four reads")).toBeDefined();
        both.checked = true;
        both.onchange!.call(both, {} as Event);
        expect(startMac.disabled).toBe(true);
        both.checked = false;
        both.onchange!.call(both, {} as Event);
        expect(startMac.disabled).toBe(false);
        both.checked = true;
        both.onchange!.call(both, {} as Event);
        expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
        const requestOrder = [
            "win",
            "mac",
            "mac",
            "win",
            "mac",
            "win",
            "win",
            "mac",
        ];
        expect(
            ui.latest(
                (node) =>
                    node.textContent ===
                    "Request order: Windows → Mac → Mac → Windows → Mac → Windows → Windows → Mac",
            ),
        ).toBeDefined();
        const a = new DataView(ui.response.buffer.slice(0));
        const b = new DataView(ui.response.buffer.slice(0));
        b.setUint8(2, 249);
        b.setUint32(1028, 0xdeadbeef, true);
        for (const group of pattern)
            ui.a.receiveFeatureReport.mockResolvedValueOnce(
                group === "A" ? a : b,
            );
        await ui.click("Run eight reads");
        expect(
            ui.a.sendFeatureReport.mock.calls
                .slice(2)
                .map(([id, bytes]) => [id, ...bytes]),
        ).toEqual(
            requestOrder.map((mode) => [
                5,
                0x84,
                mode === "mac" ? 0xd4 : 0xd8,
                0,
                0,
                0,
            ]),
        );
        expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(10);
        expect(ui.a.open).toHaveBeenCalledTimes(10);
        expect(ui.a.close).toHaveBeenCalledTimes(10);
        const report = getReadReport(ui)!.value;
        expect(JSON.parse(report)).toEqual({
            format: "air75-read-diagnostics-v2",
            requestOrder,
            completed: 8,
            frame: "valid",
            modeIdentity: "unverified",
            freshness: "unverified",
            payloadGroups: pattern,
            headerGroups: pattern,
            varyingHeaderOffsets: [2],
        });
        expect(report).not.toMatch(/249|3735928559|deadbeef|sha256/);
        expect(writeText).not.toHaveBeenCalled();
        expect(ui.button("Write").onclick).toBeNull();
    },
);

it.each(["cancelled", "malformed"])(
    "stops a combined run in the second half when %s",
    async (fault) => {
        const ui = setup();
        vi.stubGlobal("navigator", { language: "ru-RU", hid: ui.hid });
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        const bridge = await import("../src/bridge.js");
        await ui.click("Connect keyboard");
        ui.click("Диагностика чтения");
        const both = ui.byId("read-diagnostic-both") as HTMLInputElement;
        both.checked = true;
        both.onchange!.call(both, {} as Event);
        let finish!: (response: DataView) => void;
        for (let i = 0; i < 4; i++)
            ui.a.receiveFeatureReport.mockResolvedValueOnce(ui.response);
        ui.a.receiveFeatureReport.mockImplementationOnce(
            () =>
                new Promise<DataView>((resolve) => {
                    finish = resolve;
                }),
        );
        const pending = ui.click("Запустить 8 чтений");
        await vi.waitFor(() =>
            expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(7),
        );
        // The same reservation still applies to the second half.
        await expect(bridge.exportSnapshot()).rejects.toThrow(
            /already in progress/,
        );
        if (fault === "cancelled") ui.click("Закрыть");
        finish(
            fault === "malformed"
                ? new DataView(new ArrayBuffer(16))
                : ui.response,
        );
        await pending;
        expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(7);
        expect(ui.a.close).toHaveBeenCalledTimes(7);
        if (fault === "cancelled") {
            expect(getReadReport(ui)).toBeUndefined();
        } else {
            expect(JSON.parse(getReadReport(ui)!.value)).toEqual({
                format: "air75-read-diagnostics-v2",
                requestOrder: [
                    "win",
                    "mac",
                    "mac",
                    "win",
                    "mac",
                    "win",
                    "win",
                    "mac",
                ],
                completed: 4,
                modeIdentity: "unverified",
                freshness: "unverified",
                error: "invalid-frame",
            });
        }
    },
);
