// Relie la page au serveur /api/rooms/CODE.
// Règles : ce que le joueur vient de faire n'est jamais effacé par un état plus ancien ;
// les envois partent un par un, dans l'ordre ; si deux téléphones jouent en même temps,
// l'action du second est rejouée par-dessus celle du premier au lieu d'être perdue.
(function () {
  const docs = {};
  function docFor(path) {
    if (docs[path]) return docs[path];
    const url = '/api/' + path;
    let e = null, v = 0, s = null; // serveur, version et état connus
    let pend = [], busy = false, stash = null, cb = null, wait = 0;

    const tell = () => { if (cb) cb({ exists: !!s, data: () => ({ s }) }); };
    const closed = () => { try { return !!JSON.parse(s).closed; } catch (x) { return false; } };

    function receive(j) {
      if (e && j.e !== e) {
        // le serveur a redémarré : s'il a perdu le salon, ce téléphone le lui redonne
        e = j.e; v = 0; stash = null;
        if (!j.s && s && !closed()) { pend.push((x) => x); pump(); return; }
      }
      e = j.e;
      if (busy || pend.length) { if (!stash || j.v > stash.v) stash = j; return; }
      if (j.v <= v) return; // état déjà connu ou plus ancien
      v = j.v;
      if (j.s === s) return;
      s = j.s; tell();
    }

    async function pump() {
      if (busy || !pend.length) return;
      busy = true;
      const n = pend.length, sent = s;
      let r, j;
      const stop = new AbortController(), trop = setTimeout(() => stop.abort(), 8000); // réseau bloqué : on abandonne et on réessaie
      try {
        r = await fetch(url, { method: 'PUT', signal: stop.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ s: sent, base: v }) });
        j = await r.json();
        if (!r.ok && r.status !== 409) throw new Error('serveur');
      } catch (x) { // réseau coupé : on garde l'action et on réessaie
        clearTimeout(trop); busy = false; clearTimeout(wait); wait = setTimeout(pump, 1200); return;
      }
      clearTimeout(trop); busy = false; e = j.e; v = j.v;
      if (r.status === 409 && j.s !== sent) {
        if (j.s) { // quelqu'un a joué entre-temps : on rejoue nos actions sur son état
          let t = j.s;
          for (const redo of pend) t = redo ? redo(t) : s;
          s = t; if (t === j.s) pend = [];
          tell();
        }
        pump(); return;
      }
      pend.splice(0, n);
      if (pend.length) { pump(); return; }
      const k = stash; stash = null; if (k && k.e === e) receive(k);
    }

    async function ask() {
      const j = await (await fetch(url, { cache: 'no-store' })).json();
      receive(j); return j;
    }

    return docs[path] = {
      async get() { await ask(); return { exists: !!s, data: () => ({ s }) }; },
      async set(d, redo) { s = d.s; pend.push(redo || null); pump(); },
      onSnapshot(f) {
        cb = f;
        let es = null, top = 0;
        const open = () => { // le serveur prévient dès qu'il y a du nouveau
          if (es) es.close();
          es = new EventSource(url + '/live');
          es.onmessage = (m) => { try { const j = JSON.parse(m.data); top = j.v; receive(j); } catch (x) {} };
        };
        open();
        const back = () => { if (document.visibilityState === 'visible') { open(); ask().catch(() => {}); } };
        document.addEventListener('visibilitychange', back);
        // filet de sécurité : si on découvre ici du nouveau, c'est que le direct est mort, on le rouvre
        const t = setInterval(() => {
          const e0 = e;
          ask().then((j) => { if (j.e !== e0 || j.v > top) open(); }).catch(() => {});
        }, 5000);
        if (s) setTimeout(tell, 0);
        return () => { cb = null; es.close(); clearInterval(t); document.removeEventListener('visibilitychange', back); };
      },
    };
  }
  window.claude = { use: async (name) => (name === 'db' ? { doc: docFor } : null) };
})();
