/* ===== SkillSwap App - JavaScript for all pages =====
   Saving and loading is in store.js. This file shows things on the page. */

import store, { REAL_MODE, StoreError } from "./store.js";

let me = null;        // the logged-in student (or null)
let everyone = [];    // all students, used to look up names

/* ---------- 1. Small helpers ---------- */
// Stops HTML tags typed by a user from breaking the page
function esc(text) {
  const div = document.createElement("div");
  div.textContent = text == null ? "" : String(text);
  return div.innerHTML;
}
function isEmail(text) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text); }
// Shows a red message under a field ("" clears it)
function showError(input, message) {
  const box = input.parentElement.querySelector(".error");
  if (box) box.textContent = message;
  input.classList.toggle("invalid", message !== "");
}
function toList(text) { return text.split(",").map(s => s.trim()).filter(s => s !== ""); }
function tagsHTML(list, type) {
  if (!list || list.length === 0) return '<span class="hint">None added yet</span>';
  return list.map(s => `<span class="tag ${type}">${esc(s)}</span>`).join("");
}
function initials(name) { return name.split(" ").map(w => w[0] || "").join("").slice(0, 2).toUpperCase(); }
function nameOf(id) { const u = everyone.find(p => p.id === id); return u ? u.name : "A student"; }
function setBusy(button, busy, text) {
  button.disabled = busy;
  if (text) button.textContent = text;
}
function loading(box) { box.innerHTML = '<p class="empty">Loading...</p>'; }

/* ---------- 2. Menu: show who is logged in ---------- */
function updateNav() {
  document.querySelectorAll(".guest-only").forEach(el => el.style.display = me ? "none" : "");
  document.querySelectorAll(".user-only").forEach(el => el.style.display = me ? "" : "none");
  const navUser = document.getElementById("navUser");
  if (navUser) navUser.textContent = me ? "Hi, " + me.name.split(" ")[0] : "";

  const page = document.body.dataset.page;
  document.querySelectorAll("nav a[data-page]").forEach(a => a.classList.toggle("active", a.dataset.page === page));

  const mode = document.getElementById("modeNote");
  if (mode) mode.textContent = REAL_MODE ? "Live: data is shared with everyone" : "Demo mode: data saved on this device only";
}

function setupLogout() {
  const logout = document.getElementById("logoutBtn");
  if (!logout) return;
  logout.addEventListener("click", async function (e) {
    e.preventDefault();
    await store.logOut();
    window.location.href = "index.html";
  });
}

/* ---------- 3. Sign Up page ---------- */
function signupPage() {
  if (me) { window.location.href = "profile.html"; return; }
  const form = document.getElementById("signupForm");
  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    const { name, email, password, semester } = form;
    const button = form.querySelector("button");
    let ok = true;
    [name, email, password, semester].forEach(f => showError(f, ""));

    if (name.value.trim() === "") { showError(name, "Please enter your name."); ok = false; }
    if (!isEmail(email.value.trim())) { showError(email, "Please enter a valid email, like ali@uni.edu"); ok = false; }
    if (password.value.length < 6) { showError(password, "Password needs at least 6 characters."); ok = false; }
    if (semester.value === "") { showError(semester, "Please choose your semester."); ok = false; }
    if (!ok) return;

    setBusy(button, true, "Creating account...");
    try {
      await store.signUp(name.value.trim(), email.value.trim().toLowerCase(), password.value, semester.value);
      window.location.href = "profile.html";
    } catch (err) {
      showError(form[err instanceof StoreError ? err.field : "password"], err.message);
      setBusy(button, false, "Sign Up");
    }
  });
}

/* ---------- 4. Log In page ---------- */
function loginPage() {
  if (me) { window.location.href = "find.html"; return; }
  const form = document.getElementById("loginForm");
  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    const { email, password } = form;
    const button = form.querySelector("button");
    showError(email, ""); showError(password, "");

    if (!isEmail(email.value.trim())) { showError(email, "Please enter a valid email."); return; }
    if (password.value === "") { showError(password, "Please enter your password."); return; }

    setBusy(button, true, "Logging in...");
    try {
      await store.logIn(email.value.trim().toLowerCase(), password.value);
      window.location.href = "find.html";
    } catch (err) {
      showError(form[err instanceof StoreError ? err.field : "password"], err.message);
      setBusy(button, false, "Log In");
    }
  });
}

/* ---------- 5. My Profile page ---------- */
function profilePage() {
  const form = document.getElementById("profileForm");
  const msg = document.getElementById("profileMsg");

  form.name.value = me.name;
  form.email.value = me.email;
  form.semester.value = me.semester;
  form.teach.value = (me.teach || []).join(", ");
  form.learn.value = (me.learn || []).join(", ");
  showPreview(me);

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    const button = form.querySelector("button");
    let ok = true;
    [form.name, form.teach, form.learn].forEach(f => showError(f, ""));

    if (form.name.value.trim() === "") { showError(form.name, "Name cannot be empty."); ok = false; }
    if (toList(form.teach.value).length === 0) { showError(form.teach, "Add at least one skill you can teach."); ok = false; }
    if (toList(form.learn.value).length === 0) { showError(form.learn, "Add at least one skill you want to learn."); ok = false; }
    if (!ok) return;

    const changes = {
      name: form.name.value.trim(),
      semester: form.semester.value,
      teach: toList(form.teach.value),
      learn: toList(form.learn.value)
    };
    setBusy(button, true, "Saving...");
    try {
      await store.saveProfile(me.id, changes);
      Object.assign(me, changes);

      // Demo: the first time a profile is saved, two sample students ask to learn your skills,
      // so the "Swap Requests" page has something to show
      const requests = await store.getRequests();
      if (!requests.some(r => r.to === me.id)) {
        await store.addRequest({ from: "ali@uni.edu",    to: me.id, skill: me.teach[0], status: "pending" });
        await store.addRequest({ from: "fatima@uni.edu", to: me.id, skill: me.teach[1] || me.teach[0], status: "pending" });
      }

      showPreview(me);
      updateNav();
      msg.textContent = "Profile saved!";
      msg.className = "message ok show";
      setTimeout(() => msg.className = "message", 2500);
    } catch (err) {
      msg.textContent = "Could not save. Please check your internet and try again.";
      msg.className = "message bad show";
    }
    setBusy(button, false, "Save Profile");
  });
}
function showPreview(user) {
  document.getElementById("preview").innerHTML = `
    <div class="avatar">${esc(initials(user.name))}</div>
    <h3>${esc(user.name)}</h3>
    <p>Semester ${esc(user.semester)}</p>
    <strong>Can teach:</strong>
    <div class="tags">${tagsHTML(user.teach, "")}</div>
    <strong>Wants to learn:</strong>
    <div class="tags">${tagsHTML(user.learn, "learn")}</div>`;
}

/* ---------- 6. Find a Skill page ---------- */
let myRequests = [];
async function findPage() {
  const input = document.getElementById("searchInput");
  loading(document.getElementById("studentList"));
  myRequests = (await store.getRequests()).filter(r => r.from === me.id);
  input.addEventListener("input", () => showStudents(input.value));
  showStudents("");
}

function showStudents(search) {
  const list = document.getElementById("studentList");
  const text = search.trim().toLowerCase();

  const matches = everyone.filter(u =>
    u.id !== me.id &&
    (u.teach || []).length > 0 &&
    (text === "" || u.teach.some(s => s.toLowerCase().includes(text)))
  );

  if (matches.length === 0) {
    list.innerHTML = `<p class="empty">No student teaches "${esc(search)}" yet. Try another skill.</p>`;
    return;
  }

  // build each card from the data automatically
  list.innerHTML = matches.map(u => {
    const already = myRequests.some(r => r.to === u.id && r.status !== "declined");
    return `
      <article class="card">
        <div class="avatar">${esc(initials(u.name))}</div>
        <h3>${esc(u.name)} ${u.demo ? '<span class="hint">(sample)</span>' : ""}</h3>
        <p>Semester ${esc(u.semester)}</p>
        <strong>Can teach:</strong>
        <div class="tags">${tagsHTML(u.teach, "")}</div>
        <strong>Wants to learn:</strong>
        <div class="tags">${tagsHTML(u.learn, "learn")}</div>
        <button class="btn btn-small" data-id="${esc(u.id)}" ${already ? "disabled" : ""}>
          ${already ? "Requested" : "Request Swap"}
        </button>
      </article>`;
  }).join("");

  list.querySelectorAll("button[data-id]").forEach(btn => {
    btn.addEventListener("click", () => sendRequest(btn, text));
  });
}

async function sendRequest(button, searchText) {
  const other = everyone.find(u => u.id === button.dataset.id);
  if (myRequests.some(r => r.to === other.id && r.status !== "declined")) return;   // no double requests

  const skill = other.teach.find(s => s.toLowerCase().includes(searchText)) || other.teach[0];
  const req = { from: me.id, to: other.id, skill: skill, status: "pending" };
  setBusy(button, true, "Sending...");
  try {
    await store.addRequest(req);
    myRequests.push(req);
    button.textContent = "Requested";
  } catch (err) {
    setBusy(button, false, "Try again");
  }
}

/* ---------- 7. Swap Requests page ---------- */
async function requestsPage() {
  const receivedBox = document.getElementById("receivedList");
  const sentBox = document.getElementById("sentList");
  loading(receivedBox); loading(sentBox);

  const requests = await store.getRequests();
  const received = requests.filter(r => r.to === me.id);
  const sent = requests.filter(r => r.from === me.id);

  receivedBox.innerHTML = received.length === 0
    ? '<p class="empty">No requests received yet.</p>'
    : received.map(r => `
      <div class="row">
        <div><strong>${esc(nameOf(r.from))}</strong> wants to learn <span class="tag">${esc(r.skill)}</span> from you</div>
        ${r.status === "pending"
          ? `<div class="actions">
               <button class="btn btn-small btn-green" data-id="${esc(r.id)}" data-status="accepted">Accept</button>
               <button class="btn btn-small btn-red" data-id="${esc(r.id)}" data-status="declined">Decline</button>
             </div>`
          : `<span class="badge ${esc(r.status)}">${esc(r.status)}</span>`}
      </div>`).join("");

  sentBox.innerHTML = sent.length === 0
    ? '<p class="empty">You have not sent any requests. Go to <a href="find.html">Find a Skill</a>.</p>'
    : sent.map(r => `
      <div class="row">
        <div>You asked <strong>${esc(nameOf(r.to))}</strong> to teach <span class="tag">${esc(r.skill)}</span></div>
        <span class="badge ${esc(r.status)}">${esc(r.status)}</span>
      </div>`).join("");

  receivedBox.querySelectorAll("button[data-id]").forEach(btn => {
    btn.addEventListener("click", async () => {
      btn.parentElement.querySelectorAll("button").forEach(b => b.disabled = true);
      await store.setRequestStatus(btn.dataset.id, btn.dataset.status);   // "accepted" or "declined"
      requestsPage();
    });
  });
}

/* ---------- 8. Study Groups page ---------- */
function groupsPage() {
  const form = document.getElementById("groupForm");
  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    let ok = true;
    showError(form.gname, ""); showError(form.gskill, "");
    if (form.gname.value.trim() === "") { showError(form.gname, "Please give the group a name."); ok = false; }
    if (form.gskill.value.trim() === "") { showError(form.gskill, "Please enter the skill."); ok = false; }
    if (!ok) return;

    const button = form.querySelector("button");
    setBusy(button, true, "Creating...");
    await store.addGroup({ name: form.gname.value.trim(), skill: form.gskill.value.trim(), members: [me.id] });
    form.reset();
    setBusy(button, false, "Create Group");
    showGroups();
  });
  showGroups();
}

async function showGroups() {
  const box = document.getElementById("groupList");
  const groups = await store.getGroups();

  box.innerHTML = groups.map(g => {
    const joined = g.members.includes(me.id);
    return `
      <article class="card">
        <div class="icon">👥</div>
        <h3>${esc(g.name)}</h3>
        <div class="tags"><span class="tag">${esc(g.skill)}</span></div>
        <p><strong>${g.members.length}</strong> member${g.members.length === 1 ? "" : "s"}</p>
        <button class="btn btn-small ${joined ? "btn-outline" : ""}" data-id="${esc(g.id)}">
          ${joined ? "Leave Group" : "Join Group"}
        </button>
      </article>`;
  }).join("") || '<p class="empty">No groups yet. Make the first one!</p>';

  box.querySelectorAll("button[data-id]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const group = groups.find(g => g.id === btn.dataset.id);
      const members = group.members.includes(me.id)
        ? group.members.filter(m => m !== me.id)
        : group.members.concat(me.id);
      btn.disabled = true;
      await store.setGroupMembers(group.id, members);
      showGroups();   // member count updates
    });
  });
}

/* ---------- 9. Home page ---------- */
function homePage() {
  if (me) {
    document.getElementById("heroButtons").innerHTML =
      `<a href="find.html" class="btn">Find a Skill</a>
       <a href="profile.html" class="btn btn-outline">My Profile</a>`;
  }
  const count = document.getElementById("studentCount");
  if (count) count.textContent = everyone.length;
  setupInstallButton();
}

/* ---------- 10. Install on phone (PWA) ---------- */
let installEvent = null;
window.addEventListener("beforeinstallprompt", e => {   // Android / Chrome / Edge
  e.preventDefault();
  installEvent = e;
  const btn = document.getElementById("installBtn");
  if (btn) btn.hidden = false;
});

function setupInstallButton() {
  const box = document.getElementById("installBox");
  const btn = document.getElementById("installBtn");
  const iosHelp = document.getElementById("iosHelp");
  if (!box) return;

  const installed = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (installed) { box.hidden = true; return; }

  const isIPhone = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (isIPhone) iosHelp.hidden = false;
  if (installEvent) btn.hidden = false;

  btn.addEventListener("click", async () => {
    if (!installEvent) return;
    installEvent.prompt();
    await installEvent.userChoice;
    installEvent = null;
    btn.hidden = true;
  });
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("sw.js").catch(() => { /* not allowed here: app still works */ });
}

/* ---------- 11. Start: run the code for the current page ---------- */
const NEEDS_LOGIN = ["profile", "find", "requests", "groups"];

async function start() {
  registerServiceWorker();
  const page = document.body.dataset.page;
  try {
    await store.start();
    me = await store.currentUser();
  } catch (err) {
    document.querySelector("main").insertAdjacentHTML("afterbegin",
      '<p class="message bad show">Could not connect. Please check your internet and refresh.</p>');
    return;
  }

  if (NEEDS_LOGIN.includes(page) && !me) { window.location.href = "login.html"; return; }
  updateNav();
  setupLogout();
  if (["home", "find", "requests"].includes(page)) everyone = await store.allUsers();

  if (page === "home")     homePage();
  if (page === "signup")   signupPage();
  if (page === "login")    loginPage();
  if (page === "profile")  profilePage();
  if (page === "find")     findPage();
  if (page === "requests") requestsPage();
  if (page === "groups")   groupsPage();
}

start();
