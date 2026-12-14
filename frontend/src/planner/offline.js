if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const appBase = new URL(import.meta.env.BASE_URL, window.location.href);
  const worker = new URL('sw.js', appBase);
  navigator.serviceWorker.register(worker.href).catch(() => {
    // The editor and IndexedDB remain available if this site cannot install a worker.
  });
}
