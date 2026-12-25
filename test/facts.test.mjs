import test from "node:test";
import assert from "node:assert/strict";
import { compare, dispute, findFacts, forSigning, keyword, lost, nextState, pack, receipt, splitSteps, unpack } from "../lib/facts.js";

const results = (step, back, extra = []) => compare([...findFacts(step), ...extra], back).map((r) => r.result);

test("a notice becomes one step per sentence", () => {
  assert.deepEqual(splitSteps("Water will be off Thursday from 9 a.m. to 3 p.m. Do not run the washer.\nCall Dr. Kim."), [
    "Water will be off Thursday from 9 a.m. to 3 p.m.", "Do not run the washer.", "Call Dr. Kim.",
  ]);
});

test("facts are found", () => {
  assert.deepEqual(findFacts("Water will be off on Thursday, January 14 from 9 am to 3 pm.").map((f) => f.want), ["thursday", "january 14", "9:00 am", "3:00 pm"]);
  assert.deepEqual(findFacts("Do not run the washing machine.").map((f) => f.kind), ["not"]);
  assert.deepEqual(findFacts("Bring 2 forms and $35.").map((f) => f.want), ["2", "35"]);
  assert.deepEqual(findFacts("You may sit down."), []);
});

test("the same facts in other words count", () => {
  const s = "Water will be off on Thursday, January 14 from 9 am to 3 pm.";
  assert.deepEqual(results(s, "On Thursday January fourteenth there's no water from nine in the morning until three in the afternoon."), ["same", "same", "same", "same"]);
  assert.deepEqual(results("Come at 9:30 am.", "I come at half past nine."), ["same"]);
  assert.deepEqual(results("Come by 8 am.", "I must arrive by eight"), ["same"]);
  assert.deepEqual(results("Bring 2 forms.", "I bring two forms"), ["same"]);
  assert.deepEqual(results("Pay by January 21.", "I pay by January twenty-first"), ["same"]);
});

test("a wrong day is different, a lost one is missing", () => {
  assert.deepEqual(results("Come Thursday.", "I come Tuesday."), ["different"]);
  assert.deepEqual(results("Come Thursday.", "I will come."), ["missing"]);
  assert.deepEqual(results("Move the car by 8 am.", "I move the car by 8 pm."), ["different"]);
});

test("losing the “not” is caught", () => {
  assert.deepEqual(results("Do not run the washer.", "I can run the washer."), ["missing"]);
  assert.deepEqual(results("Do not run the washer.", "I can't use the washer."), ["same"]);
});

test("one of two times missing is not reported as a wrong time", () => {
  assert.deepEqual(results("Closed from 9 am to 3 pm.", "It closes at 9 am"), ["same", "missing"]);
});

test("sender's own words", () => {
  assert.deepEqual(results("Park in Lot B.", "I put my car in lot b", [keyword("lot b")]), ["same"]);
  assert.deepEqual(results("Move your car.", "I move the vehicle", [keyword("car | vehicle")]), ["same"]);
});

test("two misses hand the step to a person", () => {
  let s = { text: "Come Thursday.", facts: findFacts("Come Thursday.") };
  s = nextState(s, compare(s.facts, "ok"));
  assert.equal(s.state, "again");
  s = nextState(s, compare(s.facts, "ok"));
  assert.equal(s.state, "person");
  assert.match(receipt("Visit", [s]), /1 of 1 steps need a person who signs/);
  assert.match(receipt("Visit", [s]), /did not come through: Day: Thursday/);
});

test("a notice survives the link and junk does not", () => {
  const n = { title: "Água off", steps: [{ text: "Come Thursday.", facts: findFacts("Come Thursday.") }] };
  assert.deepEqual(unpack(pack(n)), n);
  assert.throws(() => unpack(pack({ title: "x", steps: [] })));
  assert.throws(() => unpack("@@"));
});

test("a signed notice that lost a fact is named before it is sent", () => {
  // Words IRIS 5 really read from the avatar for this sentence.
  const step = "Move your car out of Lot B by 8 a.m.", facts = [...findFacts(step), keyword("lot b")];
  assert.deepEqual(lost(compare(facts, "Move your car out of the lot by 8:10.")), ["Time: 8:00 am (read as 8:10)", "Says: lot b"]);
  assert.deepEqual(lost(compare(facts, "Move your car out of Lot B before 8 in the morning.")), []);
});

test("eight tonight is not eight in the morning", () => {
  assert.deepEqual(results("Move the car by 8 am.", "I'll move my car out of the lot before 8 tonight."), ["different"]);
});

test("a misreading gives the try back", () => {
  let s = { text: "Come Thursday.", facts: findFacts("Come Thursday.") };
  s = nextState(s, compare(s.facts, "I come Tuesday."));
  assert.equal(s.tries, 1);
  s = dispute(s);
  assert.equal(s.tries, 0);
  assert.equal(s.state, undefined);
  s = nextState(s, compare(s.facts, "I come Thursday."));
  assert.equal(s.state, "clear");
});
test("times are spelled for signing the way the avatar signs them clearly", () => {
  assert.equal(forSigning("Closed from 9 am to 3pm."), "Closed from 9 a.m. to 3 p.m.");
  assert.equal(forSigning("Closed from 9 a.m. to 3 p.m."), "Closed from 9 a.m. to 3 p.m.");
  assert.equal(forSigning("I am in room 4."), "I am in room 4.");
  assert.deepEqual(splitSteps("Move your car out of Lot B by 8 a.m."), ["Move your car out of Lot B by 8 a.m."]);
});