const offlineStatus = document.getElementById("offlineStatus");

async function prepareOffline() {
  try {
    const registration = await navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" });
    // An installed app may stay open between matches. Never reload a turn in progress.
    const checkForUpdate = () => {
      if (navigator.onLine && !registration.installing) {
        registration.update().catch(() => {
          // A failed check leaves the current offline copy available.
        });
      }
    };
    window.addEventListener("online", checkForUpdate);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") checkForUpdate();
    });
    await navigator.serviceWorker.ready;
    if (offlineStatus) offlineStatus.textContent = "Ready for offline play";
  } catch {
    if (offlineStatus) offlineStatus.textContent = "Offline setup unavailable. Try again online over HTTPS.";
  }
}

prepareOffline();
