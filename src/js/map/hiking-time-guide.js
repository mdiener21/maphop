const guideHash = "#hikingTimeGuide";

export function renderRouteDuration(element, { label, value, hikingGuide }, fallbackLabel) {
    const title = label ?? fallbackLabel;
    if (!hikingGuide) {
        element.textContent = title ? `${title}: ${value}` : value;
        return;
    }

    const link = document.createElement("a");
    link.href = guideHash;
    link.className = "hiking-time-guide-link";
    link.textContent = "DIN 33466";
    link.setAttribute("aria-haspopup", "dialog");
    element.replaceChildren(`${title} (`, link, `): ${value}`);
}

export function connectHikingTimeGuide({ dialog, content }, durationFields) {
    let pressedOnBackdrop = false;
    for (const field of durationFields) {
        field.addEventListener("click", (event) => {
            const link = event.target.closest(`a[href="${guideHash}"]`);
            if (!link) return;
            event.preventDefault();
            link.focus();
            dialog.showModal();
            content.scrollTop = 0;
        });
    }

    dialog.addEventListener("pointerdown", (event) => {
        pressedOnBackdrop = event.target === dialog;
    });

    dialog.addEventListener("pointerup", (event) => {
        if (!pressedOnBackdrop) return;
        const { left, right, top, bottom } = dialog.getBoundingClientRect();
        pressedOnBackdrop = event.clientX < left || event.clientX > right
            || event.clientY < top || event.clientY > bottom;
    });

    dialog.addEventListener("click", (event) => {
        event.stopPropagation();
        if (pressedOnBackdrop && event.target === dialog) dialog.close();
        pressedOnBackdrop = false;
    });
}
