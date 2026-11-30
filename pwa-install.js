(() => {
  if (!('serviceWorker' in navigator)) return;

  let installPrompt = null;
  const installButton = document.getElementById('pwaInstallBtn');
  const installNote = document.getElementById('pwaInstallNote');

  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
    if (installNote) installNote.textContent = 'Установка приложения сейчас недоступна. ASTRO по-прежнему можно открыть в браузере.';
  });

  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  if (isStandalone && installNote) {
    installNote.textContent = 'ASTRO уже добавлен на главный экран.';
  } else if (isIos && installNote) {
    installNote.textContent = 'Чтобы установить ASTRO: нажми «Поделиться» в Safari → «На экран Домой».';
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    if (installButton) installButton.hidden = false;
    if (installNote) installNote.textContent = 'Добавь ASTRO на главный экран — приложение будет открываться в отдельном окне.';
  });

  if (installButton) {
    installButton.addEventListener('click', async () => {
      if (!installPrompt) return;
      installButton.disabled = true;
      try {
        installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (installNote) {
          installNote.textContent = choice.outcome === 'accepted'
            ? 'Спасибо! ASTRO появится среди приложений.'
            : 'Установку можно запустить позже из меню браузера.';
        }
      } catch (error) {
        if (installNote) installNote.textContent = 'Не удалось открыть установку. Используй меню браузера → «Добавить на главный экран».';
      } finally {
        installPrompt = null;
        installButton.hidden = true;
        installButton.disabled = false;
      }
    });
  }

  window.addEventListener('appinstalled', () => {
    if (installButton) installButton.hidden = true;
    if (installNote) installNote.textContent = 'ASTRO установлен и готов к запуску с главного экрана.';
    installPrompt = null;
  });
})();
