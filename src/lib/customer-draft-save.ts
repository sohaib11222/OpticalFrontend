export type DraftSave = () => Promise<boolean>;
export type RegisterDraftSave = (save: DraftSave | null) => void;

/** Both native buttons and navigation dialogs join the same in-flight save. */
export function createDraftSaveGate() {
  let pending: Promise<boolean> | null = null;
  return (save: DraftSave): Promise<boolean> => {
    if (pending) return pending;
    pending = Promise.resolve().then(save).finally(() => { pending = null; });
    return pending;
  };
}
