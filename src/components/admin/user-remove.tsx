"use client";

import { useState } from "react";
import { Button } from "@/components/admin/ui/components";
import { IconAction, TrashIcon } from "@/components/admin/ui/icon-action";
import { Modal } from "@/components/admin/ui/modal";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import { KEEP_USER_WORDS, REMOVE_USER_NOTE, removeUserTitleWords, removeUserWords } from "@/lib/data/wording/record-delete";

/**
 * The trash icon of a user on the users page, with a confirm step (HSA-402), as every other delete
 * in the admin has: the icon opens the shared modal, and only its "Remove …" button sends the form.
 */
export function UserRemove({ userId, email, action }: { userId: number | string; email: string; action: (formData: FormData) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const words = removeUserWords(email);
  return (
    <>
      <IconAction icon="delete" words={words} onClick={() => setOpen(true)} />
      {open ? (
        <Modal title={removeUserTitleWords(email)} onClose={() => setOpen(false)}>
          <p>{REMOVE_USER_NOTE}</p>
          <form action={action} className="flex flex-wrap gap-2">
            <input type="hidden" name="userId" value={userId} />
            <button type="submit" aria-label={words} title={words} className={`${BUTTON_CLASS.danger} inline-flex items-center gap-2`}>
              <TrashIcon />
              {words}
            </button>
            <Button type="button" variant="quiet" onClick={() => setOpen(false)} data-autofocus>
              {KEEP_USER_WORDS}
            </Button>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
