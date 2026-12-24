export const keep = {
  get: async (k: string) => sessionStorage.getItem(k),
  set: async (k: string, v: string) => sessionStorage.setItem(k, v),
  drop: async (k: string) => sessionStorage.removeItem(k),
};
