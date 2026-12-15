// ============================================================================
// MIRAGE BAY — living radio: dynamic DJ quips, news bulletins, police scanner
// ============================================================================
import { STATIONS } from './audio.js';
import { clamp } from './utils.js';

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const fmt = (s, d) => s.replace(/\{(\w+)\}/g, (_, k) => d[k] ?? '');

const LINES = {
  gta: {
    mirage: [
      "That's a {car} belonging to somebody else now. Bold. I love it.",
      "DJ Sol here — someone just borrowed a {car} without asking. The owner is not amused.",
      "Grand theft auto, live on Mirage FM. Drive it like you stole it, Rico!",
    ],
    calle: [
      "¡Ay! Alguien acaba de llevarse un {car} ajeno. ¡Qué descaro, mi amor!",
      "Oye, ese {car} no es tuyo... ¡pero suena bien! Dale, dale.",
      "La Doña lo vio todo: un {car} robado en vivo por Calle 88.",
    ],
    kbust: [
      "Breaking news: witnesses report a {car} taken without permission in Mirage Bay.",
      "Our eyes in the sky confirm a stolen {car}. Police remind citizens to lock their doors.",
      "Another vehicle gone in Mirage Bay tonight. If you see a {car}, do not approach.",
    ],
  },
  carjack: {
    mirage: [
      "Ooh, a carjack! The driver is fine, folks — mostly just offended.",
      "You took the {car} AND the driver's dignity. That's a two-for-one.",
      "DJ Sol: if you're gonna carjack, at least pick a ride with good speakers.",
    ],
    calle: [
      "¡Dios mío! Le quitó el {car} al conductor. ¡Ese hombre no tiene vergüenza!",
      "Un carjacking en vivo. El pobre conductor corre más rápido que un chisme.",
      "¡Bochinchesa! Ese {car} tiene nuevo dueño... por ahora.",
    ],
    kbust: [
      "We are getting reports of a carjacking involving a {car}. The suspect remains at large.",
      "A driver was pulled from a {car} moments ago. Witnesses describe the suspect as 'fast'.",
      "K-BUST News: carjacking in Mirage Bay. Police advise: keep your windows up.",
    ],
  },
  copCar: {
    mirage: [
      "You stole a POLICE CRUISER?! Rico, I'm impressed and concerned.",
      "Stealing a cop car takes nerve. The entire force would like a word.",
    ],
    calle: [
      "¡Se robó una patrulla! ¡Este hombre está loco!",
      "Una patrulla menos para la policía y una más para el espectáculo.",
    ],
    kbust: [
      "A Mirage Bay Police cruiser has been stolen. Every unit is responding.",
      "You heard that right, folks. Someone just stole a police car. On air.",
    ],
  },
  chase: {
    mirage: [
      "Sounds like the cops finally noticed you. Shake them loose, hotshot.",
      "Blue lights in the mirror? Here's a track for the getaway.",
    ],
    calle: [
      "¡Viene la policía! ¡Acelera, acelera!",
      "Sirenas en la radio... ¡esto se puso bueno!",
    ],
    kbust: [
      "A police pursuit is underway in Mirage Bay. Drivers are advised to avoid the area.",
      "Scanner traffic indicates a high-speed chase. We'll stay with this story.",
    ],
  },
  loseStars: {
    mirage: ["And just like that, the heat cools off. Smooth."],
    calle: ["Se escapó. La policía sigue buscando al fantasma."],
    kbust: ["Police say the suspect has apparently slipped away. More at eleven."],
  },
  wreckCop: {
    mirage: ["Another cruiser bites the dust! Somebody call a tow truck. Or five."],
    calle: ["¡Adiós patrulla! Eso va a salir caro."],
    kbust: ["A police vehicle has been disabled during the pursuit. No word on injuries."],
  },
  nearMiss: {
    mirage: ["Whoa! Paint job, meet paint job. Close one!"],
    calle: ["¡Casi, casi! Eso fue un beso sin tocarse."],
    kbust: ["We advise against whatever that was."],
  },
  boost: {
    mirage: ["MIRAGE OVERDRIVE! Somebody just flipped the switch on the whole city!"],
    calle: ["¡Se prendió la ciudad! ¡Qué energía!"],
    kbust: ["We are receiving reports of a citywide power surge. Stay calm."],
  },
  taco: {
    mirage: ["You stole the TACO LOCO truck? The al pastor is now a getaway vehicle."],
    calle: ["¡El camión de tacos! ¡Ni se te ocurra volcar los tacos!"],
    kbust: ["The Taco Loco food truck has been reported stolen. Lunch is cancelled."],
  },
  limo: {
    mirage: ["A stretch limo! Subtle, Rico. Real subtle."],
    calle: ["¡La limusina! ¿Ahora quién se cree artista?"],
    kbust: ["A limousine was reported stolen. The chauffeur is said to be 'inconsolable'."],
  },
  sport: {
    mirage: ["A Mirage GT! Now THAT is a getaway car."],
    calle: ["¡Un Mirage GT! Eso sí es un carro, mi amor."],
    kbust: ["A sports coupe was taken in Mirage Bay. It was last seen going very, very fast."],
  },
  missionStart: {
    mirage: ["Looks like our boy Rico is back on the streets. Somebody hide the keys."],
    calle: ["¡Rico Vega otra vez! Ese muchacho no aprende."],
    kbust: ["Tonight's top story: Rico Vega, the courier everyone is talking about. More after the break."],
  },
};

const NEWS_HEADLINES = {
  calm: [
    "Mayor Vex unveils his 'One City, One Mirage' re-election campaign. The slogan is spelled correctly this time.",
    "Weather: clear skies, golden hour forever, slight chance of sirens later tonight.",
    "The Sun Wheel on Marina Beach is open! Please do not shake the gondolas.",
    "Taco Loco announces a new location. It is currently wherever the truck was last parked.",
    "Police Chief M. Chen reminds drivers that traffic laws still apply during sunsets.",
    "Reminder: the Old Lighthouse is a historic landmark. You cannot drift around it. Please stop trying.",
    "Sol Bank reports record profits. Terms and conditions apply to your future.",
    "Mirage FM's DJ Sol wins 'Most Soothing Voice During a Car Chase' for the fourth year running.",
  ],
  heat: [
    "Police confirm a pursuit is active in Mirage Bay. They describe the suspect's driving as 'a lot'.",
    "Officials urge residents not to livestream the chase while driving. The views are not worth it.",
    "Scanner traffic: suspect allegedly seen leaving the scene of a crime wearing sunglasses.",
    "We're told the suspect's vehicle is a {car}. Yes, that one. The one currently on fire.",
    "A police spokesperson says 'we have him surrounded' for the sixth time this evening.",
  ],
  search: [
    "Police are canvassing Old Town after losing sight of the suspect. Witnesses report 'vibes'.",
    "The suspect has apparently gone to ground. Or to the beach. It's a small island.",
    "Authorities advise citizens: if you see a suspiciously cool person, call the tipline.",
  ],
  twist: [
    "We are getting unconfirmed reports of a disturbance at Pier 9. A police spokesperson called it 'a routine handoff'. It did not look routine.",
    "Dozens of cruisers have been dispatched toward Marina Beach. Witnesses report a lot of shouting and one very calm seagull.",
    "The Mayor's office has declined to comment on a 'Mirage Core' or any alleged operation named Blackout.",
  ],
  blackout: [
    "Emergency bulletin: the entire city grid is surging. Mayor Vex has declared martial law on live television.",
    "Citizens are asked to remain indoors while the Mirage Bay Police Department conducts 'a routine data transfer' toward Lighthouse Point.",
    "If you're just joining us: the sky went dark, the neon came on, and nothing about tonight is normal.",
  ],
  chaseTruck: {
    good: [
      "We have reports of a high-speed chase involving an armored truck marked VEX-1. You cannot make this up.",
      "K-BUST cameras have spotted the VEX-1 armored transport heading east. The suspect appears to be chasing it. Or is it the other way around?",
      "The armored truck is reportedly carrying something valuable, or something explosive. Possibly both.",
    ],
    close: [
      "That armored truck is smoking badly. One more push and this could all be over!",
      "VEX-1 appears to be losing power. Go, Rico, go! Not that we're taking sides.",
    ],
  },
  after: [
    "Unbelievable scenes at Lighthouse Point, where the VEX-1 has been stopped and a certain police chief is in custody.",
    "We go now to our correspondent at the Old Lighthouse, who is standing very far away from the smoke.",
  ],
};

export class RadioDJ {
  constructor(game) {
    this.game = game;
    this.subCooldown = 0;
    this.newsT = 12;
    this.newsIdx = { calm: 0, heat: 0, search: 0, twist: 0, blackout: 0 };
    this.lastEvent = {};
    this.ticker = '';
  }

  station() { return this.game.audio.currentStation(); }
  isOff() { return this.station().id === 'off'; }

  onStationChanged() {
    const st = this.station();
    this.ticker = st.genre;
    this.newsT = Math.min(this.newsT, 3.2);
    this.game.ui.setRadio(st, st.genre, false);
    if (!this.isOff() && this.game.mode === 'play' && this.game.audio.ready) {
      this.game.audio.playChatter();
      this._subtitle(st.host, this._stationJingle(st));
    }
  }
  _stationJingle(st) {
    if (st.id === 'mirage') return "You're locked on Mirage FM 98.6. Neon Coast, non-stop.";
    if (st.id === 'calle') return "¡Calle 88.3! Aquí suena Sol Caliente, sin parar!";
    if (st.id === 'kbust') return "K-BUST 104.7. If it happens, we're there first.";
    return '';
  }

  _subtitle(speaker, text, cls = 'radio') {
    this.game.ui.dialogue(speaker, text, cls, { radio: true });
  }

  emit(event, data = {}, { force = false } = {}) {
    const g = this.game;
    if (!g.audio.ready && !force) return;
    const st = this.station();
    const bank = LINES[event];
    let text = null;
    if (bank) {
      if (st.id === 'off') return;
      const arr = bank[st.id] || bank.mirage;
      text = fmt(pick(arr), data);
    }
    if (event === 'missionStart') text = fmt(pick(bank[st.id] || bank.mirage), data);
    if (!text) return;
    const now = g.time;
    if (!(force || (this.subCooldown <= 0 && now - (this.lastEvent[event] ?? -99) > 7))) return;
    this.lastEvent[event] = now; this.subCooldown = 7;
    this.ticker = text;
    g.ui.setRadio(st, text, true);
    if (g.audio.ready && !g.mission.inCutscene) g.audio.playChatter();
  }

  policeChatter() {
    const g = this.game; if (!g.audio.ready) return;
    const st = this.station();
    if (st.id === 'off') return;
    if (!g.ui.canQueueDialogue()) return;
    const p = g.player; const pp = p.getPos();
    const v = p.currentVehicle;
    const info = g.world.nearestRoadName(pp.x, pp.z);
    let dir = '';
    const vx = v ? v.vx : p.vel.x, vz = v ? v.vz : p.vel.z;
    if (info.axis === 'z') dir = vz < 0 ? 'northbound' : 'southbound';
    else dir = vx < 0 ? 'westbound' : 'eastbound';
    const car = v ? `${v.colorName.toLowerCase()} ${v.spec.name}` : 'on foot';
    const lines = [
      `All units, suspect in a ${car} — ${dir} on ${info.name}.`,
      `Suspect is ${dir} on ${info.name}. Use caution, this one drives like he means it.`,
      `We have the suspect ${dir} on ${info.name}. Units, tighten the net.`,
      `Dispatch to all units: ${car}, ${dir} on ${info.name}. Over.`,
    ];
    g.audio.playChatter();
    this._subtitle('POLICE SCANNER', pick(lines), 'cop');
  }

  update(dt) {
    this.subCooldown -= dt;
    const g = this.game;
    if (g.mode !== 'play' || g.mission.inCutscene) return;
    this.newsT -= dt;
    if (this.newsT > 0) return;
    this.newsT = 16 + Math.random() * 8;
    const st = this.station();
    const inCar = !!g.player.currentVehicle;
    if (st.id !== 'kbust' || !inCar) return;
    // build a dynamic bulletin
    let cat = 'calm';
    const m = g.mission;
    if (m.phase === 'chase') {
      const tr = m.truck;
      const good = tr && tr.health <= 34 ? NEWS_HEADLINES.chaseTruck.close : NEWS_HEADLINES.chaseTruck.good;
      const idx = (this.newsIdx.blackout++) % good.length;
      this.ticker = good[idx]; g.ui.setRadio(st, this.ticker, true); g.audio.playChatter(); return;
    }
    if (m.phase === 'done' && m.justFinishedT > 0) cat = 'after';
    else if (m.phase === 'escape') cat = 'twist';
    else if (m.blackout) cat = 'blackout';
    else if (g.police.wanted > 0) cat = g.police.searching ? 'search' : 'heat';
    const arr = NEWS_HEADLINES[cat];
    if (!arr) return;
    const idx = (this.newsIdx[cat] = (this.newsIdx[cat] || 0) + 1) % arr.length;
    let text = arr[idx];
    if (cat === 'heat' && g.player.currentVehicle) text = fmt(text, { car: g.player.currentVehicle.spec.name });
    if (text.includes('{car}')) text = fmt(text, { car: g.player.currentVehicle?.spec.name || 'car' });
    this.ticker = text;
    g.ui.setRadio(st, text, true);
    g.audio.playChatter();
  }
}
