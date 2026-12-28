export const CATEGORIES = [
  'clothes', 'books', 'furniture', 'electronics', 'kitchen', 'kids',
  'sports', 'plants', 'building', 'food', 'pets', 'other',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CONDITIONS = ['new', 'good', 'used', 'repair'] as const;
export type Condition = (typeof CONDITIONS)[number];

export type Place = { area: string; lat: number; lng: number };
export type Provider = 'google' | 'apple';
export type Contact = { kind: 'email' | 'phone'; value: string };
/** The signed-in person. Email and phone come from the private login system, never from a public table. */
export type Me = { id: string; name: string; email: string | null; phone: string | null; since: string };

export type Item = {
  id: string;
  owner: string;
  ownerName: string;
  ownerSince: string;
  title: string;
  description: string;
  category: Category;
  condition: Condition;
  photos: string[]; // full URLs
  area: string;
  status: 'available' | 'reserved' | 'given' | 'hidden';
  createdAt: string;
};
export type NearbyItem = Pick<Item, 'id' | 'title' | 'category' | 'photos' | 'area' | 'createdAt'> & { distanceKm: number };
export type MyItem = Pick<Item, 'id' | 'title' | 'category' | 'photos' | 'status'> & { asks: number };

export type Need = {
  id: string;
  userId: string;
  userName: string;
  title: string;
  description: string;
  category: Category;
  area: string;
  createdAt: string;
  distanceKm: number;
};

export type Ask = { id: string; userId: string; userName: string; note: string; status: 'pending' | 'chosen' | 'declined' };
export type MyAsk = { id: string; itemId: string; title: string; category: Category; photos: string[]; status: Ask['status'] };

export type Chat = { id: string; itemId: string | null; title: string; otherId: string; otherName: string; lastBody: string | null; lastKind: MessageKind | null; lastAt: string; unread: boolean };
export type MessageKind = 'text' | 'photo' | 'video' | 'voice' | 'location';
export type Message = {
  id: string; chatId: string; sender: string; createdAt: string; kind: MessageKind;
  body: string; // empty unless kind is text
  file: string | null; // photo, video, voice: pass to fileUrl()
  seconds: number | null; // voice
  lat: number | null; lng: number | null; // location
};
/** A file on this device, ready to send. */
export type ChatFile = { kind: 'photo' | 'video' | 'voice'; uri: string; type: string; seconds?: number };

export type ItemQuery = { place: Place; radiusKm: number; category: Category | null; q: string; byDistance: boolean };
export type NewItem = Pick<Item, 'title' | 'description' | 'category' | 'condition'> & { photoUris: string[]; place: Place };
export type NewNeed = Pick<Need, 'title' | 'description' | 'category'> & { place: Place };
export type ReportKind = 'item' | 'need' | 'user';

export interface Api {
  /** True when running on built-in sample data instead of a real backend. */
  demo: boolean;
  onAuth(cb: (me: Me | null) => void): () => void;
  /** Resolves false when the person closed the Google or Apple window. */
  signInWith(provider: Provider): Promise<boolean>;
  sendCode(to: Contact): Promise<void>;
  verifyCode(to: Contact, code: string): Promise<void>;
  signInWithPassword(email: string, password: string): Promise<void>;
  /** Add or change the email or phone on the current account; confirmed with a code. */
  changeContact(to: Contact): Promise<void>;
  confirmContact(to: Contact, code: string): Promise<void>;
  setName(name: string): Promise<void>;
  signOut(): Promise<void>;
  deleteAccount(): Promise<void>;

  items(query: ItemQuery): Promise<NearbyItem[]>;
  item(id: string): Promise<Item | null>;
  addItem(input: NewItem): Promise<string>;
  deleteItem(id: string): Promise<void>;
  myItems(): Promise<MyItem[]>;

  myAskFor(itemId: string): Promise<Ask | null>;
  ask(itemId: string, note: string): Promise<void>;
  asksFor(itemId: string): Promise<Ask[]>;
  myAsks(): Promise<MyAsk[]>;
  /** Talk to someone who asked, before deciding. Returns the chat's id. */
  chatWith(askId: string): Promise<string>;
  /** Give the item to this person. Returns the chat's id. */
  choose(askId: string): Promise<string>;
  reopen(itemId: string): Promise<void>;
  markGiven(itemId: string): Promise<void>;

  needs(query: Pick<ItemQuery, 'place' | 'radiusKm' | 'category'>): Promise<Need[]>;
  addNeed(input: NewNeed): Promise<void>;
  deleteNeed(id: string): Promise<void>;
  offer(needId: string): Promise<string>;

  chats(): Promise<Chat[]>;
  messages(chatId: string): Promise<Message[]>;
  send(chatId: string, body: string): Promise<Message>;
  sendFile(chatId: string, file: ChatFile): Promise<Message>;
  sendLocation(chatId: string, at: { lat: number; lng: number }): Promise<Message>;
  /** A private address for a chat file that works for about an hour. */
  fileUrl(file: string): Promise<string>;
  markRead(chatId: string): Promise<void>;
  onMessage(chatId: string, cb: (m: Message) => void): () => void;

  report(kind: ReportKind, id: string, reason: string): Promise<void>;
  block(userId: string): Promise<void>;
  unblock(userId: string): Promise<void>;
  blocked(): Promise<{ id: string; name: string }[]>;
}
