// The native modal handles keyboard focus, Escape and restoring focus on close.
export function confirmAction(message: string) {
  return new Promise<boolean>((resolve) => {
    const dialog = document.createElement("dialog");
    const form = document.createElement("form");
    form.method = "dialog";
    const title = document.createElement("h3");
    title.id = "confirm-title";
    title.textContent = "Confirm removal";
    const description = document.createElement("p");
    description.id = "confirm-message";
    description.textContent = message;
    dialog.setAttribute("aria-labelledby", title.id);
    dialog.setAttribute("aria-describedby", description.id);
    const cancel = document.createElement("button");
    cancel.textContent = "Cancel";
    cancel.autofocus = true;
    const confirm = document.createElement("button");
    confirm.value = "confirm";
    confirm.textContent = "Confirm";
    confirm.className = "danger";
    form.append(title, description, cancel, confirm);
    dialog.append(form);
    document.body.append(dialog);
    dialog.onclose = () => {
      dialog.remove();
      resolve(dialog.returnValue === "confirm");
    };
    dialog.showModal();
  });
}
