import { describe, expect, it } from 'vitest';
import type { Profile, WorkoutSession } from '@/lib/domain/types';
import { ApiAuthService, ApiClient, type TokenStore } from './api';
import { IndexedDBRepository } from './indexeddb';
import type { Snapshot } from './repository';
import { SyncedRepository } from './synced';

/** Servidor falso con las mismas rutas que foco-back. */
function fakeServer() {
  const users = new Map<string, { password: string; snap: Snapshot }>();
  const tokens = new Map<string, string>();
  let online = true;
  let expired = false;
  const calls: string[] = [];

  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  const fetchImpl: typeof fetch = async (input, init) => {
    if (!online) throw new TypeError('Failed to fetch');
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push(`${method} ${url.pathname}`);
    const path = url.pathname;
    if (path === '/auth/register') {
      if ([...users.values()].some((u) => u.snap.profile.email === body.email))
        return json(409, { error: 'Ya hay una cuenta con ese email.' });
      const id = crypto.randomUUID();
      const profile: Profile = {
        id,
        name: body.name,
        email: body.email,
        heightCm: 0,
        age: 0,
        createdAt: new Date().toISOString(),
      };
      users.set(id, {
        password: body.password,
        snap: {
          profile,
          routine: null,
          settings: null,
          exercises: [],
          sessions: [],
          bodyweight: [],
        },
      });
      tokens.set(`t-${id}`, id);
      return json(201, { token: `t-${id}`, user: { id, email: body.email }, profile });
    }
    if (path === '/auth/login') {
      const [id, u] = [...users].find(([, u]) => u.snap.profile.email === body.email) ?? [];
      if (!id || !u || u.password !== body.password)
        return json(401, { error: 'Email o contraseña incorrectos.' });
      tokens.set(`t2-${id}`, id);
      return json(200, {
        token: `t2-${id}`,
        user: { id, email: body.email },
        profile: u.snap.profile,
      });
    }
    const token = new Headers(init?.headers).get('Authorization')?.slice(7) ?? '';
    const uid = tokens.get(token);
    if (!uid || expired) return json(401, { error: 'Sesión vencida.' });
    const snap = users.get(uid)!.snap;
    if (path === '/me/snapshot') return json(200, structuredClone(snap));
    if (path === '/me/profile') snap.profile = { ...snap.profile, ...body };
    else if (path === '/me/routine') snap.routine = body;
    else if (path === '/me/settings') snap.settings = body;
    else if (path.startsWith('/me/sessions/')) {
      const id = path.split('/').pop()!;
      snap.sessions = snap.sessions.filter((s) => s.id !== id);
      if (method === 'PUT') snap.sessions.push(body);
    } else if (path.startsWith('/me/bodyweight/')) {
      const date = path.split('/').pop()!;
      snap.bodyweight = [...snap.bodyweight.filter((b) => b.date !== date), { date, kg: body.kg }];
    } else if (path === '/me' && method === 'DELETE') users.delete(uid);
    return json(200, { ok: true });
  };
  return {
    fetchImpl,
    users,
    calls,
    setOnline: (v: boolean) => (online = v),
    expire: () => (expired = true),
  };
}

let n = 0;
function device(server: ReturnType<typeof fakeServer>) {
  const mem = new Map<string, string>();
  const store: TokenStore = {
    get: (k) => mem.get(k) ?? null,
    set: (k, v) => (v === null ? mem.delete(k) : mem.set(k, v)),
  };
  const local = new IndexedDBRepository(`dev-${++n}`);
  const api = new ApiClient('https://api.test', store, server.fetchImpl);
  const repo = new SyncedRepository(local, api);
  const auth = new ApiAuthService(
    api,
    (u, p, isNew) => repo.adopt(u, p, isNew),
    () => repo.forget(),
  );
  return { local, api, repo, auth, store };
}

const session = (id: string, sets = 1): WorkoutSession => ({
  id,
  date: '2026-12-10',
  dayName: 'Empuje',
  focus: '',
  plan: [{ exerciseId: 'wger-73', sets: 4, reps: 8 }],
  sets: Array.from({ length: sets }, () => ({
    exerciseId: 'wger-73',
    weightKg: 50,
    reps: 8,
    doneAt: 'x',
  })),
  startedAt: '2026-12-10T20:00:00Z',
  finishedAt: null,
});

describe('sincronización con el servidor', () => {
  it('registra, guarda el perfil y sube cambios', async () => {
    const server = fakeServer();
    const d = device(server);
    await d.auth.register('Luciano', 'l@m.com', '12345678');
    expect((await d.repo.getProfile())?.name).toBe('Luciano');
    expect(await d.auth.currentUser()).toMatchObject({ email: 'l@m.com' });

    await d.repo.saveRoutine({ days: [{ weekday: 0, name: 'Empuje', focus: '', exercises: [] }] });
    await d.repo.flush();
    expect([...server.users.values()][0]?.snap.routine?.days).toHaveLength(1);
    expect(await d.repo.pendingCount()).toBe(0);
  });

  it('avisa cuando cambian los datos del celu (para descartar la copia en memoria)', async () => {
    const server = fakeServer();
    const d = device(server);
    await d.auth.register('Luciano', 'l@m.com', '12345678');
    let changes = 0;
    const off = d.repo.onChange(() => changes++);
    await d.repo.saveRoutine({ days: [] });
    await d.repo.saveSession(session('s1'));
    await d.repo.deleteSession('s1');
    expect(changes).toBe(3);
    await d.repo.getRoutine();
    expect(changes).toBe(3);
    await d.auth.logout();
    expect(changes).toBe(4);
    off();
  });

  it('sin internet guarda en el celu, junta los cambios y los sube al volver', async () => {
    const server = fakeServer();
    const d = device(server);
    await d.auth.register('Lu', 'a@b.com', '12345678');
    server.setOnline(false);
    await d.repo.saveSession(session('s1', 1));
    await d.repo.saveSession(session('s1', 2));
    await d.repo.saveSession(session('s1', 3));
    await d.repo.saveBodyWeight({ date: '2026-12-10', kg: 64 });
    expect(await d.repo.flush()).toBe('sin-conexion');
    expect(await d.repo.pendingCount()).toBe(2); // 3 guardados del mismo entreno = 1 cambio
    expect((await d.repo.getSession('s1'))?.sets).toHaveLength(3);

    server.setOnline(true);
    const before = server.calls.length;
    expect(await d.repo.flush()).toBe('al-dia');
    expect(server.calls.length - before).toBe(2);
    expect([...server.users.values()][0]?.snap.sessions[0]?.sets).toHaveLength(3);
  });

  it('en otro celu, al entrar baja todo', async () => {
    const server = fakeServer();
    const a = device(server);
    await a.auth.register('Lu', 'c@d.com', '12345678');
    await a.repo.saveSession(session('s2'));
    await a.repo.saveBodyWeight({ date: '2026-12-09', kg: 63.5 });
    await a.repo.flush();

    const b = device(server);
    await b.auth.login('c@d.com', '12345678');
    expect((await b.repo.listSessions()).map((s) => s.id)).toEqual(['s2']);
    expect(await b.repo.listBodyWeight()).toEqual([{ date: '2026-12-09', kg: 63.5 }]);
  });

  it('si entra otra persona en el mismo celu, no ve los datos del anterior', async () => {
    const server = fakeServer();
    const d = device(server);
    await d.auth.register('Uno', 'uno@x.com', '12345678');
    await d.repo.saveSession(session('s3'));
    await d.repo.flush();
    await d.auth.logout();
    expect(await d.repo.listSessions()).toEqual([]);
    await d.auth.register('Dos', 'dos@x.com', '12345678');
    expect(await d.repo.listSessions()).toEqual([]);
    expect((await d.repo.getProfile())?.name).toBe('Dos');
  });

  it('si el token vence, no pierde los cambios', async () => {
    const server = fakeServer();
    const d = device(server);
    await d.auth.register('Lu', 'e@f.com', '12345678');
    server.expire();
    await d.repo.saveSession(session('s4'));
    expect(await d.repo.flush()).toBe('sesion-vencida');
    expect(await d.repo.pendingCount()).toBe(1);
  });

  it('los datos de antes de tener cuenta se suben al crearla', async () => {
    const server = fakeServer();
    const d = device(server);
    await d.local.saveProfile({
      id: 'x',
      name: 'Viejo',
      email: '',
      heightCm: 180,
      age: 21,
      createdAt: '',
    });
    await d.local.saveRoutine({
      days: [{ weekday: 2, name: 'Piernas', focus: '', exercises: [] }],
    });
    await d.local.saveSession(session('s5'));
    await d.auth.register('Lu', 'g@h.com', '12345678');
    const snap = [...server.users.values()][0]!.snap;
    expect(snap.routine?.days[0]?.name).toBe('Piernas');
    expect(snap.sessions.map((s) => s.id)).toEqual(['s5']);
    expect(snap.profile).toMatchObject({ name: 'Lu', heightCm: 180 });
  });

  it('muestra errores claros al entrar', async () => {
    const server = fakeServer();
    const d = device(server);
    await expect(d.auth.login('no@existe.com', 'x')).rejects.toMatchObject({
      code: 'credenciales',
    });
    server.setOnline(false);
    await expect(d.auth.register('a', 'b@c.com', '12345678')).rejects.toMatchObject({
      code: 'sin-conexion',
    });
  });
});
