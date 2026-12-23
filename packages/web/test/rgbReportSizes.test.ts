// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { compareLightingReportSizes } from "../src/rgbReportSizes.js";

const collection = (featureReports: unknown[], children: unknown[] = []) => ({
    featureReports,
    children,
});
const feature = (reportId: number, reportCount: number) => ({
    reportId,
    items: [{ reportSize: 8, reportCount }],
});

describe("passive RGB feature sizes", () => {
    it("counts feature bits including padding, rounds once, and excludes report IDs", () => {
        const descriptor = [
            {
                ...collection(
                    [
                        {
                            reportId: 5,
                            items: [
                                { reportSize: 3, reportCount: 3 },
                                {
                                    reportSize: 7,
                                    reportCount: 4,
                                    isConstant: true,
                                },
                            ],
                        },
                    ],
                    [collection([feature(6, 1031)])],
                ),
                inputReports: [feature(5, 1212)],
                outputReports: [feature(6, 1212)],
            },
        ];
        expect(compareLightingReportSizes(descriptor)).toEqual({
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
                    visiblePayloadBytes: 1031,
                    comparison: "matches-visible",
                },
            ],
        });
    });

    it("reports lengths above and below visible metadata without claiming rejection", () => {
        expect(
            compareLightingReportSizes([
                collection([feature(5, 6), feature(6, 1030)]),
            ]),
        ).toMatchObject({
            acceptance: "unverified",
            reports: [
                {
                    reportId: 5,
                    visiblePayloadBytes: 6,
                    comparison: "below-visible",
                },
                {
                    reportId: 6,
                    visiblePayloadBytes: 1030,
                    comparison: "exceeds-visible",
                },
            ],
        });
    });

    it("does not guess when descriptions share an ID, even when identical", () => {
        expect(
            compareLightingReportSizes([
                collection(
                    [feature(6, 1024)],
                    [collection([feature(6, 1024)])],
                ),
            ]).reports,
        ).toEqual([
            { reportId: 5, appPayloadBytes: [5], comparison: "not-visible" },
            { reportId: 6, appPayloadBytes: [1031], comparison: "ambiguous" },
        ]);
    });

    it.each([
        ["items absent", undefined],
        ["no items", []],
        ["missing report size", [{ reportCount: 5 }]],
        ["missing report count", [{ reportSize: 8 }]],
        ["negative", [{ reportSize: -1, reportCount: 5 }]],
        ["zero", [{ reportSize: 8, reportCount: 0 }]],
        ["fractional", [{ reportSize: 8, reportCount: 4.5 }]],
        ["non-number", [{ reportSize: "8", reportCount: 5 }]],
        ["out of range", [{ reportSize: 1, reportCount: 2 ** 32 }]],
        [
            "product unsafe",
            [{ reportSize: 2 ** 32 - 1, reportCount: 2 ** 32 - 1 }],
        ],
        [
            "sum unsafe",
            Array.from({ length: 2 }, () => ({
                reportSize: 2 ** 27,
                reportCount: 2 ** 26 - 1,
            })).concat({ reportSize: 2 ** 27, reportCount: 3 }),
        ],
    ])("does not infer a size with %s", (_name, items) => {
        expect(
            compareLightingReportSizes([collection([{ reportId: 5, items }])])
                .reports[0],
        ).toEqual({
            reportId: 5,
            appPayloadBytes: [5],
            comparison: "unknown",
        });
    });

    it("does not confuse absent entries with an incomplete collection tree", () => {
        for (const descriptor of [
            [],
            null,
            [{}],
            [collection([feature(5, 5)], [null])],
            [collection([feature(5, 5), { items: [] }])],
        ]) {
            expect(
                compareLightingReportSizes(descriptor).reports.map(
                    (report) => report.comparison,
                ),
            ).toEqual(["unknown", "unknown"]);
        }
    });
});

// Owner-provided standard 14F7 UI metadata, independent of the blocked 14F7B launcher.
// No HID capture. Never seed a production session from this fixture.
it("retains the owner's manual 14F7 comparison shape", () => {
    const owner14F7 = {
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
                visiblePayloadBytes: 1031,
                comparison: "matches-visible",
            },
        ],
    };
    expect(
        compareLightingReportSizes([
            collection([feature(5, 5), feature(6, 1031)]),
        ]),
    ).toEqual(owner14F7);
});
