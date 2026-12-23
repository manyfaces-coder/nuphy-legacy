# SPDX-License-Identifier: GPL-3.0-or-later
"""F8-01. Playwright file-only tests. Arguments: generated HTML, optional example export."""
import json
import os
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright


def export(page):
    with page.expect_download() as download:
        page.locator("#export").click()
    data = json.loads(download.value.path().read_text())
    assert data["format"] == "static-observations-v1"
    for i, pair in enumerate(data["pairs"], 1):
        assert pair["sequence"] == i
        for case in pair["cases"]:
            state = case["controls"]["prior"]
            light = case["observation"]["before"]
            if state == "off":
                assert light in ("off", "unknown")
            if state == "steady":
                assert light != "off"
            if state in ("animated", "unknown") or light == "unknown":
                assert pair["result"] not in ("same", "different")
    return data


def exercise(page, lang, source, example):
    def node(key):
        return page.locator("#" + key)

    def select(key, value):
        node(key).select_option(value)

    def check_error(cases, locale):
        assert node("save").is_disabled()
        assert node("export").is_enabled()
        lines = node("result").inner_text().splitlines()
        assert len(lines) == len(cases)
        for case, line in zip(cases, lines):
            assert line.startswith(case + " · ")
            fields = ("Prior state", "Before") if locale == "en" else ("Предыдущее состояние", "До")
            assert all(label in line for label in fields)
            assert node(case + "initial").inner_text() == line
        for case in "AB":
            assert node(case + "initial").is_visible() == (case in cases)
            for name in ("prior", "before"):
                field = node(case + name)
                assert field.get_attribute("aria-invalid") == str(case in cases).lower()
                assert field.get_attribute("aria-describedby") == case + "initial"

    if lang == "ru":
        node("lang").click()
    assert page.locator("html").get_attribute("lang") == lang
    if example:
        node("clear").click()
        node(example).click()
        if source != "simulation":
            select("source", source)
            for c in "AB":
                node(c + "color").fill("#FF4000" if c == "A" else "#0040FF")
                for key, value in {
                    "outcome": "complete", "maps": "match", "prior": "steady",
                    "mode": "static", "brightness": "medium", "position": "mac",
                    "profile": "one", "variation": "fixed", "before": "white",
                    "stable": "purple" if example == "same" else "orange" if c == "A" else "blue",
                }.items():
                    select(c + key, value)
        node("save").click()
        previous = export(page)
        assert previous["pairs"][0]["result"] == example
        for cases in ("A", "AB", "B"):
            for c in "AB":
                select(c + "before", "off" if c in cases else "white")
            check_error(cases, lang)
            if cases == "AB":
                node("lang").click()
                check_error(cases, "ru" if lang == "en" else "en")
                node("lang").click()
                check_error(cases, lang)
            for c in "AB":
                assert node(c + "prior").input_value() == "steady"
                assert node(c + "before").input_value() == ("off" if c in cases else "white")
            assert export(page) == previous
        select("Bbefore", "white")
        assert node("save").is_enabled()
        # Modify a field without an input event to exercise save-time validation.
        node("Abefore").evaluate("e=>e.value='off'")
        assert node("save").is_enabled()
        node("save").click()
        check_error("A", lang)
        assert export(page) == previous
        select("Abefore", "white")
        node("save").click()
        corrected = export(page)
        assert corrected["pairs"] == [previous["pairs"][0], dict(previous["pairs"][0], sequence=2)]
        for pair in corrected["pairs"]:
            assert all(c["source"] == source for c in pair["cases"])
        print("PASS", lang, source, example, "A, AB, B, language switch, save guard, earlier export and repair")
        return

    node("clear").click()
    node("different").click()
    for c in "AB":
        select(c + "prior", "off")
        for value in node(c + "before").evaluate("e=>Array.from(e.options,o=>o.value)"):
            select(c + "before", value)
            assert node("save").is_enabled() == (value in ("unknown", "off"))
        select(c + "before", "off")
    node("save").click()
    for c in "AB":
        select(c + "prior", "animated")
        assert node(c + "initial").is_visible()
    node("save").click()
    for c in "AB":
        select(c + "prior", "unknown")
    node("save").click()
    for c in "AB":
        select(c + "before", "unknown")
        select(c + "prior", "steady")
    node("save").click()
    for c in "AB":
        select(c + "before", "white")
    for outcome in ("final", "interrupted", "none"):
        select("Boutcome", outcome)
        node("save").click()
    data = export(page)
    records = data["pairs"]
    assert [r["result"] for r in records] == ["different"] + ["missing"] * 3 + ["uncertain"] * 3
    for c in (0, 1):
        assert records[0]["cases"][c]["observation"]["before"] == "off"
        assert records[1]["cases"][c]["controls"]["prior"] == "animated"
        assert records[2]["cases"][c]["controls"]["prior"] == "unknown"
        assert records[3]["cases"][c]["observation"]["before"] == "unknown"
    if len(sys.argv) > 2 and lang == "en":
        Path(sys.argv[2]).write_text(json.dumps(dict(data, pairs=records[:2]), indent=2) + "\n")
    print("PASS", lang, "Off vs all categories, Animated + Dark, unknowns and inconclusive transfers")


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("AUDIT_CHROMIUM"), chromium_sandbox=True,
        args=["--disable-features=WebHID", "--disable-blink-features=WebHID",
              "--disable-background-networking", "--no-first-run", "--proxy-server=127.0.0.1:1"])
    print("Browser", browser.version, "offline file only")
    url = Path(sys.argv[1]).resolve().as_uri()
    # Isolate each scenario. Keep the complete error, export and repair
    # sequence in one page without accumulating downloads across scenarios.
    scenarios = [(src, example) for src in ("simulation", "manual", "historical")
                 for example in ("different", "same")] + [(None, None)]
    for language in ("en", "ru"):
        for source, example in scenarios:
            page = browser.new_page(offline=True, viewport={"width": 1080 if language == "en" else 360, "height": 820})
            page.set_default_timeout(6000)
            requests, errors = [], []
            page.on("request", lambda request: requests.append(request.url))
            page.on("pageerror", lambda error: errors.append(error))
            page.goto(url)
            assert page.evaluate("!('hid' in navigator)")
            exercise(page, language, source, example)
            assert not errors and set(requests) == {url}
            page.close()
    browser.close()
