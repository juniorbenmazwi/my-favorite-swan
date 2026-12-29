// ============================================================
// 1. PASTE YOUR SUPABASE CREDENTIALS HERE
// ============================================================
const SUPABASE_URL =
"https://izhimwluuuwofnehktaf.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_DcmU1cetC75AedytASZRgw_QBgl6fAO";

// Optional (only needed later if you deploy the background Push Edge Function):
const VAPID_PUBLIC_KEY = "";
const PUSH_EDGE_FUNCTION_URL = "";

// ============================================================
// 2. INITIALIZATION & GLOBAL STATE
// ============================================================
let sb = null;
let currentUser = null;
let myCoupleSpace = null; // { couple_id, invite_code, slot, my_name, partner_name }
let coupleSettings = null;
let coupleChannel = null;
let touchChannel = null;
let touchPresence = {};
let isHoldingTouch = false;

let currentGameType = null;
let activeRoom = null;
let roomChannel = null;

const GAME_TITLES = {
  trivia: "🧠 Couples Trivia",
  truth_or_dare: "🔥 Spicy Truth or Dare",
  would_you_rather: "⚖️ Would You Rather",
  guess_picture: "🖼️ Guess the Picture",
  co_parenting: "🐾 Co-Parenting Pet or Plant",
  whos_most_likely: "👀 Who's Most Likely To",
  love_quiz: "💘 Love Quiz (10 Qs)",
  memory_match: "🃏 Memory Match (Our Photos)",
  timeline_trivia: "🕰️ Our Timeline Trivia",
  compatibility_meter: "💞 Compatibility Meter"
};

// Spicy 18+ Truths & Dares (No PG questions)
const SPICY_TRUTHS = [
  "What is the exact moment or outfit where I looked the most irresistible to you?",
  "What is one intimate fantasy involving the two of us that you've been shy to say out loud?",
  "Describe in detail what you want me to do to you the very first night we are alone together.",
  "Where on your body drives you the wildest when I kiss or touch it?",
  "Have you ever thought about me in a spicy way while you were at work or in public? Tell the full story.",
  "What is the boldest thing you want to try in the bedroom next time we reunite?",
  "Admit a secret turn-on of yours that I don't know about yet.",
  "When we're on a video call late at night, what's going through your head that you hold back?"
];

const SPICY_DARES = [
  "Send a 15-second whisper voice note telling me what you want to do to me tonight.",
  "Take a teasing mirror pic right now (PG-13/cheeky enough to drive me crazy) and send it.",
  "Text me 3 words describing what you'd be doing right now if I walked through your door.",
  "Call me and don't hang up until you make me blush using only your voice.",
  "Write a short, bold 3-sentence fantasy about our next weekend together and drop it in chat.",
  "Kiss your camera on video or send a slow lip-bite video clip right now.",
  "Tell me one command I have to obey the very next time we see each other in person.",
  "Pick a spicy song and tell me which part of it reminds you of us."
];

const WYR_PROMPTS = [
  ["Make out in the backseat at midnight", "Wake up tangled together on a rainy Sunday"],
  ["Give up kissing for a month", "Give up cuddling for a month"],
  ["A spontaneous weekend getaway with no phones", "A candlelit slow night in our own kitchen"],
  ["Whisper what you want in my ear in public", "Receive a risky text while you're in a meeting"],
  ["Slow passionate mornings", "Wild spontaneous late nights"],
  ["Share earphones on a long train ride", "Slow dance in our living room at 2 AM"]
];

const MOST_LIKELY_PROMPTS = [
  "Who's most likely to fall asleep first on a movie night?",
  "Who's most likely to text first after a small disagreement?",
  "Who's most likely to steal the covers at 3 AM?",
  "Who's most likely to get jealous first?",
  "Who's most likely to send a risky message in the middle of the day?",
  "Who's most likely to start laughing during a serious moment?",
  "Who's most likely to cry happy tears at our reunion?"
];

const COMPATIBILITY_QUESTIONS = [
  "Ideal Saturday night together right now?",
  "What instantly puts you in a romantic mood?",
  "First thing we should eat when we reunite?",
  "One word that describes how I make you feel?",
  "Morning cuddles or late-night talks?"
];

document.addEventListener("DOMContentLoaded", async () => {
  injectExtraGameUI();
  registerServiceWorker();

  if (SUPABASE_URL.includes("PASTE_YOUR") || SUPABASE_ANON_KEY.includes("PASTE_YOUR")) {
    setStatus("⚠️ Paste your Supabase URL & Key at the top of app.js");
    return;
  }

  try {
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    await ensureSignedIn();
  } catch (err) {
    setStatus("Connection error: " + err.message);
  }
});

// ============================================================
// 3. UI ENHANCEMENTS & HELPERS
// ============================================================
function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function setStatus(msg) {
  const el = document.getElementById("connectionStatus");
  if (el) el.textContent = msg;
}

window.switchTab = function (tabName, btnEl) {
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
  document.querySelectorAll(".nav-tab").forEach((b) => b.classList.remove("active"));
  const target = document.getElementById("tab-" + tabName);
  if (target) target.classList.add("active");
  if (btnEl) btnEl.classList.add("active");
};

function injectExtraGameUI() {
  // 1. Add the 5 additional game tiles into #gamesMenu
  const menuGrid = document.querySelector("#gamesMenu .grid-2");
  if (menuGrid && !document.getElementById("tile-whos_most_likely")) {
    const extraTiles = [
      { id: "whos_most_likely", title: "👀 Who's Most Likely To", desc: "Tap a name & see if you both agree" },
      { id: "love_quiz", title: "💘 Love Quiz (10 Qs)", desc: "Write 10 questions about you, score & swap" },
      { id: "memory_match", title: "🃏 Memory Match", desc: "Flip matching cards using photos of you two" },
      { id: "timeline_trivia", title: "🕰️ Our Timeline Trivia", desc: "Real relationship Qs + dare if wrong" },
      { id: "compatibility_meter", title: "💞 Compatibility Meter", desc: "Answer 5 questions separately for sync %" }
    ];
    extraTiles.forEach((t) => {
      const btn = document.createElement("button");
      btn.id = "tile-" + t.id;
      btn.className = "game-tile";
      btn.onclick = () => openGameGate(t.id);
      btn.innerHTML = `<h3>${t.title}</h3><p class="muted">${t.desc}</p>`;
      menuGrid.appendChild(btn);
    });
  }

  // 2. Replace old pre-code name input with synced Code -> Naming screen
  const playerNameInput = document.getElementById("playerNameInput");
  if (playerNameInput) playerNameInput.classList.add("hidden");

  const roomGate = document.getElementById("roomGate");
  if (roomGate && !document.getElementById("namingLobby")) {
    const namingDiv = document.createElement("div");
    namingDiv.id = "namingLobby";
    namingDiv.className = "hidden";
    namingDiv.style.marginTop = "14px";
    namingDiv.innerHTML = `
      <span class="pill">Both Connected!</span>
      <h3>Step 2: Enter Your Names Before Playing</h3>
      <p id="namingStatusText" class="muted" style="margin-bottom:10px;">Once you both enter your names, the game begins together.</p>
      <input id="syncedNameInput" maxlength="24" placeholder="Enter your name" />
      <button class="btn full" id="readyNameBtn" onclick="submitRoomName()">I'm Ready 💚</button>
    `;
    roomGate.appendChild(namingDiv);
  }

  // 3. Inject panels for the 5 extra games inside #activeGameStage
  const stage = document.getElementById("activeGameStage");
  if (stage && !document.getElementById("game-whos_most_likely")) {
    const panels = `
      <div id="game-whos_most_likely" class="hidden">
        <div class="card">
          <h2>Who's Most Likely To</h2>
          <div class="row" style="margin-bottom:10px;">
            <button class="btn" onclick="drawMostLikely()">Draw Prompt</button>
          </div>
          <div class="row">
            <input id="customMostLikelyInput" placeholder="Or write your own..." style="flex:1; margin-bottom:0;" />
            <button class="btn soft" onclick="sendCustomMostLikely()">Send</button>
          </div>
        </div>
        <div id="mostLikelyFeed"></div>
      </div>

      <div id="game-love_quiz" class="hidden">
        <div class="card">
          <h2>💘 Love Quiz (How Well Do You Know Me?)</h2>
          <p class="muted" style="margin-bottom:10px;">Make up to 10 questions about yourself. Your partner answers them for a score, then swap!</p>
          <input id="lqPromptInput" maxlength="200" placeholder="Question about you..." />
          <input id="lqAnswerInput" maxlength="300" placeholder="Real answer" />
          <button class="btn" onclick="createRoomQuestion('love_quiz')">Add Question</button>
        </div>
        <div id="loveQuizScoreCard" class="card"></div>
        <div id="loveQuizFeed"></div>
      </div>

      <div id="game-timeline_trivia" class="hidden">
        <div class="card">
          <h2>🕰️ Our Timeline Trivia</h2>
          <p class="muted" style="margin-bottom:10px;">Ask about your actual relationship. If they get it wrong, they must do the dare!</p>
          <input id="tlPromptInput" maxlength="200" placeholder="Question (e.g. What was I wearing when we met?)" />
          <input id="tlAnswerInput" maxlength="300" placeholder="Correct answer" />
          <input id="tlDareInput" maxlength="200" placeholder="Dare if they get it wrong!" />
          <button class="btn" onclick="createRoomQuestion('timeline')">Post Timeline Question</button>
        </div>
        <div id="timelineTriviaFeed"></div>
      </div>

      <div id="game-memory_match" class="hidden">
        <div class="card">
          <h2>🃏 Memory Match (Our Photos)</h2>
          <p class="muted" style="margin-bottom:10px;">Select 3 to 6 photos of you two to turn into matching memory cards!</p>
          <input type="file" id="memoryMatchFiles" accept="image/*" multiple />
          <button class="btn" onclick="startMemoryMatchDeck()">Create Shuffled Photo Deck</button>
        </div>
        <div id="memoryMatchBoard"></div>
      </div>

      <div id="game-compatibility_meter" class="hidden">
        <div class="card">
          <h2>💞 Compatibility Meter</h2>
          <p class="muted" style="margin-bottom:10px;">Both answer 5 questions separately, then see how in sync you are today!</p>
          <button class="btn" onclick="startCompatibilityRound()">Start 5-Question Sync Check</button>
        </div>
        <div id="compatibilityFeed"></div>
      </div>
    `;
    stage.insertAdjacentHTML("beforeend", panels);
  }

  // 4. Add photo & voice upload inputs to Open When Capsules + Happy Memories box to Home
  const capSecret = document.getElementById("capsuleSecretInput");
  if (capSecret && !document.getElementById("capsulePhotoFile")) {
    capSecret.insertAdjacentHTML("afterend", `
      <label class="muted">Optional Secret Photo</label>
      <input type="file" id="capsulePhotoFile" accept="image/*" />
      <label class="muted">Optional Voice Clip (MP3/M4A/WAV)</label>
      <input type="file" id="capsuleVoiceFile" accept="audio/*" />
    `);
  }

  const coupleHub = document.getElementById("coupleHub");
  if (coupleHub && !document.getElementById("happyMemoriesCard")) {
    coupleHub.insertAdjacentHTML("beforeend", `
      <div id="happyMemoriesCard" class="card">
        <span class="pill">Happy Memory Vault</span>
        <h2>Our Happy Memories (Shown During Pause Mode)</h2>
        <div class="row">
          <input id="happyMemoryInput" placeholder="Add a favorite memory..." style="flex:1; margin-bottom:0;" />
          <button class="btn" onclick="addHappyMemory()">Save</button>
        </div>
        <div id="happyMemoriesList" style="margin-top:10px;"></div>
      </div>
    `);
  }

  // 5. Enhance Peace Banner to show Anniversary Timer + Random Happy Memory
  const peaceText = document.getElementById("peaceText");
  if (peaceText && !document.getElementById("peaceMemoryQuote")) {
    peaceText.insertAdjacentHTML("afterend", `
      <p id="peaceTimerLine" style="font-size:0.86rem; opacity:0.92; margin-bottom:6px;"></p>
      <p id="peaceMemoryQuote" style="font-style:italic; font-size:0.9rem; margin-bottom:10px;"></p>
    `);
  }
}

async function compressImage(file, maxWidth = 900) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Compression failed"))), "image/jpeg", 0.82);
    };
    img.onerror = () => reject(new Error("Invalid image"));
    img.src = url;
  });
}

async function uploadMediaFile(file, folder, isImage = true) {
  const payload = isImage ? await compressImage(file) : file;
  const ext = isImage ? "jpg" : (file.name.split(".").pop() || "mp3");
  const path = `${folder}/${currentUser.id}-${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from("couple-media").upload(path, payload, {
    contentType: isImage ? "image/jpeg" : file.type || "audio/mpeg",
    upsert: false
  });
  if (error) throw error;
  const { data } = sb.storage.from("couple-media").getPublicUrl(path);
  return data.publicUrl;
}

// ============================================================
// 4. AUTH & COUPLE SPACE CONNECTION
// ============================================================
async function ensureSignedIn() {
  const { data: sessData } = await sb.auth.getSession();
  if (sessData.session?.user) {
    currentUser = sessData.session.user;
  } else {
    const { data, error } = await sb.auth.signInAnonymously();
    if (error) throw error;
    currentUser = data.user;
  }
  setStatus("Connected securely 💚");
  await loadMyCoupleSpace();
}

async function loadMyCoupleSpace() {
  const { data: member } = await sb
    .from("couple_members")
    .select("couple_id, display_name, slot")
    .eq("user_id", currentUser.id)
    .maybeSingle();

  if (!member) {
    document.getElementById("spaceSetupCard").classList.remove("hidden");
    document.getElementById("coupleHub").classList.add("hidden");
    return;
  }

  const [{ data: space }, { data: members }, { data: settings }] = await Promise.all([
    sb.from("couple_spaces").select("*").eq("id", member.couple_id).single(),
    sb.from("couple_members").select("*").eq("couple_id", member.couple_id).order("slot"),
    sb.from("couple_settings").select("*").eq("couple_id", member.couple_id).maybeSingle()
  ]);

  const partner = (members || []).find((m) => m.user_id !== currentUser.id);
  myCoupleSpace = {
    couple_id: member.couple_id,
    invite_code: space?.invite_code || "",
    slot: member.slot,
    my_name: member.display_name,
    partner_name: partner ? partner.display_name : "Waiting for partner..."
  };
  coupleSettings = settings || { couple_id: member.couple_id };

  document.getElementById("spaceSetupCard").classList.add("hidden");
  document.getElementById("coupleHub").classList.remove("hidden");
  document.getElementById("coupleNamesTitle").textContent = `${myCoupleSpace.my_name} & ${myCoupleSpace.partner_name}`;
  document.getElementById("coupleCodeDisplay").textContent = myCoupleSpace.invite_code;

  applyPeaceBanner();
  loadSameSky();
  loadBucketList();
  loadHappyMemories();
  loadDualPolaroids();
  loadCapsules();
  loadLastPulse();
  setupCoupleRealtime();
  setupTouchPad();
}

window.createCoupleSpace = async function () {
  const name = document.getElementById("coupleNameInput").value.trim();
  const { error } = await sb.rpc("create_couple_space", { p_display_name: name });
  if (error) return alert(error.message);
  await loadMyCoupleSpace();
};

window.joinCoupleSpace = async function () {
  const code = document.getElementById("coupleInviteInput").value.trim();
  const name = document.getElementById("coupleNameInput").value.trim();
  const { error } = await sb.rpc("join_couple_space", { p_invite_code: code, p_display_name: name });
  if (error) return alert(error.message);
  await loadMyCoupleSpace();
};

// ============================================================
// 5. IDEA #1: TOUCH PAD + 3 TAPS + WEB PUSH
// ============================================================
function setupTouchPad() {
  const pad = document.getElementById("touchPad");
  if (!pad || pad.dataset.bound) return;
  pad.dataset.bound = "true";

  const startHold = (e) => {
    e.preventDefault();
    isHoldingTouch = true;
    pad.classList.add("holding");
    if (touchChannel) touchChannel.track({ user_id: currentUser.id, holding: true });
    updateTouchVisuals();
  };
  const endHold = () => {
    if (!isHoldingTouch) return;
    isHoldingTouch = false;
    pad.classList.remove("holding");
    if (touchChannel) touchChannel.track({ user_id: currentUser.id, holding: false });
    updateTouchVisuals();
  };

  pad.addEventListener("pointerdown", startHold);
  pad.addEventListener("pointerup", endHold);
  pad.addEventListener("pointerleave", endHold);
  pad.addEventListener("pointercancel", endHold);
}

function updateTouchVisuals() {
  const pad = document.getElementById("touchPad");
  const status = document.getElementById("touchStatusText");
  const holdingIds = Object.values(touchPresence)
    .flat()
    .filter((p) => p.holding)
    .map((p) => p.user_id);

  const partnerHolding = holdingIds.some((id) => id !== currentUser.id);
  if (isHoldingTouch && partnerHolding) {
    pad.classList.add("both-holding");
    status.textContent = "💓 Holding hands live right now!";
    if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
  } else if (partnerHolding) {
    pad.classList.remove("both-holding");
    status.textContent = `${myCoupleSpace.partner_name} is holding the screen—press & hold to meet their hand!`;
  } else if (isHoldingTouch) {
    pad.classList.remove("both-holding");
    status.textContent = "Holding your hand out... waiting for partner";
  } else {
    pad.classList.remove("both-holding");
    status.textContent = "Press & hold to hold hands live";
  }
}

window.sendThreeTaps = async function () {
  if (!myCoupleSpace) return alert("Connect your Couple Space first!");
  const { error } = await sb.from("touch_pulses").insert({
    couple_id: myCoupleSpace.couple_id,
    sender_id: currentUser.id,
    pulse_type: "three_taps_miss_you",
    tap_count: 3,
    message: `${myCoupleSpace.my_name} sent 3 taps: I miss you!`
  });
  if (error) return alert(error.message);

  if (navigator.vibrate) navigator.vibrate([180, 110, 180, 110, 180]);
  document.getElementById("lastPulseText").textContent = "💓 Sent 3 taps (I miss you)!";

  if (PUSH_EDGE_FUNCTION_URL) {
    fetch(PUSH_EDGE_FUNCTION_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        couple_id: myCoupleSpace.couple_id,
        sender_id: currentUser.id,
        title: "💓 I Miss You",
        body: `${myCoupleSpace.my_name} sent you 3 taps!`
      })
    }).catch(() => {});
  }
};

async function loadLastPulse() {
  if (!myCoupleSpace) return;
  const { data } = await sb
    .from("touch_pulses")
    .select("*")
    .eq("couple_id", myCoupleSpace.couple_id)
    .order("created_at", { ascending: false })
    .limit(1);
  if (data && data[0]) {
    const time = new Date(data[0].created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    document.getElementById("lastPulseText").textContent = `${data[0].message || "Pulse sent"} (${time})`;
  }
}

async function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("./sw.js");
    } catch (e) {}
  }
}

window.enablePushAlerts = async function () {
  if (!("Notification" in window) || !("serviceWorker" in navigator)) {
    return alert("Push notifications are not supported on this browser.");
  }
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return alert("Please allow notifications to receive 3-tap alerts.");
  if (!VAPID_PUBLIC_KEY) {
    return alert("Notifications allowed! Add your VAPID_PUBLIC_KEY & Edge Function URL in app.js when ready for background push.");
  }
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: VAPID_PUBLIC_KEY });
  const json = sub.toJSON();
  await sb.from("push_subscriptions").upsert({
    user_id: currentUser.id,
    endpoint: json.endpoint,
    p256dh: json.keys.p256dh,
    auth_key: json.keys.auth
  });
  alert("Phone alerts enabled! 🔔");
};

// ============================================================
// 6. IDEA #5: SAME SKY & MOON PHASE
// ============================================================
function getMoonPhaseLabel() {
  const lp = 2551443;
  const newMoon = new Date(1970, 0, 7, 20, 35, 0).getTime() / 1000;
  const phase = ((Date.now() / 1000 - newMoon) % lp) / lp;
  if (phase < 0.06 || phase >= 0.94) return "🌑 New Moon tonight";
  if (phase < 0.22) return "🌒 Waxing Crescent · Same moon tonight";
  if (phase < 0.28) return "🌓 First Quarter Moon tonight";
  if (phase < 0.47) return "🌔 Waxing Gibbous · Same moon tonight";
  if (phase < 0.53) return "🌕 Full Moon tonight";
  if (phase < 0.72) return "🌖 Waning Gibbous · Same moon tonight";
  if (phase < 0.78) return "🌗 Last Quarter Moon tonight";
  return "🌘 Waning Crescent · Same moon tonight";
}

async function fetchCitySky(city, lat, lon) {
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&daily=sunrise,sunset&timezone=auto`
    );
    const data = await res.json();
    const cw = data.current_weather;
    const hr = new Date().getHours();
    const skyClass = hr >= 19 || hr < 6 ? "night" : hr >= 17 ? "sunset" : "";
    const sunset = data.daily?.sunset?.[0]?.split("T")[1] || "";
    return `
      <div class="sky-box ${skyClass}">
        <strong>${esc(city)}</strong>
        <div style="font-size:1.5rem; font-weight:700; margin:4px 0;">${Math.round(cw.temperature)}°C</div>
        <small>Sunset: ${esc(sunset)} · Wind ${cw.windspeed} km/h</small>
      </div>
    `;
  } catch (e) {
    return `<div class="sky-box"><strong>${esc(city)}</strong><p>Sky unavailable offline</p></div>`;
  }
}

async function loadSameSky() {
  if (!coupleSettings) return;
  const s = coupleSettings;
  document.getElementById("city1Input").value = s.slot1_city || "";
  document.getElementById("lat1Input").value = s.slot1_lat || "";
  document.getElementById("lon1Input").value = s.slot1_lon || "";
  document.getElementById("city2Input").value = s.slot2_city || "";
  document.getElementById("lat2Input").value = s.slot2_lat || "";
  document.getElementById("lon2Input").value = s.slot2_lon || "";

  const [html1, html2] = await Promise.all([
    fetchCitySky(s.slot1_city || "City 1", s.slot1_lat ?? -26.2041, s.slot1_lon ?? 28.0473),
    fetchCitySky(s.slot2_city || "City 2", s.slot2_lat ?? -33.9249, s.slot2_lon ?? 18.4241)
  ]);
  document.getElementById("sameSkyGrid").innerHTML = html1 + html2;
  document.getElementById("moonPhaseText").textContent = getMoonPhaseLabel();
}

window.saveCities = async function () {
  if (!myCoupleSpace) return;
  const updates = {
    couple_id: myCoupleSpace.couple_id,
    slot1_city: document.getElementById("city1Input").value.trim() || "Johannesburg",
    slot1_lat: parseFloat(document.getElementById("lat1Input").value) || -26.2041,
    slot1_lon: parseFloat(document.getElementById("lon1Input").value) || 28.0473,
    slot2_city: document.getElementById("city2Input").value.trim() || "Cape Town",
    slot2_lat: parseFloat(document.getElementById("lat2Input").value) || -33.9249,
    slot2_lon: parseFloat(document.getElementById("lon2Input").value) || 18.4241
  };
  const { data, error } = await sb.from("couple_settings").upsert(updates).select().single();
  if (error) return alert(error.message);
  coupleSettings = data;
  loadSameSky();
};

// ============================================================
// 7. IDEA #6 & #8: BUCKET LIST, MEMORIES & PEACE PAUSE
// ============================================================
async function loadBucketList() {
  if (!myCoupleSpace) return;
  const { data } = await sb
    .from("reunion_bucket_list")
    .select("*")
    .eq("couple_id", myCoupleSpace.couple_id)
    .order("created_at", { ascending: false });

  const list = document.getElementById("bucketList");
  list.innerHTML = (data || []).length
    ? data.map((item) => `
      <div class="row" style="justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--border);">
        <label style="display:flex; gap:8px; align-items:center; cursor:pointer; flex:1;">
          <input type="checkbox" style="width:auto; margin:0;" ${item.is_done ? "checked" : ""} onchange="toggleBucketDone('${item.id}', this.checked)" />
          <span style="${item.is_done ? "text-decoration:line-through; opacity:0.6;" : ""}">${esc(item.title)}</span>
        </label>
        <button class="btn soft" style="padding:4px 10px; font-size:0.75rem;" onclick="deleteBucketItem('${item.id}')">✕</button>
      </div>
    `).join("")
    : `<p class="muted">No reunion goals yet—add your first one above!</p>`;
}

window.addBucketItem = async function () {
  const input = document.getElementById("bucketInput");
  const title = input.value.trim();
  if (!title || !myCoupleSpace) return;
  const { error } = await sb.from("reunion_bucket_list").insert({ couple_id: myCoupleSpace.couple_id, title });
  if (error) return alert(error.message);
  input.value = "";
  loadBucketList();
};

window.toggleBucketDone = async function (id, done) {
  await sb.from("reunion_bucket_list").update({ is_done: done }).eq("id", id);
  loadBucketList();
};

window.deleteBucketItem = async function (id) {
  await sb.from("reunion_bucket_list").delete().eq("id", id);
  loadBucketList();
};

window.addHappyMemory = async function () {
  const input = document.getElementById("happyMemoryInput");
  const txt = input.value.trim();
  if (!txt || !myCoupleSpace) return;
  const { error } = await sb.from("couple_memories").insert({ couple_id: myCoupleSpace.couple_id, memory_text: txt });
  if (error) return alert(error.message);
  input.value = "";
  loadHappyMemories();
};

async function loadHappyMemories() {
  if (!myCoupleSpace) return;
  const { data } = await sb
    .from("couple_memories")
    .select("*")
    .eq("couple_id", myCoupleSpace.couple_id)
    .order("created_at", { ascending: false });
  const box = document.getElementById("happyMemoriesList");
  if (!box) return;
  box.innerHTML = (data || []).map((m) => `<p class="muted" style="padding:4px 0;">🌿 ${esc(m.memory_text)}</p>`).join("");
}

window.togglePeaceMode = async function (active) {
  if (!myCoupleSpace) return alert("Connect your Couple Space first!");
  const until = active ? new Date(Date.now() + 20 * 60000).toISOString() : null;
  const { data, error } = await sb
    .from("couple_settings")
    .upsert({
      couple_id: myCoupleSpace.couple_id,
      pause_active: active,
      pause_by: active ? currentUser.id : null,
      pause_until: until,
      pause_note: "Need 20 calm minutes, I still love you."
    })
    .select()
    .single();
  if (error) return alert(error.message);
  coupleSettings = data;
  applyPeaceBanner();
};

async function applyPeaceBanner() {
  const banner = document.getElementById("peaceBanner");
  if (!coupleSettings?.pause_active) {
    banner.classList.remove("active");
    return;
  }
  banner.classList.add("active");
  const anniv = new Date((coupleSettings.anniversary_date || "2026-05-01") + "T00:00:00").getTime();
  const days = Math.max(0, Math.floor((Date.now() - anniv) / 86400000));
  document.getElementById("peaceTimerLine").textContent = `💚 ${days} days together and counting`;

  const { data: mems } = await sb.from("couple_memories").select("memory_text").eq("couple_id", myCoupleSpace.couple_id);
  if (mems && mems.length) {
    const pick = mems[Math.floor(Math.random() * mems.length)];
    document.getElementById("peaceMemoryQuote").textContent = `Memory reminder: "${pick.memory_text}"`;
  }
}

// ============================================================
// 8. IDEA #3 & #4: DUAL POLAROIDS & OPEN WHEN CAPSULES
// ============================================================
window.createDualPolaroid = async function () {
  if (!myCoupleSpace) return alert("Connect your Couple Space first!");
  const input = document.getElementById("polaroidPromptInput");
  const prompt = input.value.trim();
  if (!prompt) return;
  const { error } = await sb.from("dual_polaroid_prompts").insert({ couple_id: myCoupleSpace.couple_id, prompt_text: prompt });
  if (error) return alert(error.message);
  input.value = "";
  loadDualPolaroids();
};

async function loadDualPolaroids() {
  if (!myCoupleSpace) return;
  const { data } = await sb.rpc("get_dual_polaroids", { p_couple_id: myCoupleSpace.couple_id });
  const container = document.getElementById("dualPolaroidsList");
  container.innerHTML = (data || []).map((p) => {
    const myReady = myCoupleSpace.slot === 1 ? p.slot1_ready : p.slot2_ready;
    return `
      <div class="card" style="background:var(--surface-soft);">
        <strong>📸 ${esc(p.prompt_text)}</strong>
        <p class="muted" style="margin:6px 0;">
          ${p.unlocked ? "Unlocked! Both photos dropped 💚" : `Slot 1: ${p.slot1_ready ? "✅" : "⏳"} · Slot 2: ${p.slot2_ready ? "✅" : "⏳"}`}
        </p>
        ${!myReady ? `
          <input type="file" id="dualFile-${p.id}" accept="image/*" />
          <button class="btn" onclick="uploadDualPhoto('${p.id}')">Drop My Photo</button>
        ` : ""}
        ${p.unlocked ? `
          <div class="dual-grid" style="margin-top:10px;">
            <div class="dual-slot"><img src="${esc(p.slot1_image_url)}" /><small>Partner 1</small></div>
            <div class="dual-slot"><img src="${esc(p.slot2_image_url)}" /><small>Partner 2</small></div>
          </div>
        ` : ""}
      </div>
    `;
  }).join("");
}

window.uploadDualPhoto = async function (promptId) {
  const fileEl = document.getElementById("dualFile-" + promptId);
  if (!fileEl?.files?.[0]) return alert("Pick a photo first!");
  const url = await uploadMediaFile(fileEl.files[0], `polaroids/${myCoupleSpace.couple_id}`, true);
  const field = myCoupleSpace.slot === 1 ? { slot1_image_url: url } : { slot2_image_url: url };
  await sb.from("dual_polaroid_prompts").update(field).eq("id", promptId);
  loadDualPolaroids();
};

window.createCapsule = async function () {
  if (!myCoupleSpace) return alert("Connect your Couple Space first!");
  const label = document.getElementById("capsuleLabelInput").value.trim();
  const type = document.getElementById("capsuleTypeSelect").value;
  const dateVal = document.getElementById("capsuleDateInput").value;
  const secret = document.getElementById("capsuleSecretInput").value.trim();
  const song = document.getElementById("capsuleSongInput").value.trim();
  const photoFile = document.getElementById("capsulePhotoFile")?.files?.[0];
  const voiceFile = document.getElementById("capsuleVoiceFile")?.files?.[0];

  if (!label || !secret) return alert("Add a label and message!");
  let photo_url = null;
  let voice_url = null;
  if (photoFile) photo_url = await uploadMediaFile(photoFile, `capsules/${myCoupleSpace.couple_id}`, true);
  if (voiceFile) voice_url = await uploadMediaFile(voiceFile, `capsules/${myCoupleSpace.couple_id}`, false);

  const { error } = await sb.from("open_when_capsules").insert({
    couple_id: myCoupleSpace.couple_id,
    recipient_label: label,
    unlock_type: type,
    unlock_at: type === "date" && dateVal ? new Date(dateVal).toISOString() : null,
    secret_message: secret,
    photo_url,
    voice_url,
    song_url: song || null
  });
  if (error) return alert(error.message);
  document.getElementById("capsuleLabelInput").value = "";
  document.getElementById("capsuleSecretInput").value = "";
  loadCapsules();
};

async function loadCapsules() {
  if (!myCoupleSpace) return;
  const { data } = await sb
    .from("open_when_capsules")
    .select("id, recipient_label, unlock_type, unlock_at, song_url, opened_at, author_id")
    .eq("couple_id", myCoupleSpace.couple_id)
    .order("created_at", { ascending: false });

  document.getElementById("capsulesList").innerHTML = (data || []).map((c) => `
    <div class="card" style="background:var(--surface-soft);">
      <strong>💌 ${esc(c.recipient_label)}</strong>
      <p class="muted" style="margin:4px 0 8px;">${c.unlock_type === "date" && c.unlock_at ? "Unlocks: " + new Date(c.unlock_at).toLocaleString() : "Mood / Reunion Capsule"}</p>
      <button class="btn soft" onclick="tryOpenCapsule('${c.id}')">Open Capsule</button>
      <div id="capBody-${c.id}" style="margin-top:10px;"></div>
    </div>
  `).join("");
}

window.tryOpenCapsule = async function (id) {
  const { data, error } = await sb.rpc("open_capsule", { p_capsule_id: id });
  if (error) return alert(error.message);
  const box = document.getElementById("capBody-" + id);
  box.innerHTML = `
    <p>${esc(data.secret_message)}</p>
    ${data.photo_url ? `<img src="${esc(data.photo_url)}" style="max-width:100%; border-radius:10px; margin-top:8px;" />` : ""}
    ${data.voice_url ? `<audio controls src="${esc(data.voice_url)}" style="width:100%; margin-top:8px;"></audio>` : ""}
    ${data.song_url ? `<p style="margin-top:6px;"><a href="${esc(data.song_url)}" target="_blank" rel="noopener">🎵 Open Song Link</a></p>` : ""}
  `;
};

// ============================================================
// 9. COUPLE REALTIME SUBSCRIPTION
// ============================================================
function setupCoupleRealtime() {
  if (coupleChannel) sb.removeChannel(coupleChannel);
  if (touchChannel) sb.removeChannel(touchChannel);

  coupleChannel = sb
    .channel("couple-" + myCoupleSpace.couple_id)
    .on("postgres_changes", { event: "*", schema: "public", table: "touch_pulses", filter: `couple_id=eq.${myCoupleSpace.couple_id}` }, (p) => {
      if (p.new && p.new.sender_id !== currentUser.id) {
        if (navigator.vibrate) navigator.vibrate([180, 110, 180, 110, 180]);
      }
      loadLastPulse();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "couple_settings", filter: `couple_id=eq.${myCoupleSpace.couple_id}` }, (p) => {
      coupleSettings = p.new;
      applyPeaceBanner();
      loadSameSky();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "reunion_bucket_list", filter: `couple_id=eq.${myCoupleSpace.couple_id}` }, loadBucketList)
    .on("postgres_changes", { event: "*", schema: "public", table: "dual_polaroid_prompts", filter: `couple_id=eq.${myCoupleSpace.couple_id}` }, loadDualPolaroids)
    .on("postgres_changes", { event: "*", schema: "public", table: "couple_memories", filter: `couple_id=eq.${myCoupleSpace.couple_id}` }, loadHappyMemories)
    .subscribe();

  touchChannel = sb.channel("touch-" + myCoupleSpace.couple_id, { config: { presence: { key: currentUser.id } } });
  touchChannel
    .on("presence", { event: "sync" }, () => {
      touchPresence = touchChannel.presenceState();
      updateTouchVisuals();
    })
    .subscribe();
}

// ============================================================
// 10. SYNCED GAME LOBBY (CODE -> BOTH ENTER NAMES -> PLAY)
// ============================================================
window.openGameGate = function (gameType) {
  currentGameType = gameType;
  document.getElementById("gamesMenu").classList.add("hidden");
  document.getElementById("roomGate").classList.remove("hidden");
  document.getElementById("gateChoiceButtons").classList.remove("hidden");
  document.getElementById("waitingLobby").classList.add("hidden");
  document.getElementById("namingLobby").classList.add("hidden");
  document.getElementById("gateGameTitle").textContent = GAME_TITLES[gameType] || "Game Room";
};

window.leaveRoomToMenu = function () {
  if (roomChannel) sb.removeChannel(roomChannel);
  roomChannel = null;
  activeRoom = null;
  document.getElementById("roomGate").classList.add("hidden");
  document.getElementById("activeGameStage").classList.add("hidden");
  document.getElementById("gamesMenu").classList.remove("hidden");
};

window.createGameRoom = async function () {
  const { data, error } = await sb.rpc("create_game_room", {
    p_game_type: currentGameType,
    p_player_name: null,
    p_couple_id: myCoupleSpace?.couple_id || null
  });
  if (error) return alert(error.message);
  activeRoom = data;
  document.getElementById("gateChoiceButtons").classList.add("hidden");
  document.getElementById("waitingLobby").classList.remove("hidden");
  document.getElementById("hostCodeDisplay").textContent = data.room_code;
  subscribeToRoom(data.id);
};

window.joinGameRoom = async function () {
  const code = document.getElementById("joinRoomCodeInput").value.trim().toUpperCase();
  if (!code) return alert("Enter the 6-character code!");
  const { data, error } = await sb.rpc("join_game_room", { p_room_code: code, p_player_name: null });
  if (error) return alert(error.message);
  activeRoom = data;
  currentGameType = data.game_type;
  subscribeToRoom(data.id);
  syncRoomStateUI();
};

window.submitRoomName = async function () {
  const name = document.getElementById("syncedNameInput").value.trim();
  if (!name) return alert("Please enter your name!");
  const { data, error } = await sb.rpc("set_room_player_name", {
    p_room_id: activeRoom.id,
    p_player_name: name
  });
  if (error) return alert(error.message);
  activeRoom = data;
  syncRoomStateUI();
};

function subscribeToRoom(roomId) {
  if (roomChannel) sb.removeChannel(roomChannel);
  roomChannel = sb
    .channel("room-" + roomId)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "game_rooms", filter: `id=eq.${roomId}` }, (p) => {
      activeRoom = p.new;
      syncRoomStateUI();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "couple_questions", filter: `room_id=eq.${roomId}` }, () => loadCurrentGameData())
    .on("postgres_changes", { event: "*", schema: "public", table: "couple_question_guesses" }, () => loadCurrentGameData())
    .on("postgres_changes", { event: "*", schema: "public", table: "tod_rounds", filter: `room_id=eq.${roomId}` }, loadTodFeed)
    .on("postgres_changes", { event: "*", schema: "public", table: "wyr_rounds", filter: `room_id=eq.${roomId}` }, loadWyrFeed)
    .on("postgres_changes", { event: "*", schema: "public", table: "most_likely_rounds", filter: `room_id=eq.${roomId}` }, loadMostLikelyFeed)
    .on("postgres_changes", { event: "*", schema: "public", table: "compatibility_rounds", filter: `room_id=eq.${roomId}` }, loadCompatibilityFeed)
    .on("postgres_changes", { event: "*", schema: "public", table: "memory_match_games", filter: `room_id=eq.${roomId}` }, loadMemoryMatchBoard)
    .on("postgres_changes", { event: "*", schema: "public", table: "picture_guess_rounds", filter: `room_id=eq.${roomId}` }, loadGuessPicFeed)
    .on("postgres_changes", { event: "*", schema: "public", table: "co_parenting_kids", filter: `room_id=eq.${roomId}` }, loadCoParentKid)
    .subscribe();
}

function syncRoomStateUI() {
  if (!activeRoom) return;
  if (activeRoom.status === "waiting") {
    document.getElementById("gateChoiceButtons").classList.add("hidden");
    document.getElementById("waitingLobby").classList.remove("hidden");
    document.getElementById("namingLobby").classList.add("hidden");
    return;
  }

  if (activeRoom.status === "naming") {
    document.getElementById("gateChoiceButtons").classList.add("hidden");
    document.getElementById("waitingLobby").classList.add("hidden");
    document.getElementById("namingLobby").classList.remove("hidden");
    const amHost = activeRoom.host_user_id === currentUser.id;
    const myReady = amHost ? activeRoom.host_ready : activeRoom.guest_ready;
    document.getElementById("namingStatusText").textContent = myReady
      ? "Name locked in! Waiting for your partner to finish entering their name..."
      : "Partner joined! Both enter your names now to start together.";
    return;
  }

  if (activeRoom.status === "active") {
    document.getElementById("roomGate").classList.add("hidden");
    document.getElementById("activeGameStage").classList.remove("hidden");
    document.getElementById("activeGameBadge").textContent = `${GAME_TITLES[activeRoom.game_type]} · ${activeRoom.room_code}`;
    document.getElementById("activePlayersLabel").textContent = `${activeRoom.host_name} & ${activeRoom.guest_name}`;

    const allGameIds = [
      "game-trivia", "game-truth_or_dare", "game-would_you_rather", "game-guess_picture",
      "game-coparenting", "game-whos_most_likely", "game-love_quiz",
      "game-timeline_trivia", "game-memory_match", "game-compatibility_meter"
    ];
    allGameIds.forEach((id) => document.getElementById(id)?.classList.add("hidden"));

    const panelId = activeRoom.game_type === "co_parenting" ? "game-coparenting" : "game-" + activeRoom.game_type;
    document.getElementById(panelId)?.classList.remove("hidden");
    loadCurrentGameData();
  }
}

function loadCurrentGameData() {
  if (!activeRoom || activeRoom.status !== "active") return;
  switch (activeRoom.game_type) {
    case "trivia": return loadRoomQuestions("trivia", "triviaList", "funnyVaultList");
    case "love_quiz": return loadRoomQuestions("love_quiz", "loveQuizFeed", null, "loveQuizScoreCard");
    case "timeline_trivia": return loadRoomQuestions("timeline", "timelineTriviaFeed");
    case "truth_or_dare": return loadTodFeed();
    case "would_you_rather": return loadWyrFeed();
    case "whos_most_likely": return loadMostLikelyFeed();
    case "compatibility_meter": return loadCompatibilityFeed();
    case "memory_match": return loadMemoryMatchBoard();
    case "guess_picture": return loadGuessPicFeed();
    case "co_parenting": return loadCoParentKid();
  }
}

// ============================================================
// 11. GAME 1, 7, 9: TRIVIA, LOVE QUIZ & TIMELINE TRIVIA
// ============================================================
window.createTriviaQuestion = () => createRoomQuestion("trivia");

window.createRoomQuestion = async function (category) {
  const promptId = category === "trivia" ? "triviaPromptInput" : category === "love_quiz" ? "lqPromptInput" : "tlPromptInput";
  const ansId = category === "trivia" ? "triviaAnswerInput" : category === "love_quiz" ? "lqAnswerInput" : "tlAnswerInput";
  const prompt = document.getElementById(promptId).value.trim();
  const answer = document.getElementById(ansId).value.trim();
  const dare = category === "timeline" ? document.getElementById("tlDareInput").value.trim() : null;

  if (!prompt || !answer) return alert("Enter both the question and secret answer!");
  const { data: q, error } = await sb
    .from("couple_questions")
    .insert({
      couple_id: myCoupleSpace?.couple_id || null,
      room_id: activeRoom.id,
      category,
      prompt,
      penalty_dare: dare || null
    })
    .select()
    .single();
  if (error) return alert(error.message);

  const { error: aErr } = await sb.from("couple_question_answers").insert({ question_id: q.id, answer });
  if (aErr) return alert(aErr.message);

  document.getElementById(promptId).value = "";
  document.getElementById(ansId).value = "";
  if (dare !== null && document.getElementById("tlDareInput")) document.getElementById("tlDareInput").value = "";
  loadCurrentGameData();
};

async function loadRoomQuestions(category, listId, funnyId = null, scoreId = null) {
  const { data: questions } = await sb
    .from("couple_questions")
    .select("*")
    .eq("room_id", activeRoom.id)
    .eq("category", category)
    .order("created_at", { ascending: false });

  const qIds = (questions || []).map((q) => q.id);
  const { data: guesses } = qIds.length
    ? await sb.from("couple_question_guesses").select("*").in("question_id", qIds)
    : { data: [] };

  const guessMap = {};
  (guesses || []).forEach((g) => { guessMap[g.question_id] = g; });

  const listEl = document.getElementById(listId);
  listEl.innerHTML = (questions || []).map((q) => {
    const g = guessMap[q.id];
    const isMine = q.author_id === currentUser.id;
    return `
      <div class="card">
        <span class="pill">${isMine ? "Asked by You" : "Guess Blind!"}</span>
        <h3>${esc(q.prompt)}</h3>
        ${q.penalty_dare ? `<p class="muted">Dare if wrong: ${esc(q.penalty_dare)}</p>` : ""}
        ${!isMine && !g ? `
          <div class="row" style="margin-top:8px;">
            <input id="guessIn-${q.id}" placeholder="Type your blind guess..." style="flex:1; margin-bottom:0;" />
            <button class="btn" onclick="submitRoomGuess('${q.id}')">Reveal</button>
          </div>
        ` : ""}
        ${g ? `
          <div style="margin-top:10px; background:var(--surface-soft); padding:10px; border-radius:10px;">
            <p><strong>Guess:</strong> ${esc(g.guess_text)} (${g.is_correct ? "✅ Match" : "❌ Missed"})</p>
            <div class="row" style="margin-top:8px;">
              <button class="btn soft" onclick="pinFunnyGuess('${g.id}', ${!g.is_funny_pinned})">
                ${g.is_funny_pinned ? "Pinned 😂" : "Pin to Funny Vault 😂"}
              </button>
            </div>
          </div>
        ` : `<p class="muted" style="margin-top:6px;">${isMine ? "Waiting for partner's guess..." : ""}</p>`}
      </div>
    `;
  }).join("");

  if (funnyId) {
    const pinned = (guesses || []).filter((g) => g.is_funny_pinned);
    document.getElementById(funnyId).innerHTML = pinned.length
      ? pinned.map((g) => `<p style="padding:4px 0;">😂 "${esc(g.guess_text)}"</p>`).join("")
      : "Pin hilarious wrong guesses here!";
  }

  if (scoreId) {
    const answered = guesses || [];
    const correctCount = answered.filter((g) => g.is_correct).length;
    document.getElementById(scoreId).innerHTML = `<strong>Score:</strong> ${correctCount} / ${answered.length} answered correctly!`;
  }
}

window.submitRoomGuess = async function (qId) {
  const txt = document.getElementById("guessIn-" + qId).value.trim();
  if (!txt) return;
  const { data, error } = await sb.rpc("submit_trivia_guess", { p_question_id: qId, p_guess_text: txt });
  if (error) return alert(error.message);
  alert(
    `Your Guess: ${data.your_guess}\nReal Answer: ${data.real_answer}` +
    (data.penalty_dare ? `\n\n🔥 Dare Assigned: ${data.penalty_dare}` : "")
  );
  loadCurrentGameData();
};

window.pinFunnyGuess = async function (guessId, pinned) {
  await sb.from("couple_question_guesses").update({ is_funny_pinned: pinned }).eq("id", guessId);
  loadCurrentGameData();
};

// ============================================================
// 12. GAME 2: SPICY TRUTH OR DARE
// ============================================================
window.drawSpicyPrompt = async function (type) {
  const pool = type === "truth" ? SPICY_TRUTHS : SPICY_DARES;
  const prompt_text = pool[Math.floor(Math.random() * pool.length)];
  await sb.from("tod_rounds").insert({
    room_id: activeRoom.id,
    target_user_id: currentUser.id,
    choice_type: type,
    prompt_text
  });
  loadTodFeed();
};

window.sendCustomTod = async function (type) {
  const input = document.getElementById("customTodInput");
  const prompt_text = input.value.trim();
  if (!prompt_text) return;
  await sb.from("tod_rounds").insert({
    room_id: activeRoom.id,
    target_user_id: currentUser.id,
    choice_type: type,
    prompt_text
  });
  input.value = "";
  loadTodFeed();
};

async function loadTodFeed() {
  const { data } = await sb.from("tod_rounds").select("*").eq("room_id", activeRoom.id).order("created_at", { ascending: false });
  document.getElementById("todFeed").innerHTML = (data || []).map((r) => `
    <div class="card" style="border-color:#f0bfd0;">
      <span class="pill" style="background:var(--spicy-soft); color:var(--spicy);">${r.choice_type.toUpperCase()}</span>
      <p style="font-size:1.05rem; font-weight:600; margin:6px 0;">${esc(r.prompt_text)}</p>
      <button class="btn ${r.completed ? "soft" : "spicy"}" onclick="toggleTodDone('${r.id}', ${!r.completed})">
        ${r.completed ? "✅ Completed" : "Mark Completed 🔥"}
      </button>
    </div>
  `).join("");
}

window.toggleTodDone = async function (id, done) {
  await sb.from("tod_rounds").update({ completed: done }).eq("id", id);
  loadTodFeed();
};

// ============================================================
// 13. GAME 3 & 6: WOULD YOU RATHER & WHO'S MOST LIKELY TO
// ============================================================
window.drawWyrRound = async function () {
  const [option_a, option_b] = WYR_PROMPTS[Math.floor(Math.random() * WYR_PROMPTS.length)];
  await sb.from("wyr_rounds").insert({ room_id: activeRoom.id, option_a, option_b });
  loadWyrFeed();
};

async function loadWyrFeed() {
  const { data } = await sb.from("wyr_rounds").select("*").eq("room_id", activeRoom.id).order("created_at", { ascending: false });
  const amHost = activeRoom.host_user_id === currentUser.id;
  document.getElementById("wyrFeed").innerHTML = (data || []).map((r) => {
    const bothPicked = r.host_choice && r.guest_choice;
    const myPick = amHost ? r.host_choice : r.guest_choice;
    return `
      <div class="card">
        <h3>Would You Rather...</h3>
        <div class="grid-2" style="margin:10px 0;">
          <button class="btn ${myPick === "A" ? "" : "soft"}" onclick="pickWyr('${r.id}', 'A')">A: ${esc(r.option_a)}</button>
          <button class="btn ${myPick === "B" ? "" : "soft"}" onclick="pickWyr('${r.id}', 'B')">B: ${esc(r.option_b)}</button>
        </div>
        <p class="muted">${bothPicked ? (r.host_choice === r.guest_choice ? `💚 Matched! Both picked ${r.host_choice}` : `👀 ${activeRoom.host_name}: ${r.host_choice} · ${activeRoom.guest_name}: ${r.guest_choice}`) : "Picks hidden until both choose"}</p>
      </div>
    `;
  }).join("");
}

window.pickWyr = async function (id, choice) {
  const field = activeRoom.host_user_id === currentUser.id ? { host_choice: choice } : { guest_choice: choice };
  await sb.from("wyr_rounds").update(field).eq("id", id);
  loadWyrFeed();
};

window.drawMostLikely = async function () {
  const prompt_text = MOST_LIKELY_PROMPTS[Math.floor(Math.random() * MOST_LIKELY_PROMPTS.length)];
  await sb.from("most_likely_rounds").insert({ room_id: activeRoom.id, prompt_text });
  loadMostLikelyFeed();
};

window.sendCustomMostLikely = async function () {
  const input = document.getElementById("customMostLikelyInput");
  const prompt_text = input.value.trim();
  if (!prompt_text) return;
  await sb.from("most_likely_rounds").insert({ room_id: activeRoom.id, prompt_text });
  input.value = "";
  loadMostLikelyFeed();
};

async function loadMostLikelyFeed() {
  const { data } = await sb.from("most_likely_rounds").select("*").eq("room_id", activeRoom.id).order("created_at", { ascending: false });
  const amHost = activeRoom.host_user_id === currentUser.id;
  document.getElementById("mostLikelyFeed").innerHTML = (data || []).map((r) => {
    const both = r.host_pick && r.guest_pick;
    const myPick = amHost ? r.host_pick : r.guest_pick;
    const hostN = esc(activeRoom.host_name);
    const guestN = esc(activeRoom.guest_name);
    return `
      <div class="card">
        <h3>${esc(r.prompt_text)}</h3>
        <div class="grid-2" style="margin:10px 0;">
          <button class="btn ${myPick === "host" ? "" : "soft"}" onclick="pickMostLikely('${r.id}', 'host')">${hostN}</button>
          <button class="btn ${myPick === "guest" ? "" : "soft"}" onclick="pickMostLikely('${r.id}', 'guest')">${guestN}</button>
        </div>
        <p class="muted">${both ? (r.host_pick === r.guest_pick ? `💚 You both picked ${r.host_pick === "host" ? hostN : guestN}!` : `😂 ${hostN} picked ${r.host_pick === "host" ? hostN : guestN}, ${guestN} picked ${r.guest_pick === "host" ? hostN : guestN}`) : "Tap a name (hidden until both tap)"}</p>
      </div>
    `;
  }).join("");
}

window.pickMostLikely = async function (id, pick) {
  const field = activeRoom.host_user_id === currentUser.id ? { host_pick: pick } : { guest_pick: pick };
  await sb.from("most_likely_rounds").update(field).eq("id", id);
  loadMostLikelyFeed();
};

// ============================================================
// 14. GAME 4: GUESS THE PICTURE (BLURRED DOOR)
// ============================================================
window.uploadGuessPicture = async function () {
  const fileEl = document.getElementById("guessPicFile");
  if (!fileEl?.files?.[0]) return alert("Select a picture first!");
  const url = await uploadMediaFile(fileEl.files[0], `guess-pic/${activeRoom.id}`, true);
  await sb.from("picture_guess_rounds").insert({ room_id: activeRoom.id, uploader_id: currentUser.id, image_url: url });
  fileEl.value = "";
  loadGuessPicFeed();
};

async function loadGuessPicFeed() {
  const { data } = await sb.from("picture_guess_rounds").select("*").eq("room_id", activeRoom.id).order("created_at", { ascending: false });
  document.getElementById("guessPicFeed").innerHTML = (data || []).map((r) => {
    const isUploader = r.uploader_id === currentUser.id;
    return `
      <div class="card">
        <span class="pill">${r.is_revealed ? `Revealed · ${r.verdict.toUpperCase()}` : "Behind the Blurry Door"}</span>
        <div class="blur-frame">
          <img src="${esc(r.image_url)}" class="${r.is_revealed ? "" : "blurred"}" />
        </div>
        ${!isUploader && !r.guess_which_pic ? `
          <input id="gpWhich-${r.id}" placeholder="Which picture is this?" />
          <input id="gpWhere-${r.id}" placeholder="Where were you two?" />
          <textarea id="gpDesc-${r.id}" rows="2" placeholder="Describe the memory..."></textarea>
          <button class="btn full" onclick="submitPicGuess('${r.id}')">Submit My Guess</button>
        ` : ""}
        ${r.guess_which_pic ? `
          <div style="background:var(--surface-soft); padding:12px; border-radius:12px; margin-top:8px;">
            <p><strong>Which pic:</strong> ${esc(r.guess_which_pic)}</p>
            <p><strong>Where:</strong> ${esc(r.guess_where)}</p>
            <p><strong>Description:</strong> ${esc(r.guess_description)}</p>
            ${isUploader && r.verdict === "pending" ? `
              <div class="row" style="margin-top:10px;">
                <button class="btn" onclick="judgePicGuess('${r.id}', 'correct')">✅ Correct (Unblur)</button>
                <button class="btn spicy" onclick="judgePicGuess('${r.id}', 'wrong')">❌ Wrong (Unblur)</button>
              </div>
            ` : `<p class="muted" style="margin-top:6px;">Verdict: <strong>${r.verdict.toUpperCase()}</strong></p>`}
          </div>
        ` : `<p class="muted">${isUploader ? "Waiting for partner to guess..." : ""}</p>`}
      </div>
    `;
  }).join("");
}

window.submitPicGuess = async function (id) {
  const guess_which_pic = document.getElementById("gpWhich-" + id).value.trim();
  const guess_where = document.getElementById("gpWhere-" + id).value.trim();
  const guess_description = document.getElementById("gpDesc-" + id).value.trim();
  if (!guess_which_pic || !guess_where || !guess_description) return alert("Fill in all 3 fields!");
  await sb.from("picture_guess_rounds").update({ guesser_id: currentUser.id, guess_which_pic, guess_where, guess_description }).eq("id", id);
  loadGuessPicFeed();
};

window.judgePicGuess = async function (id, verdict) {
  await sb.from("picture_guess_rounds").update({ verdict, is_revealed: true }).eq("id", id);
  loadGuessPicFeed();
};

// ============================================================
// 15. GAME 8 & 10: MEMORY MATCH & COMPATIBILITY METER
// ============================================================
window.startMemoryMatchDeck = async function () {
  const files = document.getElementById("memoryMatchFiles").files;
  if (!files || files.length < 2) return alert("Select at least 2 photos (3 to 6 is best)!");
  const urls = [];
  for (let i = 0; i < Math.min(files.length, 6); i++) {
    urls.push(await uploadMediaFile(files[i], `memory-match/${activeRoom.id}`, true));
  }
  const deck = [...urls, ...urls].map((u, i) => ({ url: u, pairId: i % urls.length })).sort(() => Math.random() - 0.5);
  await sb.from("memory_match_games").upsert({
    room_id: activeRoom.id,
    photo_urls: urls,
    deck,
    matched_indices: [],
    flipped_indices: [],
    turn_user_id: activeRoom.host_user_id,
    host_score: 0,
    guest_score: 0
  });
  loadMemoryMatchBoard();
};

async function loadMemoryMatchBoard() {
  const { data: g } = await sb.from("memory_match_games").select("*").eq("room_id", activeRoom.id).maybeSingle();
  const board = document.getElementById("memoryMatchBoard");
  if (!g || !g.deck?.length) {
    board.innerHTML = `<div class="card muted">Upload photos above to deal the deck!</div>`;
    return;
  }
  const isMyTurn = g.turn_user_id === currentUser.id;
  board.innerHTML = `
    <div class="card">
      <div class="row" style="justify-content:space-between; margin-bottom:12px;">
        <strong>${esc(activeRoom.host_name)}: ${g.host_score} · ${esc(activeRoom.guest_name)}: ${g.guest_score}</strong>
        <span class="pill">${isMyTurn ? "Your Turn!" : "Partner's Turn"}</span>
      </div>
      <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px;">
        ${g.deck.map((card, idx) => {
          const shown = g.matched_indices.includes(idx) || g.flipped_indices.includes(idx);
          return `
            <button onclick="flipMemoryCard(${idx})" style="aspect-ratio:1; border-radius:10px; border:2px solid var(--border); overflow:hidden; background:var(--green); color:#fff; font-size:1.4rem; cursor:pointer; padding:0;">
              ${shown ? `<img src="${esc(card.url)}" style="width:100%; height:100%; object-fit:cover;" />` : "💚"}
            </button>
          `;
        }).join("")}
      </div>
    </div>
  `;
}

window.flipMemoryCard = async function (idx) {
  const { data: g } = await sb.from("memory_match_games").select("*").eq("room_id", activeRoom.id).single();
  if (g.turn_user_id !== currentUser.id || g.matched_indices.includes(idx) || g.flipped_indices.includes(idx)) return;

  const flipped = [...g.flipped_indices, idx];
  if (flipped.length < 2) {
    await sb.from("memory_match_games").update({ flipped_indices: flipped }).eq("room_id", activeRoom.id);
    return loadMemoryMatchBoard();
  }

  const [a, b] = flipped;
  const isMatch = g.deck[a].pairId === g.deck[b].pairId;
  const matched = isMatch ? [...g.matched_indices, a, b] : g.matched_indices;
  const isHost = currentUser.id === activeRoom.host_user_id;
  await sb.from("memory_match_games").update({
    flipped_indices: isMatch ? [] : flipped,
    matched_indices: matched,
    host_score: g.host_score + (isMatch && isHost ? 1 : 0),
    guest_score: g.guest_score + (isMatch && !isHost ? 1 : 0),
    turn_user_id: isMatch ? currentUser.id : (isHost ? activeRoom.guest_user_id : activeRoom.host_user_id)
  }).eq("room_id", activeRoom.id);

  if (!isMatch) {
    setTimeout(async () => {
      await sb.from("memory_match_games").update({ flipped_indices: [] }).eq("room_id", activeRoom.id);
      loadMemoryMatchBoard();
    }, 1200);
  }
  loadMemoryMatchBoard();
};

window.startCompatibilityRound = async function () {
  await sb.from("compatibility_rounds").insert({ room_id: activeRoom.id, questions: COMPATIBILITY_QUESTIONS });
  loadCompatibilityFeed();
};

async function loadCompatibilityFeed() {
  const { data } = await sb.from("compatibility_rounds").select("*").eq("room_id", activeRoom.id).order("created_at", { ascending: false }).limit(1);
  const r = data?.[0];
  const feed = document.getElementById("compatibilityFeed");
  if (!r) { feed.innerHTML = ""; return; }

  const amHost = activeRoom.host_user_id === currentUser.id;
  const myAnswers = amHost ? r.host_answers : r.guest_answers;
  if (!myAnswers) {
    feed.innerHTML = `
      <div class="card">
        <h3>Answer All 5 Blind</h3>
        ${r.questions.map((q, i) => `<label class="muted">${esc(q)}</label><input id="compAns-${r.id}-${i}" />`).join("")}
        <button class="btn full" onclick="submitCompatibility('${r.id}')">Lock My 5 Answers</button>
      </div>
    `;
  } else if (r.host_answers && r.guest_answers) {
    feed.innerHTML = `
      <div class="card center">
        <span class="pill">Sync Result</span>
        <h2 style="font-size:2.2rem;">${r.sync_score}% In Sync Today 💞</h2>
        <div style="text-align:left; margin-top:12px;">
          ${r.questions.map((q, i) => `
            <p style="margin-bottom:8px;"><strong>${esc(q)}</strong><br>
            ${esc(activeRoom.host_name)}: ${esc(r.host_answers[i])} · ${esc(activeRoom.guest_name)}: ${esc(r.guest_answers[i])}</p>
          `).join("")}
        </div>
      </div>
    `;
  } else {
    feed.innerHTML = `<div class="card muted">Your 5 answers are locked! Waiting for partner...</div>`;
  }
}

window.submitCompatibility = async function (id) {
  const { data: r } = await sb.from("compatibility_rounds").select("*").eq("id", id).single();
  const answers = r.questions.map((_, i) => document.getElementById(`compAns-${id}-${i}`).value.trim() || "Love");
  const amHost = activeRoom.host_user_id === currentUser.id;
  const other = amHost ? r.guest_answers : r.host_answers;
  let sync_score = null;
  if (other) {
    const exact = answers.filter((a, i) => a.toLowerCase() === (other[i] || "").toLowerCase()).length;
    sync_score = Math.min(99, 72 + exact * 6 + (answers.join("").length % 7));
  }
  const update = amHost ? { host_answers: answers, sync_score } : { guest_answers: answers, sync_score };
  await sb.from("compatibility_rounds").update(update).eq("id", id);
  loadCompatibilityFeed();
};

// ============================================================
// 16. GAME 5: CO-PARENTING VIRTUAL PET OR PLANT
// ============================================================
window.togglePetPlantOptions = function () {
  const type = document.getElementById("kidTypeSelect").value;
  document.getElementById("petOptionsGroup").classList.toggle("hidden", type !== "pet");
  document.getElementById("plantOptionsGroup").classList.toggle("hidden", type !== "plant");
};

async function loadCoParentKid() {
  let { data: kid } = await sb.from("co_parenting_kids").select("*").eq("room_id", activeRoom.id).maybeSingle();
  if (!kid) {
    const { data: created } = await sb.from("co_parenting_kids").insert({ room_id: activeRoom.id }).select().single();
    kid = created;
  }
  if (!kid) return;

  document.getElementById("kidTypeSelect").value = kid.kid_type;
  document.getElementById("kidNameInput").value = kid.kid_name;
  document.getElementById("hostParentTitleInput").value = kid.host_parent_title;
  document.getElementById("guestParentTitleInput").value = kid.guest_parent_title;
  document.getElementById("petSpeciesSelect").value = kid.pet_species;
  document.getElementById("petColorSelect").value = kid.pet_color;
  document.getElementById("petOutfitSelect").value = kid.pet_outfit;
  document.getElementById("plantSpeciesSelect").value = kid.plant_species;
  document.getElementById("potColorSelect").value = kid.pot_color;
  togglePetPlantOptions();

  const sound = kid.kid_type === "plant" ? "🌿" : kid.pet_species === "cat" ? "Meow!" : kid.pet_species === "puppy" ? "Woof!" : "Hi!";
  document.getElementById("petSpeechBubble").textContent = `${sound} Love you, ${kid.host_parent_title} & ${kid.guest_parent_title}! 💚`;
  document.getElementById("kidNameDisplay").textContent = kid.kid_name;
  document.getElementById("kidStatsText").textContent = `Level ${kid.level} · ${kid.xp} XP · ${kid.happiness}% Happy · ${kid.streak_days} Day Streak`;
  document.getElementById("kidSvgStage").innerHTML = renderKidSvg(kid);
}

window.saveCoParentSettings = async function () {
  const payload = {
    room_id: activeRoom.id,
    kid_type: document.getElementById("kidTypeSelect").value,
    kid_name: document.getElementById("kidNameInput").value.trim() || "Mochi",
    host_parent_title: document.getElementById("hostParentTitleInput").value.trim() || "Mama",
    guest_parent_title: document.getElementById("guestParentTitleInput").value.trim() || "Mommy",
    pet_species: document.getElementById("petSpeciesSelect").value,
    pet_color: document.getElementById("petColorSelect").value,
    pet_outfit: document.getElementById("petOutfitSelect").value,
    plant_species: document.getElementById("plantSpeciesSelect").value,
    pot_color: document.getElementById("potColorSelect").value,
    updated_at: new Date().toISOString()
  };
  const { error } = await sb.from("co_parenting_kids").upsert(payload);
  if (error) return alert(error.message);
  loadCoParentKid();
};

window.checkinCoParentKid = async function () {
  const { error } = await sb.rpc("checkin_co_parenting_kid", { p_room_id: activeRoom.id });
  if (error) return alert(error.message);
  loadCoParentKid();
};

function renderKidSvg(kid) {
  const colors = { white: "#ffffff", yellow: "#f7d560", black: "#27272a", ginger: "#f59e42", gray: "#cbd5e1", sage: "#b9e3c6", terracotta: "#c86d51" };
  if (kid.kid_type === "plant") {
    const pot = colors[kid.pot_color] || "#b9e3c6";
    const top = kid.plant_species === "sunflower"
      ? `<circle cx="70" cy="44" r="18" fill="#facc15"/><circle cx="70" cy="44" r="9" fill="#78350f"/>`
      : kid.plant_species === "rose"
      ? `<circle cx="70" cy="44" r="14" fill="#e11d48"/><circle cx="66" cy="41" r="6" fill="#fb7185"/>`
      : kid.plant_species === "cactus"
      ? `<rect x="59" y="26" width="22" height="54" rx="11" fill="#1e6b43"/><rect x="44" y="42" width="16" height="10" rx="5" fill="#1e6b43"/>`
      : `<ellipse cx="56" cy="48" rx="18" ry="12" transform="rotate(-25 56 48)" fill="#1e6b43"/><ellipse cx="84" cy="48" rx="18" ry="12" transform="rotate(25 84 48)" fill="#3a8d60"/><ellipse cx="70" cy="34" rx="14" ry="18" fill="#2e8b57"/>`;
    return `<svg width="140" height="130" viewBox="0 0 140 130"><rect x="67" y="48" width="6" height="32" fill="#1e6b43"/>${top}<polygon points="44,78 96,78 88,118 52,118" fill="${pot}" stroke="#123823" stroke-width="2.5"/></svg>`;
  }

  const fur = colors[kid.pet_color] || "#f7d560";
  const eyeFill = kid.pet_color === "black" ? "#ffffff" : "#123823";
  const ears = kid.pet_species === "bunny"
    ? `<ellipse cx="52" cy="24" rx="8" ry="20" fill="${fur}" stroke="#123823" stroke-width="2.5"/><ellipse cx="88" cy="24" rx="8" ry="20" fill="${fur}" stroke="#123823" stroke-width="2.5"/>`
    : kid.pet_species === "puppy"
    ? `<ellipse cx="38" cy="54" rx="9" ry="18" fill="${fur}" stroke="#123823" stroke-width="2.5"/><ellipse cx="102" cy="54" rx="9" ry="18" fill="${fur}" stroke="#123823" stroke-width="2.5"/>`
    : `<polygon points="40,42 36,18 58,34" fill="${fur}" stroke="#123823" stroke-width="2.5"/><polygon points="100,42 104,18 82,34" fill="${fur}" stroke="#123823" stroke-width="2.5"/>`;

  const outfit = kid.pet_outfit === "bowtie"
    ? `<polygon points="70,92 56,85 56,99" fill="#e11d48"/><polygon points="70,92 84,85 84,99" fill="#e11d48"/><circle cx="70" cy="92" r="4" fill="#fb7185"/>`
    : kid.pet_outfit === "hoodie"
    ? `<path d="M40,92 Q70,104 100,92 L106,120 L34,120 Z" fill="#1e6b43"/>`
    : kid.pet_outfit === "crown"
    ? `<polygon points="52,32 58,16 70,26 82,16 88,32" fill="#facc15" stroke="#123823" stroke-width="2"/>`
    : kid.pet_outfit === "sunglasses"
    ? `<rect x="46" y="52" width="18" height="11" rx="3" fill="#111827"/><rect x="76" y="52" width="18" height="11" rx="3" fill="#111827"/><line x1="64" y1="56" x2="76" y2="56" stroke="#111827" stroke-width="2.5"/>`
    : kid.pet_outfit === "flower"
    ? `<circle cx="92" cy="34" r="8" fill="#fb7185"/><circle cx="92" cy="34" r="3.5" fill="#facc15"/>`
    : "";

  return `
    <svg width="140" height="130" viewBox="0 0 140 130">
      ${ears}
      <ellipse cx="70" cy="102" rx="28" ry="22" fill="${fur}" stroke="#123823" stroke-width="2.5"/>
      <circle cx="70" cy="62" r="32" fill="${fur}" stroke="#123823" stroke-width="2.5"/>
      <circle cx="57" cy="58" r="4" fill="${eyeFill}"/><circle cx="83" cy="58" r="4" fill="${eyeFill}"/>
      <polygon points="67,66 73,66 70,70" fill="#fb7185"/>
      <path d="M64,73 Q70,78 76,73" fill="none" stroke="${eyeFill}" stroke-width="2" stroke-linecap="round"/>
      ${outfit}
    </svg>
  `;
}