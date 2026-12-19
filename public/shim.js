// Petit adaptateur : donne à la page la même interface « db » que dans l'artifact Claude,
// mais branchée sur le serveur /api/rooms/CODE. La page n'a rien d'autre à savoir.
(function () {
  function docFor(path) {
    const url = '/api/' + path; // par ex. rooms/ABCD -> /api/rooms/ABCD
    return {
      async get() {
        const j = await (await fetch(url, { cache: 'no-store' })).json();
        return { exists: !!j.s, data: () => ({ s: j.s }) };
      },
      async set(d) {
        await fetch(url, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(d),
        });
      },
      onSnapshot(cb) {
        let last = -1;
        let stop = false;
        const tick = async () => {
          if (stop) return;
          try {
            const j = await (await fetch(url, { cache: 'no-store' })).json();
            if (j.v !== last) {
              last = j.v;
              cb({ exists: !!j.s, data: () => ({ s: j.s }) });
            }
          } catch (e) { /* réseau coupé : on réessaie */ }
          if (!stop) setTimeout(tick, 1000);
        };
        tick();
        return () => { stop = true; };
      },
    };
  }
  window.claude = {
    use: async (name) => (name === 'db' ? { doc: (p) => docFor(p) } : null),
  };
})();
