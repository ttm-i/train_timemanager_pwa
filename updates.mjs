export async function watchForUpdates() {
  if (!('serviceWorker' in navigator)) return;
  const workers = navigator.serviceWorker;
  const notice = document.getElementById('update-notice');
  const status = document.getElementById('update-status');
  const button = document.getElementById('apply-update');
  let pageWorker = workers.controller;
  let activationTimeout;
  let registration;

  try {
    registration = await workers.register('./sw.js', { updateViaCache: 'none' });
  } catch (error) {
    console.error(error);
    return;
  }

  function showUpdate() {
    if (!pageWorker) return;
    const waiting = registration.waiting;
    const hasWaitingUpdate = waiting && waiting !== pageWorker;
    if (!hasWaitingUpdate && pageWorker === workers.controller) return;
    notice.hidden = false;
    status.textContent = '新しいバージョンがあります';
  }

  workers.addEventListener('controllerchange', () => {
    if (activationTimeout) {
      clearTimeout(activationTimeout);
      window.location.reload();
      return;
    }
    if (!pageWorker) pageWorker = workers.controller;
    showUpdate();
  });

  function observeInstall() {
    const installing = registration.installing;
    installing?.addEventListener('statechange', () => {
      if (installing.state === 'installed') showUpdate();
    });
  }

  async function check() {
    if (document.hidden || !navigator.onLine) return;
    try {
      await registration.update();
      showUpdate();
    } catch {
      // A failed check leaves the current timetable available.
    }
  }

  registration.addEventListener('updatefound', observeInstall);
  observeInstall();
  document.addEventListener('visibilitychange', check);
  window.addEventListener('pageshow', check);
  window.addEventListener('online', check);

  button.onclick = () => {
    if (document.querySelector('dialog[open]')) return;
    if (pageWorker && workers.controller !== pageWorker) {
      window.location.reload();
      return;
    }
    const next = registration.waiting;
    if (!next) return;
    button.disabled = true;
    status.textContent = '更新しています';
    activationTimeout = setTimeout(() => {
      activationTimeout = undefined;
      button.disabled = false;
      status.textContent = 'もう一度更新をお試しください';
    }, 10_000);
    next.postMessage('activate-update');
  };

  pageWorker ??= workers.controller;
  showUpdate();
  check();
}
