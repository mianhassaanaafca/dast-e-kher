/**
 * Keeps the person shown on the screen the same as the person who is signed in.
 * Answers can arrive out of order, so only the newest one counts, and nobody else's details stay up while it loads.
 */
export function createWho<U extends { id: string }, M>(load: (user: U) => Promise<M>, show: (me: M | null | undefined) => void) {
  let turn = 0;
  let person: string | null | undefined; // whose details were asked for last
  let visible: string | null = null; // whose details are on the screen
  async function follow(user: U | null) {
    const mine = ++turn;
    person = user?.id ?? null;
    if (!user) {
      visible = null;
      return show(null);
    }
    if (visible && visible !== user.id) {
      visible = null;
      show(undefined); // someone else's details are up: take them down now
    }
    const me = await load(user);
    if (mine !== turn) return;
    visible = user.id;
    show(me);
  }
  return {
    follow,
    /** Call with whoever is really signed in. Does nothing when that person is already the one being shown. */
    check(user: U) {
      if (user.id !== person) void follow(user);
    },
  };
}
