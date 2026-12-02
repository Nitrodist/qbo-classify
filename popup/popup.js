const CLIENTS = [
  { name: "RC Foods", stores: ["1187", "7094", "26056", "26060", "40700"] },
  { name: "Team Ouzzy", stores: ["14203", "15611", "26020", "29033"] },
  { name: "Chason", stores: ["10822", "3983"] },
  { name: "Tass", stores: ["1597", "40345", "40485"] },
  { name: "Guest First", stores: ["29036"] },
  { name: "Einarson", stores: ["40806", "7504"] },
  { name: "Seva", stores: ["14917", "15624", "29015", "41156"] },
];

function isBlank(value) {
  return value == null || String(value).trim() === "";
}

function markBlank(field) {
  if (field.type === "file") {
    field.closest(".dropzone")?.classList.toggle("is-blank", field.files.length === 0);
    return;
  }
  field.classList.toggle("is-blank", isBlank(field.value));
}

function refreshWarnings(form) {
  for (const field of form.querySelectorAll("input, select")) {
    markBlank(field);
  }
}

function fillClients(select) {
  for (const client of CLIENTS) {
    select.append(new Option(client.name, client.name));
  }
}

function fillStores(storeSelect, clientName) {
  const client = CLIENTS.find((item) => item.name === clientName);
  const stores = client ? client.stores : [];
  storeSelect.replaceChildren(new Option("Choose a store", ""));
  for (const store of stores) {
    storeSelect.append(new Option(store, store));
  }
  storeSelect.value = "";
  markBlank(storeSelect);
}

const STORAGE_KEY = "classifyForm";
let hydrating = false;
let saveQueue = Promise.resolve();
let savedAttachment = null;

function formStorage() {
  return globalThis.browser?.storage?.session ?? globalThis.browser?.storage?.local ?? null;
}

function queueSave(form) {
  if (hydrating) return;
  const storage = formStorage();
  if (!storage) return;
  saveQueue = saveQueue
    .then(() => writeForm(form, storage))
    .catch((error) => console.error("[classify] could not save the form", error));
}

async function writeForm(form, storage) {
  const file = form.querySelector("#attachment").files[0] || null;
  let attachment = null;
  if (file) {
    const sameFile =
      savedAttachment &&
      savedAttachment.name === file.name &&
      savedAttachment.size === file.size &&
      savedAttachment.lastModified === file.lastModified;
    if (!sameFile) {
      savedAttachment = {
        name: file.name,
        type: file.type,
        size: file.size,
        lastModified: file.lastModified,
        buffer: await file.arrayBuffer(),
      };
    }
    attachment = savedAttachment;
  } else {
    savedAttachment = null;
  }

  await storage.set({
    [STORAGE_KEY]: {
      client: form.querySelector("#client").value,
      store: form.querySelector("#store").value,
      pst: form.querySelector("#pst").value,
      gst: form.querySelector("#gst").value,
      attachment,
    },
  });
}

async function restoreForm(form) {
  const storage = formStorage();
  if (!storage) return;
  const stored = await storage.get(STORAGE_KEY);
  const data = stored?.[STORAGE_KEY];
  if (!data) return;

  const client = form.querySelector("#client");
  const store = form.querySelector("#store");
  const knownClient = [...client.options].some((option) => option.value === data.client);
  client.value = knownClient ? data.client : "";
  fillStores(store, client.value);
  if ([...store.options].some((option) => option.value === data.store)) {
    store.value = data.store;
  }
  form.querySelector("#pst").value = data.pst || "";
  form.querySelector("#gst").value = data.gst || "";

  if (data.attachment?.name && data.attachment.buffer) {
    const file = new File([data.attachment.buffer], data.attachment.name, {
      type: data.attachment.type || "",
      lastModified: data.attachment.lastModified || Date.now(),
    });
    const transfer = new DataTransfer();
    transfer.items.add(file);
    form.querySelector("#attachment").files = transfer.files;
    savedAttachment = {
      name: file.name,
      type: file.type,
      size: file.size,
      lastModified: file.lastModified,
      buffer: data.attachment.buffer,
    };
  }
}

async function sendToSummoningTab(form) {
  const runtime = globalThis.browser?.runtime;
  const tabs = globalThis.browser?.tabs;
  if (!runtime?.sendMessage || !tabs?.sendMessage) return;

  const target = await runtime.sendMessage({ type: "classify-target" });
  if (target?.tabId == null) {
    console.error("[classify] no tab was recorded when this form was opened");
    return;
  }

  const response = await tabs.sendMessage(target.tabId, {
    type: "classify",
    client: form.querySelector("#client").value,
    store: form.querySelector("#store").value,
    pst: form.querySelector("#pst").value,
    gst: form.querySelector("#gst").value,
    attachment: form.querySelector("#attachment").files[0] || null,
  });
  console.log("[classify] content script replied", response);
}

function takeDroppedFile(input, dataTransfer) {
  const file = dataTransfer?.files?.[0];
  if (!file) return;
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function setupAttachment(input) {
  const dropzone = input.closest(".dropzone");

  document.addEventListener("dragover", (event) => event.preventDefault());
  document.addEventListener("drop", (event) => {
    event.preventDefault();
    dropzone.classList.remove("is-dragover");
    if (!dropzone.contains(event.target)) return;
    takeDroppedFile(input, event.dataTransfer);
  });

  dropzone.addEventListener("dragenter", (event) => {
    event.preventDefault();
    dropzone.classList.add("is-dragover");
  });
  dropzone.addEventListener("dragleave", (event) => {
    if (event.relatedTarget && dropzone.contains(event.relatedTarget)) return;
    dropzone.classList.remove("is-dragover");
  });
}

async function setup(form) {
  const client = form.querySelector("#client");
  const store = form.querySelector("#store");
  const attachment = form.querySelector("#attachment");
  fillClients(client);
  setupAttachment(attachment);

  hydrating = true;
  try {
    await restoreForm(form);
  } catch (error) {
    console.error("[classify] could not restore the form", error);
  }
  refreshWarnings(form);
  hydrating = false;

  client.addEventListener("change", () => {
    fillStores(store, client.value);
    markBlank(client);
    queueSave(form);
  });

  form.addEventListener("input", (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
      markBlank(event.target);
      queueSave(form);
    }
  });
  form.addEventListener("change", (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
      markBlank(event.target);
      queueSave(form);
    }
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    refreshWarnings(form);
    queueSave(form);
    sendToSummoningTab(form).catch((error) => {
      console.error("[classify] could not send the message", error);
    });
  });

  document.documentElement.dataset.classifyReady = "true";
}

document.addEventListener("DOMContentLoaded", () => {
  setup(document.querySelector("#classify-form"));
});
