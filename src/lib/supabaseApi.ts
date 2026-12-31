import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type User } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { MESSAGES } from './config';
import { desktop } from './desktop';
import { hideLocation } from './hide-location';
import { CHAT_TYPES, MAX_FILE_BYTES } from './media';
import { fetchInTime } from './timeout';
import type { Api, Ask, Category, Contact, ItemQuery, Me, Message, MyNeed, Part } from './types';
import { createWho } from './who';

type Row = Record<string, any>;
type Reply = PromiseLike<{ data: any; error: { message: string; code?: string } | null }>;

const DUPLICATE = '23505'; // the database already has a row with this id
const codeOf = (e: unknown) => (e as { code?: string } | null)?.code;
const YEAR = '31536000'; // item photos never change, so phones and browsers keep them

/** Google and Apple send people back to this address in the phone and desktop apps. */
const APP_REDIRECT = 'dastekher://auth';

export function createSupabaseApi(url: string, key: string): Api {
  const inBrowserTab = Platform.OS === 'web' && !desktop;
  const db = createClient(url, key, {
    // On the web build AsyncStorage is backed by localStorage.
    auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, flowType: 'pkce', detectSessionInUrl: inBrowserTab },
    global: { fetch: fetchInTime },
  });
  const listeners = new Set<(me: Me | null | undefined) => void>();
  const who = createWho<User, Me>(loadMe, (me) => listeners.forEach((cb) => cb(me)));

  async function run<T = any>(query: Reply): Promise<T> {
    const { data, error } = await query;
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return data as T;
  }
  const rows = (query: Reply) => run<Row[]>(query);

  async function uid(): Promise<string> {
    const { data } = await db.auth.getSession();
    if (!data.session) throw new Error('not_signed_in');
    who.check(data.session.user); // lists and the details on the screen always belong to the same person
    return data.session.user.id;
  }
  async function loadMe(user: User): Promise<Me> {
    const { data } = await db.from('profiles').select('name, private_details(gender, born), suspensions(created_at), admins(id)').eq('id', user.id).maybeSingle();
    const details = data?.private_details as Row | null | undefined;
    const phone = user.phone ? `+${user.phone.replace(/^\+/, '')}` : null;
    return { id: user.id, name: data?.name ?? '', email: user.email || null, phone, since: user.created_at, gender: details?.gender ?? null, born: details?.born ?? null, suspended: !!data?.suspensions, admin: !!data?.admins };
  }
  async function refreshMe() {
    const { data } = await db.auth.getUser();
    if (data.user) await who.follow(data.user);
  }

  /** Saves a new row that carries its own id. If an earlier try already saved it, that is fine too. Resolves false then. */
  async function saveOnce(query: Reply): Promise<boolean> {
    try {
      await run(query);
      return true;
    } catch (e) {
      if (codeOf(e) === DUPLICATE) return false;
      throw e;
    }
  }

  // Posts without a district are matched by distance instead.
  const reach = ({ place, within, category, skip, take }: Pick<ItemQuery, 'place' | 'within' | 'category'> & Part) => ({
    skip, take,
    my_lat: place.lat, my_lng: place.lng, radius_km: typeof within === 'number' ? within : within === 'everywhere' ? 20_000 : 25, cat: category,
    in_district: typeof within === 'number' || within === 'everywhere' ? null : place.district ?? null, in_tehsil: within === 'tehsil' ? place.tehsil ?? null : null,
  });
  const photoUrls = (paths: string[]) => paths.map((p) => db.storage.from('photos').getPublicUrl(p).data.publicUrl);
  const toAsk = (r: Row): Ask => ({ id: r.id, userId: r.user_id, userName: r.profiles?.name ?? '', note: r.note, status: r.status });
  const toMessage = (r: Row): Message => ({ id: r.id, chatId: r.chat_id, sender: r.sender, kind: r.kind, body: r.body, file: r.file, seconds: r.seconds, lat: r.lat, lng: r.lng, createdAt: r.created_at });
  const fileUrls = new Map<string, { url: string; until: number }>();
  async function removePhotos(paths: string[]) {
    if (paths.length) await run(db.storage.from('photos').remove(paths));
  }

  async function appleOnIphone(): Promise<boolean> {
    const nonce = Crypto.randomUUID();
    let credential: AppleAuthentication.AppleAuthenticationCredential;
    try {
      credential = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
        nonce: await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce),
      });
    } catch (e: any) {
      if (e?.code === 'ERR_REQUEST_CANCELED') return false;
      throw e;
    }
    if (!credential.identityToken) throw new Error('sign_in_failed');
    await run(db.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken, nonce }));
    // Apple shares the name only the first time, so keep it now.
    const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ').slice(0, 40);
    if (name) {
      await db.from('profiles').update({ name }).eq('id', await uid()).eq('name', '');
      await refreshMe();
    }
    return true;
  }

  return {
    demo: false,

    onAuth(cb) {
      listeners.add(cb);
      const { data } = db.auth.onAuthStateChange((event, session) => {
        // Supabase holds a lock during this callback, so query after it returns.
        setTimeout(() => {
          if (session && event === 'TOKEN_REFRESHED') who.check(session.user);
          else void who.follow(session?.user ?? null);
        }, 0);
      });
      return () => {
        listeners.delete(cb);
        data.subscription.unsubscribe();
      };
    },

    async signInWith(provider) {
      // Google otherwise picks the last account by itself. This always lets the person choose.
      const queryParams = provider === 'google' ? { prompt: 'select_account' } : undefined;
      if (provider === 'apple' && Platform.OS === 'ios') return appleOnIphone();
      if (inBrowserTab) {
        await run(db.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin, queryParams } }));
        return true; // the page is now leaving for Google or Apple
      }
      const { url: page } = await run<{ url: string }>(
        db.auth.signInWithOAuth({ provider, options: { redirectTo: APP_REDIRECT, skipBrowserRedirect: true, queryParams } }),
      );
      let back: string | null;
      if (desktop) back = await desktop.signIn(page);
      else {
        const result = await WebBrowser.openAuthSessionAsync(page, APP_REDIRECT);
        back = result.type === 'success' ? result.url : null;
      }
      if (!back) return false;
      const code = /[?&]code=([^&#]+)/.exec(back)?.[1];
      if (!code) throw new Error('sign_in_failed');
      await run(db.auth.exchangeCodeForSession(decodeURIComponent(code)));
      return true;
    },
    async sendCode(to: Contact) {
      await run(db.auth.signInWithOtp(to.kind === 'email' ? { email: to.value } : { phone: to.value }));
    },
    async verifyCode(to, token) {
      const { error } = await db.auth.verifyOtp(
        to.kind === 'email' ? { email: to.value, token, type: 'email' } : { phone: to.value, token, type: 'sms' },
      );
      if (error) throw new Error('bad_code');
    },
    async signInWithPassword(email, password) {
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error) throw new Error('bad_password');
    },
    async changeContact(to) {
      await run(db.auth.updateUser(to.kind === 'email' ? { email: to.value } : { phone: to.value }));
    },
    async confirmContact(to, token) {
      const { error } = await db.auth.verifyOtp(
        to.kind === 'email' ? { email: to.value, token, type: 'email_change' } : { phone: to.value, token, type: 'phone_change' },
      );
      if (error) throw new Error('bad_code');
      await refreshMe();
    },
    async setName(name) {
      await run(db.from('profiles').update({ name }).eq('id', await uid()));
      await refreshMe();
    },
    async saveProfile(name, gender, born) {
      await run(db.rpc('save_profile', { my_name: name, my_gender: gender, my_born: born }));
      await refreshMe();
    },
    async signOut() {
      await db.auth.signOut({ scope: 'local' });
    },
    async deleteAccount() {
      const id = await uid();
      for (;;) {
        const files = await rows(db.storage.from('photos').list(id, { limit: 100 }));
        if (!files.length) break;
        await removePhotos(files.map((f) => `${id}/${f.name}`));
      }
      for (;;) {
        const files = await run<string[]>(db.rpc('my_chat_files'));
        if (!files.length) break;
        await run(db.storage.from('chat').remove(files));
      }
      await run(db.rpc('delete_account'));
      await db.auth.signOut({ scope: 'local' });
    },

    async items({ q, byDistance, ...query }) {
      const found = await rows(db.rpc('nearby_items', { ...reach(query), q: q.trim() || null, by_distance: byDistance }));
      return found.map((r) => ({ id: r.id, title: r.title, category: r.category, photos: photoUrls(r.photos), area: r.area, district: r.district, tehsil: r.tehsil, status: r.status, createdAt: r.created_at, distanceKm: r.distance_km }));
    },
    async item(id) {
      const r = await run<Row | null>(db.from('items').select('*, profiles!items_owner_fkey(name, created_at)').eq('id', id).maybeSingle());
      return r && {
        id: r.id, owner: r.owner, ownerName: r.profiles.name, ownerSince: r.profiles.created_at, title: r.title, description: r.description,
        category: r.category, condition: r.condition, photos: photoUrls(r.photos), area: r.area, district: r.district, tehsil: r.tehsil,
        audience: r.audience, status: r.status, closedAt: r.closed_at, views: r.views, createdAt: r.created_at,
      };
    },
    async addItem({ photoUris, place, ...item }) {
      const me = await uid();
      const paths: string[] = [];
      try {
        for (const uri of photoUris) {
          const path = `${me}/${Crypto.randomUUID()}.jpg`;
          const body = await (await fetch(uri)).arrayBuffer();
          await run(db.storage.from('photos').upload(path, body, { contentType: 'image/jpeg', cacheControl: YEAR }));
          paths.push(path);
        }
      } catch (e) {
        await removePhotos(paths).catch(() => {}); // the post failed, so do not leave its photos behind
        throw e;
      }
      try {
        const saved = await saveOnce(db.from('items').insert({ ...item, ...place, photos: paths }));
        if (!saved) await removePhotos(paths).catch(() => {}); // an earlier try got through, with its own photos
        return item.id;
      } catch (e) {
        // With a code, the database refused the post. Without one, the answer was lost and the post may be there, needing its photos.
        if (codeOf(e)) await removePhotos(paths).catch(() => {});
        throw e;
      }
    },
    async deleteItem(id) {
      const deleted = await rows(db.from('items').delete().eq('id', id).select('photos'));
      if (!deleted.length) throw new Error('not_deleted'); // the database skips rows it may not delete without an error
      await removePhotos(deleted.flatMap((r) => r.photos)).catch(() => {});
    },
    viewItem: (id) => run(db.rpc('view_item', { item: id })),
    async myItems() {
      const found = await rows(db.from('items').select('*, requests(count)').eq('owner', await uid()).order('created_at', { ascending: false }));
      return found.map((r) => ({ id: r.id, title: r.title, category: r.category, photos: photoUrls(r.photos), status: r.status, views: r.views, asks: r.requests[0]?.count ?? 0 }));
    },

    async myAskFor(itemId) {
      const r = await run<Row | null>(db.from('requests').select('*').eq('item_id', itemId).eq('user_id', await uid()).maybeSingle());
      return r && toAsk(r);
    },
    async ask(itemId, note) {
      await saveOnce(db.from('requests').insert({ item_id: itemId, note })); // one request each for an item
    },
    cancelAsk: (askId) => run(db.rpc('cancel_request', { req: askId })),
    async asksFor(itemId) {
      return (await rows(db.from('requests').select('*, profiles!requests_user_id_fkey(name)').eq('item_id', itemId).order('created_at'))).map(toAsk);
    },
    async myAsks() {
      const found = await rows(db.from('requests').select('*, items(title, category, photos, status)').eq('user_id', await uid()).order('created_at', { ascending: false }));
      return found.filter((r) => r.items).map((r) => ({ id: r.id, itemId: r.item_id, title: r.items.title, category: r.items.category as Category, photos: photoUrls(r.items.photos), status: r.status, itemStatus: r.items.status }));
    },
    chatWith: (askId) => run<string>(db.rpc('chat_with_asker', { req: askId })),
    choose: (askId) => run<string>(db.rpc('choose_request', { req: askId })),
    reopen: (itemId) => run(db.rpc('reopen_item', { item: itemId })),
    markGiven: (itemId) => run(db.rpc('mark_given', { item: itemId })),
    closeItem: (itemId) => run(db.rpc('close_item', { item: itemId })),

    async needs(query) {
      const found = await rows(db.rpc('nearby_needs', reach(query)));
      return found.map((r) => ({ id: r.id, userId: r.user_id, userName: r.user_name, title: r.title, description: r.description, category: r.category, area: r.area, district: r.district, tehsil: r.tehsil, createdAt: r.created_at, distanceKm: r.distance_km }));
    },
    async addNeed({ place, ...need }) {
      await saveOnce(db.from('needs').insert({ ...need, ...place }));
    },
    async deleteNeed(id) {
      const deleted = await rows(db.from('needs').delete().eq('id', id).select('id'));
      if (!deleted.length) throw new Error('not_deleted');
    },
    async myNeeds() {
      return await rows(db.from('needs').select('id, title, category').eq('user_id', await uid()).order('created_at', { ascending: false })) as MyNeed[];
    },
    offer: (needId) => run<string>(db.rpc('offer_need', { need: needId })),

    async chats() {
      return (await rows(db.rpc('my_chats'))).map((r) => ({ id: r.id, itemId: r.item_id, title: r.title, otherId: r.other, otherName: r.other_name, lastBody: r.last_body, lastKind: r.last_kind, lastAt: r.last_at, unread: r.unread }));
    },
    async messages(chatId, before) {
      let query = db.from('messages').select('*').eq('chat_id', chatId);
      if (before) query = query.lt('created_at', before);
      const latest = await rows(query.order('created_at', { ascending: false }).limit(MESSAGES));
      return latest.reverse().map(toMessage);
    },
    async send(chatId, body, id) {
      await saveOnce(db.from('messages').insert({ id, chat_id: chatId, body }));
      return toMessage(await run<Row>(db.from('messages').select('*').eq('id', id).single()));
    },
    async sendFile(chatId, { kind, uri, type, seconds }) {
      const ending = CHAT_TYPES[type];
      if (!ending) throw new Error('file_type');
      const body = await (await fetch(uri)).arrayBuffer();
      if (body.byteLength > MAX_FILE_BYTES) throw new Error('too_big');
      if (kind === 'video') hideLocation(new Uint8Array(body));
      const file = `${chatId}/${await uid()}/${Crypto.randomUUID()}.${ending}`;
      await run(db.storage.from('chat').upload(file, body, { contentType: type }));
      try {
        return toMessage(await run<Row>(db.from('messages').insert({ chat_id: chatId, kind, file, seconds }).select().single()));
      } catch (e) {
        if (codeOf(e)) await db.storage.from('chat').remove([file]).catch(() => {}); // refused, so do not leave its file behind
        throw e;
      }
    },
    async sendLocation(chatId, { lat, lng }) {
      return toMessage(await run<Row>(db.from('messages').insert({ chat_id: chatId, kind: 'location', lat, lng }).select().single()));
    },
    async fileUrl(file) {
      const saved = fileUrls.get(file);
      if (saved && saved.until > Date.now()) return saved.url;
      const { signedUrl } = await run<{ signedUrl: string }>(db.storage.from('chat').createSignedUrl(file, 3600));
      fileUrls.set(file, { url: signedUrl, until: Date.now() + 50 * 60_000 });
      return signedUrl;
    },
    markRead: (chatId) => run(db.rpc('mark_read', { chat: chatId })),
    onMessage(chatId, cb) {
      // New messages arrive live. When there is no live connection (bad internet, or the server has too many), look every few seconds.
      let live = false;
      let since: string | null = null;
      const look = setInterval(async () => {
        if (live) return;
        try {
          let query = db.from('messages').select('*').eq('chat_id', chatId);
          if (since) query = query.gt('created_at', since);
          const found = (await rows(query.order('created_at', { ascending: false }).limit(10))).reverse();
          if (found.length) since = found[found.length - 1].created_at;
          found.forEach((r) => cb(toMessage(r)));
        } catch {} // still no internet: the next look tries again
      }, 8_000);
      const channel = db
        .channel(`chat-${chatId}-${Crypto.randomUUID()}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` }, (p) => cb(toMessage(p.new)))
        .subscribe((state) => (live = state === 'SUBSCRIBED'));
      return () => {
        clearInterval(look);
        void db.removeChannel(channel);
      };
    },

    async allPosts({ q, skip, take }) {
      const found = await rows(db.rpc('all_posts', { q: q.trim() || null, skip, take }));
      return found.map((r) => ({ kind: r.kind, id: r.id, title: r.title, description: r.description, category: r.category, photos: photoUrls(r.photos), area: r.area, status: r.status, createdAt: r.created_at, ownerName: r.owner_name, reports: r.reports }));
    },
    async deleteAnyPost(kind, id) {
      const photos = await run<string[]>(db.rpc('admin_delete_post', { kind, post: id }));
      await removePhotos(photos).catch(() => {});
    },

    report: (kind, id, reason) => run(db.rpc('report', { kind, target: id, why: reason })),
    async block(userId) {
      const { error } = await db.from('blocks').insert({ blocked: userId });
      if (error && error.code !== DUPLICATE) throw new Error(error.message);
    },
    async unblock(userId) {
      await run(db.from('blocks').delete().eq('blocked', userId));
    },
    async blocked() {
      return (await rows(db.from('blocks').select('blocked, profiles!blocks_blocked_fkey(name)'))).map((r) => ({ id: r.blocked, name: r.profiles.name }));
    },
  };
}
