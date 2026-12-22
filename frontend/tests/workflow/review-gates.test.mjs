import {test} from "node:test";
import assert from "node:assert/strict";
import {evaluateCaseFinalization} from "../../lib/safety/case-review/case-finalization-policy.ts";
test("synthetic draft requires QC, Medical Review and resolved queries", () => {
  const input = {
    draft: { patient:{patientKey:"p"},reporters:[{reporterKey:"r"}],
      products:[{productKey:"d",roleCharacterization:"SUSPECT"}],events:[{eventKey:"e"}],
      identification:{seriousnessStatus:"NON_SERIOUS"} },
    assessments:["CAUSALITY","EXPECTEDNESS"].map(assessmentType =>
      ({assessmentType,productKey:"d",eventKey:"e",result:"synthetic review"})),
    narrative:{narrativeText:"Synthetic case for review."}
  };
  for (const qcApproved of [false,true]) for (const medicalReviewApproved of [false,true]) {
    for (const openQueryCount of [0,1]) {
      const review={qcApproved,medicalReviewApproved,openQueryCount};
      assert.equal(evaluateCaseFinalization({...input,review}).ready,
        qcApproved && medicalReviewApproved && !openQueryCount);
    }
  }
});

