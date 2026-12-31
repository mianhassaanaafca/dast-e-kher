const NORMAL = 30_000;
const UPLOAD = 3 * 60_000; // photos and videos on a slow connection

/** fetch that gives up instead of waiting for ever. The error then says "timeout", see errorKey. */
export const fetchInTime: typeof fetch = async (input, init) => {
  const stop = new AbortController();
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const uploading = !!init?.body && url.includes('/storage/v1/object/');
  let late = false;
  // Not cleared when the answer starts, so that an answer that stalls half-way also ends. Ending a finished one does nothing.
  const timer = setTimeout(() => {
    late = true;
    stop.abort();
  }, uploading ? UPLOAD : NORMAL);
  const caller = init?.signal;
  if (caller?.aborted) stop.abort();
  else caller?.addEventListener('abort', () => stop.abort());
  try {
    return await fetch(input, { ...init, signal: stop.signal });
  } catch (e) {
    clearTimeout(timer);
    // Named like a cancelled request, because the database library quietly repeats every other failed read three times.
    throw late ? Object.assign(new Error('timeout'), { name: 'AbortError' }) : e;
  }
};
