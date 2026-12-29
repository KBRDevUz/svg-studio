/** Studio-styled, modal, keyboard-accessible consent/name dialogs.
 * Browser dialog APIs are deliberately not used. All text is inserted as text, not HTML. */
let pending = false;
export function studioDialogOpen() {
  return pending;
}
function ask(message: string, initial?: string): Promise<string | null> {
  if (pending) return Promise.resolve(null);
  pending = true;
  return new Promise((resolve) => {
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.createElement("dialog");
    dialog.className = "studio-confirm";
    dialog.setAttribute(
      "aria-label",
      initial === undefined ? "Confirm action" : message,
    );
    const title = document.createElement("h2");
    title.textContent = initial === undefined ? "Confirm action" : message;
    const form = document.createElement("form");
    form.method = "dialog";
    const content = document.createElement("p");
    content.textContent = initial === undefined ? message : "Enter a name.";
    const input =
      initial === undefined ? null : document.createElement("input");
    if (input) {
      input.value = initial!;
      input.maxLength = 200;
      input.setAttribute("aria-label", message);
      input.required = true;
    }
    const footer = document.createElement("footer");
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "sub-button";
    cancel.textContent = "Cancel";
    const submit = document.createElement("button");
    submit.type = "submit";
    submit.className = "primary-button";
    submit.textContent = initial === undefined ? "Continue" : "Save";
    let result: string | null = null;
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      result = input?.value.trim() ?? "yes";
      dialog.close();
    });
    cancel.onclick = () => dialog.close();
    dialog.addEventListener("keydown", (e) => e.stopPropagation());
    dialog.addEventListener(
      "close",
      () => {
        pending = false;
        dialog.remove();
        previous?.focus();
        resolve(result);
      },
      { once: true },
    );
    footer.append(cancel, submit);
    form.append(title, content);
    if (input) form.append(input);
    form.append(footer);
    dialog.append(form);
    document.body.append(dialog);
    try {
      dialog.showModal();
      (input ?? cancel).focus();
      input?.select();
    } catch {
      pending = false;
      dialog.remove();
      resolve(null);
    }
  });
}
export async function studioConfirm(message: string) {
  return (await ask(message)) === "yes";
}
export function studioPrompt(message: string, initial = "") {
  return ask(message, initial);
}
