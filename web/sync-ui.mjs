import {highest, login, reconcile} from './sync.mjs';

export function setupSync(course, completed, resume) {
  const $ = id => document.getElementById(id);
  const key = 'piano-sync-v1';
  let session, busy = false, pending = false, timer, delay = 15000;
  try { session = JSON.parse(localStorage.getItem(key)); } catch {}
  if (!Number.isInteger(session?.level) || session.level < 0 || session.level > course.length ||
      !session.uid || !session.project || !session.key || !session.refresh) session = null;
  const status = message => { $('syncStatus').textContent = message; };
  function show() {
    $('syncForm').hidden = !!session;
    $('syncActions').hidden = !session;
    $('syncResume').disabled = !session?.level;
    $('syncResume').textContent = 'Open lesson ' + Math.min(course.length, (session?.level || 0) + 1);
  }
  function store() {
    try { localStorage.setItem(key, JSON.stringify(session)); }
    catch { $('storageWarning').hidden = false; }
  }
  async function sync(onStart = false) {
    if (!session) return;
    if (busy) { pending = true; return; }
    busy = true;
    clearTimeout(timer);
    const current = session;
    const local = Math.max(current.level || 0, highest(course, completed()));
    status('Syncing level…');
    try {
      const level = await reconcile(current, local, course.length, refresh => {
        if (session !== current) throw new Error('Disconnected');
        current.refresh = refresh;
        store();
      });
      if (session !== current) return;
      current.level = level;
      store();
      show();
      delay = 15000;
      status(level ? 'Synced through lesson ' + level : 'Connected · No lessons passed yet');
      if (onStart && level) resume(Math.min(level, course.length - 1), true);
    } catch (error) {
      if (session !== current) return;
      if (/^HTTP (400|401|403)$/.test(error.message)) {
        status('Sync blocked. Check project and rules, or disconnect and sign in again.');
      } else {
        status('Sync pending · Retrying automatically');
        timer = setTimeout(() => sync(onStart), delay);
        delay = Math.min(300000, delay * 2);
      }
    } finally {
      busy = false;
      if (pending) { pending = false; sync(); }
    }
  }
  $('syncForm').onsubmit = async event => {
    event.preventDefault();
    $('syncConnect').disabled = true;
    status('Signing in…');
    try {
      const data = await login($('syncProject').value.trim(), $('syncKey').value.trim(),
        $('syncEmail').value.trim(), $('syncPassword').value);
      session = {...data, level: 0};
      store();
      show();
      sync(true);
    } catch {
      status('Sign-in failed. Check your connection, project key and account.');
    } finally {
      $('syncPassword').value = '';
      $('syncConnect').disabled = false;
    }
  };
  $('syncNow').onclick = () => sync();
  $('syncResume').onclick = () => {
    $('courseDialog').close();
    resume(Math.min(course.length - 1, session.level));
  };
  $('syncOff').onclick = () => {
    clearTimeout(timer);
    session = null;
    try { localStorage.removeItem(key); } catch { $('storageWarning').hidden = false; }
    show();
    status('Disconnected · Local practice data kept');
  };
  show();
  window.addEventListener('online', () => sync(true));
  if (session) {
    const cached = Math.max(session.level, highest(course, completed()));
    if (cached) resume(Math.min(course.length - 1, cached), true);
    sync(true);
  }
  return () => {
    if (session && highest(course, completed()) > session.level) sync();
  };
}
