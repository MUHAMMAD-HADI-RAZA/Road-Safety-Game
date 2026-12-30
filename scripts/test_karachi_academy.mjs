import assert from "node:assert/strict";
import { ACADEMY_MISSIONS } from "../static/js/lab/challenges.js";
import { evaluateChallenge } from "../static/js/lab/evaluation.js";
import { load } from "./drive_lab_maps.mjs";

const map = load("karachi_seaview");
assert.equal(map.drivingSide, "left");
assert.equal(ACADEMY_MISSIONS.length, 7);
for (const challenge of ACADEMY_MISSIONS) {
  const result = await evaluateChallenge(map, challenge, { brain: "rules", mode: "lockstep", limit: 180 });
  assert.equal(result.pass, true, `${challenge.id}: ${result.failures?.join(", ") || result.simulation_error || result.status}`);
  assert.equal(result.calls, 0, `${challenge.id} uses the offline Rules driver`);
  assert.equal(result.collisions, 0, `${challenge.id} has no collision`);
  console.log(`✓ ${challenge.title}: Rules passed; no collision or API call`);
}
process.exit(0);
