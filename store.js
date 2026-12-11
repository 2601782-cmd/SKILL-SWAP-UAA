/* ===== SkillSwap - store.js =====
   All saving and loading happens here.
   - Firebase keys filled in  -> REAL MODE: data is shared by everyone (Firestore)
   - Firebase keys empty      -> DEMO MODE: data stays in this browser (localStorage)
   The rest of the app calls the same functions in both modes. */

import { firebaseConfig } from "./firebase-config.js";

const FB = "https://www.gstatic.com/firebasejs/10.12.2/";
export const REAL_MODE = firebaseConfig.apiKey !== "";

/* ---------- Sample students and groups (shown in both modes) ---------- */
export const SAMPLE_USERS = [
  { id: "ali@uni.edu",    name: "Ali Raza",     email: "ali@uni.edu",    semester: "1", teach: ["C++", "Maths"],            learn: ["Canva", "English"] },
  { id: "fatima@uni.edu", name: "Fatima Noor",  email: "fatima@uni.edu", semester: "3", teach: ["Canva", "PowerPoint"],     learn: ["Python"] },
  { id: "hamza@uni.edu",  name: "Hamza Khan",   email: "hamza@uni.edu",  semester: "5", teach: ["Python", "Excel"],         learn: ["Public Speaking"] },
  { id: "ayesha@uni.edu", name: "Ayesha Malik", email: "ayesha@uni.edu", semester: "2", teach: ["English", "MS Word"],      learn: ["C++"] },
  { id: "bilal@uni.edu",  name: "Bilal Ahmed",  email: "bilal@uni.edu",  semester: "4", teach: ["Web Design", "HTML"],      learn: ["Maths"] },
  { id: "sana@uni.edu",   name: "Sana Iqbal",   email: "sana@uni.edu",   semester: "1", teach: ["Biology", "Chemistry"],    learn: ["Excel"] },
  { id: "usman@uni.edu",  name: "Usman Tariq",  email: "usman@uni.edu",  semester: "6", teach: ["Maths", "Statistics"],     learn: ["Video Editing"] },
  { id: "hira@uni.edu",   name: "Hira Shah",    email: "hira@uni.edu",   semester: "3", teach: ["Video Editing", "Canva"],  learn: ["HTML"] },
  { id: "zara@uni.edu",   name: "Zara Hussain", email: "zara@uni.edu",   semester: "2", teach: ["Public Speaking", "Urdu"], learn: ["Biology"] },
  { id: "saad@uni.edu",   name: "Saad Javed",   email: "saad@uni.edu",   semester: "5", teach: ["C++", "Java"],             learn: ["Photography"] },
  { id: "maryam@uni.edu", name: "Maryam Asif",  email: "maryam@uni.edu", semester: "4", teach: ["Photography", "Excel"],    learn: ["Statistics"] },
  { id: "omar@uni.edu",   name: "Omar Farooq",  email: "omar@uni.edu",   semester: "1", teach: ["Python", "HTML"],          learn: ["Chemistry"] }
].map(u => ({ ...u, demo: true }));

const SAMPLE_GROUPS = [
  { name: "C++ Beginners Circle",      skill: "C++",     members: ["ali@uni.edu", "saad@uni.edu", "ayesha@uni.edu"] },
  { name: "Canva Design Club",         skill: "Canva",   members: ["fatima@uni.edu", "hira@uni.edu"] },
  { name: "Maths Problem Solvers",     skill: "Maths",   members: ["usman@uni.edu", "ali@uni.edu", "bilal@uni.edu", "sana@uni.edu"] },
  { name: "English Speaking Practice", skill: "English", members: ["ayesha@uni.edu", "zara@uni.edu"] }
];

/* An error with a friendly message the page can show */
export class StoreError extends Error {
  constructor(field, message) { super(message); this.field = field; }
}

/* =====================================================================
   DEMO MODE (localStorage)
   ===================================================================== */
function load(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
  catch (e) { return fallback; }
}
function keep(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage blocked */ }
}
function newId() { return String(Date.now()) + Math.floor(Math.random() * 1000); }

const local = {
  async start() {
    if (!load("ssa_users", null)) keep("ssa_users", []);
    if (!load("ssa_requests", null)) keep("ssa_requests", []);
    if (!load("ssa_groups", null)) keep("ssa_groups", SAMPLE_GROUPS.map(g => ({ id: newId() + g.skill, ...g })));
  },
  async currentUser() {
    const id = load("ssa_current", null);
    return load("ssa_users", []).find(u => u.id === id) || null;
  },
  async signUp(name, email, password, semester) {
    const users = load("ssa_users", []);
    if (users.some(u => u.email === email) || SAMPLE_USERS.some(u => u.email === email)) {
      throw new StoreError("email", "This email already has an account. Please log in.");
    }
    const user = { id: email, name, email, password, semester, teach: [], learn: [] };
    users.push(user);
    keep("ssa_users", users);
    keep("ssa_current", user.id);
    return user;
  },
  async logIn(email, password) {
    const user = load("ssa_users", []).find(u => u.email === email);
    if (!user || user.password !== password) throw new StoreError("password", "Email or password is wrong.");
    keep("ssa_current", user.id);
    return user;
  },
  async logOut() { keep("ssa_current", null); },
  async realUsers() { return load("ssa_users", []).map(({ password, ...u }) => u); },
  async saveProfile(id, changes) {
    const users = load("ssa_users", []);
    Object.assign(users.find(u => u.id === id), changes);
    keep("ssa_users", users);
  },
  async getRequests() { return load("ssa_requests", []); },
  async addRequest(req) {
    const all = load("ssa_requests", []);
    all.push({ id: newId(), ...req });
    keep("ssa_requests", all);
  },
  async setRequestStatus(id, status) {
    const all = load("ssa_requests", []);
    all.find(r => r.id === id).status = status;
    keep("ssa_requests", all);
  },
  async getGroups() { return load("ssa_groups", []); },
  async addGroup(group) {
    const all = load("ssa_groups", []);
    all.push({ id: newId(), ...group });
    keep("ssa_groups", all);
  },
  async setGroupMembers(id, members) {
    const all = load("ssa_groups", []);
    all.find(g => g.id === id).members = members;
    keep("ssa_groups", all);
  }
};

/* =====================================================================
   REAL MODE (Firebase Authentication + Firestore)
   ===================================================================== */
let fa, fs, auth, db;   // Firebase libraries and connections

function friendlyAuthError(e) {
  const code = e && e.code ? e.code : "";
  if (code === "auth/email-already-in-use") return new StoreError("email", "This email already has an account. Please log in.");
  if (code === "auth/invalid-email")        return new StoreError("email", "Please enter a valid email.");
  if (code === "auth/weak-password")        return new StoreError("password", "Password needs at least 6 characters.");
  if (code === "auth/network-request-failed") return new StoreError("password", "No internet. Please check your connection.");
  if (code.startsWith("auth/"))             return new StoreError("password", "Email or password is wrong.");
  return new StoreError("password", "Something went wrong. Please try again.");
}

const real = {
  async start() {
    const app = await import(FB + "firebase-app.js");
    fa = await import(FB + "firebase-auth.js");
    fs = await import(FB + "firebase-firestore.js");
    const firebaseApp = app.initializeApp(firebaseConfig);
    auth = fa.getAuth(firebaseApp);
    db = fs.getFirestore(firebaseApp);
    // wait until Firebase knows if someone is logged in
    await new Promise(resolve => {
      const stop = fa.onAuthStateChanged(auth, () => { stop(); resolve(); });
    });
    // first time only: add the sample study groups
    if (auth.currentUser) {
      const snap = await fs.getDocs(fs.collection(db, "groups"));
      if (snap.empty && !snap.metadata.fromCache) {
        for (const g of SAMPLE_GROUPS) await fs.addDoc(fs.collection(db, "groups"), g);
      }
    }
  },
  async currentUser() {
    if (!auth.currentUser) return null;
    const snap = await fs.getDoc(fs.doc(db, "users", auth.currentUser.uid));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  },
  async signUp(name, email, password, semester) {
    try {
      const result = await fa.createUserWithEmailAndPassword(auth, email, password);
      const user = { name, email, semester, teach: [], learn: [] };
      await fs.setDoc(fs.doc(db, "users", result.user.uid), user);   // never save the password
      return { id: result.user.uid, ...user };
    } catch (e) { throw friendlyAuthError(e); }
  },
  async logIn(email, password) {
    try { await fa.signInWithEmailAndPassword(auth, email, password); }
    catch (e) { throw friendlyAuthError(e); }
  },
  async logOut() { await fa.signOut(auth); },
  async realUsers() {
    const snap = await fs.getDocs(fs.collection(db, "users"));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },
  async saveProfile(id, changes) { await fs.updateDoc(fs.doc(db, "users", id), changes); },
  async getRequests() {
    const snap = await fs.getDocs(fs.collection(db, "requests"));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },
  async addRequest(req) { await fs.addDoc(fs.collection(db, "requests"), { ...req, time: Date.now() }); },
  async setRequestStatus(id, status) { await fs.updateDoc(fs.doc(db, "requests", id), { status }); },
  async getGroups() {
    const snap = await fs.getDocs(fs.collection(db, "groups"));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },
  async addGroup(group) { await fs.addDoc(fs.collection(db, "groups"), group); },
  async setGroupMembers(id, members) { await fs.updateDoc(fs.doc(db, "groups", id), { members }); }
};

/* The page uses this one object. It is "real" or "local" depending on the keys. */
const store = REAL_MODE ? real : local;

/* Every student: real sign-ups + the sample students */
store.allUsers = async function () {
  let people = [];
  try { people = await store.realUsers(); } catch (e) { /* not logged in yet: show samples only */ }
  return people.concat(SAMPLE_USERS.filter(s => !people.some(p => p.id === s.id)));
};

export default store;
