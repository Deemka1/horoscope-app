(function () {
  const allowed = new Set(['direct','youtube','tiktok','instagram','pinterest','telegram','vk','dzen','search','other']);
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get('src') || params.get('utm_source') || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const aliases = {yt:'youtube',youtu:'youtube',ig:'instagram',inst:'instagram',pin:'pinterest',tg:'telegram',tme:'telegram',yandex:'search',google:'search'};
  const source = aliases[raw] || (allowed.has(raw) ? raw : '');
  const link = document.querySelector('[data-topic-cta]');
  if (link) {
    const destination = new URL(link.getAttribute('href'), window.location.href);
    if (source) destination.searchParams.set('src', source);
    link.href = destination.pathname + destination.search + destination.hash;
  }
  const share = document.querySelector('[data-topic-share]');
  if (share && navigator.share) {
    share.hidden = false;
    share.addEventListener('click', async () => {
      try { await navigator.share({title:document.title,text:document.querySelector('meta[name="description"]')?.content || '',url:window.location.href}); }
      catch (error) { if (!error || error.name !== 'AbortError') console.warn('Share unavailable', error); }
    });
  }
})();