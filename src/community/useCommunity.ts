import { useCallback, useEffect, useSyncExternalStore } from "react";
import { router } from "expo-router";
import { community, type Me, type Member } from "../lib/community";

/**
 * Who is looking at the Muster (2026-12-01). A tiny shared store so the tab,
 * a post's detail screen and the compose and join screens all see the same
 * member, without a provider in the root layout.
 *
 * guard(fn): not yet a member → the join screen (name, connection, ZIP,
 * newsletter, guidelines). Member → runs fn. Everyone in the app is already
 * signed in, so there is no separate sign-in step here.
 */
let me: Me | null = null;
let loading = false;
let pendingAfterJoin: (() => void) | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export async function refreshMe() {
  if (loading) return me;
  loading = true;
  try {
    me = await community<Me>("me");
  } catch {
    /* keep the last known */
  } finally {
    loading = false;
    emit();
  }
  return me;
}

export function setMember(member: Member | null) {
  me = { ...(me || { signed_in: true }), member } as Me;
  emit();
}

export function clearCommunity() {
  me = null;
  emit();
}

/** Called by the join screen once the server accepts the member. */
export function joined(member: Member) {
  setMember(member);
  const fn = pendingAfterJoin;
  pendingAfterJoin = null;
  if (fn) setTimeout(fn, 350);
}

export function useCommunity() {
  const snap = useSyncExternalStore(subscribe, () => me);
  useEffect(() => {
    if (!me) refreshMe();
  }, []);
  const member = snap?.member || null;
  const guard = useCallback(
    (fn?: () => void) => {
      if (member && !member.status_message) return fn?.();
      if (member?.status_message) {
        router.push({ pathname: "/muster-join" });
        return;
      }
      pendingAfterJoin = fn || null;
      router.push("/muster-join");
    },
    [member],
  );
  return {
    me: snap,
    member,
    canPost: !!member?.can_post && !member.status_message,
    isAdmin: !!snap?.is_admin,
    blocked: new Set(member?.blocked_member_ids || []),
    guard,
    refresh: refreshMe,
  };
}
