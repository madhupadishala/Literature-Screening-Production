import {test} from "node:test";
import assert from "node:assert/strict";
import {AG08COIAdapter} from "../../lib/literature/screening/integrations/ag08-coi-adapter";
import {AG10TranslationAdapter} from "../../lib/literature/screening/integrations/ag10-translation-adapter";

test("unconfigured adapters cannot return successful clinical output", async () => {
  await assert.rejects(new AG08COIAdapter().determineCountries("Synthetic","Report"),/unavailable/);
  await assert.rejects(new AG10TranslationAdapter("synthetic").translate("Prueba","en","es"),/approved/);
});
