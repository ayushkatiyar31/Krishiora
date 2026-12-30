"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  authApi,
  AuthError,
  type Identity,
  type FarmerInput,
  type FarmerProfile,
  type RetailerInput,
  type RetailerVerificationInput,
  type Challenge,
} from "@/services/auth";

const reasons = [
  "ACCESS_DENIED",
  "INSUFFICIENT_PERMISSIONS",
  "ACCOUNT_NOT_ACTIVE",
  "PHONE_VERIFICATION_REQUIRED",
  "ONBOARDING_REQUIRED",
  "ACCOUNT_SUSPENDED",
  "SMS_AUTH_NOT_ALLOWED",
] as const;
type State =
  | { kind: "denied"; reason: (typeof reasons)[number]; user?: never }
  | {
      kind: "initializing" | "unauthenticated" | "expired" | "unavailable";
      user?: never;
    }
  | { kind: "authenticated" | "onboarding"; user: Identity };
const initial: State = { kind: "initializing" };
const key = "krishiora.session";
function hint() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function mark(value: string) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
function exclusive<T>(work: () => Promise<T>) {
  return navigator.locks ? navigator.locks.request(key, work) : work();
}
const unauthorized = (e: unknown) => e instanceof AuthError && e.status === 401;
function failure(e: unknown): State {
  if (e instanceof AuthError && e.status === 403)
    return {
      kind: "denied",
      reason: reasons.find((key) => key === e.message) ?? "ACCESS_DENIED",
    };
  return { kind: unauthorized(e) ? "expired" : "unavailable" };
}
type Draft = { phone: string; challenge?: Challenge; retryAt: number };

function session(origin: string) {
  const api = authApi(origin);
  let state = initial as State;
  const listeners = new Set<() => void>();
  let version = 0;
  let checking: Promise<void> | undefined;
  let channel: BroadcastChannel | undefined;
  let lastCheck = 0;
  function publish(next: State) {
    state = next;
    listeners.forEach((fn) => fn());
  }
  function accept(user: Identity) {
    if (user.onboardingCompleted) clearProfileDrafts();
    lastCheck = Date.now();
    mark("active");
    publish({
      kind: user.requiresOnboarding ? "onboarding" : "authenticated",
      user,
    });
  }
  async function restore(id: number) {
    try {
      return await api.me();
    } catch (e) {
      if (!unauthorized(e)) throw e;
    }
    if (!navigator.locks || id !== version || !hint() || hint() === "out")
      return;
    return exclusive(async () => {
      if (id !== version || hint() === "out") return;
      try {
        return await api.me();
      } catch (e) {
        if (!unauthorized(e)) throw e;
      }
      if (id !== version || hint() !== "active" || !mark("blocked")) return;
      try {
        await api.refresh();
      } catch (e) {
        if (unauthorized(e)) {
          mark("out");
          return;
        }
        if (e instanceof AuthError && e.status === 429) mark("active");
        throw e;
      }
      mark("active");
      return api.me();
    });
  }
  function check(force = false) {
    if (checking) return checking;
    const id = ++version;
    const wasActive = !!state.user || hint() === "active";
    if (force) publish(initial);
    checking = restore(id)
      .then((user) => {
        if (id !== version) return;
        if (user) accept(user);
        else publish({ kind: wasActive ? "expired" : "unauthenticated" });
      })
      .catch((e) => {
        if (id !== version) return;
        publish(failure(e));
      })
      .finally(() => {
        if (id === version) checking = undefined;
      });
    return checking;
  }
  function reset() {
    clearProfileDrafts();
    version++;
    checking = undefined;
    publish({ kind: "unauthenticated" });
  }
  function notify(value: "in" | "out") {
    channel?.postMessage(value);
  }
  function listen() {
    function receive(value: string) {
      if (value === "out") reset();
      if (value === "in") {
        version++;
        checking = undefined;
        void check(true);
      }
    }
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(key);
      channel.onmessage = (e) => receive(e.data);
    }
    function storage(e: StorageEvent) {
      if (!channel && e.key === key + ".updated") receive("in");
      if (!channel && e.key === key)
        receive(
          e.newValue === "active" ? "in" : e.newValue === "out" ? "out" : "",
        );
    }
    function visible() {
      if (
        document.visibilityState === "visible" &&
        state.user &&
        Date.now() - lastCheck > 30000
      )
        void check();
    }
    function resumed(e: PageTransitionEvent) {
      if (e.persisted) void check(true);
    }
    function leaving() {
      version++;
      checking = undefined;
      if (state.user) publish(initial);
    }
    window.addEventListener("pagehide", leaving);
    window.addEventListener("storage", storage);
    window.addEventListener("pageshow", resumed);
    document.addEventListener("visibilitychange", visible);
    const timer = setInterval(() => {
      if (state.user) visible();
    }, 60000);
    return () => {
      channel?.close();
      channel = undefined;
      clearInterval(timer);
      window.removeEventListener("storage", storage);
      window.removeEventListener("pageshow", resumed);
      window.removeEventListener("pagehide", leaving);
      document.removeEventListener("visibilitychange", visible);
    };
  }
  return {
    listen,
    voiceAudio: (id: string, signal?: AbortSignal) => readProfile(() => api.voiceAudio(id, signal), "saathi:use:self"),
    async twin<T>(path = "", body?: object): Promise<T> {
      if (!body) return readProfile(() => api.twin<T>(path), "twins:manage:self");
      // Consent, synchronization and simulation writes must never be automatically replayed.
      try { return await api.twin<T>(path, body); }
      catch (error) { if (error instanceof AuthError && [401, 403].includes(error.status)) await check(); throw error; }
    },
    async voice<T>(kind: "speech" | "tts", path: string, body?: object, signal?: AbortSignal): Promise<T> {
      if (!body) return readProfile(() => api.voice<T>(kind, path, undefined, signal), "saathi:use:self");
      try { return await api.voice<T>(kind, path, body, signal); }
      catch (error) { if (error instanceof AuthError && [401, 403].includes(error.status)) await check(); throw error; }
    },
    cropHealthImage: (id: string) => readProfile(() => api.cropHealthImage(id), "crop-health:use:self"),
    async cropHealth<T>(path = "", body?: object): Promise<T> {
      if (!body) return readProfile(() => api.cropHealth<T>(path), "crop-health:use:self");
      try { return await api.cropHealth<T>(path, body); }
      catch (error) { if (error instanceof AuthError && [401, 403].includes(error.status)) await check(); throw error; }
    },
    async saathi<T>(path = "", body?: object): Promise<T> {
      if (!body) return readProfile(() => api.saathi<T>(path), "saathi:use:self");
      // Never replay a generation write automatically after refreshing a session.
      try { return await api.saathi<T>(path, body); }
      catch (error) { if (error instanceof AuthError && [401, 403].includes(error.status)) await check(); throw error; }
    },
    async farms<T>(path = "", body?: object, method?: string): Promise<T> {
      if (!body)
        return readProfile(() => api.farms<T>(path), "farms:manage:self");
      try {
        return await api.farms<T>(path, body, method);
      } catch (error) {
        if (error instanceof AuthError && [401, 403].includes(error.status))
          await check();
        throw error;
      }
    },
    async markets<T>(path = ""): Promise<T> {
      return readProfile(() => api.markets<T>(path), "farms:manage:self");
    },
    async profit<T>(path="",body?:object,method?:string):Promise<T>{if(!body)return readProfile(()=>api.profit<T>(path),"profit:manage:self");try{return await api.profit<T>(path,body,method);}catch(e){if(e instanceof AuthError&&[401,403].includes(e.status))await check();throw e;}},
    profitReceipt:(id:string)=>readProfile(()=>api.profitReceipt(id),"profit:manage:self"),
    async shops<T>(path = ""): Promise<T> {
      return readProfile(() => api.shops<T>(path), "shops:discover:verified");
    },
    async alerts<T>(path = "", body?: object, method?: string): Promise<T> {
      return readProfile(() => api.alerts<T>(path, body, method), "farms:manage:self");
    },
    send: api.send,
    check,
    draft: undefined as Draft | undefined,
    snapshot: () => state,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    start(privatePage: boolean) {
      if (
        state.kind === "initializing" ||
        (privatePage && state.kind === "unauthenticated")
      ) {
        if (privatePage || hint() === "active" || hint() === "blocked")
          void check();
        else publish({ kind: "unauthenticated" });
      }
    },
    async verify(phone: string, challenge: string, otp: string) {
      const id = ++version;
      checking = undefined;
      await exclusive(async () => {
        if (id !== version) return;
        await api.verify(phone, challenge, otp);
        if (id !== version) return;
        mark("active");
        notify("in");
        try {
          const user = await api.me();
          if (id === version) accept(user);
        } catch (e) {
          if (id === version) publish(failure(e));
        }
      });
    },
    selectRole: (role: Identity["roles"][number]) =>
      changeAccount(() => api.selectRole(role)),
    readFarmer: () => readProfile(api.farmer, "farmer-profile:read:self"),
    readRetailer: () => readProfile(api.retailer, "retailer-profile:read:self"),
    readRetailerVerification: () => api.retailerVerification(),
    readRetailerShop: () => api.retailerShop(),
    updateShopLocation: (data: { latitude: number; longitude: number; shopVersion: number }) => api.updateShopLocation(data),
    updateRetailerShop: (data: object) =>
      changeAccount(async () => { await api.retailerShop("PUT", data); }),
    submitRetailerVerification: (data: RetailerVerificationInput) =>
      changeAccount(() => api.submitRetailerVerification(data)),
    updateRetailer: (data: RetailerInput, version: number) =>
      changeAccount(() => api.updateRetailer(data, version)),
    updateFarmer: (data: FarmerProfile) =>
      changeAccount(() => api.updateFarmer(data)),
    createFarmer: (data: FarmerInput) =>
      changeAccount(() => api.createFarmer(data)),
    createRetailer: (data: RetailerInput) =>
      changeAccount(() => api.createRetailer(data)),
    async logout(all: boolean) {
      version++;
      checking = undefined;
      await exclusive(async () => {
        await api.logout(all);
        mark("out");
        reset();
        notify("out");
      });
    },
  };
  async function readProfile<T>(
    read: () => Promise<T>,
    permission: Identity["permissions"][number],
  ) {
    const owner = state.user?.id;
    try {
      return await read();
    } catch (error) {
      if (error instanceof AuthError && [401, 403].includes(error.status)) {
        await check();
        if (
          error.status === 401 &&
          owner &&
          state.user?.id === owner &&
          state.user.permissions.includes(permission)
        )
          return read();
      }
      throw error;
    }
  }
  async function changeAccount(write: () => Promise<void>) {
    try {
      await write();
    } catch (error) {
      if (
        error instanceof AuthError &&
        [401, 403, 409].includes(error.status)
      ) {
        checking = undefined;
        await check();
      }
      throw error;
    }
    notify("in");
    if (!channel) {
      try {
        localStorage.setItem(key + ".updated", String(Date.now()));
      } catch {
        /* visibility checks still apply */
      }
    }
    // Discard any /me read started before the mutation.
    checking = undefined;
    await check(true);
  }
}
export const farmerDraftKey = "krishiora.farmer.draft";
export const retailerDraftKey = "krishiora.retailer.draft";
function clearProfileDrafts() {
  try {
    sessionStorage.removeItem(farmerDraftKey);
    sessionStorage.removeItem(retailerDraftKey);
  } catch {
    /* Storage is optional. */
  }
}
const Context = createContext<ReturnType<typeof session> | null>(null);
export function SessionProvider({
  origin,
  children,
}: {
  origin: string;
  children: ReactNode;
}) {
  const [store] = useState(() => session(origin));
  useEffect(() => store.listen(), [store]);
  return <Context.Provider value={store}>{children}</Context.Provider>;
}
export function useSession(privatePage = false) {
  const store = useContext(Context)!;
  const state = useSyncExternalStore(
    store.subscribe,
    store.snapshot,
    () => initial,
  );
  useEffect(() => {
    store.start(privatePage);
  }, [store, privatePage]);
  return { store, state };
}
