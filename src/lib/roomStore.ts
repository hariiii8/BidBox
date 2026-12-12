import { initializeApp, getApps, } from "firebase/app";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  onSnapshot,
} from "firebase/firestore";

import { RoomDocument } from "@/types/game";

/* -- 1. Cloud Sync Detection -- */

export function isCloudSyncEnabled(): boolean {
  return (
    !!process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
    !!process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  );
}

/* -- Lazy DB Initializer -- */

let db: ReturnType<typeof getFirestore> | null = null;

function getDb() {
  if (!isCloudSyncEnabled()) return null;
  if (!getApps().length) initializeApp({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  });
  return getFirestore();
}

/* -- 2. Core Sync Functions -- */

export async function saveRoom(room: RoomDocument): Promise<void> {
  const db = getDb();
  if (db) {
    await setDoc(doc(db, "rooms", room.code), room);
  }
  if (typeof window !== "undefined") {
    localStorage.setItem(
      "bidbox_room_" + room.code,
      JSON.stringify(room)
    );
    const channel = new BroadcastChannel("bidbox_rooms");
    channel.postMessage({ type: "ROOM_UPDATED", code: room.code, room });
    channel.close();
  }
}

export async function loadRoom(code: string): Promise<RoomDocument | null> {
  const upper = code.trim().toUpperCase();
  const db = getDb();
  if (db) {
    const snap = await getDoc(doc(db, "rooms", upper));
    return snap.exists() ? (snap.data() as RoomDocument) : null;
  }
  if (typeof window !== "undefined") {
    const data = localStorage.getItem("bidbox_room_" + upper);
    return data ? JSON.parse(data) : null;
  }
  return null;
}

export function subscribeToRoom(
  code: string,
  onUpdate: (room: RoomDocument | null) => void
): () => void {
  const upper = code.trim().toUpperCase();
  const db = getDb();
  if (db) {
    const unsubscribe = onSnapshot(doc(db, "rooms", upper), (snap) => {
      onUpdate(snap.exists() ? (snap.data() as RoomDocument) : null);
    });
    return () => unsubscribe();
  }
  const channel = new BroadcastChannel("bidbox_rooms");
  const handleMessage = (event: MessageEvent) => {
    if (event.data.type === "ROOM_UPDATED" && event.data.code === code) {
      onUpdate(event.data.room as RoomDocument);
    }
  };
  window.addEventListener("storage", (event) => {
    if (event.key === "bidbox_room_" + upper) {
      onUpdate(JSON.parse(event.newValue as string) as RoomDocument);
    }
  });
  channel.addEventListener("message", handleMessage);
  return () => {
    channel.close();
  };
}

export async function mutateRoom(
  code: string,
  mutator: (current: RoomDocument) => RoomDocument
): Promise<RoomDocument> {
  const current = await loadRoom(code);
  if (!current) throw new Error("Room not found");
  const next = mutator(current);
  await saveRoom(next);
  return next;
}

/* -- 3. Mobile Tab Session Persistence -- */

export function getStoredPlayerSession(
  roomCode: string
): { playerId: string; playerName: string; avatar: string } | null {
  if (typeof window === "undefined") return null;
  const data = localStorage.getItem(
    "bidbox_session_" + roomCode.trim().toUpperCase()
  );
  if (!data) return null;
  return JSON.parse(data);
}

export function setStoredPlayerSession(
  roomCode: string,
  session: {
    playerId: string;
    playerName: string;
    avatar: string;
  } | null
): void {
  if (typeof window === "undefined") return;
  if (session) {
    localStorage.setItem(
      "bidbox_session_" + roomCode.trim().toUpperCase(),
      JSON.stringify(session)
    );
  } else {
    localStorage.removeItem("bidbox_session_" + roomCode.trim().toUpperCase());
  }
}