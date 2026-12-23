// Cloud saves with Supabase: sign in with your email (a magic link, no password), and your island is
// saved online so you can continue on any device. The public key below is safe to ship: row level
// security in the database lets each player read and write only their own save.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export function createCloud({ toast, onLoad, current }) {
  const configured = !!(SUPABASE_URL && SUPABASE_ANON_KEY);
  let sb = null, user = null, lastPush = 0, busy = false;
  const el = () => document.getElementById('cloud');

  async function client() {
    if (!configured) return null;
    if (!sb) {
      const { createClient } = await import('@supabase/supabase-js');
      sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, detectSessionInUrl: true } });
      sb.auth.onAuthStateChange((_e, session) => { const was = user; user = session?.user ?? null; render(); if (!was && user) afterSignIn(); });
      const { data } = await sb.auth.getSession(); user = data.session?.user ?? null;
    }
    return sb;
  }

  async function push(snapshot) {
    const c = await client(); if (!c || !user) return false;
    const { error } = await c.from('saves').upsert({ user_id: user.id, data: snapshot, updated_at: new Date().toISOString() });
    if (error) { toast('Cloud save failed: ' + error.message); return false; }
    lastPush = Date.now(); return true;
  }
  async function pull() {
    const c = await client(); if (!c || !user) return null;
    const { data, error } = await c.from('saves').select('data, updated_at').eq('user_id', user.id).maybeSingle();
    if (error) { toast('Could not load your cloud save'); return null; }
    return data;
  }
  async function afterSignIn() {
    const remote = await pull(), local = current();
    if (remote?.data && (remote.data.savedAt || 0) > (local.savedAt || 0) + 60000) {
      if (confirm(`Your cloud save of ${remote.data.name || 'your island'} is newer than this one. Load it?`)) return onLoad(remote.data);
    } else await push(local);
    toast('Signed in. Your island now saves to the cloud');
  }

  function render() {
    const box = el(); if (!box) return;
    if (!configured) { box.innerHTML = '<div class="muted">Cloud saves are almost ready. For now your island saves in this browser.</div>'; return; }
    if (!user) {
      box.innerHTML = `<div class="muted">Sign in to keep your island safe and play it on any device. We email you a sign-in link, no password needed.</div>
        <div class="row"><input id="cloud-email" type="email" placeholder="you@example.com" autocomplete="email" /><button class="btn small" id="cloud-go">Send link</button></div>`;
      const go = () => signIn(document.getElementById('cloud-email').value.trim());
      box.querySelector('#cloud-go').onclick = go;
      box.querySelector('#cloud-email').onkeydown = e => e.key === 'Enter' && go();
      return;
    }
    box.innerHTML = `<div class="muted">Signed in as <b>${user.email}</b>. Your island saves to the cloud.</div>
      <div class="row"><button class="btn small" id="cloud-save">Save now</button><button class="btn small ghost" id="cloud-load">Load cloud save</button><button class="btn small ghost" id="cloud-out">Sign out</button></div>`;
    box.querySelector('#cloud-save').onclick = async () => { if (await push(current())) toast('Saved to the cloud'); };
    box.querySelector('#cloud-load').onclick = async () => { const r = await pull(); if (r?.data) { if (confirm('Load your cloud save? Unsaved changes here will be lost.')) onLoad(r.data); } else toast('No cloud save yet'); };
    box.querySelector('#cloud-out').onclick = async () => { await sb.auth.signOut(); user = null; render(); toast('Signed out'); };
  }
  async function signIn(email) {
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast('Enter your email address');
    if (busy) return; busy = true;
    const c = await client();
    const { error } = await c.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
    busy = false;
    toast(error ? 'Could not send the link: ' + error.message : 'Check your email for the sign-in link', 4000);
  }

  if (configured) client().then(render);
  return {
    render,
    // called on every local save; pushes to the cloud at most every 2 minutes
    autosave(snapshotFn) { if (user && Date.now() - lastPush > 120000) push(snapshotFn()); },
    get user() { return user; },
  };
}
