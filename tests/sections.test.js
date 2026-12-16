import test from "node:test";
import assert from "node:assert/strict";
import { requirements } from "../src/requirements.js";
test("section titles, salary and benefits are never skill names", () => {
  assert.deepEqual(
    requirements(
      "Minimum requirements\nExperience with Baking\nHow to apply\nSalary\nDental care",
    ),
    ["Baking"],
  );
  assert.deepEqual(
    requirements(
      "Dein Profil\nErfahrung mit Buchhaltung\nWas wir bieten\nStandort und Rahmenbedingungen",
    ),
    ["Buchhaltung"],
  );
});
