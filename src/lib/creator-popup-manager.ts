import { useSyncExternalStore } from "react";
import type { MediaStaff } from "@/lib/types";

export type CreatorPopupState = {
  open: boolean;
  mediaId: number;
  mediaTitle: string;
  mediaYear: number | null;
  creator: MediaStaff | null;
};

const CLOSED_STATE: CreatorPopupState = {
  open: false,
  mediaId: 0,
  mediaTitle: "",
  mediaYear: null,
  creator: null,
};

let state: CreatorPopupState = CLOSED_STATE;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

export function openCreatorPopup(params: {
  mediaId: number;
  mediaTitle: string;
  mediaYear?: number | null;
  creator: MediaStaff;
}) {
  state = {
    open: true,
    mediaId: params.mediaId,
    mediaTitle: params.mediaTitle,
    mediaYear: params.mediaYear ?? null,
    creator: params.creator,
  };
  emit();
}

export function closeCreatorPopup() {
  if (!state.open) return;
  state = { ...state, open: false };
  emit();
}

export function subscribeCreatorPopup(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getCreatorPopupSnapshot(): CreatorPopupState {
  return state;
}

export function useCreatorPopup(): CreatorPopupState {
  return useSyncExternalStore(
    subscribeCreatorPopup,
    getCreatorPopupSnapshot,
    () => CLOSED_STATE,
  );
}
