// SPDX-License-Identifier: GPL-3.0-or-later
function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function positiveUint32(value: unknown): value is number {
    return (
        typeof value === "number" &&
        Number.isInteger(value) &&
        value > 0 &&
        value <= 0xffff_ffff
    );
}

function payloadBytes(items: unknown) {
    if (!Array.isArray(items) || !items.length) return undefined;
    let bits = 0;
    for (const item of items as unknown[]) {
        if (!isRecord(item)) return undefined;
        const { reportSize, reportCount } = item;
        if (!positiveUint32(reportSize) || !positiveUint32(reportCount))
            return undefined;
        bits += reportSize * reportCount;
        if (!Number.isSafeInteger(bits)) return undefined;
    }
    // Constant/padding items also occupy bits. Round once per report.
    return Math.ceil(bits / 8);
}

/** Inspect only browser-visible feature metadata. Do not infer access or I/O. */
export function compareLightingReportSizes(collections: unknown) {
    // ID excluded. Both private operations use the same two payload sizes.
    const expected = new Map([
        [5, new Set([5])],
        [6, new Set([1031])],
    ]);
    const reports = new Map<number, unknown[]>();
    const pending: unknown[] = [];
    let incomplete = !Array.isArray(collections) || collections.length === 0;
    if (Array.isArray(collections)) {
        for (const collection of collections as unknown[])
            pending.push(collection);
    }
    const seen = new Set<object>();
    while (pending.length) {
        const collection = pending.pop();
        if (!isRecord(collection) || seen.has(collection)) {
            incomplete = true;
            continue;
        }
        seen.add(collection);
        const { featureReports, children } = collection;
        if (Array.isArray(children)) {
            for (const child of children as unknown[]) pending.push(child);
        } else {
            incomplete = true;
        }
        if (!Array.isArray(featureReports)) {
            incomplete = true;
            continue;
        }
        for (const report of featureReports as unknown[]) {
            const id = isRecord(report) ? report.reportId : undefined;
            if (
                typeof id !== "number" ||
                !Number.isInteger(id) ||
                id < 0 ||
                id > 255
            ) {
                incomplete = true;
                continue;
            }
            if (!expected.has(id)) continue;
            if (!reports.has(id)) reports.set(id, []);
            reports.get(id)!.push((report as Record<string, unknown>).items);
        }
    }
    return {
        format: "air75-rgb-report-sizes-v1",
        scope: "browser-visible-feature-metadata",
        acceptance: "unverified",
        reports: Array.from(expected, ([reportId, sizes]) => {
            const appPayloadBytes = [...sizes];
            const base = { reportId, appPayloadBytes };
            const visible = reports.get(reportId) ?? [];
            // A shared ID can describe partial or duplicated metadata. Do not
            // sum or choose between collections, even if their sizes agree.
            if (visible.length > 1) return { ...base, comparison: "ambiguous" };
            if (incomplete) return { ...base, comparison: "unknown" };
            if (!visible.length) return { ...base, comparison: "not-visible" };
            const visiblePayloadBytes = payloadBytes(visible[0]);
            if (visiblePayloadBytes === undefined)
                return { ...base, comparison: "unknown" };
            return {
                ...base,
                visiblePayloadBytes,
                comparison: appPayloadBytes.some(
                    (bytes) => bytes > visiblePayloadBytes,
                )
                    ? "exceeds-visible"
                    : appPayloadBytes.every(
                            (bytes) => bytes === visiblePayloadBytes,
                        )
                      ? "matches-visible"
                      : "below-visible",
            };
        }),
    } as const;
}
