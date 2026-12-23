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
    function element(
        tagName: string,
        namespaceURI = "http://www.w3.org/1999/xhtml",
    ) {
        const attrs = new Map<string, string>();
        const css = new Map<string, string>();
        const dataAttr = (name: string) =>
            "data-" + name.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
        const node = {
            tagName,
            className: "",
            namespaceURI,
            dataset: new Proxy(
                {},
                {
                    get: (_, k: string) => attrs.get(dataAttr(k)),
                    set: (_, k: string, v: string) => {
                        attrs.set(dataAttr(k), String(v));
                        return true;
                    },
                },
            ),
            ...(tagName === "input" ? { value: "" } : {}),
            style: {
                setProperty(name: string, value: string) {
                    css.set(name, String(value));
                },
                getPropertyValue: (name: string) => css.get(name) ?? "",
            },
            // Allocate spies only for methods actually used by an element.
            // Vitest retains each spy; a decorative 84-key board is never focused.
            get focus() {
                const action = vi.fn(() => {
                    focused = node;
                    node.onfocus?.call(node, {
                        currentTarget: node,
                    } as unknown as FocusEvent);
                });
                Object.defineProperty(node, "focus", { value: action });
                return action;
            },
            appendChild: vi.fn(),
            append: vi.fn(),
            setAttribute: (name: string, value: string) =>
                attrs.set(name, value),
            getAttribute: (name: string) => attrs.get(name) ?? null,
            removeAttribute: (name: string) => attrs.delete(name),
            classList: {
                add(...names: string[]) {
                    const classes = new Set(
                        node.className.split(/\s+/).filter(Boolean),
                    );
                    for (const name of names) classes.add(name);
                    node.className = [...classes].join(" ");
                },
                remove(...names: string[]) {
                    node.className = node.className
                        .split(/\s+/)
                        .filter((name) => name && !names.includes(name))
                        .join(" ");
                },
                toggle(name: string) {
                    const classes = new Set(node.className.split(" "));
                    if (!classes.delete(name)) classes.add(name);
                    node.className = [...classes].join(" ");
                },
            },
            get click() {
                const action = vi.fn();
                Object.defineProperty(node, "click", { value: action });
                return action;
            },
            get remove() {
                const action = vi.fn();
                Object.defineProperty(node, "remove", { value: action });
                return action;
            },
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
    const dispatchCapture = (code: string, target = focused) => {
        const event = {
            code,
            target,
            preventDefault: vi.fn(),
            stopPropagation: vi.fn(),
        };
        keydown(event);
        return event;
    };
    const capture = (code: string) => {
        select("editor-capture");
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
        createElementNS: (ns: string, tag: string) => element(tag, ns),
        createTextNode: (text: string) => text,
        querySelector: (selector: string) =>
            selector.startsWith("#")
                ? byId(selector.slice(1))
                : latest((n) =>
                      n.className?.split(" ").includes(selector.slice(1)),
                  ),
    };
    const state = {
        addEventListener: vi.fn(),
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
            button("Импорт YAML")?.textContent === "Импорт YAML"
                ? "Импорт YAML"
                : "Import YAML",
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
        nodes,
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
    ui.click("Import YAML");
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
        ui.click("Download YAML profile");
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
    ui.click("Import YAML");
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
        "Restore Backlight Down: Backlight Down",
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
        ui.click("Download YAML profile");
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
    ui.select("editor-reset"); // Even if invoked directly despite disabled.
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
    ui.select("editor-reset");
    const oldUndo = ui.byId("editor-reset");
    expect(oldUndo.innerHTML).toBe("Отменить удаление");
    ui.capture("KeyA");
    expect(ui.byId("editor-reset").innerHTML).toBe("Вернуть Caps Lock");
    // Same key and session: the draft edit itself must invalidate the handle.
    oldUndo.onclick!.call(oldUndo, {} as PointerEvent);
    expect(ui.state.config.marshall()).toEqual({
        keys: { capslock: { key: "a" }, fn: { raw: 42 } },
        mackeys: {},
    });

    ui.select("editor-reset");
    const preImportUndo = ui.byId("editor-reset");
    await ui.loadProfile("keys: {capslock: b}");
    ui.select("capslock");
    ui.select("editor-reset");
    preImportUndo.onclick!.call(preImportUndo, {} as PointerEvent);
    expect(ui.state.config.marshall()).toEqual({ keys: {}, mackeys: {} });
    ui.click("Отменить удаление");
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

it.each([
    ["en", "Check RGB report sizes", "RGB report size summary", "Copy report"],
    [
        "ru",
        "Проверить размеры RGB",
        "Сводка размеров RGB-отчётов",
        "Скопировать отчёт",
    ],
])(
    "compares RGB metadata in %s without another HID action or automatic sharing",
    async (language, open, aria, copy) => {
        const ui = setup();
        const getCollections = vi.fn(() => [
            {
                usagePage: 0xff00,
                usage: 1,
                children: [],
                featureReports: [
                    {
                        reportId: 5,
                        items: [
                            {
                                reportSize: 8,
                                reportCount: 5,
                                strings: ["private descriptor field"],
                            },
                        ],
                    },
                    {
                        reportId: 6,
                        items: [{ reportSize: 8, reportCount: 1024 }],
                    },
                ],
            },
        ]);
        Object.defineProperty(ui.a, "collections", { get: getCollections });
        const writeText = vi.fn();
        vi.stubGlobal("navigator", {
            language,
            hid: ui.hid,
            clipboard: { writeText },
        });
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        expect(getCollections).not.toHaveBeenCalled();
        expect(ui.button(open)).toBeUndefined();
        await ui.click(
            language === "ru" ? "Подключить клавиатуру" : "Connect keyboard",
        );
        getCollections.mockClear();
        ui.click(open);
        const field = ui.latest(
            (n) => n.getAttribute("aria-label") === aria,
        ) as HTMLTextAreaElement;
        expect(field.readOnly).toBe(true);
        expect(getCollections).toHaveBeenCalledTimes(1);
        const ru = language === "ru";
        expect(
            ui.latest((n) => n.tagName === "caption")?.textContent,
        ).toContain(ru ? "без ID" : "excluding the report ID");
        expect(
            ui.nodes
                .filter((n) => n.tagName === "td")
                .slice(-6)
                .map((n) => n.textContent),
        ).toEqual([
            "5",
            "5",
            ru ? "Размеры совпадают" : "Sizes match",
            "1024",
            "1031",
            ru ? "Приложению нужно больше" : "App expects more",
        ]);
        expect(JSON.parse(field.value)).toEqual({
            format: "air75-rgb-report-sizes-v1",
            scope: "browser-visible-feature-metadata",
            acceptance: "unverified",
            reports: [
                {
                    reportId: 5,
                    appPayloadBytes: [5],
                    visiblePayloadBytes: 5,
                    comparison: "matches-visible",
                },
                {
                    reportId: 6,
                    appPayloadBytes: [1031],
                    visiblePayloadBytes: 1024,
                    comparison: "exceeds-visible",
                },
            ],
        });
        expect(writeText).not.toHaveBeenCalled();
        await ui.click(copy);
        expect(writeText).toHaveBeenCalledExactlyOnceWith(field.value);
        expect(ui.hid.getDevices).not.toHaveBeenCalled();
        expect(ui.hid.requestDevice).toHaveBeenCalledTimes(1);
        for (const method of [
            "open",
            "close",
            "sendFeatureReport",
            "receiveFeatureReport",
        ] as const)
            expect(ui.a[method]).toHaveBeenCalledTimes(2); // only the existing connect reads
        expect(
            ui.button(language === "ru" ? "Запись" : "Write").onclick,
        ).toBeNull();
    },
);

it.each(["en", "ru"])(
    "shows unavailable or conflicting RGB lengths without guessing in %s",
    async (language) => {
        const ui = setup();
        vi.stubGlobal("navigator", { language, hid: ui.hid });
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        const ru = language === "ru";
        await ui.click(ru ? "Подключить клавиатуру" : "Connect keyboard");
        const reports: unknown[] = [];
        Object.defineProperty(ui.a, "collections", {
            value: [{ children: [], featureReports: reports }],
        });
        const check = (cells: string[]) => {
            ui.click(ru ? "Проверить размеры RGB" : "Check RGB report sizes");
            expect(
                ui.nodes
                    .filter((n) => n.tagName === "td")
                    .slice(-6)
                    .map((n) => n.textContent),
            ).toEqual(cells);
            const field = ui.latest(
                (n) => n.className === "read-diagnostic-report",
            ) as HTMLTextAreaElement;
            expect(JSON.parse(field.value).acceptance).toBe("unverified");
            (
                ui.latest((n) => n.tagName === "dialog") as HTMLDialogElement
            ).close();
        };
        const longer = {
            reportId: 5,
            items: [{ reportSize: 8, reportCount: 6 }],
        };
        reports.push(longer);
        check([
            "6",
            "5",
            ru ? "Приложению нужно меньше" : "App expects less",
            "—",
            "1031",
            ru ? "Нет в списке" : "Report not listed",
        ]);
        reports.push(longer, { reportId: 6, items: [] });
        check([
            "—",
            "5",
            ru ? "Данные неоднозначны" : "Ambiguous data",
            "—",
            "1031",
            ru ? "Размер неизвестен" : "Size unknown",
        ]);
        expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
        expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(2);
    },
);

it("dismisses only an uninterrupted primary backdrop click, once", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    ui.click("Air75 V1 Guide");
    const guide = ui.latest((n) => n.tagName === "dialog") as HTMLDialogElement;
    Object.assign(guide, {
        getBoundingClientRect: () => ({
            left: 10,
            top: 10,
            right: 90,
            bottom: 90,
        }),
    });
    const outside = {
        target: guide,
        button: 0,
        isPrimary: true,
        pointerId: 1,
        clientX: 4,
        clientY: 35,
    } as unknown as PointerEvent;
    const padding = { ...outside, clientX: 11 } as PointerEvent;
    const down = (e: PointerEvent) => guide.onpointerdown!.call(guide, e);
    const click = (e: PointerEvent) => guide.onclick!.call(guide, e);
    down(padding);
    click(padding);
    down(padding);
    click(outside);
    down(outside);
    click(padding);
    down(outside);
    guide.onpointercancel!.call(guide, outside);
    click(outside);
    down(outside);
    click({ ...outside, pointerId: 2 } as PointerEvent);
    expect(guide.close).not.toHaveBeenCalled();
    down(outside);
    click(outside);
    guide.oncancel!.call(guide, {
        preventDefault: vi.fn(),
    } as unknown as Event);
    expect(guide.close).toHaveBeenCalledOnce();
    expect(ui.hid.requestDevice).not.toHaveBeenCalled();
});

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
        expect(ui.byId("air75-guide-language")).toBeUndefined();
        expect(
            ui.nodes.filter((n) => n.className === "ui-language"),
        ).toHaveLength(1);
        expect(
            ui.nodes.filter((n) => n.getAttribute("data-theme-toggle") === ""),
        ).toHaveLength(1);
        expect(
            ui.latest((n) => n.textContent === "×")?.getAttribute("aria-label"),
        ).toBe(language === "ru" ? "Закрыть справочник" : "Close guide");
        expect(guide.showModal).toHaveBeenCalledOnce();
        expect(guide.getAttribute("aria-labelledby")).toBe("air75-guide-title");
        expect(filter.focus).toHaveBeenCalledOnce();
        expect(ui.byId("air75-guide-title").textContent).toBe(
            guideTitle(language),
        );
        expect(ui.byId("air75-guide-scope").textContent).toMatch(/V2, V3/);
        expect(status.textContent).toBe(
            language === "ru" ? "Показано 24 из 24" : "24 of 24 entries",
        );
        const source = ui.latest(
            (node) =>
                node.tagName === "a" &&
                (node as HTMLAnchorElement).href?.includes(
                    "NuPhy_Air75_Quick_Guide.pdf",
                ),
        ) as HTMLAnchorElement;
        const warning = ui.latest((n) => n.className === "air75-guide-warning");
        expect(warning?.textContent).toBe(
            language === "ru"
                ? "Внимание: настройки будут сброшены"
                : "Warning: resets your settings",
        );
        expect(source.rel).toBe("noopener noreferrer");
        expect(source.target).toBe("_blank");

        const queries: [string, string[]][] = [
            ["сон", ["sleep-off", "sleep-on"]],
            ["SLEEP", ["sleep-off", "sleep-on"]],
            ...["заряд", "батарея", "battery"].map((q): [string, string[]] => [
                q,
                ["battery-check", "battery-indicator", "battery-indicator-off"],
            ]),
            ...["боковая подсветка", "sidelight"].map(
                (q): [string, string[]] => [
                    q,
                    [
                        "sidelight-effect",
                        "sidelight-color",
                        "sidelight-brightness",
                    ],
                ],
            ),
            ...["скриншот", "screenshot"].map((q): [string, string[]] => [
                q,
                ["screenshot", "screenshot-win", "screenshot-mac-full"],
            ]),
            ["сброс", ["factory-reset"]],
            ["reset", ["factory-reset"]],
            ["блютуз", ["bluetooth"]],
            ["яркость fn", ["backlight-brightness", "sidelight-brightness"]],
            [
                "fn + brightness",
                ["backlight-brightness", "sidelight-brightness"],
            ],
            ["приемник", ["receiver"]],
            ["приёмник", ["receiver"]],
            ["Fn+4", ["receiver"]],
            ["Fn + 4", ["receiver"]],
        ];
        const results = ui.byId("air75-guide-results");
        for (const [query, expected] of queries) {
            vi.mocked(results.appendChild).mockClear();
            filter.value = query;
            filter.oninput!.call(filter, {} as InputEvent);
            const visible = ui.nodes
                .filter((n) => n.getAttribute("data-guide-entry") && !n.hidden)
                .map((n) => n.getAttribute("data-guide-entry"));
            expect(visible, query).toEqual(expect.arrayContaining(expected));
            if (/^fn|^яркость|^сон$|^SLEEP$/i.test(query))
                expect(visible).toHaveLength(expected.length);
            if (query === "заряд") {
                const first = vi
                    .mocked(results.appendChild)
                    .mock.calls.map(([group]) => group as HTMLElement)
                    .find((group) => !group.hidden);
                expect(first?.getAttribute("data-guide-section")).toBe("6");
            }
        }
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

// Values are typed into Search, never sent to a keyboard. Treat the visible
// IDs as an exact oracle (not just "contains the right result").
it.each(["en", "ru"] as const)(
    "matches exact Air75 shortcut searches in %s",
    async (language) => {
        const ui = setup();
        vi.stubGlobal("navigator", { language });
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        ui.click(guideTitle(language));
        const filter = ui.byId("air75-guide-search") as HTMLInputElement;
        const section = ui.byId("air75-guide-section") as HTMLSelectElement;
        const status = ui.byId("air75-guide-status");
        const visible = () =>
            ui.nodes
                .filter((n) => n.getAttribute("data-guide-entry") && !n.hidden)
                .map((n) => n.getAttribute("data-guide-entry"));
        const search = (query: string) => {
            filter.value = query;
            filter.oninput!.call(filter, {} as InputEvent);
        };
        const cases: [string[], string[]][] = [
            [
                ["Fn+", "fn + "],
                [
                    "bluetooth",
                    "receiver",
                    "backlight-effect",
                    "backlight-color",
                    "backlight-brightness",
                    "sidelight-effect",
                    "sidelight-color",
                    "sidelight-brightness",
                    "battery-check",
                    "battery-indicator",
                    "battery-indicator-off",
                    "screenshot-mac-full",
                    "sleep-off",
                    "sleep-on",
                    "factory-reset",
                ],
            ],
            // Fn+Tab used to be rejected. It prefixes three full shortcuts,
            // so display those cards without inventing a two-key action.
            [
                ["Fn+T", "Fn+Ta", "Fn+Tab", "Fn+Tab+", " FN + tA "],
                ["sleep-off", "sleep-on", "factory-reset"],
            ],
            [["Fn+Tab+S", "fn + tab + s", "s+FN+TAB"], ["sleep-off"]],
            [["Fn+Tab+W", "FN + TAB + W"], ["sleep-on"]],
            [["Fn+Tab+R"], ["factory-reset"]],
            [
                [
                    "Fn+Tab+Q",
                    "Fn+Ta+S",
                    "Fn+Ta+R",
                    "Fn+Tab+W+S",
                    "Fn+Shift+?",
                    "Fn+Space",
                    "Fn+пробел",
                    "Fn+Tab+ArrowLeft",
                    "Win+C",
                    "Fn+1+2",
                    "Fn+1/2",
                    "Fn++4",
                    "Fn+Tab++",
                    "Fn+4+",
                    "Fn+Fn+",
                    "Fn+Tab+Tab",
                    "Fn+Tab+W+",
                ],
                [],
            ],
            [["Fn+←", "Fn+Left", "Fn + ArrowLeft"], ["backlight-effect"]],
            [["Fn+→"], ["backlight-color"]],
            [["Fn+↑", "Fn+↓", "Fn + ↑ / ↓"], ["backlight-brightness"]],
            [
                ["Fn+?+←", "Fn+/+←", "Fn+?/+←", "Fn + ? / + ←"],
                ["sidelight-effect"],
            ],
            [["Fn+?+→"], ["sidelight-color"]],
            [["Fn+?+↑", "Fn+?+↓", "Fn + ? + ↑ / ↓"], ["sidelight-brightness"]],
            [
                ["Fn+1", "Fn+2", "Fn+3", "Fn + 1 / 2 / 3", "FN+1/2/3"],
                ["bluetooth"],
            ],
            [["Fn+4", "Fn + 4"], ["receiver"]],
            [["Fn+✂"], ["screenshot-mac-full"]],
            [["Fn + ]"], ["battery-indicator"]],
            [["Fn+|"], ["battery-check", "battery-indicator-off"]],
            [
                ["сон", "sleep"],
                ["sleep-off", "sleep-on"],
            ],
            [
                ["яркость fn", "fn + brightness"],
                ["backlight-brightness", "sidelight-brightness"],
            ],
        ];
        for (const [queries, expected] of cases) {
            for (const query of queries) {
                search(query);
                expect.soft(visible(), query).toEqual(expected);
            }
        }
        search("Fn+Tab+");
        section.value = "8";
        section.onchange!.call(section, {} as Event);
        expect(visible()).toEqual(["sleep-off", "sleep-on"]);
        expect(ui.byId("air75-guide-sequence").textContent).toMatch(
            /^Fn \+ Tab \+ [SW]$/,
        );
        // A section filter is an intersection; switching the locale must not
        // discard the filter, the input or the empty-result state.
        search("Fn+Tab+R");
        section.value = "8";
        section.onchange!.call(section, {} as Event);
        expect.soft(visible()).toEqual([]);
        const next = language === "en" ? "ru" : "en";
        changeLanguage(ui, "app-language", next);
        expect(filter.value).toBe("Fn+Tab+R");
        expect(section.value).toBe("8");
        expect.soft(visible()).toEqual([]);
        expect
            .soft(status.textContent)
            .toBe(next === "ru" ? "Ничего не найдено." : "No matches.");
        section.value = "all";
        section.onchange!.call(section, {} as Event);
        expect.soft(visible()).toEqual(["factory-reset"]);
        changeLanguage(ui, "app-language", language);
        expect(filter.value).toBe("Fn+Tab+R");
        expect.soft(visible()).toEqual(["factory-reset"]);
        const warning = ui.latest((n) => n.className === "air75-guide-warning");
        expect(warning?.textContent).toBe(
            language === "ru"
                ? "Внимание: настройки будут сброшены"
                : "Warning: resets your settings",
        );
    },
);

it("shows the Air75 guide through the connected toolbar without touching HID or the draft", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard"); // Fake hardware only.
    await ui.loadProfile("keys: {capslock: esc}");
    ui.click("Mac");
    const state = ui.state as typeof ui.state & { mode: string };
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
    input.value = "Fn+4";
    input.oninput!.call(input, {} as InputEvent);
    expect(ui.byId("air75-guide-status").textContent).toBe("1 of 24 entries");
    changeLanguage(ui, "app-language", "ru");
    expect(state.mode).toBe("mac");
    changeLanguage(ui, "app-language", "en");
    const close = ui.latest(
        (node) =>
            node.tagName === "button" &&
            node.getAttribute("aria-label") === "Close guide",
    )!;
    close.onclick!.call(close, {} as PointerEvent);
    expect(opener.focus).toHaveBeenCalledOnce();
    expect(ui.state.config.marshall()).toEqual(original);
    expect(state.mode).toBe("mac");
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
    expect(ui.byId("air75-guide-status").textContent).toBe("2 of 24 entries");
    const row = ui.latest(
        (node) =>
            node.getAttribute("data-guide-entry") === "backlight-brightness",
    )!;
    const section = ui.byId("air75-guide-section") as HTMLSelectElement;
    section.value = "4";
    section.onchange!.call(section, {} as Event);
    const results = ui.byId("air75-guide-results");
    results.scrollTop = 108;
    Object.assign(results, {
        getBoundingClientRect: () => ({ top: 30 }),
        querySelectorAll: () => [row],
    });
    Object.assign(row, {
        getBoundingClientRect: () => ({
            top: dialog.lang === "ru" ? 37 : 27,
            bottom: 110,
        }),
    });
    const control = filter;
    control.focus();

    changeLanguage(ui, "app-language", "ru");
    expect(ui.doc.activeElement).toBe(control);
    expect(ui.byId("air75-guide-search")).toBe(filter);
    expect(filter.value).toBe("fn + brightness");
    expect(ui.byId("air75-guide-title").textContent).toBe(
        "Справочник Air75 V1",
    );
    expect(ui.byId("air75-guide-status").textContent).toBe("Показано 1 из 24");
    expect(section.value).toBe("4");
    expect(results.scrollTop).toBe(118);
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
    ui.select("editor-reset");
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
    expect(ui.button("Отменить удаление")).toBe(undo);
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
    ui.select("editor-capture");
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
        ui.select("editor-reset");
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
    ui.select("editor-capture");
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
    ui.click("Import YAML");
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
        ui.click("Скачать профиль YAML");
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
                ui.click("Download YAML profile");
                return (
                    await (download.mock.lastCall![0] as Blob).text()
                ).trim();
            };
            expect(await save()).toBe("{}");
            ui.select("capslock");
            const esc = assignmentPicker(ui).filter("0x29000000")[0]!;
            esc.onclick!.call(esc, {} as PointerEvent);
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
            ui.click("Download YAML profile");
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
        const esc = assignmentPicker(ui).filter("0x29000000")[0]!;
        esc.onclick!.call(esc, {} as PointerEvent);
        expect(await save()).toContain("capslock:");
        ui.select("editor-reset");
        expect(await save()).toBe(empty);
        ui.select("editor-reset");
        expect(await save()).toContain("capslock:");
        ui.select("editor-undo-all");
        ui.select("editor-confirm-undo-all");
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
        ui.click("Download YAML profile");
        await ui.loadProfile("mackeys: {}");
        expect(ui.button("Undo all edits").disabled).toBe(false);
        expect(
            ui.latest((node) => node.className === "sync-status")?.textContent,
        ).toBe("Local changes: 0");
        ui.select("editor-undo-all");
        ui.select("editor-confirm-undo-all");
        expect(ui.button("Undo all edits").disabled).toBe(true);
        ui.click("Download YAML profile");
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
    ["en", "", "Fn is protected", "Download YAML profile"],
    [
        "ru",
        "keys: {fn: {raw: 0}}\nmackeys: {fn: {raw: 4294967295}}",
        "Клавиша Fn защищена",
        "Скачать профиль YAML",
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

it("remembers only an explicit valid locale and restores it before the browser default", async () => {
    const key = "nuphy-legacy.ui-language";
    const data = new Map<string, string>();
    const storage = {
        getItem: vi.fn((k: string) => data.get(k) ?? null),
        setItem: vi.fn((k: string, v: string) => data.set(k, v)),
    };
    const start = async (browser?: string) => {
        vi.resetModules();
        const ui = setup();
        Object.assign(ui.state, { localStorage: storage });
        vi.stubGlobal("navigator", { language: browser });
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        return ui;
    };
    let ui = await start("ru-RU");
    expect(ui.doc.documentElement.lang).toBe("ru");
    expect(storage.setItem).not.toHaveBeenCalled();
    changeLanguage(ui, "app-language", "ru");
    expect([...data]).toEqual([[key, "ru"]]);
    ui = await start("en-GB");
    expect(ui.doc.documentElement.lang).toBe("ru");
    ui.click("Справочник Air75 V1");
    const filter = ui.byId("air75-guide-search") as HTMLInputElement;
    filter.value = "частный запрос";
    filter.oninput!.call(filter, {} as Event);
    changeLanguage(ui, "app-language", "en");
    expect([...data]).toEqual([[key, "en"]]);
    ui = await start("ru");
    expect(ui.doc.documentElement.lang).toBe("en");
    data.set(key, "invalid-value");
    ui = await start("RU-kz");
    expect(ui.doc.documentElement.lang).toBe("ru");
    ui = await start();
    expect(ui.doc.documentElement.lang).toBe("en");
    const select = ui.byId("app-language") as HTMLSelectElement;
    select.value = "bogus";
    select.onchange!.call(select, {} as Event);
    expect(data.get(key)).toBe("invalid-value");
    expect(ui.doc.documentElement.lang).toBe("en");
});

it("keeps guide access and keyboard focus working when storage reads and writes throw", async () => {
    const ui = setup();
    const denied = () => {
        throw new Error("Storage disabled");
    };
    Object.assign(ui.state, {
        localStorage: { getItem: denied, setItem: denied },
    });
    vi.stubGlobal("navigator", { language: "en-US" });
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const opener = ui.button("Air75 V1 Guide");
    ui.click("Air75 V1 Guide");
    changeLanguage(ui, "app-language", "ru");
    const menu = ui.latest(
        (n) => n.getAttribute("aria-label") === "Закрыть справочник",
    )!;
    expect(menu.textContent).toBe("×");
    expect(ui.doc.documentElement.lang).toBe("ru");
    expect((ui.byId("app-language") as HTMLSelectElement).value).toBe("ru");
    const dialog = ui.latest(
        (n) => n.tagName === "dialog",
    ) as HTMLDialogElement;
    const link = ui.latest(
        (n) =>
            n.tagName === "a" &&
            (n as HTMLAnchorElement).href?.includes(
                "NuPhy_Air75_Quick_Guide.pdf",
            ),
    )!;
    const key = (key: string, shiftKey = false) => {
        const preventDefault = vi.fn();
        dialog.onkeydown!.call(dialog, {
            key,
            shiftKey,
            preventDefault,
        } as unknown as KeyboardEvent);
        expect(preventDefault).toHaveBeenCalledOnce();
    };
    menu.focus();
    key("Tab", true);
    expect(ui.doc.activeElement).toBe(link);
    key("Tab");
    expect(ui.doc.activeElement).toBe(menu);
    key("Escape");
    expect(ui.doc.activeElement).toBe(opener);
    expect(ui.hid.requestDevice).not.toHaveBeenCalled();
});

it("shows one decorative Mac example with 84 non-interactive keycaps, six rows and two local icons", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const caps = ui.nodes.filter((n) => n.dataset.cap);
    const model = ui.nodes.filter((n) => n.className === "air75-landing-view");
    expect(model).toHaveLength(1);
    expect(model[0]!.getAttribute("aria-hidden")).toBe("true");
    expect(model[0]!.style.getPropertyValue("--air75-columns")).toBe("64");
    expect(
        ui.nodes.filter((n) => n.className === "air75-landing-row"),
    ).toHaveLength(6);
    expect(caps).toHaveLength(84);
    expect(new Set(caps.map((n) => n.dataset.cap)).size).toBe(84);
    expect(
        caps.every(
            (n) =>
                n.tagName === "span" &&
                !n.onclick &&
                n.getAttribute("tabindex") === null,
        ),
    ).toBe(true);
    expect(
        ui.nodes.filter(
            (n) =>
                n.tagName === "svg" &&
                n.namespaceURI === "http://www.w3.org/2000/svg",
        ),
    ).toHaveLength(2);
    expect(ui.hid.getDevices).not.toHaveBeenCalled();
    expect(ui.hid.requestDevice).not.toHaveBeenCalled();
});

it("follows system theme until an explicit choice, never stores the system default or uses HID", async () => {
    const ui = setup();
    const store = new Map([["nuphy-legacy.ui-theme", "invalid"]]);
    let onChange!: () => void;
    const media = {
        matches: true,
        addEventListener: (_event: string, callback: () => void) => {
            onChange = callback;
        },
    };
    Object.assign(ui.state, {
        localStorage: {
            getItem: (k: string) => store.get(k),
            setItem: (k: string, v: string) => store.set(k, v),
        },
        matchMedia: () => media,
    });
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const theme = () => ui.doc.documentElement.getAttribute("data-theme");
    expect(theme()).toBe("light");
    media.matches = false;
    onChange();
    expect(theme()).toBe("dark");
    expect([...store.values()]).toEqual(["invalid"]);
    ui.select("app-theme");
    expect([...store.entries()]).toEqual([["nuphy-legacy.ui-theme", "light"]]);
    onChange();
    expect(theme()).toBe("light");
    expect(ui.hid.getDevices).not.toHaveBeenCalled();
    expect(ui.hid.requestDevice).not.toHaveBeenCalled();
});

it("falls back to dark without media or storage and still toggles for the session", async () => {
    const ui = setup();
    Object.defineProperty(ui.state, "localStorage", {
        get() {
            throw new Error("blocked");
        },
    });
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    expect(ui.doc.documentElement.getAttribute("data-theme")).toBe("dark");
    ui.select("app-theme");
    expect(ui.doc.documentElement.getAttribute("data-theme")).toBe("light");
    expect(ui.hid.requestDevice).not.toHaveBeenCalled();
});

it("opens comparison as a modal and preserves focus, chosen files and results across appearance changes", async () => {
    const ui = setup();
    vi.stubGlobal("navigator", { language: "en-US", hid: ui.hid });
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    const opener = ui.button("Preview changes");
    ui.click("Preview changes");
    const dialog = ui.latest(
        (n) =>
            n.tagName === "dialog" && n.className.includes("snapshot-preview"),
    ) as HTMLDialogElement;
    const heading = ui.byId("snapshot-preview-title");
    const close = ui.button("Close");
    expect(ui.byId("snapshot-preview-language")).toBeUndefined();
    const appTheme = ui.latest(
        (n) => n.getAttribute("data-theme-toggle") === "",
    )!;
    const snapshot = ui.latest(
        (n) => (n as HTMLInputElement).accept === ".json",
    ) as HTMLInputElement;
    const profile = ui.latest(
        (n) => (n as HTMLInputElement).accept === ".yml,.yaml",
    ) as HTMLInputElement;
    const text = await serializeSnapshot(
        await createSnapshot(AIR75.defaultKeymap.win, AIR75.defaultKeymap.mac),
    );
    const jsonFiles = [{ text: async () => text }];
    const yamlFiles = [{ text: async () => "keys: {capslock: esc}" }];
    Object.assign(snapshot, { files: jsonFiles });
    Object.assign(profile, { files: yamlFiles });
    await ui.click("Compare files");
    const headers = ui.latest((n) => n.textContent === "In profile")!;
    expect(dialog.showModal).toHaveBeenCalledOnce();
    expect(heading).toBe(ui.doc.activeElement);
    const tab = (shiftKey: boolean) => {
        const preventDefault = vi.fn();
        dialog.onkeydown!.call(dialog, {
            key: "Tab",
            shiftKey,
            preventDefault,
        } as unknown as KeyboardEvent);
        expect(preventDefault).toHaveBeenCalledOnce();
    };
    tab(true);
    expect(ui.doc.activeElement).toBe(close);
    tab(false);
    expect(ui.doc.activeElement).toBe(snapshot);
    changeLanguage(ui, "app-language", "ru");
    expect(ui.doc.activeElement).toBe(snapshot);
    expect(ui.byId("snapshot-preview-title")).toBe(heading);
    expect(heading.textContent).toBe("Предпросмотр изменений");
    expect(headers.textContent).toBe("В профиле");
    expect(ui.button("Закрыть")).toBe(close);
    appTheme.focus();
    appTheme.onclick!.call(appTheme, {} as PointerEvent);
    expect(ui.doc.activeElement).toBe(appTheme);
    expect(ui.doc.documentElement.getAttribute("data-theme")).toBe("light");
    expect(snapshot.files).toBe(jsonFiles);
    expect(profile.files).toBe(yamlFiles);
    expect(dialog.close).not.toHaveBeenCalled();
    const preventDefault = vi.fn();
    dialog.oncancel!.call(dialog, { preventDefault } as unknown as Event);
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(dialog.close).toHaveBeenCalledOnce();
    expect(ui.doc.activeElement).toBe(opener);
    expect(ui.hid.requestDevice).not.toHaveBeenCalled();
    expect(ui.a.sendFeatureReport).not.toHaveBeenCalled();
});

it("distinguishes a local removal from a read assignment and restores both modes", async () => {
    vi.useFakeTimers();
    const ui = setup();
    const modified = [...AIR75.defaultKeymap.win];
    modified[AIR75.indicesByKeyName.win.capslock!] =
        AIR75.keycodesByKeyName.esc!;
    const bytes = new Uint8Array(1032);
    bytes[0] = 6;
    bytes.set(serializeKeymapWords(modified), 8);
    ui.a.receiveFeatureReport.mockResolvedValueOnce(new DataView(bytes.buffer));
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    expect(ui.byId("capslock").getAttribute("data-state")).toBe("read");
    ui.select("capslock");
    ui.select("editor-reset");
    expect(ui.byId("capslock").getAttribute("data-state")).toBe("local");
    expect(
        ui.latest((n) => n.className === "assignment-source")?.textContent,
    ).toContain("Initially read: Esc");
    expect(
        ui.latest((n) => n.className === "assignment-summary")?.textContent,
    ).toBe("Caps Lock → Caps Lock");
    ui.select("editor-undo-all");
    ui.select("editor-confirm-undo-all");
    expect(ui.byId("capslock").getAttribute("data-state")).toBe("read");
    expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(2);
});
it("retains an explicit adjacent layer during capture and modifier edits; Escape cancels capture", async () => {
    vi.useFakeTimers();
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    await ui.loadProfile("keys: {f1: f1, brightnessdown: c}");
    ui.select("f1");
    ui.select("editor-capture-alt");
    ui.dispatchCapture("KeyB");
    ui.select("modifier-ctrl-alt");
    const draft = {
        keys: {
            f1: { key: "f1" },
            brightnessdown: { key: "b", modifiers: ["ctrl"] },
        },
        mackeys: {},
    };
    expect(ui.state.config.marshall()).toEqual(draft);
    ui.select("editor-capture-alt");
    ui.dispatchCapture("Escape");
    ui.dispatchCapture("KeyQ");
    expect(ui.state.config.marshall()).toEqual(draft);
    expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(2);
});
it("discloses tools and files without side effects, including after a language switch", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    expect(ui.byId("editor-files-panel").hidden).toBe(true);
    ui.select("editor-files");
    expect(ui.byId("editor-files-panel").hidden).toBe(false);
    ui.select("editor-tools");
    expect(ui.byId("editor-files").getAttribute("aria-expanded")).toBe("false");
    changeLanguage(ui, "app-language", "ru");
    expect(ui.byId("editor-tools").getAttribute("aria-expanded")).toBe("true");
    expect(ui.byId("editor-tools-panel").hidden).toBe(false);
    expect(ui.byId("editor-save").textContent).toBe("Скачать профиль YAML");
    expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(2);
});

it.each(["KeyN", "KeyK", "Escape"])(
    "does not consume a keydown targeted at another field (%s), even before a focus notification",
    async (code) => {
        vi.useFakeTimers();
        const ui = setup();
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        await ui.click("Connect keyboard");
        ui.select("a");
        const before = structuredClone(ui.state.config.marshall());
        ui.select("editor-capture");
        const armed = ui.byId("editor-capture");
        expect(armed.getAttribute("aria-pressed")).toBe("true");
        const input = ui.doc.createElement("input");
        const event = ui.dispatchCapture(code, input);
        expect(event.preventDefault).not.toHaveBeenCalled();
        expect(event.stopPropagation).not.toHaveBeenCalled();
        expect(armed.getAttribute("aria-pressed")).toBe("false");
        ui.dispatchCapture("KeyZ");
        expect(ui.state.config.marshall()).toEqual(before);
        expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(2);
    },
);

it("opens a native error surface offline without exposing a parser excerpt", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    ui.click("Check snapshot");
    const field = ui.latest(
        (n) => n.getAttribute("aria-label") === "JSON snapshot file",
    ) as HTMLInputElement;
    Object.assign(field, {
        files: [{ text: async () => "<private>not JSON</private>" }],
    });
    await field.onchange!.call(field, {} as Event);
    const dialog = ui.latest(
        (n) => n.className === "modal-overlay",
    ) as HTMLDialogElement;
    expect(dialog.tagName).toBe("dialog");
    expect(dialog.showModal).toHaveBeenCalledOnce();
    expect(
        ui.latest((n) => n.textContent?.includes("<private>")),
    ).toBeUndefined();
    expect(
        ui.latest((n) => n.id?.startsWith("tool-language-")),
    ).toBeUndefined();
    changeLanguage(ui, "app-language", "ru");
    expect(ui.button("Закрыть")).toBeDefined();
    expect(ui.hid.requestDevice).not.toHaveBeenCalled();
    expect(ui.a.sendFeatureReport).not.toHaveBeenCalled();
});

it("translates effect names by catalog ID without changing available effects", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    ui.click("Lighting");
    const { LIGHTING_EFFECTS } = await import("@nuphy-legacy/core");
    // @ts-expect-error UI copy is JavaScript.
    const { effectLabelRu } = await import("../src/workflowCopy.js");
    expect(
        Object.keys(effectLabelRu)
            .map(Number)
            .sort((a, b) => a - b),
    ).toEqual(LIGHTING_EFFECTS.map((e) => e.id).sort((a, b) => a - b));
    const items = LIGHTING_EFFECTS.map((e) => ui.button(e.name));
    expect(
        ui.latest((n) => n.id?.startsWith("tool-language-")),
    ).toBeUndefined();
    changeLanguage(ui, "app-language", "ru");
    for (const [i, effect] of LIGHTING_EFFECTS.entries()) {
        expect(items[i].textContent).toBe(effectLabelRu[effect.id]);
        expect(items[i].textContent).toMatch(/[А-Яа-яЁё]/);
    }
    expect(ui.button("Закрыть")).toBeDefined();
    expect(ui.button("Применить").disabled).toBe(true);
    expect(ui.button("Применить").onclick).toBeNull();
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
});

it("translates an open diagnostic selection and report without another read", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    await ui.click("Connect keyboard");
    ui.click("Read diagnostics");
    const both = ui.byId("read-diagnostic-both") as HTMLInputElement;
    both.checked = true;
    both.onchange!.call(both, {} as Event);
    expect(
        ui.latest((n) => n.id?.startsWith("tool-language-")),
    ).toBeUndefined();
    changeLanguage(ui, "app-language", "ru");
    expect(ui.button("Запустить 8 чтений")).toBeDefined();
    expect(both.checked).toBe(true);
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(2);
    await ui.click("Запустить 8 чтений");
    const area = getReadReport(ui)!;
    const report = area.value;
    changeLanguage(ui, "app-language", "en");
    expect(getReadReport(ui)).toBe(area);
    expect(area.value).toBe(report);
    expect(area.getAttribute("aria-label")).toBe(
        "Sanitized read diagnostic report",
    );
    expect(ui.button("Copy report")).toBeDefined();
    expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(10);
});

it.each(["en", "ru"])(
    "keeps connection failures bounded and separates cleanup in %s",
    async (language) => {
        const ui = setup();
        const writeText = vi.fn();
        vi.stubGlobal("navigator", {
            language,
            hid: ui.hid,
            clipboard: { writeText },
        });
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        const secret = "PRIVATE_MARKER";
        ui.a.receiveFeatureReport.mockRejectedValueOnce(
            Object.assign(new Error(secret), {
                name: "NetworkError",
                serialNumber: secret,
            }),
        );
        ui.a.close.mockRejectedValueOnce(new Error(secret));
        await ui.click(
            language === "en" ? "Connect keyboard" : "Подключить клавиатуру",
        );
        const json = ui.byId("connection-report").textContent!;
        expect(JSON.parse(json)).toEqual({
            stage: "receive",
            mode: "win",
            reason: "network",
            outcome: "failed",
            cleanup: { stage: "close", reason: "unknown" },
        });
        expect(ui.byId("usb-connection-detail").textContent).toContain(
            "Windows",
        );
        expect(ui.byId("usb-connection-detail").textContent).not.toMatch(
            /PRIVATE_MARKER|udev/,
        );
        expect(writeText).not.toHaveBeenCalled();
        await ui.click(
            language === "en" ? "Copy diagnostic" : "Скопировать сведения",
        );
        expect(writeText).toHaveBeenCalledExactlyOnceWith(json);
        expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(1);
        expect(ui.a.sendFeatureReport).toHaveBeenCalledTimes(1);
        expect(ui.hid.getDevices).not.toHaveBeenCalled();
    },
);

it.each(["insecure", "unavailable"])(
    "distinguishes %s without selection",
    async (reason) => {
        const ui = setup();
        if (reason === "insecure") vi.stubGlobal("isSecureContext", false);
        else vi.stubGlobal("navigator", { language: "en" });
        // @ts-expect-error The inherited editor is JavaScript.
        await import("../src/app.js");
        expect(JSON.parse(ui.byId("connection-report").textContent!)).toEqual({
            stage: "environment",
            reason,
            outcome: "failed",
        });
        expect(ui.hid.requestDevice).not.toHaveBeenCalled();
    },
);

it("fails closed on editor initialization error without another read", async () => {
    const ui = setup();
    // @ts-expect-error The inherited editor is JavaScript.
    await import("../src/app.js");
    Object.assign(ui.state.config, {
        unmarshall() {
            throw Error("PRIVATE_MARKER");
        },
    });
    await ui.click("Connect keyboard");
    expect(ui.state.keyboardInfo).toBeNull();
    expect(JSON.parse(ui.byId("connection-report").textContent!)).toEqual({
        stage: "editor",
        reason: "unknown",
        outcome: "failed",
    });
    expect(ui.a.receiveFeatureReport).toHaveBeenCalledTimes(2);
});
