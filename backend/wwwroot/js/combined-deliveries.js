(() => {
    const copyButtons = document.querySelectorAll('[data-copy-code]');
    if (!copyButtons.length) return;

    copyButtons.forEach((button) => {
        button.addEventListener('click', async () => {
            const target = document.getElementById(button.dataset.copyCode);
            const label = button.querySelector('[data-copy-label]');
            if (!target || !navigator.clipboard) return;

            await navigator.clipboard.writeText(target.textContent.trim());
            if (!label) return;

            const originalLabel = label.textContent;
            label.textContent = 'Copiado';
            button.classList.add('is-copied');
            window.setTimeout(() => {
                label.textContent = originalLabel;
                button.classList.remove('is-copied');
            }, 1800);
        });
    });
})();
