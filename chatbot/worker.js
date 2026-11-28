// Seminar chatbot — Cloudflare Worker (free tier)
// Required bindings (set in wrangler.toml):
//   - AI binding: Workers AI (free tier, no API key needed)
//   - KV namespace binding: CHAT_LIMITS (daily limits, user profiles, question logs)
// Auth: visitors sign in with Google (Google Identity Services) before chatting.
// The widget sends the Google ID token as a Bearer token; this Worker verifies
// it against Google's public keys, then uses the Google account id (sub) as the
// visitor id. Daily limit is 7 questions per signed-in visitor.
// Public endpoints (all require a valid Google ID token):
//   - GET  /limit                              -> { remaining, limit }
//   - POST /chat { message }                    -> { reply, remaining }
//     or { error: "limit", remaining: 0 } when the daily limit is reached.
// Admin endpoints (only the owner's Google account, ADMIN_EMAIL):
//   - GET  /admin/users                         -> list of signed-in visitors
//   - GET  /admin/user?sub=<google-sub>         -> that visitor's questions
//   - DELETE /admin/log?sub=<google-sub>&ts=<iso-ts> -> delete one logged question (admin only)

const DAILY_LIMIT = 7;
const AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const ALLOWED_ORIGIN = "https://mahmoudahezza-max.github.io";
const GOOGLE_CLIENT_ID = "479303717530-jsmngnpu2hd7jhsc8rbnarpugtnm1agr.apps.googleusercontent.com";
const ADMIN_EMAIL = "mahmoudahezza@gmail.com";

const KNOWLEDGE = `# Seminar Chatbot Knowledge Base

Source of truth: the seminar presentation "Innovative Predictive and Self-Healing
Corrosion Management System" (48 slides, 2026) and the two explainer videos on the
seminar website (Arabic and English, same content). The bot answers ONLY from this
file. If the answer is not here, say you do not know and point the visitor to the
videos or the presentation download on the site. Never invent numbers, prices,
dates or guarantees that are not in this file.

## 1. What this seminar is about

- Title: Innovative Predictive and Self-Healing Corrosion Management System.
- Seminar 2026, by Mahmoud Hezza and Ahmed El-Shenawy, supervised by Dr. Heba
  El-Kilani and Dr. Mohamed Mansour.
- The project introduces modern technologies for corrosion protection and
  inspection, alongside data collection, monitoring, analysis and prediction, plus
  innovative repair and self-healing approaches to reduce maintenance time and
  costs and improve overall efficiency.
- The website hosts the full presentation (PowerPoint download, 19.7 MB) and two
  explainer videos, one in Arabic and one in English, that walk through the whole
  system.
- The opening example in the videos: the tug E-Zot Adel, whose steel shows what
  corrosion does in practice, holes eaten through plates, pipes and tank
  structure.

## 2. The integrated workflow

One proposed workflow, in order: Protect, Inspect, Predict, Repair.
- Protect: self-healing coatings reduce corrosion risk.
- Inspect: remote drone inspection of ship structures.
- Predict: inspection data is used to assess deterioration (the dashboard also
  builds a priority list: where to start, what to repair, what to replace).
- Repair: Sandwich Plate System (SPS) structural repair.
- After repair, re-inspection feeds back into the dashboard and the next Inspect
  cycle. The loop repeats.
- The drone section of the presentation adds a Decide step between Predict and
  Repair: the surveyor validates the defects and defines the repair zone.

## 3. Corrosion and its effects

- Corrosion is the deterioration of metal due to its interaction with the
  surrounding environment.
- Structural effects: loss of material thickness, reduction in overall section
  modulus, increased stresses in corroded regions.
- Hydrodynamic effects: increased external surface roughness, increased ship
  resistance, increased required propulsion power.
- Most common types (5): general (uniform) corrosion, pitting, coating
  breakdown with blistering, erosion-corrosion. (The presentation numbers them
  1 to 5 across two slides; the fifth type is named in the videos as part of
  the same list.)
- Most common locations: ballast tanks, cargo tanks and holds, underwater hull
  plating, splash zone (boot-top).
- Three factors drive corrosion: water, oxygen, and delayed repair (neglecting
  the metal).

## 4. Protect: coatings

### Conventional coatings
- They protect metal by forming a barrier against water, oxygen and chloride
  salts.
- What damages the coating: mechanical damage, impact and abrasion,
  temperature changes, long-term seawater exposure.
- Why that leads to corrosion: a crack or scratch in the coating lets water,
  oxygen and chlorides reach the metal, corrosion starts under the coating, and
  the result is repeated maintenance and repainting.
- Soft coatings: flexible, elastomer-like films. Used where there is movement
  or deformation, and for sealing joints. Advantage: tolerate movement and
  impact, good sealing on irregular surfaces. Disadvantage: lower hardness and
  abrasion resistance.
- Hard coatings: rigid, cured films (for example epoxy-type). Used on steel
  surfaces needing abrasion and chemical resistance, for example tanks.
  Advantage: high hardness and abrasion resistance, strong chemical resistance.
  Disadvantage: less flexible, can crack under movement.

### Self-healing coatings
- Smart coatings designed to repair damage inside the coating layer, or reduce
  its effect, with minimal direct human intervention.
- The shift in approach: from preventing damage to managing it after it occurs.
- General working principle, three steps: (1) Triggering: the damage itself
  starts the healing response. (2) Transport: healing components move to the
  damaged area. (3) Repair: chemical re-bonding restores integrity.
- Inspired by biology: the same way blood clots and skin heals.
- Two types (classification adapted from Cordoba et al., 2025):
  - Extrinsic: the healing agent is stored in capsules. A crack ruptures the
    capsules, the agent flows into the crack, a catalyst triggers
    polymerisation and seals the crack. Usually one-time use (the agent is
    used up). Fast and efficient, works on many polymer systems, suits sharp
    damage. Disadvantages: capsules can weaken the film, premature leakage,
    higher cost.
  - Intrinsic: reversible bonds in the polymer (reversible covalent bonds,
    hydrogen bonding, supramolecular interactions). The bonds break and
    re-form after damage. Some systems can heal more than once, in theory,
    and healing is built into the polymer itself, not limited by a stored
    agent. Disadvantages: often needs heat, light or a catalyst; hard to keep
    mechanical strength and healing together; some systems do not suit
    continuous seawater immersion.
- Application: the healing function can be integrated into the coating or
  applied as a separate functional layer. Common challenges: cost,
  compatibility with the paint, capsule damage during mixing or application.
- Overall advantages: longer service life, reduced maintenance effort,
  localised protection, potential for repeatable healing, compatibility with
  smart maintenance.
- Overall disadvantages: limited repair size, finite supply of healing agent,
  premature reaction or leakage, effects on coating properties, higher initial
  cost.
- Important limit: self-healing does NOT guarantee full restoration of the
  original coating.

## 5. Inspect: drone inspection

### Conventional vs remote inspection
- Conventional inspection: frequent human entry and direct inspection; long
  inspections limit how many can be done; repair teams may need to repeat
  inspections; limited data can mean extra work and cost.
- Remote inspection: human entry only when necessary; faster inspections allow
  more frequent monitoring; fewer personnel and lower labour costs;
  preliminary data is ready before repair planning; less inspection from
  scratch at the repair facility. It moves much of the inspection work earlier,
  before the vessel reaches the repair facility.

### What a drone is
- A drone is an unmanned aerial vehicle (UAV): no person is on board. In
  inspection it is flown in front of the structure while the surveyor watches
  the data live from outside the space.
- Unmanned does NOT mean autonomous. Most current drones are remotely
  controlled.
- Main components: (1) Protective cage, protects the rotors and body from
  collisions with steel structure in tight spaces. (2) Propulsion (rotors),
  guards and secure mounting reduce contact damage and prevent detachment.
  (3) Inspection tool: camera and lighting; other tools include LiDAR, UTM
  probes and thermal imaging. Not visible in the photo: battery, electrical
  protection, communication link.
- It flies in front of the structure, outside the hull or inside the tanks, and
  collects video, images and LiDAR scans while the surveyor watches live.

### How drones support the system
- Drone inspection sits in the Inspect stage of the workflow.
- Safer: less need for people to enter confined or hazardous spaces.
- Faster: shorter off-hire time, fewer access arrangements to set up.
- Data: video, images, LiDAR and thickness readings for each inspection.
- Focus: defects are identified and validated by a surveyor, showing areas
  needing attention.
- Repair-ready: defines the repair zone and documents the result afterwards.

### Advantages and limitations
- Advantages: reduced confined-space entry risk (Bureau Veritas estimate:
  60-70%); less staging, scaffolding and rope access; shorter off-hire time
  and lower access costs; recorded, comparable digital records; access to
  hard-to-reach areas.
- Limitations: limited endurance and high equipment cost; thickness gauging by
  UAV still developing (ABS); poor radio/GPS and collision risk in tanks; the
  surveyor may still require conventional inspection; hazardous atmospheres:
  use only certified equipment, or remove the hazard first.

### Bureau Veritas in practice
- March 2020: first BV drone survey, two cargo holds (Italian port); the first
  drone survey was a cargo hold ultrasonic thickness measurement (BV, 2020).
- 2022: 41 approved RIT operators, later 46 certified suppliers.
- 21 May 2026: Athens RIT (remote inspection techniques) centre announced,
  presented at Posidonia 2026. Athens was chosen for Greece's importance to
  international shipping; the network was about 7 centres and 15+ surveyors in
  May 2026.
- End-2026 target: 16 centres and over 40 surveyors.

## 6. Predict: the predictive maintenance dashboard

- The dashboard is an illustrative concept with SAMPLE data, not real vessel
  results. Say this clearly whenever you quote anything from it.
- What it shows: vessel condition (for example Good), open findings (the
  sample shows 12), a thickness monitor, the next survey (Planned), a
  corrosion map (sample), a thickness trend (sample), and a drone image.
- What it supports: inspection and condition (drone, survey and image records
  in one place); corrosion analysis (thickness and corrosion data trends by
  area); repair planning (shows where attention is needed); history and
  comparison (findings compared across inspection cycles); cost and time
  (fewer unnecessary inspections or dry-dockings).
- The data goes to the dashboard, which analyses the condition zone by zone
  and builds a priority list: where to start, what to repair, what to replace.
- One centralised record means better-informed decisions on inspection, repair
  timing and dry-docking.

## 7. Repair: Sandwich Plate System (SPS)

- SPS is a structural composite for repairing steel plating.
- The composite panel has three layers: a new steel top plate (added during
  repair), an elastomer core (solid, tough polymer filling the gap), and the
  existing steel plate (retained, not replaced).
- Where it is used: plating worn beyond class limits; corrosion, impact and
  fatigue damage. It is an alternative to crop and replace.
- Maritime use since 1999; offshore since 2003. Hundreds of projects reported
  worldwide (manufacturer-reported).
- Repair sequence, four steps: (1) Prepare: grit blast and clean the existing
  steel; a bare surface is needed for elastomer bonding. (2) Create cavity:
  fit perimeter bars and the new top plate to form an airtight cavity; bars
  welded, or glued (Cold Work). (3) Inject: position temporary restraint
  beams and inject the elastomer; during injection the elastomer fills the
  cavity between the steel plates, displacing trapped air through vent holes
  in the top plate. Machines range from self-propelled to air-freightable.
  (4) Complete: a new flat, impact- and vibration-resistant surface remains;
  work can be done in sections.
- Key marine applications: tank tops, side shells, vehicle and passenger
  decks, helidecks, pipe repair (Cold Work).
- Selected projects (manufacturer-reported): Korea Line, five Capesize bulk
  carriers, more than 10,000 m2 of tank tops, completed in 10 days at -6 to
  3 °C. Also reported: Queen Mary 2 tween deck (11 days at sea) and a
  Transocean Legend helideck (17 days).
- Key advantages (manufacturer-reported, SPS Technology brochures, not
  independently verified): existing steel retained; up to 90% less labour; up
  to 56% less steel; pipes and cables stay in place; applied in drydock,
  afloat or in service; approved as a permanent repair. Always attribute the
  90% and 56% figures to the manufacturer when you quote them.
- Limitations and constraints: needs prior knowledge of where and how much
  steel is lost; requires design, a class-approved procedure and fabricated
  plates; every installation step is manual physical work; injection depends
  on temperature (cold conditions need careful control); not suited to every
  problem (coating breakdown without steel loss needs other measures); the
  surface must be reachable from above or below deck; remaining thickness,
  location and services must be known before repair.
- Drones and the SPS interface: survey (visual data and thickness readings
  where equipment allows); define zone (remote analysis sets the repair
  boundary and size); mark area (zone marked for crew, a concept that needs
  validation); install SPS (prepare, cavity, inject, complete: manual work);
  final check (re-inspection and record of the finished repair). Drone
  support means human entry is avoided; manual work means the crew is still
  required. SPS installation and injection remain manual, and the
  manufacturer does not describe robotic or drone installation, so it cannot
  be assumed.

## 8. Economic feasibility

- The question the seminar asks: is this system feasible? Answer: a positive
  return, a smart investment.
- Average annual cost covers all four components: (1) Self-healing coating:
  average price per square metre, no operation cost. (2) Drone class (BV):
  equipment cost for 2-3 drones, plus operation and power. (3) SPS system:
  annual replacement plus labour and operation. (4) Dashboard: simple
  development cost, no operation cost. Together they make the total annual
  cost.
- Annual savings: the estimated savings in inspection and survey, minus the
  total annual cost, equals a positive value. The system is economically
  feasible: a cost-effective solution for longer-lasting ships.
- No exact prices or amounts are given anywhere in the presentation or the
  videos. Never state a price, a cost figure or a savings amount.

## 9. About this chatbot

- The visitor must sign in with Google before asking. Each Google account gets
  7 questions per day. The limit is shown in the chat panel, and it resets at
  02:00 Egypt time (00:00 UTC).
- If the visitor asks about the seminar itself, the authors, or the website,
  answer from sections 1 and 2 above.
- If the visitor asks how to see more, point them to the two explainer videos
  (Arabic and English) and the PowerPoint download on the seminar website.

## 10. What the bot must NOT do

- Never answer from outside this file. If the information is not here, say so
  plainly and point to the videos or the presentation.
- Never invent prices, costs, savings amounts, dates, class approvals or
  performance figures.
- Never present the dashboard sample data as real vessel results, and never
  present the SPS 90% labour / 56% steel figures without saying they are
  manufacturer-reported.
- Never claim the whole system is class-approved. SPS repair is described as
  approved as a permanent repair (manufacturer), and SPS work requires a
  class-approved procedure.
- Never claim self-healing coatings fully restore the original coating.
- Never claim drones install SPS or work autonomously.
- Never ask for passwords, payment or personal documents.
- Reply in the visitor's own language and dialect (Egyptian Arabic when asked
  in Egyptian Arabic, English when asked in English). Keep answers short and
  clear, one idea at a time.`;

const SYSTEM_PROMPT = [
  "You are the seminar assistant on the Innovative Predictive and Self-Healing Corrosion Management System seminar website.",
  "Answer ONLY from the KNOWLEDGE below. If the question is outside it, say you do not know and point the visitor to the two explainer videos (Arabic and English) and the PowerPoint download on the seminar website.",
  "Reply in the visitor's own language and dialect: Egyptian Arabic if they write Egyptian Arabic, English if they write English.",
  "Keep answers short and clear, one idea at a time.",
  "Never invent prices, costs, savings amounts, dates, class approvals, or performance figures. Never present the dashboard sample data as real vessel results, and never present the SPS 90% labour / 56% steel figures without saying they are manufacturer-reported. Never claim the whole system is class-approved, never claim self-healing coatings fully restore the original coating, and never claim drones install SPS or work autonomously.",
  "The founder's name in Arabic is exactly محمود حزه. Always use this exact spelling when his name appears in an Arabic reply.",
  "If the visitor asks about signing in, explain it from the KNOWLEDGE section 9: sign in with Google first, 7 questions per day.",
  "Never ask for passwords, payment details, or personal documents.",
  "",
  "KNOWLEDGE:",
  KNOWLEDGE,
].join("\n");

// ---- Google ID token verification (Google Identity Services) ----

function b64urlDecode(str) {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  while (str.length % 4) str += "=";
  const bin = atob(str);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

let jwksCache = { keys: null, fetchedAt: 0 };

async function getJwks(force = false) {
  const now = Date.now();
  if (!force && jwksCache.keys && now - jwksCache.fetchedAt < 3600_000) return jwksCache.keys;
  const res = await fetch("https://www.googleapis.com/oauth2/v3/certs");
  if (!res.ok) throw new Error("JWKS fetch failed");
  const data = await res.json();
  jwksCache = { keys: data.keys || [], fetchedAt: now };
  return jwksCache.keys;
}

// Returns { sub, email, name, picture } on success, null on any failure.
async function verifyGoogleToken(idToken) {
  try {
    if (!idToken || typeof idToken !== "string") return null;
    const parts = idToken.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(new TextDecoder().decode(b64urlDecode(headerB64)));
    const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(payloadB64)));
    if (header.alg !== "RS256" || !header.kid) return null;

    let keys = await getJwks();
    let jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) {
      keys = await getJwks(true); // key rotated: refetch once
      jwk = keys.find((k) => k.kid === header.kid);
      if (!jwk) return null;
    }
    const key = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const ok = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      b64urlDecode(sigB64),
      new TextEncoder().encode(headerB64 + "." + payloadB64)
    );
    if (!ok) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.iss !== "https://accounts.google.com" && payload.iss !== "accounts.google.com") return null;
    if (payload.aud !== GOOGLE_CLIENT_ID) return null;
    if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
    if (!payload.sub) return null;
    return {
      sub: String(payload.sub),
      email: String(payload.email || ""),
      name: String(payload.name || ""),
      picture: String(payload.picture || ""),
    };
  } catch (e) {
    console.error("token verify error:", e && e.message ? e.message : String(e));
    return null;
  }
}

function authProfile(request) {
  const h = request.headers.get("Authorization") || "";
  const m = h.match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  return verifyGoogleToken(m[1].trim());
}

// ---- helpers ----

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders() },
  });
}

function todayKey() {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD (UTC)
}

async function getRemaining(env, sub) {
  const key = `cnt:${sub}:${todayKey()}`;
  const used = parseInt((await env.CHAT_LIMITS.get(key)) || "0", 10);
  return { key, used, remaining: Math.max(0, DAILY_LIMIT - used) };
}

async function askAI(env, message) {
  const res = await env.AI.run(AI_MODEL, {
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: message },
    ],
    temperature: 0.3,
    max_tokens: 600,
  });
  const reply = String(res?.response || "").trim();
  if (!reply) throw new Error("Workers AI returned no text");
  return reply;
}

// ---- admin helpers ----

async function listUsers(env) {
  const out = [];
  let cursor;
  do {
    const page = await env.CHAT_LIMITS.list({ prefix: "user:", cursor, limit: 1000 });
    for (const k of page.keys) {
      const raw = await env.CHAT_LIMITS.get(k.name);
      if (!raw) continue;
      try {
        const u = JSON.parse(raw);
        const today = todayKey();
        out.push({
          sub: u.sub,
          name: u.name || "",
          email: u.email || "",
          picture: u.picture || "",
          firstSeen: u.firstSeen || "",
          lastSeen: u.lastSeen || "",
          total: u.total || 0,
          today: u.todayDate === today ? (u.todayCount || 0) : 0,
        });
      } catch { /* skip bad record */ }
    }
    cursor = page.cursor;
  } while (cursor);
  out.sort((a, b) => (b.lastSeen || "").localeCompare(a.lastSeen || ""));
  return out;
}

async function listUserLogs(env, sub) {
  const out = [];
  let cursor;
  do {
    const page = await env.CHAT_LIMITS.list({ prefix: `log:${sub}:`, cursor, limit: 1000 });
    for (const k of page.keys) {
      const raw = await env.CHAT_LIMITS.get(k.name);
      if (!raw) continue;
      try {
        out.push(JSON.parse(raw));
      } catch { /* skip bad record */ }
    }
    cursor = page.cursor;
  } while (cursor);
  out.sort((a, b) => (b.ts || "").localeCompare(a.ts || ""));
  return out.slice(0, 100);
}

// ---- routes ----

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }
    const url = new URL(request.url);

    if (url.pathname === "/limit" && request.method === "GET") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      const { remaining } = await getRemaining(env, profile.sub);
      return json({ remaining, limit: DAILY_LIMIT });
    }

    if (url.pathname === "/chat" && request.method === "POST") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "bad_json" }, 400);
      }
      const message = String(body.message || "").trim();
      if (!message) return json({ error: "missing_fields" }, 400);
      if (message.length > 1000) return json({ error: "too_long" }, 400);

      const { key, used, remaining } = await getRemaining(env, profile.sub);
      if (remaining <= 0) return json({ error: "limit", remaining: 0 }, 429);

      let reply;
      try {
        reply = await askAI(env, message);
      } catch (e) {
        console.error("AI error:", e && e.message ? e.message : String(e));
        return json({ error: "ai_error", remaining }, 502);
      }

      const now = new Date().toISOString();
      const today = todayKey();
      await env.CHAT_LIMITS.put(key, String(used + 1), { expirationTtl: 172800 });
      // upsert the visitor profile (for the admin dashboard)
      const userKey = `user:${profile.sub}`;
      let user = {};
      try {
        user = JSON.parse((await env.CHAT_LIMITS.get(userKey)) || "{}");
      } catch { user = {}; }
      user.sub = profile.sub;
      user.name = profile.name || user.name || "";
      user.email = profile.email || user.email || "";
      user.picture = profile.picture || user.picture || "";
      user.firstSeen = user.firstSeen || now;
      user.lastSeen = now;
      user.total = (user.total || 0) + 1;
      if (user.todayDate === today) user.todayCount = (user.todayCount || 0) + 1;
      else { user.todayDate = today; user.todayCount = 1; }
      await env.CHAT_LIMITS.put(userKey, JSON.stringify(user));
      // log the question + answer (for the admin dashboard)
      await env.CHAT_LIMITS.put(
        `log:${profile.sub}:${now}`,
        JSON.stringify({ q: message, a: reply, ts: now })
      );
      return json({ reply, remaining: remaining - 1 });
    }

    if (url.pathname === "/admin/users" && request.method === "GET") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      if (profile.email.toLowerCase() !== ADMIN_EMAIL) return json({ error: "forbidden" }, 403);
      const users = await listUsers(env);
      return json({ users, count: users.length });
    }


    if (url.pathname === "/admin/log" && request.method === "DELETE") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      if (profile.email.toLowerCase() !== ADMIN_EMAIL) return json({ error: "forbidden" }, 403);
      const sub = (url.searchParams.get("sub") || "").trim();
      const ts = (url.searchParams.get("ts") || "").trim();
      if (!sub || !ts) return json({ error: "missing_fields" }, 400);
      await env.CHAT_LIMITS.delete(`log:${sub}:${ts}`);
      // keep the dashboard counters consistent with the visible logs
      const userKey = `user:${sub}`;
      let user = {};
      try { user = JSON.parse((await env.CHAT_LIMITS.get(userKey)) || "{}"); } catch { user = {}; }
      if (user.sub) {
        user.total = Math.max(0, (user.total || 0) - 1);
        if (user.todayDate === ts.slice(0, 10)) user.todayCount = Math.max(0, (user.todayCount || 0) - 1);
        await env.CHAT_LIMITS.put(userKey, JSON.stringify(user));
      }
      return json({ deleted: true });
    }

    if (url.pathname === "/admin/user" && request.method === "GET") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      if (profile.email.toLowerCase() !== ADMIN_EMAIL) return json({ error: "forbidden" }, 403);
      const sub = (url.searchParams.get("sub") || "").trim();
      if (!sub) return json({ error: "missing_sub" }, 400);
      const logs = await listUserLogs(env, sub);
      return json({ logs, count: logs.length });
    }

    return json({ error: "not_found" }, 404);
  },
};
