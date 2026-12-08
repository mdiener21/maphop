import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHikingTimeGuideController, renderRouteDuration } from "../../src/js/map/hiking-time-guide.js";

function pointer(type, target, { clientX = 0, clientY = 0 } = {}) {
    const event = new MouseEvent(type, { bubbles: true, clientX, clientY });
    target.dispatchEvent(event);
}

describe("renderRouteDuration", () => {
    it("renders plain text when no timing method is given", () => {
        const element = document.createElement("p");
        renderRouteDuration(element, { label: null, value: "2 h 0 min est." }, "Time");
        expect(element.textContent).toBe("Time: 2 h 0 min est.");
        expect(element.querySelector("a")).toBeNull();
    });

    it("renders only the value without a label or fallback", () => {
        const element = document.createElement("p");
        renderRouteDuration(element, { label: null, value: "2 h 0 min est." });
        expect(element.textContent).toBe("2 h 0 min est.");
    });

    it("links the timing method to the guide", () => {
        const element = document.createElement("p");
        renderRouteDuration(element, { label: "Hiking time", value: "4 h 0 min", method: "DIN 33466" });
        expect(element.textContent).toBe("Hiking time (DIN 33466): 4 h 0 min");
        const link = element.querySelector("a");
        expect(link.getAttribute("href")).toBe("#hikingTimeGuide");
        expect(link.getAttribute("aria-haspopup")).toBe("dialog");
    });
});

describe("createHikingTimeGuideController", () => {
    let dialog;
    let content;
    let field;

    beforeEach(() => {
        document.body.innerHTML = `<p id="field"></p><dialog><div class="content"><button>Close</button></div></dialog>`;
        dialog = document.querySelector("dialog");
        content = dialog.querySelector(".content");
        field = document.getElementById("field");
        dialog.showModal = vi.fn(() => dialog.setAttribute("open", ""));
        dialog.close = vi.fn(() => dialog.removeAttribute("open"));
        dialog.getBoundingClientRect = () => ({ left: 100, right: 300, top: 100, bottom: 300 });
        createHikingTimeGuideController({ dialog, content, durationFields: [field] }).init();
        renderRouteDuration(field, { label: "Hiking time", value: "4 h 0 min", method: "DIN 33466" });
    });

    function openGuide() {
        const link = field.querySelector("a");
        const click = new MouseEvent("click", { bubbles: true, cancelable: true });
        link.dispatchEvent(click);
        return { link, click };
    }

    it("opens the guide from the link, focuses the link and resets scroll", () => {
        content.scrollTop = 50;
        const { link, click } = openGuide();
        expect(click.defaultPrevented).toBe(true);
        expect(dialog.showModal).toHaveBeenCalledOnce();
        expect(document.activeElement).toBe(link);
        expect(content.scrollTop).toBe(0);
    });

    it("ignores clicks on the duration text outside the link", () => {
        field.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        expect(dialog.showModal).not.toHaveBeenCalled();
    });

    it("closes when a press starts and ends on the backdrop", () => {
        openGuide();
        pointer("pointerdown", dialog, { clientX: 10, clientY: 10 });
        pointer("pointerup", dialog, { clientX: 10, clientY: 10 });
        dialog.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        expect(dialog.close).toHaveBeenCalledOnce();
    });

    it("stays open when a press on the backdrop is released inside the dialog", () => {
        openGuide();
        pointer("pointerdown", dialog, { clientX: 10, clientY: 10 });
        pointer("pointerup", dialog, { clientX: 200, clientY: 200 });
        dialog.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        expect(dialog.close).not.toHaveBeenCalled();
    });

    it("stays open when a press inside the content ends on the backdrop", () => {
        openGuide();
        pointer("pointerdown", content.querySelector("button"));
        pointer("pointerup", dialog, { clientX: 10, clientY: 10 });
        dialog.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        expect(dialog.close).not.toHaveBeenCalled();
    });

    it("keeps clicks inside the guide from reaching document listeners", () => {
        const documentClick = vi.fn();
        document.addEventListener("click", documentClick);
        content.querySelector("button").click();
        document.removeEventListener("click", documentClick);
        expect(documentClick).not.toHaveBeenCalled();
    });
});
