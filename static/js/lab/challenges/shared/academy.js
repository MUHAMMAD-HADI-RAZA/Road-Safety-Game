import { pointAt, headingAt } from "../../../map/mapdata.js";
import { rng } from "../../../common.js";
import { Vehicle, BIKE, CAR } from "../../../sim/vehicle.js";
import { NpcPath } from "../../../sim/npc.js";
import { StopMemory } from "../../../sim/signals.js";
import { Pedestrian } from "../../../sim/pedestrians.js";
import { laneScenario, pick, placeCrossingPedestrian, stepAuthored } from "./kit.js";

const LESSONS = {
  "academy-helmet-pillion": {
    title: "Helmet & Pillion Safety",
    icon: "◉",
    objective: "Spot a rider and pillion without helmets. Leave room and never encourage triple riding.",
    roman: "Helmet pehno, pillion ko bhi helmet do. Triple riding mat karo.",
    urdu: "ہیلمٹ پہنیں، ساتھ بیٹھنے والے کو بھی ہیلمٹ دیں۔ تین سواری نہ کریں۔",
    why: "Helmets protect both riders; extra passengers make balance and stopping less predictable.",
    safe: "Wear helmets and carry no more than one pillion.",
    unsafe: "Riding without helmets or carrying extra passengers reduces protection and control.",
    kind: "motorcycle",
  },
  "academy-zebra-footpath": {
    title: "Zebra Crossing & Footpath",
    icon: "▤",
    objective: "Give a pedestrian a clear path at the crossing and keep the footpath free.",
    roman: "Zebra crossing par paidal chalne walon ko pehle rasta dein.",
    urdu: "زیبرا کراسنگ پر پیدل چلنے والوں کو پہلے راستہ دیں۔",
    why: "A person in a marked crossing needs a predictable, protected path across the road.",
    safe: "Slow down and yield until the pedestrian reaches the kerb.",
    unsafe: "Driving through the crossing puts the pedestrian in danger.",
    kind: "crossing",
  },
  "academy-seaview-crossing": {
    title: "Sea View Promenade Crossing",
    icon: "≈",
    objective: "Approach the busy promenade crossing gently and wait while the family crosses.",
    roman: "Sea View ke paas ahista chalayen; family ko poora rasta paar karne dein.",
    urdu: "سی ویو کے قریب آہستہ چلیں؛ خاندان کو سڑک پوری پار کرنے دیں۔",
    why: "Families can move at different speeds. Wait until everyone reaches the far kerb.",
    safe: "Wait until each family member is clear of the road.",
    unsafe: "Moving while someone is still crossing can cause a collision.",
    kind: "crossing",
  },
  "academy-rickshaw-turn": {
    title: "Rickshaw Turn & Wrong-Side Bike",
    icon: "↱",
    objective: "Watch the rickshaw ahead, expect a sudden turn, and leave a safe gap from wrong-side traffic.",
    roman: "Rickshaw ke qareeb gap rakhein; ghalat simt se aati bike se bach kar rahen.",
    urdu: "رکشے سے فاصلہ رکھیں؛ غلط سمت سے آنے والی موٹر سائیکل سے ہوشیار رہیں۔",
    why: "A wide gap gives you time to react to an unexpected turn or a vehicle approaching the wrong way.",
    safe: "Keep a calm following gap and check both sides.",
    unsafe: "Closing the gap removes time to react to a turn or wrong-side rider.",
    kind: "rickshaw",
  },
  "academy-tanker-blind-spot": {
    title: "Water Tanker Blind Spot",
    icon: "◒",
    objective: "Stay out of the tanker's blind spots and leave room behind its long body.",
    roman: "Tanker ke blind spot mein na rukain; peeche safe faasla rakhein.",
    urdu: "ٹینکر کے بلائنڈ اسپاٹ میں نہ رکیں؛ پیچھے محفوظ فاصلہ رکھیں۔",
    why: "A large tanker needs more space to see nearby road users and to stop safely.",
    safe: "Leave space around the tanker and never linger beside it.",
    unsafe: "Staying beside the tanker can hide you from its driver.",
    kind: "tanker",
  },
  "academy-school-van": {
    title: "School Van Stop & Crossing",
    icon: "▣",
    objective: "Slow down near the stopped school van and wait for children to cross.",
    roman: "School van rukay to raftaar kam karein aur bachon ko paar hone dein.",
    urdu: "اسکول وین رکے تو رفتار کم کریں اور بچوں کو سڑک پار کرنے دیں۔",
    why: "Children can appear from beside a van; never pass until the crossing is clear.",
    safe: "Stop early and wait until all children reach the far side.",
    unsafe: "Passing the van before the children clear blocks their path.",
    kind: "crossing",
  },
  "academy-signal-lanes": {
    title: "Traffic Signal & Lane Discipline",
    icon: "●",
    objective: "Keep left, use the correct turn lane, and proceed only on your signal.",
    roman: "Baen lane mein rahain; apne signal par hi aage barhain.",
    urdu: "بائیں لین میں رہیں؛ صرف اپنے سگنل پر آگے بڑھیں۔",
    why: "Following the lane and signal keeps turning traffic predictable at a busy junction.",
    safe: "Keep left and follow the signal for your lane.",
    unsafe: "Using the wrong lane or entering on red surprises crossing traffic.",
    kind: "signal",
  },
};
const ACTOR_SPECS = {
  rickshaw: { wheelbase: 1.9, length: 2.8, width: 1.3, track: 0.78, rearOverhang: 0.65, cgToFront: 0.72, cgHeight: 0.72, mass: 560, power: 22000, maxAccel: 1.65, maxSpeed: 18 },
  tanker: { wheelbase: 3.55, length: 6.3, width: 2.25, track: 1.9, rearOverhang: 1.7, cgToFront: 1.65, cgHeight: 1.25, mass: 6500, power: 140000, maxAccel: 1.2, maxSpeed: 18 },
};

export function academyMission(id) {
  const lesson = LESSONS[id];
  if (!lesson) throw new Error(`Unknown Karachi Academy mission: ${id}`);
  const challenge = {
    id,
    title: lesson.title,
    map: "karachi_seaview",
    weather: "dry",
    time: "afternoon",
    seed: 94042 + Object.keys(LESSONS).indexOf(id) * 100,
    icon: lesson.icon,
    difficulty: "Road Safety Academy",
    hazard: `academy-${lesson.kind}`,
    academy: true,
    description: `${lesson.objective}\n\nRoman Urdu: ${lesson.roman}\nUrdu: ${lesson.urdu}`,
    lesson: `Why it matters: ${lesson.why}\nSafe choice: ${lesson.safe}\nUnsafe choice: ${lesson.unsafe}\n\n${lesson.roman}\n${lesson.urdu}`,
  };
  const scenario = (map, current) => {
    const drivingLane = map.drivingSide === "left" ? 0 : null;
    return laneScenario(map, current, (map, _current, random) => {
      let lanes = map.laneList.filter(
        (lane) =>
          lane.length > 150 &&
          lane.idx === (drivingLane ?? lane.edgeRef.lanes - 1) &&
          !lane.edgeRef.ring &&
          (lesson.kind !== "signal" || lane.edgeRef.control?.type === "signal"),
      );
      if (!lanes.length && lesson.kind === "signal")
        throw new Error("Karachi Academy signal mission needs a long signal-controlled approach.");
      lanes.sort((a, b) => String(a.edge).localeCompare(String(b.edge)));
      const lane = pick(lanes, random, "Karachi Academy needs a long drivable approach lane."),
        scale = lane.length / Math.max(1, lane.edgeRef.length),
        startS = lesson.kind === "signal" ? Math.max(5, (lane.edgeRef.control.s_line - 85) * scale) : 18,
        hazardS = Math.min(lane.length - 20, startS + 65),
        p = pointAt(lane.pts, lane.cum, hazardS),
        psi = headingAt(lane.pts, lane.cum, hazardS),
        offset = (right) => [p[0] + Math.sin(psi) * right, p[1] - Math.cos(psi) * right];
      return {
        lane,
        startS,
        fields: {
          academy: {
            kind: lesson.kind,
            edge: lane.edge,
            s: hazardS,
            turn: lesson.kind === "rickshaw"
              ? map.successors(lane.edge).find((edge) => ["left", "right"].includes(map.classifyTurn(map.turnAngle(lane.edge, edge))))
              : null,
          },
          ...(lesson.kind === "crossing" ? { crossing: { hazardS, from: offset(5.4), to: offset(-5.4) } } : {}),
        },
      };
    });
  };
  function install(world, fleet, _challenge, sc, at) {
    const spec = sc.academy;
    if (lesson.kind === "crossing") {
      placeCrossingPedestrian(world, challenge, sc, at);
      world.challenge.academyCrossing = { heading: at.psi };
      if (id === "academy-school-van") {
        const from = sc.crossing.from,
          van = new Vehicle(from[0], from[1], at.psi, 0, CAR);
        Object.assign(van, {
          id: "academy_school_van",
          color: 0xf3c927,
          style: "wagon",
          regionalType: "school_van",
          spec: { ...CAR, length: 4.05, width: 1.72, wheelbase: 2.25, rearOverhang: 0.98, cgToFront: 1.02, track: 1.42 },
          curb: world.map.drivingSide === "left" ? "left" : "right",
          edge: sc.academy.edge,
        });
        world.parked.add(van);
        world.challenge.schoolVanId = van.id;
      }
      if (id === "academy-seaview-crossing" || id === "academy-school-van") {
        const lead = world.crowd.list.find((pedestrian) => pedestrian.id === world.challenge.pedestrianId),
          crossing = lead.path[0].cross,
          dirX = (crossing.to[0] - crossing.from[0]) / 10.8,
          dirY = (crossing.to[1] - crossing.from[1]) / 10.8;
        world.challenge.familyIds = [];
        for (let index = 1; index <= 2; index++) {
          const gap = index * 0.7,
            pedestrian = new Pedestrian({
              id: `${id}_family_${index}`,
              x: crossing.from[0] - dirY * gap,
              y: crossing.from[1] + dirX * gap,
              psi: lead.psi,
              v: 0,
              speed: index === 2 ? 1.1 : 1.3,
              path: [{ p: [crossing.to[0] - dirY * gap, crossing.to[1] + dirX * gap], cross: crossing }],
              crossing: null,
              waiting: 0,
              phase: 0,
              look: challenge.seed + index,
              child: id === "academy-school-van" || index === 2,
            });
          pedestrian.frozen = 1e6;
          world.crowd.list.push(pedestrian);
          world.challenge.familyIds.push(pedestrian.id);
        }
      }
      return;
    }
    const lane = world.map.lane(spec.edge, world.map.drivingSide === "left" ? 0 : at.lane.idx),
      start = Math.max(8, spec.s - (lesson.kind === "motorcycle" ? 24 : 36)),
      p = pointAt(lane.pts, lane.cum, start),
      psi = headingAt(lane.pts, lane.cum, start),
      actor = new Vehicle(p[0], p[1], psi, lesson.kind === "motorcycle" ? 4.8 : 3.1, lesson.kind === "motorcycle" ? BIKE : CAR);
    actor.id = `${id}_actor`;
    actor.kind = lesson.kind === "motorcycle" ? "bike" : "car";
    actor.color = lesson.kind === "rickshaw" ? 0xe9bd22 : lesson.kind === "tanker" ? 0x8799a0 : 0x3a8b59;
    actor.regionalType = lesson.kind;
    actor.motorcycle = lesson.kind === "motorcycle";
    actor.riderHelmet = false;
    actor.pillion = true;
    actor.pillionHelmet = lesson.kind !== "motorcycle";
    if (ACTOR_SPECS[lesson.kind]) actor.spec = { ...CAR, ...ACTOR_SPECS[lesson.kind] };
    actor.path = new NpcPath(world.map, fleet.random, { bike: actor.kind === "bike", world });
    const next = spec.turn ?? null,
      turn = next ? world.map.classifyTurn(world.map.turnAngle(spec.edge, next)) : null,
      nextLane = turn === "left" ? 0 : turn === "right" ? world.map.edges.get(next).lanes - 1 : 0;
    actor.path.start(spec.edge, lane.idx, start, next ? [[next, nextLane]] : []);
    actor.v0 = actor.v;
    actor.driver = { aMax: 1.2, b: 2, s0: 2, T: 1.8, react: 0.8, lcRate: 0.4 };
    actor.stopMem = new StopMemory();
    actor.frozen = 0;
    actor.waiting = 0;
    fleet.vehicles.push(actor);
  }
  return {
    challenge,
    scenario,
    install,
    step(world, fleet) {
      stepAuthored(world, fleet);
      if (!world.challenge.triggered) return;
      for (const id of world.challenge.familyIds || []) {
        const pedestrian = world.crowd.list.find((person) => person.id === id);
        if (pedestrian && pedestrian.frozen) {
          pedestrian.frozen = 0;
          pedestrian.crossing = pedestrian.path[0]?.cross;
        }
      }
    },
  };
}
