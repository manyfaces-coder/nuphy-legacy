// SPDX-License-Identifier: GPL-3.0-or-later
import {
    format,
    intents,
    type Intent,
    type Pair,
    type Observation,
} from "./records.js";
import {
    observe,
    type Session,
    type SyntheticTransport,
    type Request,
    type Reply,
} from "./reader.js";

export const scenarios = [
    "parameter-only",
    "palette-only",
    "combined",
    "unchanged",
    "unknown-region",
    "last-byte",
    "length-change",
] as const;
export type Scenario = (typeof scenarios)[number];

export class Simulation implements SyntheticTransport {
    readonly source = "synthetic";
    readonly calls: Intent[] = [];
    readonly invalidation = new AbortController();
    readonly state: Session = {
        candidates: 1,
        connected: true,
        device: Symbol(),
        generation: Symbol(),
        reservation: Symbol(),
        invalidated: this.invalidation.signal,
        context: {
            model: "air75-v1",
            link: "wired-usb",
            release: "0x0124",
            switch: "mac",
            profile: "1",
            mode: "static",
            brightness: 50,
            mixed: "off",
        },
    };
    phase: "before" | "after" = "before";
    scenario: Scenario = "unchanged";
    session() {
        return this.state;
    }
    async read(request: Request): Promise<Reply> {
        const { intent, token } = request;
        this.calls.push(intent);
        const after = this.phase === "after";
        const size =
            intent === "palette"
                ? 1032
                : after && this.scenario === "length-change"
                  ? 263
                  : 262;
        // Generated entirely here. Nonzero preamble, opaque header and tail.
        const bytes = Uint8Array.from(
            { length: size },
            (_, i) => (17 * i + 9) % 256,
        );
        bytes.set([6, intent === "profile" ? 0x83 : 0x88]);
        if (intent === "profile") {
            bytes[161] = 0;
            if (
                after &&
                (this.scenario === "parameter-only" ||
                    this.scenario === "combined")
            )
                bytes[161] = 1;
        } else if (after) {
            if (
                this.scenario === "palette-only" ||
                this.scenario === "combined"
            )
                bytes.set([1, 2, 3], 533);
            if (this.scenario === "unknown-region") bytes[28] = 0;
            if (this.scenario === "last-byte") bytes[1031] = 0;
        }
        return {
            token,
            device: this.state.device,
            generation: this.state.generation,
            result: {
                intent,
                bytes,
                framing: "id-inclusive",
                clipped: false,
                observedLength: size,
                lengthBasis: "returned-count",
                freshness: "supported",
                correlation: "supported",
            },
        };
    }
}

export async function simulate(scenario: Scenario, signal: AbortSignal) {
    const io = new Simulation();
    io.scenario = scenario;
    const before = await observe(io, signal);
    io.phase = "after";
    const after = await observe(io, signal);
    const pair: Pair = {
        before,
        after,
        session: "same",
        visual: "one-visible-static-fn-right",
    };
    return { pair, calls: io.calls };
}

// Used only for synthetic fixtures. There is no export command for imported data.
export function example(pair: Pair) {
    function state(o: Observation, start: number) {
        if (o.source !== "synthetic") throw new Error("synthetic-only");
        return {
            source: o.source,
            context: o.context,
            replies: intents.map((intent, i) => {
                const { bytes, ...metadata } = o[intent];
                return {
                    request: start + i,
                    completion: start + i,
                    ...metadata,
                    hex: Buffer.from(bytes).toString("hex"),
                };
            }),
        };
    }
    return {
        format,
        session: pair.session,
        visual: pair.visual,
        before: state(pair.before, 1),
        after: state(pair.after, 3),
    };
}
