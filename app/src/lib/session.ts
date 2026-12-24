import * as SecureStore from 'expo-secure-store';

// The iPhone keychain. session.web.ts is the browser stand-in.
export const keep = {
  get: (k: string) => SecureStore.getItemAsync(k).catch(() => null),
  set: (k: string, v: string) => SecureStore.setItemAsync(k, v),
  drop: (k: string) => SecureStore.deleteItemAsync(k).catch(() => {}),
};
