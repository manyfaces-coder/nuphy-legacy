// SPDX-License-Identifier: GPL-3.0-or-later
// Progressive enhancement only. Every card already has a same-card link in HTML.
(() => {
    const link = document.getElementById("language");
    const other = link.getAttribute("href");
    function sync() {
        const hash = window.location.hash;
        let id = "";
        try {
            id = decodeURIComponent(hash.slice(1));
        } catch {
            // An unknown/malformed external fragment should leave a useful link.
        }
        link.setAttribute(
            "href",
            other +
                (id && document.getElementById(id)
                    ? "#" + encodeURIComponent(id)
                    : ""),
        );
    }
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("pageshow", sync);
})();
