// Sample data so the app can be tried before a backend exists. Nothing here is saved or sent.
// app.config.ts refuses to make a store build that would use this.
import { MESSAGES } from './config';
import type { Api, Ask, Chat, Item, Me, Message, Need } from './types';

const ago = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString();
const since = ago(24 * 90);
let next = 1;
const newId = () => `demo-${next++}`;
const ME = 'me';
const people: Record<string, string> = { ayesha: 'Ayesha', bilal: 'Bilal', hina: 'Hina', usman: 'Usman' };

type DemoItem = Item & { km: number };
type DemoAsk = Ask & { itemId: string };
type DemoChat = Omit<Chat, 'otherName' | 'lastBody' | 'lastKind' | 'lastAt'>;

export function createDemoApi(): Api {
  let me: Me | null = null;
  const listeners = new Set<(me: Me | null | undefined) => void>();
  const messageListeners = new Map<string, Set<(m: Message) => void>>();
  const blockedIds = new Set<string>();

  const sample = (id: string, owner: string, title: string, category: Item['category'], condition: Item['condition'], area: string, km: number, hours: number, description: string): DemoItem =>
    ({ id, owner, ownerName: '', ownerSince: since, title, category, condition, area, district: null, tehsil: null, audience: 'both', km, description, photos: [], status: 'available', closedAt: null, views: owner === ME ? 12 : 0, createdAt: ago(hours) });
  let items: DemoItem[] = [
    sample('s1', 'ayesha', 'Pedestal fan', 'electronics', 'good', 'Near the main market', 1, 3, 'Works on all three speeds. We moved to a house with ceiling fans.'),
    sample('s2', 'bilal', 'Class 9 and 10 science books', 'books', 'used', 'Near the college', 2, 8, 'Physics, chemistry and biology. A few pages have pencil notes.'),
    sample('s3', 'hina', 'Wooden study table', 'furniture', 'good', 'Near the park', 3, 20, 'One drawer, about four feet wide. You will need a small pickup.'),
    sample('s4', 'usman', "Children's winter jackets", 'clothes', 'good', 'Near the hospital', 4, 26, 'Three jackets, ages 5 to 8. Washed and ready to wear.'),
    sample('s5', 'ayesha', 'Money plant cuttings', 'plants', 'new', 'Near the main market', 1, 30, 'Rooted in water. Bring a small jar.'),
    sample('s6', 'bilal', 'Bicycle, 20 inch', 'sports', 'repair', 'Near the college', 2, 50, 'Needs a new rear tube. Brakes and chain are fine.'),
    sample('mine', ME, 'Pressure cooker, 5 litre', 'kitchen', 'good', 'Your area', 1, 5, 'Comes with a spare rubber ring.'),
  ];
  let asks: DemoAsk[] = [
    { id: 'a1', itemId: 'mine', userId: 'hina', userName: 'Hina', note: 'My sister has just moved into her first home and has no cooker yet.', status: 'pending' },
    { id: 'a2', itemId: 'mine', userId: 'usman', userName: 'Usman', note: 'I cook for four students in our hostel. I can collect it any evening.', status: 'pending' },
  ];
  let needs: Need[] = [
    { id: 'n1', userId: 'usman', userName: 'Usman', title: 'Reading glasses, +2.0', description: 'For my father. An old frame is fine.', category: 'other', area: 'Near the hospital', district: null, tehsil: null, createdAt: ago(6), distanceKm: 4 },
    { id: 'n2', userId: 'hina', userName: 'Hina', title: 'School bag for class 3', description: '', category: 'books', area: 'Near the park', district: null, tehsil: null, createdAt: ago(28), distanceKm: 3 },
  ];
  const chats: DemoChat[] = [];
  const messages: Message[] = [];

  const wait = () => new Promise((r) => setTimeout(r, 150));
  const nameOf = (id: string) => (id === ME ? me?.name ?? '' : people[id] ?? '');
  const setMe = (value: Me | null) => {
    me = value;
    listeners.forEach((cb) => cb(value));
  };
  const signIn = (part: Partial<Me>) => setMe({ id: ME, name: '', email: null, phone: null, since: new Date().toISOString(), gender: null, born: null, suspended: false, admin: true, ...part });
  const find = <T extends { id: string }>(list: T[], id: string) => {
    const found = list.find((x) => x.id === id);
    if (!found) throw new Error('not_allowed');
    return found;
  };
  const openChat = (title: string, otherId: string, itemId: string | null) => {
    const old = chats.find((c) => c.title === title && c.otherId === otherId);
    if (old) return old.id;
    const chat = { id: newId(), itemId, title, otherId, unread: false };
    chats.push(chat);
    return chat.id;
  };
  const push = (chatId: string, sender: string, part: Partial<Message>) => {
    const m: Message = { id: newId(), chatId, sender, kind: 'text', body: '', file: null, seconds: null, lat: null, lng: null, createdAt: new Date().toISOString(), ...part };
    messages.push(m);
    messageListeners.get(chatId)?.forEach((cb) => cb(m));
    return m;
  };

  return {
    demo: true,
    onAuth(cb) {
      listeners.add(cb);
      setTimeout(() => cb(me), 0);
      return () => void listeners.delete(cb);
    },
    async signInWith(provider) {
      await wait();
      signIn({ name: 'Sample Person', email: `sample@${provider}.example` });
      return true;
    },
    sendCode: wait as Api['sendCode'],
    async verifyCode(to) {
      await wait();
      signIn({ [to.kind]: to.value });
    },
    async signInWithPassword(email) {
      signIn({ email });
    },
    changeContact: wait as Api['changeContact'],
    async confirmContact(to) {
      if (me) setMe({ ...me, [to.kind]: to.value });
    },
    async setName(name) {
      if (me) setMe({ ...me, name });
    },
    async saveProfile(name, gender, born) {
      if (me) setMe({ ...me, name, gender, born });
    },
    async signOut() {
      setMe(null);
    },
    async deleteAccount() {
      items = items.filter((i) => i.owner !== ME);
      needs = needs.filter((n) => n.userId !== ME);
      asks = asks.filter((a) => a.userId !== ME);
      chats.length = messages.length = 0;
      setMe(null);
    },

    async items({ within, category, q, byDistance, skip, take }) {
      await wait();
      const word = q.trim().toLowerCase();
      return items
        .filter((i) => (i.status === 'available' || i.status === 'reserved') && !blockedIds.has(i.owner) && (typeof within === 'string' || i.km <= within))
        .filter((i) => i.owner === ME || i.audience === 'both' || i.audience === me?.gender)
        .filter((i) => (!category || i.category === category) && `${i.title} ${i.description}`.toLowerCase().includes(word))
        .sort((a, b) => (byDistance ? a.km - b.km : 0) || b.createdAt.localeCompare(a.createdAt))
        .slice(skip, skip + take)
        .map(({ km, ...i }) => ({ ...i, distanceKm: km }));
    },
    async item(id) {
      const found = items.find((i) => i.id === id);
      return found ? { ...found, ownerName: nameOf(found.owner) } : null;
    },
    async addItem({ photoUris, place, ...input }) {
      items.push({ ...input, owner: ME, ownerName: '', ownerSince: since, photos: photoUris, area: place.area, district: place.district ?? null, tehsil: place.tehsil ?? null, km: 0, status: 'available', closedAt: null, views: 0, createdAt: new Date().toISOString() });
      return input.id;
    },
    async deleteItem(id) {
      items = items.filter((i) => i.id !== id);
    },
    async viewItem() {},
    async myItems() {
      return items.filter((i) => i.owner === ME).map((i) => ({ ...i, asks: asks.filter((a) => a.itemId === i.id).length }));
    },

    async myAskFor(itemId) {
      return asks.find((a) => a.itemId === itemId && a.userId === ME) ?? null;
    },
    async ask(itemId, note) {
      asks.push({ id: newId(), itemId, userId: ME, userName: nameOf(ME), note, status: 'pending' });
    },
    async cancelAsk(askId) {
      const ask = find(asks, askId);
      if (ask.status === 'chosen') find(items, ask.itemId).status = 'available';
      asks = asks.filter((a) => a !== ask);
    },
    async asksFor(itemId) {
      return asks.filter((a) => a.itemId === itemId);
    },
    async myAsks() {
      return asks.filter((a) => a.userId === ME).map((a) => ({ ...find(items, a.itemId), id: a.id, itemId: a.itemId, status: a.status, itemStatus: find(items, a.itemId).status }));
    },
    async chatWith(askId) {
      const ask = find(asks, askId);
      return openChat(find(items, ask.itemId).title, ask.userId, ask.itemId);
    },
    async choose(askId) {
      const ask = find(asks, askId);
      const item = find(items, ask.itemId);
      ask.status = 'chosen';
      item.status = 'reserved';
      return openChat(item.title, ask.userId, item.id);
    },
    async reopen(itemId) {
      find(items, itemId).status = 'available';
      asks.filter((a) => a.itemId === itemId && a.status === 'chosen').forEach((a) => (a.status = 'declined'));
    },
    async markGiven(itemId) {
      Object.assign(find(items, itemId), { status: 'given', closedAt: new Date().toISOString() });
    },
    async closeItem(itemId) {
      Object.assign(find(items, itemId), { status: 'given', closedAt: new Date().toISOString() });
      asks.filter((a) => a.itemId === itemId).forEach((a) => (a.status = 'declined'));
    },

    async needs({ within, category, skip, take }) {
      await wait();
      return needs
        .filter((n) => !blockedIds.has(n.userId) && (typeof within === 'string' || n.distanceKm <= within) && (!category || n.category === category))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(skip, skip + take);
    },
    async addNeed({ place, ...input }) {
      needs.push({ ...input, userId: ME, userName: nameOf(ME), area: place.area, district: place.district ?? null, tehsil: place.tehsil ?? null, distanceKm: 0, createdAt: new Date().toISOString() });
    },
    async deleteNeed(id) {
      needs = needs.filter((n) => n.id !== id);
    },
    async myNeeds() {
      return needs.filter((n) => n.userId === ME);
    },
    async offer(needId) {
      const need = find(needs, needId);
      return openChat(need.title, need.userId, null);
    },

    async chats() {
      return chats
        .filter((c) => !blockedIds.has(c.otherId))
        .map((c) => {
          const last = messages.filter((m) => m.chatId === c.id).at(-1);
          return { ...c, otherName: nameOf(c.otherId), lastBody: last?.body ?? null, lastKind: last?.kind ?? null, lastAt: last?.createdAt ?? new Date().toISOString() };
        })
        .reverse();
    },
    async messages(chatId, before) {
      return messages.filter((m) => m.chatId === chatId && (!before || m.createdAt < before)).slice(-MESSAGES);
    },
    async send(chatId, body, id) {
      await wait();
      const sent = push(chatId, ME, { id, body });
      setTimeout(() => push(chatId, find(chats, chatId).otherId, { body: 'This is a sample reply. Shall we meet near the main market tomorrow?' }), 1200);
      return sent;
    },
    async sendFile(chatId, { kind, uri, seconds }) {
      return push(chatId, ME, { kind, file: uri, seconds: seconds ?? null });
    },
    async sendLocation(chatId, at) {
      return push(chatId, ME, { kind: 'location', ...at });
    },
    async fileUrl(file) {
      return file;
    },
    async markRead(chatId) {
      find(chats, chatId).unread = false;
    },
    onMessage(chatId, cb) {
      const set = messageListeners.get(chatId) ?? new Set();
      messageListeners.set(chatId, set.add(cb));
      return () => void set.delete(cb);
    },

    async allPosts({ q, skip, take }) {
      await wait();
      const word = q.trim().toLowerCase();
      const all = [
        ...items.map((i) => ({ ...i, kind: 'item' as const, ownerName: nameOf(i.owner), reports: i.id === 's6' ? 2 : 0 })),
        ...needs.map((n) => ({ ...n, kind: 'need' as const, status: 'open' as const, photos: [], ownerName: n.userName, reports: 0 })),
      ];
      return all
        .filter((p) => `${p.title} ${p.description} ${p.area} ${p.ownerName}`.toLowerCase().includes(word))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(skip, skip + take);
    },
    async deleteAnyPost(kind, id) {
      if (kind === 'item') items = items.filter((i) => i.id !== id);
      else needs = needs.filter((n) => n.id !== id);
    },

    report: wait as Api['report'],
    async block(userId) {
      blockedIds.add(userId);
    },
    async unblock(userId) {
      blockedIds.delete(userId);
    },
    async blocked() {
      return [...blockedIds].map((id) => ({ id, name: nameOf(id) }));
    },
  };
}
