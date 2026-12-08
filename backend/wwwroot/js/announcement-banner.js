(() => {
    const messageInput = document.querySelector('[data-announcement-message]');
    const counter = document.querySelector('[data-announcement-counter]');
    const activeInput = document.querySelector('[data-announcement-active]');
    const preview = document.querySelector('[data-announcement-preview]');
    const previewStatus = document.querySelector('[data-announcement-preview-status]');
    const previewCopies = document.querySelectorAll('[data-announcement-preview-copy]');

    if (!messageInput || !counter || !activeInput || !preview) return;

    const maxLength = Number(messageInput.getAttribute('maxlength')) || 180;

    const updatePreview = () => {
        const message = messageInput.value || 'Sua mensagem aparecerá aqui.';
        const isActive = activeInput.checked;

        counter.textContent = `${messageInput.value.length}/${maxLength}`;
        previewCopies.forEach((copy) => {
            copy.textContent = message;
        });
        preview.classList.toggle('is-inactive', !isActive);
        if (previewStatus) {
            previewStatus.textContent = isActive ? 'Ativa' : 'Desativada';
            previewStatus.classList.toggle('is-inactive', !isActive);
        }
    };

    messageInput.addEventListener('input', updatePreview);
    activeInput.addEventListener('change', updatePreview);
    updatePreview();
})();
