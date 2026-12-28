/** Provided by desktop/preload.cjs in the Windows and Mac apps; undefined everywhere else. */
type Desktop = {
  /** Opens the Google or Apple page in the normal browser and resolves with the return address, or null. */
  signIn(url: string): Promise<string | null>;
};

export const desktop: Desktop | undefined = (globalThis as { dastDesktop?: Desktop }).dastDesktop;
