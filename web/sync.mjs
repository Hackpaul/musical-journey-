const authHost = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword';
const tokenHost = 'https://securetoken.googleapis.com/v1/token';

export function canAdvance(startGeneration, generation, phase, target, index, theoryOpen) {
  return startGeneration === generation && phase === 'idle' && target > index && !theoryOpen;
}

export function highest(course, complete) {
  for (let i = course.length - 1; i >= 0; i--) {
    if (complete[course[i].id]?.pitch >= 80) return i + 1;
  }
  return 0;
}

async function request(url, options, missing = false) {
  const response = await fetch(url, {
    ...options, cache: 'no-store', credentials: 'omit', redirect: 'error',
    referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000)
  });
  if (missing && response.status === 404) return null;
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
}

export async function login(project, key, email, password) {
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) || !key) {
    throw new Error('Invalid project');
  }
  const data = await request(authHost + '?key=' + encodeURIComponent(key), {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({email, password, returnSecureToken: true})
  });
  return {project, key, uid: data.localId, refresh: data.refreshToken};
}

export async function reconcile(session, local, limit, saveToken) {
  const token = await request(tokenHost + '?key=' + encodeURIComponent(session.key), {
    method: 'POST', body: new URLSearchParams({grant_type: 'refresh_token', refresh_token: session.refresh})
  });
  if (token.user_id !== session.uid || !token.id_token) throw new Error('Invalid session');
  if (token.refresh_token) saveToken(token.refresh_token);
  const path = 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(session.project)
    + '/databases/(default)/documents/piano/' + encodeURIComponent(session.uid);
  const headers = {Authorization: 'Bearer ' + token.id_token};
  const doc = await request(path, {headers}, true);
  const value = doc ? doc.fields?.lastCompletedLevel?.integerValue : '0';
  if (!/^\d+$/.test(value) || Number(value) > limit) throw new Error('Invalid level');
  const remote = Number(value);
  if (remote >= local) return remote;
  // A stale client cannot replace a newer write, even between GET and PATCH.
  const condition = doc ? 'updateTime=' + encodeURIComponent(doc.updateTime) : 'exists=false';
  await request(path + '?currentDocument.' + condition, {
    method: 'PATCH', headers: {...headers, 'Content-Type': 'application/json'},
    body: JSON.stringify({fields: {lastCompletedLevel: {integerValue: String(local)}}})
  });
  return local;
}
