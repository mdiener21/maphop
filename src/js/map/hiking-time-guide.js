const guideHash = "#hikingTimeGuide";

// `method` names the timing method (e.g. "DIN 33466"); when set, it becomes a link to the guide.
export function renderRouteDuration(element, { label, value, method }, fallbackLabel) {
    const title = label ?? fallbackLabel;
    if (!method) {
        element.textContent = title ? `${title}: ${value}` : value;
        return;
    }

    const link = document.createElement("a");
    link.href = guideHash;
    link.className = "hiking-time-guide-link";
    link.textContent = method;
    link.setAttribute("aria-haspopup", "dialog");
    element.replaceChildren(`${title} (`, link, `): ${value}`);
}

export function createHikingTimeGuideController({ dialog, content, durationFields }) {
    // True only while a press that started on the backdrop is still outside the dialog box.
    let dismissFromBackdrop = false;

    function open(link) {
        link.focus();
        dialog.showModal();
        content.scrollTop = 0;
    }

    function init() {
        for (const field of durationFields) {
            field.addEventListener("click", (event) => {
                const link = event.target.closest(`a[href="${guideHash}"]`);
                if (!link) return;
                event.preventDefault();
                open(link);
            });
        }

        dialog.addEventListener("pointerdown", (event) => {
            dismissFromBackdrop = event.target === dialog;
        });

        dialog.addEventListener("pointerup", (event) => {
            if (!dismissFromBackdrop) return;
            const { left, right, top, bottom } = dialog.getBoundingClientRect();
            dismissFromBackdrop = event.clientX < left || event.clientX > right
                || event.clientY < top || event.clientY > bottom;
        });

        dialog.addEventListener("click", (event) => {
            // The dialog sits outside the menu, so a bubbling click would reach the document
            // listener in maphop.js and close the Routing menu the guide was opened from.
            event.stopPropagation();
            if (dismissFromBackdrop && event.target === dialog) dialog.close();
            dismissFromBackdrop = false;
        });
    }

    return { init };
}
