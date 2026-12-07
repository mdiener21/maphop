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

export function connectHikingTimeGuide(dialog, durationFields) {
    for (const field of durationFields) {
        field.addEventListener("click", (event) => {
            const link = event.target.closest(`a[href="${guideHash}"]`);
            if (!link) return;
            event.preventDefault();
            link.focus();
            dialog.showModal();
            dialog.scrollTop = 0;
        });
    }

    dialog.addEventListener("click", (event) => {
        event.stopPropagation();
        if (event.target === dialog) dialog.close();
    });
}
