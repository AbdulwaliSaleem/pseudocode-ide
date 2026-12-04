/** Lets other screens (e.g. the syntax guide) insert a snippet into the code editor at the cursor. */
type Listener = (text: string) => void;
const listeners = new Set<Listener>();

export const insertBus = {
  emit(text: string) { listeners.forEach((l) => l(text)); },
  subscribe(l: Listener) { listeners.add(l); return () => { listeners.delete(l); }; },
};
