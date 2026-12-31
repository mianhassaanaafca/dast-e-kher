export const CATEGORIES = [
  'clothes', 'books', 'furniture', 'electronics', 'kitchen',
  'sports', 'plants', 'building', 'food', 'pets', 'other',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CONDITIONS = ['new', 'good', 'used', 'repair'] as const;
export type Condition = (typeof CONDITIONS)[number];

/** `district` and `tehsil` are English names from places.json, only in Pakistan. `area` is what the person typed and may be more exact. */
export type Place = { area: string; lat: number; lng: number; district?: string; tehsil?: string };
export type Gender = 'male' | 'female';
export const AUDIENCES = ['both', 'male', 'female'] as const;
export type Audience = (typeof AUDIENCES)[number];
export type Provider = 'google' | 'apple';
export type Contact = { kind: 'email' | 'phone'; value: string };
/** The signed-in person. Email and phone come from the private login system, never from a public table. */
export type Me = { id: string; name: string; email: string | null; phone: string | null; since: string; gender: Gender | null; born: string | null; suspended: boolean; /** Can see and delete every post. */ admin: boolean };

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
  district: string | null;
  tehsil: string | null;
  audience: Audience;
  /** available: open. given: closed, and removed 3 days after closedAt. */
  status: 'available' | 'reserved' | 'given' | 'hidden';
  closedAt: string | null;
  views: number; // different people, not counting the owner
  createdAt: string;
};
export type NearbyItem = Pick<Item, 'id' | 'title' | 'category' | 'photos' | 'area' | 'district' | 'tehsil' | 'status' | 'createdAt'> & { distanceKm: number };
export type MyItem = Pick<Item, 'id' | 'title' | 'category' | 'photos' | 'status' | 'views'> & { asks: number };
export type MyNeed = Pick<Need, 'id' | 'title' | 'category'>;

export type Need = {
  id: string;
  userId: string;
  userName: string;
  title: string;
  description: string;
  category: Category;
  area: string;
  district: string | null;
  tehsil: string | null;
  createdAt: string;
  distanceKm: number;
};

/** Any post, as the master account sees it. */
export type AnyPost = Pick<Item, 'id' | 'title' | 'description' | 'category' | 'photos' | 'area' | 'ownerName' | 'createdAt'> & { kind: 'item' | 'need'; status: Item['status'] | 'open'; reports: number };

export type Ask = { id: string; userId: string; userName: string; note: string; status: 'pending' | 'chosen' | 'declined' };
export type MyAsk = { id: string; itemId: string; title: string; category: Category; photos: string[]; status: Ask['status']; itemStatus: Item['status'] };

export type Chat = { id: string; itemId: string | null; title: string; otherId: string; otherName: string; lastBody: string | null; lastKind: MessageKind | null; lastAt: string; unread: boolean };
export type MessageKind = 'text' | 'photo' | 'video' | 'voice' | 'location';
export type Message = {
  id: string; chatId: string; sender: string; createdAt: string; kind: MessageKind;
  body: string; // empty unless kind is text
  file: string | null; // photo, video, voice: pass to fileUrl()
  seconds: number | null; // voice
  lat: number | null; lng: number | null; // location
  state?: 'sending' | 'failed'; // only on this device, until the server has it
};
/** A file on this device, ready to send. */
export type ChatFile = { kind: 'photo' | 'video' | 'voice'; uri: string; type: string; seconds?: number };

/** A distance in km, or everything in the person's own tehsil or district. */
export type Within = number | 'tehsil' | 'district' | 'everywhere';
export type ItemQuery = { place: Place; within: Within; category: Category | null; q: string; byDistance: boolean };
/** Which part of a long list: how many to leave out, and how many to get. */
export type Part = { skip: number; take: number };
/** `id` is chosen by the app, so that trying again after a lost answer does not post twice. */
export type NewItem = Pick<Item, 'id' | 'title' | 'description' | 'category' | 'condition' | 'audience'> & { photoUris: string[]; place: Place };
export type NewNeed = Pick<Need, 'id' | 'title' | 'description' | 'category'> & { place: Place };
export type ReportKind = 'item' | 'need' | 'user';

export interface Api {
  /** True when running on built-in sample data instead of a real backend. */
  demo: boolean;
  /** null: nobody is signed in. undefined: another person has just signed in and is being loaded. */
  onAuth(cb: (me: Me | null | undefined) => void): () => void;
  /** Resolves false when the person closed the Google or Apple window. */
  signInWith(provider: Provider): Promise<boolean>;
  sendCode(to: Contact): Promise<void>;
  verifyCode(to: Contact, code: string): Promise<void>;
  signInWithPassword(email: string, password: string): Promise<void>;
  /** Add or change the email or phone on the current account; confirmed with a code. */
  changeContact(to: Contact): Promise<void>;
  confirmContact(to: Contact, code: string): Promise<void>;
  setName(name: string): Promise<void>;
  /** Finishes a new account. Gender and birth date are private and can be saved only once. */
  saveProfile(name: string, gender: Gender, born: string): Promise<void>;
  signOut(): Promise<void>;
  deleteAccount(): Promise<void>;

  items(query: ItemQuery & Part): Promise<NearbyItem[]>;
  item(id: string): Promise<Item | null>;
  addItem(input: NewItem): Promise<string>;
  deleteItem(id: string): Promise<void>;
  /** Counts this person as someone who looked at the post. */
  viewItem(id: string): Promise<void>;
  myItems(): Promise<MyItem[]>;

  myAskFor(itemId: string): Promise<Ask | null>;
  ask(itemId: string, note: string): Promise<void>;
  /** Takes back my request. If I was chosen, the item opens again for others. */
  cancelAsk(askId: string): Promise<void>;
  asksFor(itemId: string): Promise<Ask[]>;
  myAsks(): Promise<MyAsk[]>;
  /** Talk to someone who asked, before deciding. Returns the chat's id. */
  chatWith(askId: string): Promise<string>;
  /** Give the item to this person. Returns the chat's id. */
  choose(askId: string): Promise<string>;
  reopen(itemId: string): Promise<void>;
  markGiven(itemId: string): Promise<void>;
  /** Given to someone outside the app: closes the post without choosing anyone. */
  closeItem(itemId: string): Promise<void>;

  needs(query: Pick<ItemQuery, 'place' | 'within' | 'category'> & Part): Promise<Need[]>;
  addNeed(input: NewNeed): Promise<void>;
  deleteNeed(id: string): Promise<void>;
  myNeeds(): Promise<MyNeed[]>;
  offer(needId: string): Promise<string>;

  chats(): Promise<Chat[]>;
  /** The newest messages, or the ones just before a time. */
  messages(chatId: string, before?: string): Promise<Message[]>;
  /** Sending again with the same id never makes a second message. */
  send(chatId: string, body: string, id: string): Promise<Message>;
  sendFile(chatId: string, file: ChatFile): Promise<Message>;
  sendLocation(chatId: string, at: { lat: number; lng: number }): Promise<Message>;
  /** A private address for a chat file that works for about an hour. */
  fileUrl(file: string): Promise<string>;
  markRead(chatId: string): Promise<void>;
  onMessage(chatId: string, cb: (m: Message) => void): () => void;

  /** For the master account only: every post, newest first, and deleting any of them. */
  allPosts(query: { q: string } & Part): Promise<AnyPost[]>;
  deleteAnyPost(kind: AnyPost['kind'], id: string): Promise<void>;

  report(kind: ReportKind, id: string, reason: string): Promise<void>;
  block(userId: string): Promise<void>;
  unblock(userId: string): Promise<void>;
  blocked(): Promise<{ id: string; name: string }[]>;
}
