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

function setup(form) {
  const client = form.querySelector("#client");
  const store = form.querySelector("#store");
  const attachment = form.querySelector("#attachment");
  fillClients(client);
  setupAttachment(attachment);
  refreshWarnings(form);

  client.addEventListener("change", () => {
    fillStores(store, client.value);
    markBlank(client);
  });

  form.addEventListener("input", (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
      markBlank(event.target);
    }
  });
  form.addEventListener("change", (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
      markBlank(event.target);
    }
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    refreshWarnings(form);
  });
}

document.addEventListener("DOMContentLoaded", () => {
  setup(document.querySelector("#classify-form"));
});
