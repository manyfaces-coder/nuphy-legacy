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
    let focused: HTMLElement | undefined;
    function element(tagName: string) {
        const attrs = new Map<string, string>();
        const node = {
            tagName,
            ...(tagName === "input" ? { value: "" } : {}),
            style: {},
            focus: vi.fn(() => {
                focused = node;
                node.onfocus?.call(node, {
                    currentTarget: node,
                } as unknown as FocusEvent);
            }),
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
            ...(tagName === "dialog"
                ? {
                      showModal: vi.fn(),
                      close: vi.fn(() =>
                          (node as HTMLDialogElement).onclose?.call(
                              node as HTMLDialogElement,
                              {} as Event,
                          ),
                      ),
                  }
                : {}),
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
            (n) =>
                n.tagName === "button" &&
                (n.innerHTML === label || n.textContent === label),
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
    const dispatchCapture = (code: string) => {
        keydown({ code, preventDefault: vi.fn(), stopPropagation: vi.fn() });
    };
    const capture = (code: string) => {
        click("⌨");
        dispatchCapture(code);
    };
    const doc = {
        addEventListener: (type: string, callback: typeof keydown) => {
            if (type === "keydown") keydown = callback;
        },
        removeEventListener: vi.fn(),
        body: element("body"),
        documentElement: element("html"),
        get activeElement() {
            return focused;
        },
        querySelectorAll: (selector: string) => {
            if (selector !== "[data-ui-language]") throw new Error(selector);
            return nodes.filter(
                (node) => node.getAttribute("data-ui-language") !== null,
            );
        },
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
        click(
            button("Открыть")?.textContent === "Открыть" ? "Открыть" : "Open",
        );
        const input = latest((n) => n.tagName === "input") as HTMLInputElement;
        Object.assign(input, { files: [{ text: async () => text }] });
        await input.onchange!.call(input, {} as Event);
    };
    return {
        a,
        b,
        doc,
        response,
        hid,
        click,
        button,
        state,
        loadProfile,
        byId,
        select,
        capture,
        dispatchCapture,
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
        ui.latest((n) => n.className === "toast success")?.textContent,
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
    await ui.click("Подключить клавиатуру");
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
    await ui.click("Подключить клавиатуру");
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
    expect(ui.button("Запись").onclick).toBeNull();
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
    await ui.click("Подключить клавиатуру");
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
        await ui.click("Подключить клавиатуру");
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

const guideTitle = (language: "en" | "ru") =>
    language === "ru" ? "Справочник Air75 V1" : "Air75 V1 Guide";

it.each(["en", "ru"] as const)(
    "opens and filters the %s Air75 guide without WebHID or a network request",
    async (language) => {
        const ui = setup();
        const fetch = vi.fn(() => {
            throw new Error("The guide must not fetch");
        });
        vi.stubGlobal("navigator", { language });
        vi.stubGlobal("fetch", fetch);
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        expect(ui.button("Connect keyboard")).toBeUndefined();
        const opener = ui.button(guideTitle(language));
        ui.click(guideTitle(language));
        const guide = ui.latest(
            (node) => node.tagName === "dialog",
        ) as HTMLDialogElement;
        const filter = ui.byId("air75-guide-search") as HTMLInputElement;
        const status = ui.byId("air75-guide-status");
        const list = ui.latest(
            (node) => node.className === "air75-guide-list",
        )!;
        expect(guide.showModal).toHaveBeenCalledOnce();
        expect(guide.getAttribute("aria-labelledby")).toBe("air75-guide-title");
        expect(filter.focus).toHaveBeenCalledOnce();
        expect(ui.byId("air75-guide-title").textContent).toBe(
            guideTitle(language),
        );
        expect(ui.byId("air75-guide-scope").textContent).toMatch(/V2, V3/);
        expect(status.textContent).toBe(
            language === "ru" ? "Показано 7 из 7" : "7 of 7 entries",
        );
        const source = ui.latest(
            (node) =>
                node.tagName === "a" &&
                (node as HTMLAnchorElement).href?.includes(
                    "NuPhy_Air75_Quick_Guide.pdf",
                ),
        ) as HTMLAnchorElement;
        expect(source.rel).toBe("noopener noreferrer");
        expect(source.target).toBe("_blank");

        vi.mocked(list.appendChild).mockClear();
        filter.value = language === "ru" ? "яркость fn" : "fn + brightness";
        filter.oninput!.call(filter, {} as InputEvent);
        const visible = vi
            .mocked(list.appendChild)
            .mock.calls.map(([node]) =>
                (node as HTMLElement).getAttribute("data-guide-entry"),
            );
        expect(visible).toEqual(["backlight-brightness"]);
        filter.value = "no-match-123";
        filter.oninput!.call(filter, {} as InputEvent);
        expect(status.textContent).toBe(
            language === "ru" ? "Ничего не найдено." : "No matches.",
        );
        const preventDefault = vi.fn();
        guide.oncancel!.call(guide, { preventDefault } as unknown as Event);
        expect(preventDefault).toHaveBeenCalledOnce();
        expect(guide.close).toHaveBeenCalledOnce();
        expect(guide.remove).toHaveBeenCalledOnce();
        expect(opener.focus).toHaveBeenCalledOnce();
        expect(fetch).not.toHaveBeenCalled();
    },
);

it("shows the Air75 guide through the connected toolbar without touching HID or the draft", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard"); // Fake hardware only.
    await ui.loadProfile("keys: {capslock: esc}");
    const original = ui.state.config.marshall();
    for (const operation of [
        ui.hid.getDevices,
        ui.hid.requestDevice,
        ui.a.open,
        ui.a.close,
        ui.a.sendFeatureReport,
        ui.a.receiveFeatureReport,
    ])
        operation.mockClear().mockImplementation(() => {
            throw new Error("The guide must not touch HID");
        });

    const toolbar = ui.latest(
        (node) => node.className === "toolbar-group toolbar-actions",
    )!;
    const opener = ui.button("Air75 V1 Guide");
    expect(toolbar.appendChild).toHaveBeenCalledWith(opener);
    ui.click("Air75 V1 Guide");
    const input = ui.byId("air75-guide-search") as HTMLInputElement;
    input.value = "Bluetooth";
    input.oninput!.call(input, {} as InputEvent);
    expect(ui.byId("air75-guide-status").textContent).toBe("1 of 7 entries");
    const close = ui.latest(
        (node) =>
            node.tagName === "button" && node.textContent === "Close guide",
    )!;
    close.onclick!.call(close, {} as PointerEvent);
    expect(opener.focus).toHaveBeenCalledOnce();
    expect(ui.state.config.marshall()).toEqual(original);
    for (const operation of [
        ui.hid.getDevices,
        ui.hid.requestDevice,
        ui.a.open,
        ui.a.close,
        ui.a.sendFeatureReport,
        ui.a.receiveFeatureReport,
    ])
        expect(operation).not.toHaveBeenCalled();
    expect(ui.button("Write").onclick).toBeNull();
    expect(ui.button("Apply")).toBeUndefined(); // Guide did not open RGB UI.
});

function changeLanguage(
    ui: ReturnType<typeof setup>,
    id: string,
    locale: "en" | "ru",
) {
    const control = ui.byId(id) as HTMLSelectElement;
    control.value = locale;
    control.onchange!.call(control, {} as Event);
    return control;
}

it("switches the disconnected editor in place and localizes future panels without WebHID", async () => {
    const ui = setup();
    vi.stubGlobal("navigator", { language: "en-US" });
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const control = ui.byId("app-language");
    const opener = ui.button("Air75 V1 Guide");
    const preview = ui.button("Preview changes");
    control.focus();
    changeLanguage(ui, "app-language", "ru");
    expect(ui.doc.documentElement.lang).toBe("ru");
    expect(ui.doc.activeElement).toBe(control);
    expect(ui.byId("app-language")).toBe(control);
    expect(ui.button("Справочник Air75 V1")).toBe(opener);
    expect(ui.button("Предпросмотр изменений")).toBe(preview);
    expect(ui.button("Проверить снимок")).toBeDefined();
    ui.click("Предпросмотр изменений");
    expect(ui.button("Сравнить файлы")).toBeDefined();
    expect(ui.hid.requestDevice).not.toHaveBeenCalled();
    expect(ui.a.open).not.toHaveBeenCalled();
    expect(ui.a.sendFeatureReport).not.toHaveBeenCalled();
});

it("keeps the open guide, its query, matching DOM nodes and focus during a switch", async () => {
    const ui = setup();
    vi.stubGlobal("navigator", { language: "en-US" });
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    ui.click("Air75 V1 Guide");
    const dialog = ui.latest(
        (node) => node.tagName === "dialog",
    ) as HTMLDialogElement;
    const filter = ui.byId("air75-guide-search") as HTMLInputElement;
    filter.value = "fn + brightness";
    filter.oninput!.call(filter, {} as Event);
    expect(ui.byId("air75-guide-status").textContent).toBe("1 of 7 entries");
    const row = ui.latest(
        (node) =>
            node.getAttribute("data-guide-entry") === "backlight-brightness",
    )!;
    const control = ui.byId("air75-guide-language");
    control.focus();

    changeLanguage(ui, "air75-guide-language", "ru");
    expect(ui.doc.activeElement).toBe(control);
    expect(ui.byId("air75-guide-search")).toBe(filter);
    expect(filter.value).toBe("fn + brightness");
    expect(ui.byId("air75-guide-title").textContent).toBe(
        "Справочник Air75 V1",
    );
    expect(ui.byId("air75-guide-status").textContent).toBe("Показано 1 из 7");
    expect(
        ui.latest(
            (node) =>
                node.getAttribute("data-guide-entry") ===
                "backlight-brightness",
        ),
    ).toBe(row);
    expect(vi.mocked(row.appendChild).mock.calls[0]![0].textContent).toBe(
        "Яркость подсветки клавиш",
    );
    expect((ui.byId("app-language") as HTMLSelectElement).value).toBe("ru");
    expect(dialog.showModal).toHaveBeenCalledOnce();
    expect(dialog.close).not.toHaveBeenCalled();
});

it("switches the connected editor without rebuilding nodes, changing remaps, or touching the device session", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const bridge = await import("../src/bridge.js");
    await ui.click("Connect keyboard");
    await ui.loadProfile(
        "keys: {capslock: esc}\nmackeys: {enter: a, capslock: b}",
    );
    ui.click("Mac");
    ui.select("enter");
    ui.click("Remove remap");
    const original = ui.state.config.marshall();
    const session = bridge.currentSession();
    const state = ui.state as typeof ui.state & {
        mode: string;
        currentKey: object;
    };
    const selected = state.currentKey;
    const keyboard = state.keyboardInfo;
    const undo = ui.button("Undo removal");
    const opener = ui.button("Air75 V1 Guide");
    const write = ui.button("Write");
    const input = ui.latest(
        (node) => node.className === "test-input",
    ) as HTMLTextAreaElement;
    input.value = "sample text";
    const toolbar = ui.latest((node) => node.className === "toolbar")!;
    vi.mocked(toolbar.appendChild).mockClear();
    const control = ui.byId("app-language");
    control.focus();
    for (const operation of [
        ui.hid.getDevices,
        ui.hid.requestDevice,
        ui.a.open,
        ui.a.close,
        ui.a.sendFeatureReport,
        ui.a.receiveFeatureReport,
    ]) {
        operation.mockClear().mockImplementation(() => {
            throw new Error("Language switching must not use HID");
        });
    }
    changeLanguage(ui, "app-language", "ru");
    expect(ui.state.config.marshall()).toEqual(original);
    expect(state.mode).toBe("mac");
    expect(state.currentKey).toBe(selected);
    expect(state.keyboardInfo).toBe(keyboard);
    expect(bridge.currentSession()).toBe(session);
    expect(toolbar.appendChild).not.toHaveBeenCalled();
    expect(ui.doc.activeElement).toBe(control);
    expect(ui.button("Справочник Air75 V1")).toBe(opener);
    expect(ui.button("Вернуть переназначение")).toBe(undo);
    expect(ui.button("Запись")).toBe(write);
    expect(write.onclick).toBeNull();
    expect(write.disabled).toBe(true);
    expect(input.value).toBe("sample text");
    for (const operation of [
        ui.hid.getDevices,
        ui.hid.requestDevice,
        ui.a.open,
        ui.a.close,
        ui.a.sendFeatureReport,
        ui.a.receiveFeatureReport,
    ])
        expect(operation).not.toHaveBeenCalled();
    changeLanguage(ui, "app-language", "en");
    expect(ui.button("Undo removal")).toBe(undo);
});

function pressKeycap(
    ui: ReturnType<typeof setup>,
    id: string,
    key: string,
    mods = {},
) {
    const node = ui.byId(id);
    const preventDefault = vi.fn();
    node.onkeydown!.call(node, {
        currentTarget: node,
        key,
        preventDefault,
        ...mods,
    } as unknown as KeyboardEvent);
    return preventDefault;
}

it("moves one tab stop by the physical layout and selects a focused keycap without losing focus", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const bridge = await import("../src/bridge.js");
    await ui.click("Connect keyboard");
    const session = bridge.currentSession();
    const getKeys = () => {
        const grid = ui.latest((node) => node.className === "keyboard card")!;
        expect(grid.getAttribute("role")).toBe("group");
        expect(grid.getAttribute("aria-describedby")).toBe(
            "keycap-navigation-help",
        );
        return vi
            .mocked(grid.appendChild)
            .mock.calls.map(([node]) => node as HTMLElement);
    };
    let keys = getKeys();
    expect(
        keys.filter((node) => node.tabIndex === 0).map((node) => node.id),
    ).toEqual(["esc"]);
    expect(ui.byId("esc").tagName).toBe("button");
    expect((ui.byId("esc") as HTMLButtonElement).type).toBe("button");
    ui.byId("esc").focus();
    expect(pressKeycap(ui, "esc", "ArrowRight")).toHaveBeenCalledOnce();
    expect(ui.doc.activeElement).toBe(ui.byId("f1"));
    expect(
        keys.filter((node) => node.tabIndex === 0).map((node) => node.id),
    ).toEqual(["f1"]);
    pressKeycap(ui, "f1", "ArrowDown");
    expect(ui.doc.activeElement).toBe(ui.byId("num1"));
    expect(ui.byId("num1").getAttribute("aria-pressed")).toBe("false");

    // A native button clicks on Enter/Space in a browser; emulate the
    // non-pointer activation in this DOM callback test.
    const old = ui.byId("num1");
    old.onclick!.call(old, {
        currentTarget: old,
        detail: 0,
    } as unknown as PointerEvent);
    const selected = ui.byId("num1");
    expect(selected).not.toBe(old);
    expect(ui.doc.activeElement).toBe(selected);
    expect(selected.getAttribute("aria-pressed")).toBe("true");
    keys = getKeys();
    expect(
        keys.filter((node) => node.tabIndex === 0).map((node) => node.id),
    ).toEqual(["num1"]);
    expect(ui.byId("keycode-selector")).toBeDefined();
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
    expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(2);
    expect(bridge.currentSession()).toBe(session);
});

it("skips protected Fn and leaves modified arrows alone", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    expect(ui.byId("fn").tagName).toBe("div");
    expect(ui.byId("fn").tabIndex).not.toBe(0);
    expect(ui.byId("fn").onkeydown).toBeUndefined();
    ui.byId("ralt").focus();
    pressKeycap(ui, "ralt", "ArrowRight");
    expect(ui.doc.activeElement).toBe(ui.byId("rctrl"));
    expect(
        pressKeycap(ui, "rctrl", "ArrowLeft", { altKey: true }),
    ).not.toHaveBeenCalled();
    expect(ui.doc.activeElement).toBe(ui.byId("rctrl"));
    pressKeycap(ui, "rctrl", "End");
    expect(ui.doc.activeElement).toBe(ui.byId("right"));
    pressKeycap(ui, "right", "Home");
    expect(ui.doc.activeElement).toBe(ui.byId("lctrl"));
    expect(ui.byId("fn").className).not.toContain("selected");
});

it("announces remaps without rebuilding on switch and leaves navigational arrows to active capture", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    await ui.loadProfile("keys: {enter: a, brightnessdown: b}");
    expect(ui.byId("enter").getAttribute("aria-label")).toContain(
        "Remapped: A",
    );
    expect(ui.byId("f1").getAttribute("aria-label")).toContain(
        "Alternate layer remapped: Brightness Down",
    );
    const enter = ui.byId("enter");
    changeLanguage(ui, "app-language", "ru");
    expect(ui.byId("enter")).toBe(enter);
    expect(enter.getAttribute("aria-label")).toContain("Переназначена: A");
    ui.select("enter");
    ui.click("⌨");
    ui.byId("enter").focus();
    expect(pressKeycap(ui, "enter", "ArrowLeft")).not.toHaveBeenCalled();
    expect(ui.doc.activeElement).toBe(ui.byId("enter"));
    ui.dispatchCapture("ArrowLeft");
    expect(ui.state.config.marshall()).toMatchObject({
        keys: { enter: { key: "left" } },
    });
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
    expect(ui.button("Запись").onclick).toBeNull();
});

function assignmentPicker(
    ui: ReturnType<typeof setup>,
    id = "keycode-selector",
) {
    const opener = ui.byId(id);
    opener.onclick!.call(opener, {
        currentTarget: opener,
    } as unknown as PointerEvent);
    const dialog = ui.latest(
        (node) =>
            node.tagName === "dialog" && node.className.includes("picker-card"),
    ) as HTMLDialogElement;
    const field = ui.latest(
        (node) => node.className === "picker-search",
    ) as HTMLInputElement;
    const groups = ui.latest((node) => node.className === "picker-groups")!;
    const resultGrids = () =>
        vi
            .mocked(groups.appendChild)
            .mock.calls.map(([child]) => child as HTMLElement)
            .filter((child) => child.className === "picker-grid");
    const filter = (query: string) => {
        vi.mocked(groups.appendChild).mockClear();
        field.value = query;
        field.oninput!.call(field, {} as InputEvent);
        return resultGrids().flatMap((grid) =>
            vi
                .mocked(grid.appendChild)
                .mock.calls.map(([child]) => child as HTMLButtonElement),
        );
    };
    return { opener, dialog, field, filter };
}

function pickerKey(control: HTMLElement, key: string) {
    const preventDefault = vi.fn();
    control.onkeydown!.call(control, {
        key,
        preventDefault,
    } as unknown as KeyboardEvent);
    return preventDefault;
}

it.each([false, true])(
    "chooses a non-first keycode and returns focus to the right row (alternate: %s)",
    async (alt) => {
        vi.useFakeTimers();
        const ui = setup();
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        const bridge = await import("../src/bridge.js");
        await ui.click("Connect keyboard");
        const session = bridge.currentSession();
        await ui.loadProfile(
            "keys: {f1: f1, brightnessdown: {raw: 4294967295}}\nmackeys: {f1: b}",
        );
        ui.select("f1");

        const id = alt ? "keycode-selector-alt" : "keycode-selector";
        const { opener, dialog, field, filter } = assignmentPicker(ui, id);
        expect(dialog.showModal).toHaveBeenCalledOnce();
        expect(dialog.getAttribute("aria-labelledby")).toBe(
            "keycode-picker-title",
        );
        expect(ui.doc.activeElement).toBe(field);
        const results = filter("f1");
        expect(results.length).toBeGreaterThan(1);
        expect(results[0]!.getAttribute("data-value")).toBe("f1");
        expect(results.filter((node) => node.tabIndex === 0)).toEqual([
            results[0],
        ]);
        expect(pickerKey(field, "ArrowDown")).toHaveBeenCalledOnce();
        expect(ui.doc.activeElement).toBe(results[0]);
        expect(pickerKey(results[0]!, "ArrowDown")).toHaveBeenCalledOnce();
        expect(ui.doc.activeElement).toBe(results[1]);
        expect(results.filter((node) => node.tabIndex === 0)).toEqual([
            results[1],
        ]);
        const chosen = results[1]!.getAttribute("data-value");
        expect(chosen).not.toBe("f1");
        // The browser's native Enter/Space activates this result button.
        expect(results[1]!.type).toBe("button");
        expect(pickerKey(results[1]!, "Enter")).not.toHaveBeenCalled();
        results[1]!.onclick!.call(results[1]!, {} as PointerEvent);

        expect(dialog.close).toHaveBeenCalledOnce();
        expect(ui.byId(id)).not.toBe(opener);
        expect(ui.doc.activeElement).toBe(ui.byId(id));
        expect(ui.byId(id).getAttribute("data-value")).toBe(chosen);
        expect(ui.state.config.marshall()).toEqual({
            keys: alt
                ? { f1: { key: "f1" }, brightnessdown: { key: chosen } }
                : { f1: { key: chosen }, brightnessdown: { raw: 4294967295 } },
            mackeys: { f1: { key: "b" } },
        });
        expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
        expect(bridge.currentSession()).toBe(session);
    },
);

it.each(["search", "result"])(
    "Escape from the picker %s preserves the draft and focuses its opener",
    async (where) => {
        vi.useFakeTimers();
        const ui = setup();
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        await ui.click("Connect keyboard");
        await ui.loadProfile("keys: {f1: esc, brightnessdown: {raw: 42}}");
        ui.select("f1");
        ui.click("Remove remap");
        const draft = structuredClone(ui.state.config.marshall());
        const { opener, dialog, field, filter } = assignmentPicker(
            ui,
            "keycode-selector-alt",
        );
        const noResults = filter("no-such-key-xyz");
        expect(noResults).toHaveLength(0);
        expect(pickerKey(field, "ArrowDown")).toHaveBeenCalledOnce();
        expect(ui.doc.activeElement).toBe(field);
        const empty = ui.latest((node) => node.className === "picker-empty")!;
        expect(empty.hidden).toBe(false);
        expect(empty.getAttribute("role")).toBe("status");
        expect(pickerKey(field, "Enter")).toHaveBeenCalledOnce();
        expect(dialog.close).not.toHaveBeenCalled();
        expect(ui.state.config.marshall()).toEqual(draft);
        if (where === "result") {
            const results = filter("f1");
            expect(empty.hidden).toBe(true);
            pickerKey(field, "ArrowDown");
            pickerKey(results[0]!, "ArrowDown");
            expect(ui.doc.activeElement).toBe(results[1]);
        } else {
            expect(ui.doc.activeElement).toBe(field);
        }
        // Escape bubbles to the dialog from either focused control.
        expect(pickerKey(dialog, "Escape")).toHaveBeenCalledOnce();
        expect(dialog.close).toHaveBeenCalledOnce();
        expect(ui.doc.activeElement).toBe(opener);
        expect(ui.state.config.marshall()).toEqual(draft);
        expect(ui.button("Undo removal")).toBeDefined();
        expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
    },
);

it("cancels existing capture on opening and rejects a picker invalidated by a mode change", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    await ui.loadProfile("keys: {f1: esc}");
    ui.select("f1");
    ui.click("⌨");
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    const draft = structuredClone(ui.state.config.marshall());
    const { dialog, filter } = assignmentPicker(ui);
    expect(ui.doc.removeEventListener).toHaveBeenCalledWith(
        "keydown",
        expect.any(Function),
        true,
    );
    const stale = filter("f10")[0]!;
    ui.click("Mac");
    expect(dialog.close).toHaveBeenCalledOnce();
    stale.onclick!.call(stale, {} as PointerEvent);
    expect(ui.state.config.marshall()).toEqual(draft);
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
});

it("keeps the existing backdrop cancel without dismissing on a drag from inside", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    ui.select("f1");
    const draft = structuredClone(ui.state.config.marshall());
    const { dialog, opener } = assignmentPicker(ui);
    dialog.getBoundingClientRect = () =>
        ({ left: 100, top: 100, right: 400, bottom: 400 }) as DOMRect;
    const pointer = (x: number, y: number) =>
        ({
            target: dialog,
            clientX: x,
            clientY: y,
            button: 0,
        }) as unknown as PointerEvent;
    dialog.onpointerdown!.call(dialog, pointer(200, 200));
    dialog.onclick!.call(dialog, pointer(90, 90));
    expect(dialog.close).not.toHaveBeenCalled();
    dialog.onpointerdown!.call(dialog, pointer(90, 90));
    dialog.onclick!.call(dialog, pointer(90, 90));
    expect(dialog.close).toHaveBeenCalledOnce();
    expect(ui.doc.activeElement).toBe(opener);
    expect(ui.state.config.marshall()).toEqual(draft);
});

it("uses the newly selected language after a pending YAML read without affecting the session", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const bridge = await import("../src/bridge.js");
    await ui.click("Connect keyboard");
    const session = bridge.currentSession();
    ui.click("Open");
    const field = ui.latest(
        (node) => node.getAttribute("aria-label") === "YAML profile file",
    ) as HTMLInputElement;
    let finish!: (text: string) => void;
    Object.assign(field, {
        files: [
            {
                text: () =>
                    new Promise<string>((resolve) => {
                        finish = resolve;
                    }),
            },
        ],
    });
    const pending = field.onchange!.call(field, {} as Event);
    changeLanguage(ui, "app-language", "ru");
    finish("keys: {capslock: esc}");
    await pending;
    expect(ui.state.config.marshall()).toEqual({
        keys: { capslock: { key: "esc" } },
        mackeys: {},
    });
    expect(
        ui.latest((node) => node.className === "toast success")!.textContent,
    ).toContain("Профиль загружен");
    expect(bridge.currentSession()).toBe(session);

    const downloader = vi
        .spyOn(URL, "createObjectURL")
        .mockReturnValue("blob:test");
    try {
        ui.click("Сохранить");
        const text = await (downloader.mock.calls[0]![0] as Blob).text();
        expect(parseYamlProfile(AIR75, text)).toEqual(
            ui.state.config.marshall(),
        );
        expect(
            ui.latest(
                (node) =>
                    node.tagName === "a" &&
                    (node as HTMLAnchorElement).download === "nuphy-legacy.yml",
            ),
        ).toBeDefined();
        expect(
            ui.latest((node) => node.className === "toast success")!
                .textContent,
        ).toBe("Запрошено скачивание YAML.");
    } finally {
        downloader.mockRestore();
    }
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
});

it("explains bad YAML in Russian without leaking the file excerpt or changing the draft", async () => {
    vi.useFakeTimers();
    const ui = setup();
    vi.stubGlobal("navigator", {
        language: "ru-RU",
        hid: ui.hid,
        clipboard: { writeText: vi.fn() },
    });
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Подключить клавиатуру");
    await ui.loadProfile("keys: {capslock: esc}");
    const draft = structuredClone(ui.state.config.marshall());
    await ui.loadProfile("keys: [PRIVATE_YAML_EXCERPT");
    expect(
        ui.latest((node) => node.textContent === "Некорректный файл YAML"),
    ).toBeDefined();
    expect(
        ui.latest(
            (node) =>
                node.textContent?.includes(
                    "Проверь синтаксис и отступы YAML",
                ) === true,
        ),
    ).toBeDefined();
    expect(
        ui.latest((node) =>
            [node.textContent, node.innerHTML, node.innerText].some((value) =>
                value?.includes("PRIVATE_YAML_EXCERPT"),
            ),
        ),
    ).toBeUndefined();
    expect(ui.button("Copy commands")).toBeUndefined();
    expect(ui.state.config.marshall()).toEqual(draft);
    ui.click("Закрыть");
    await ui.loadProfile("keys: {rbracket: esc}");
    expect(
        ui.latest(
            (node) =>
                node.textContent === "Как обозначены клавиши со скобками?",
        ),
    ).toBeDefined();
    expect(ui.state.config.marshall()).toEqual(draft);
    ui.click("Старый Nupsi");
    expect(ui.state.config.marshall()).toEqual({
        keys: { lbracket: { key: "esc" } },
        mackeys: {},
    });
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
});

it("reports file read and snapshot validation outcomes in Russian without HID or an error path", async () => {
    vi.useFakeTimers();
    const ui = setup();
    vi.stubGlobal("navigator", { language: "ru-RU" });
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const check = () => {
        ui.click("Проверить снимок");
        return ui.latest(
            (node) => node.getAttribute("aria-label") === "Файл снимка JSON",
        ) as HTMLInputElement;
    };
    const valid = await serializeSnapshot(
        await createSnapshot(AIR75.defaultKeymap.win, AIR75.defaultKeymap.mac),
    );
    const input = check();
    Object.assign(input, { files: [{ text: async () => valid }] });
    await input.onchange!.call(input, {} as Event);
    expect(
        ui.latest((node) => node.className === "toast success")!.textContent,
    ).toContain("Состояние клавиатуры не проверено");
    const damaged = check();
    const obj = JSON.parse(valid);
    obj.sha256 = "0".repeat(64);
    Object.assign(damaged, {
        files: [{ text: async () => JSON.stringify(obj) }],
    });
    await damaged.onchange!.call(damaged, {} as Event);
    expect(
        ui.latest((node) => node.textContent === "Не удалось проверить снимок"),
    ).toBeDefined();
    expect(
        ui.latest(
            (node) =>
                node.textContent?.includes(
                    "Контрольная сумма снимка не совпадает",
                ) === true,
        ),
    ).toBeDefined();
    ui.click("Закрыть");
    const unreadable = check();
    Object.assign(unreadable, {
        files: [
            {
                text: async () => {
                    throw new Error("/tmp/PRIVATE_SNAPSHOT_ID");
                },
            },
        ],
    });
    await unreadable.onchange!.call(unreadable, {} as Event);
    expect(
        ui.latest(
            (node) =>
                node.textContent?.includes("PRIVATE_SNAPSHOT_ID") === true,
        ),
    ).toBeUndefined();
    expect(
        ui.latest(
            (node) =>
                node.textContent?.includes("Снимок не удалось прочитать") ===
                true,
        ),
    ).toBeDefined();
    expect(ui.hid.requestDevice).not.toHaveBeenCalled();
    expect(ui.a.sendFeatureReport).not.toHaveBeenCalled();
});

it("localizes preset descriptions live and applies the same option ID without losing focus", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    await ui.loadProfile("keys: {capslock: esc}");
    const original = structuredClone(ui.state.config.marshall());
    ui.click("Presets");
    const option = () =>
        ui.latest(
            (node) =>
                node.getAttribute("data-preset-option") === "cmd-position",
        )!;
    const old = option();
    old.focus();
    expect(old.textContent).toBe("Next to space (⌘ position)");
    changeLanguage(ui, "app-language", "ru");
    expect(option()).toBe(old);
    expect(old.textContent).toBe("Рядом с пробелом (позиция ⌘)");
    expect(ui.doc.activeElement).toBe(old);
    expect(ui.state.config.marshall()).toEqual(original);
    old.onclick!.call(old, {} as PointerEvent);
    expect(option()).not.toBe(old);
    expect(ui.doc.activeElement).toBe(option());
    expect(option().getAttribute("aria-pressed")).toBe("true");
    expect(ui.state.config.marshall()).toEqual({
        keys: {
            capslock: { key: "esc" },
            lalt: { key: "lctrl" },
            lctrl: { key: "lalt" },
        },
        mackeys: {},
    });
    expect(
        ui.latest(
            (node) =>
                node.className === "preset-detail" &&
                node.textContent?.includes("Alt переходит") === true,
        ),
    ).toBeDefined();
    ui.click("Закрыть");
    expect(ui.doc.activeElement).toBe(ui.byId("presets-opener"));
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
});

it("keeps an already-open preset from changing a draft after device-session loss", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    await ui.loadProfile("keys: {capslock: esc}");
    const draft = structuredClone(ui.state.config.marshall());
    ui.click("Presets");
    const stale = ui.latest(
        (node) => node.getAttribute("data-preset-option") === "cmd-position",
    )!;
    ui.disconnect();
    stale.onclick!.call(stale, {} as PointerEvent);
    expect(ui.state.config.marshall()).toEqual(draft);
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
});

it("provides Russian descriptions for every stable preset group and option ID", async () => {
    // @ts-expect-error Preset data and UI copy are JavaScript.
    const { PRESET_GROUPS } = await import("../src/presets.js");
    // @ts-expect-error Preset data and UI copy are JavaScript.
    const { presetCopy } = await import("../src/presetCopy.js");
    expect(PRESET_GROUPS).toHaveLength(7);
    let options = 0;
    for (const group of PRESET_GROUPS) {
        expect(presetCopy(group).hint[1]).toMatch(/[А-Яа-яЁё]/);
        for (const option of group.options) {
            options++;
            expect(presetCopy(group, option).hint[1]).toMatch(/[А-Яа-яЁё]/);
        }
    }
    expect(options).toBe(31);
});

it.each(["keys: null", "mackeys: null", "", "{}"])(
    "does not turn null or omitted YAML sections into an empty replacement map (%s)",
    async (original) => {
        vi.useFakeTimers();
        const ui = setup();
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        await ui.click("Connect keyboard");
        await ui.loadProfile(original);
        const download = vi
            .spyOn(URL, "createObjectURL")
            .mockReturnValue("blob:test");
        try {
            const save = async () => {
                ui.click("Save");
                return (
                    await (download.mock.lastCall![0] as Blob).text()
                ).trim();
            };
            expect(await save()).toBe("{}");
            ui.select("capslock");
            ui.capture("Escape");
            const edited = await save();
            expect(edited).toContain("keys:");
            expect(edited).toContain("capslock:");
            expect(edited).not.toContain("mackeys:");
            ui.select("editor-reset");
            expect(await save()).toBe("{}");
            ui.select("editor-reset");
            expect(await save()).toBe(edited);
            const oneMode = await save();
            await ui.loadProfile(oneMode);
            expect(await save()).toBe(edited);
            ui.select("capslock");
            ui.select("editor-reset");
            expect(await save()).toBe("{}");
        } finally {
            download.mockRestore();
        }
        expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
        expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(2);
    },
);

it("preserves an imported empty mode through Save, reopen, presets and removing the last assignment", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    await ui.loadProfile("keys: null\nmackeys: {}");
    const download = vi
        .spyOn(URL, "createObjectURL")
        .mockReturnValue("blob:test");
    try {
        const save = async () => {
            ui.click("Save");
            return (await (download.mock.lastCall![0] as Blob).text()).trim();
        };
        const empty = await save();
        expect(empty).toBe("mackeys: {}");
        await ui.loadProfile(empty);
        ui.click("Presets");
        const noChange = ui.latest(
            (node) =>
                node.getAttribute("data-preset-option") === "f-keys-first",
        )!;
        noChange.onclick!.call(noChange, {} as PointerEvent);
        ui.click("Close");
        expect(await save()).toBe(empty);
        ui.click("Mac");
        ui.select("capslock");
        ui.capture("Escape");
        expect(await save()).toContain("capslock:");
        ui.select("editor-reset");
        expect(await save()).toBe(empty);
        ui.select("editor-reset");
        expect(await save()).toContain("capslock:");
        ui.click("Revert");
        // Use the actual initial maps again, not stale import metadata.
        expect(await save()).not.toContain("mackeys: {}");
        expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
    } finally {
        download.mockRestore();
    }
});

it.each(["en", "ru"])(
    "reports protected Fn in Merge without an applicable diff or any HID access (%s)",
    async (locale) => {
        const ui = setup();
        vi.stubGlobal("navigator", { language: locale, hid: ui.hid });
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        const ru = locale === "ru";
        ui.click(ru ? "Предпросмотр изменений" : "Preview changes");
        const json = ui.latest(
            (node) => (node as HTMLInputElement).accept === ".json",
        )!;
        const yaml = ui.latest(
            (node) => (node as HTMLInputElement).accept === ".yml,.yaml",
        )!;
        const snapshot = await serializeSnapshot(
            await createSnapshot(
                AIR75.defaultKeymap.win,
                AIR75.defaultKeymap.mac,
            ),
        );
        Object.assign(json, { files: [{ text: async () => snapshot }] });
        Object.assign(yaml, {
            files: [{ text: async () => "keys: {fn: esc, capslock: a}" }],
        });
        await ui.click(ru ? "Сравнить файлы" : "Compare files");
        expect(
            ui.latest((n) => n.className === "snapshot-preview-results")
                ?.textContent,
        ).toContain(ru ? "Fn в разделе «keys» защищена" : "Fn is protected");
        expect(
            ui.latest((n) => n.textContent === "Windows (2)"),
        ).toBeUndefined();
        expect(
            ui.latest((n) => n.textContent === "Windows (1)"),
        ).toBeUndefined();
        expect(ui.hid.requestDevice).not.toHaveBeenCalled();
        expect(ui.a.sendFeatureReport).not.toHaveBeenCalled();
    },
);

it("keeps the fresh device draft separate from two-section remap exports", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const macReport = new Uint8Array(1032);
    macReport[0] = 6;
    macReport.set(serializeKeymapWords(AIR75.defaultKeymap.mac), 8);
    const mac = new DataView(macReport.buffer);
    for (let i = 0; i < 2; i++) {
        ui.a.receiveFeatureReport
            .mockResolvedValueOnce(ui.response)
            .mockResolvedValueOnce(mac);
    }
    await ui.click("Connect keyboard");
    const download = vi
        .spyOn(URL, "createObjectURL")
        .mockReturnValue("blob:test");
    try {
        ui.click("Save");
        await ui.loadProfile("mackeys: {}");
        expect(ui.button("Revert").disabled).toBe(false);
        expect(
            ui.latest((node) => node.className === "sync-status")?.textContent,
        ).toBe("Read-only · YAML exports may be incomplete");
        ui.click("Revert");
        expect(ui.button("Revert").disabled).toBe(true);
        ui.click("Save");
        expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
        await ui.click("Export remaps");
        const [initial, reverted, exported] = await Promise.all(
            download.mock.calls.map(([blob]) => (blob as Blob).text()),
        );
        expect(initial?.trim()).toBe("{}");
        expect(reverted).toBe(initial);
        expect(exported?.trim()).toBe("keys: {}\nmackeys: {}");
        expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(4);
        expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(4);
    } finally {
        download.mockRestore();
    }
});

it.each([
    ["en", "", "Fn is protected", "Save"],
    [
        "ru",
        "keys: {fn: {raw: 0}}\nmackeys: {fn: {raw: 4294967295}}",
        "Клавиша Fn защищена",
        "Сохранить",
    ],
])(
    "keeps Fn read-only in both modes despite repeated clicks or imported raw values (%s)",
    async (locale, profile, hint, saveLabel) => {
        vi.useFakeTimers();
        const ui = setup();
        vi.stubGlobal("navigator", { language: locale, hid: ui.hid });
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        await ui.click(
            locale === "ru" ? "Подключить клавиатуру" : "Connect keyboard",
        );
        await ui.loadProfile(profile);
        const draft = parseYamlProfile(AIR75, profile);
        for (const mode of ["Windows", "Mac"]) {
            ui.click(mode);
            for (let i = 0; i < 7; i++) ui.select("fn");
            expect(
                ui.latest((node) => node.className === "editor-hint card")
                    ?.textContent,
            ).toContain(hint);
            expect(ui.byId("fn").className).toContain("selected");
            expect(ui.byId("keycode-selector")).toBeUndefined();
            expect(ui.byId("editor-reset")).toBeUndefined();
            expect(ui.button("⌨")).toBeUndefined();
            expect(ui.state.config.marshall()).toEqual(draft);
        }
        const download = vi
            .spyOn(URL, "createObjectURL")
            .mockReturnValue("blob:test");
        try {
            ui.click(saveLabel);
            const text = await (download.mock.lastCall![0] as Blob).text();
            expect(parseYamlProfile(AIR75, text)).toEqual(draft);
        } finally {
            download.mockRestore();
        }
        expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
        expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(2);
        expect(ui.button(locale === "ru" ? "Запись" : "Write").disabled).toBe(
            true,
        );
    },
);
