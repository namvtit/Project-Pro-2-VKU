import api from './api';

const prefix = 'chefone-diary:';
const profileKey = 'chefone_profile';
const tokenKey = 'chefone_token';
const parse = (key) => {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
};
const profile = () => parse(profileKey);
const owner = () => profile()?.id ?? null;
const records = () => Object.keys(localStorage).filter((key) => key.startsWith(prefix))
  .map(parse).filter(Boolean);
const save = (record) => localStorage.setItem(prefix + record.entry.id, JSON.stringify(record));

let listener = () => {};
let activeSync;
let syncAgain = false;
let errorMessage = '';
const publish = () => listener(
  records().filter((row) => !row.deleted && (!row.owner || row.owner === owner()))
    .map(({ entry, pending }) => ({ ...entry, pending })),
  errorMessage,
  profile(),
);

export function saveDiaryEntry(entry) {
  const stored = { ...entry, id: crypto.randomUUID(), calories: Math.round(entry.calories) };
  save({ entry: stored, owner: owner(), pending: true });
  publish();
  void syncDiary();
  return stored;
}

export function removeDiaryEntry(id) {
  const record = parse(prefix + id);
  if (!record || (record.owner && record.owner !== owner())) return;
  if (record.owner) save({ ...record, deleted: true, pending: true });
  else localStorage.removeItem(prefix + id);
  publish();
  void syncDiary();
}

function payload(entry) {
  const { id, date, mealType, foodName, quantity, unit, calories, protein, carbs, fat, fromPhoto } = entry;
  return { clientId: id, date, mealType, foodName, quantity, unit, calories, protein, carbs, fat, fromPhoto };
}

async function synchronize() {
  const token = localStorage.getItem(tokenKey);
  if (!navigator.onLine || !token) return;
  const config = { headers: { Authorization: `Bearer ${token}` } };
  const { data: user } = await api.get('/auth/me', config);
  if (token !== localStorage.getItem(tokenKey)) return;
  localStorage.setItem(profileKey, JSON.stringify(user));

  // A cross-tab lock binds anonymous entries to the first verified account.
  for (const row of records()) {
    if (!row.owner && row.pending) save({ ...row, owner: user.id });
  }
  for (const row of records()) {
    if (row.owner !== user.id || !row.pending) continue;
    if (token !== localStorage.getItem(tokenKey)) return;
    const key = prefix + row.entry.id;
    try {
      if (row.deleted) {
        await api.delete(`/calories/${row.entry.id}`, config).catch((error) => {
          if (error.status !== 404) throw error;
        });
        localStorage.removeItem(key);
      } else {
        const { data } = await api.post('/calories', payload(row.entry), config);
        if (!parse(key)?.deleted) save({ ...row, entry: data, pending: false });
      }
    } catch (error) {
      if (error.status !== 400) throw error;
      errorMessage = 'A diary entry could not sync. Review the pending entry and add it again.';
    }
  }

  const { data: entries } = await api.get('/calories', {
    ...config, params: { from: '1900-01-01', to: '9999-12-31' },
  });
  if (token !== localStorage.getItem(tokenKey)) return;
  const remoteIds = new Set(entries.map(({ id }) => id));
  for (const row of records()) {
    if (row.owner === user.id && !row.pending && !remoteIds.has(row.entry.id)) {
      localStorage.removeItem(prefix + row.entry.id);
    }
  }
  for (const entry of entries) {
    if (!parse(prefix + entry.id)?.pending) save({ entry, owner: user.id, pending: false });
  }
}

export function syncDiary() {
  if (activeSync) {
    syncAgain = true;
    return activeSync;
  }
  errorMessage = '';
  activeSync = Promise.resolve().then(() => navigator.locks
    ? navigator.locks.request('chefone-diary-sync', synchronize)
    : synchronize()).catch((error) => {
    errorMessage = error.status === 401 ? 'Sign in again to sync your diary.' :
      'Diary sync is unavailable. Pending entries are saved on this device.';
  }).finally(() => {
    activeSync = undefined;
    publish();
    if (syncAgain) {
      syncAgain = false;
      void syncDiary();
    }
  });
  return activeSync;
}

export function startDiarySync(onChange) {
  listener = onChange;
  const onStorage = (event) => {
    if (event.key === tokenKey || event.key === profileKey || event.key?.startsWith(prefix)) publish();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener('online', syncDiary);
  window.addEventListener('focus', syncDiary);
  window.addEventListener('chefone-session', () => {
    errorMessage = '';
    publish();
    void syncDiary();
  });
  window.setInterval(() => {
    const user = owner();
    if (navigator.onLine && localStorage.getItem(tokenKey) &&
        records().some((row) => row.pending && (!row.owner || row.owner === user))) {
      void syncDiary();
    }
  }, 60_000);
  publish();
  void syncDiary();
}
