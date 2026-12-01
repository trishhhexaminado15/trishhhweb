const assert = require("assert");
const {
  parseScoreList,
  applyDropLowestQuiz,
  computeAverage,
  computeWeightedGrade,
  toEquivalent,
  toRemark,
  rankStudentsByGrade,
  computeClassStatistics,
  validateStudentInput,
  saveStudentsToStorage,
  loadStudentsFromStorage
} = require("./app.js");

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, val) {
      store.set(key, String(val));
    }
  };
}

function runTests() {
  assert.deepStrictEqual(parseScoreList("80, 90.5, 100"), {
    valid: true,
    values: [80, 90.5, 100]
  });
  assert.strictEqual(parseScoreList("").valid, false);
  assert.strictEqual(parseScoreList("80, abc, 90").valid, false);
  assert.strictEqual(parseScoreList("80, 105").valid, false);
  assert.strictEqual(parseScoreList("80, -1").valid, false);

  assert.deepStrictEqual(applyDropLowestQuiz([70, 90, 80], true), [80, 90]);
  assert.deepStrictEqual(applyDropLowestQuiz([65], true), [65]);
  assert.deepStrictEqual(applyDropLowestQuiz([70, 90, 80], false), [70, 90, 80]);

  const qAvg = computeAverage([80, 90]);
  const aAvg = computeAverage([90, 90]);
  const weighted = computeWeightedGrade(qAvg, aAvg, 80, 90);
  assert.strictEqual(weighted, 86.5);

  assert.strictEqual(toEquivalent(97), "1.00");
  assert.strictEqual(toEquivalent(86.5), "2.00");
  assert.strictEqual(toEquivalent(75), "3.00");
  assert.strictEqual(toEquivalent(74.99), "5.00");
  assert.strictEqual(toRemark(75), "Passed");
  assert.strictEqual(toRemark(74.99), "Failed");

  const ranked = rankStudentsByGrade([
    { name: "Ana", gradePercentage: 78 },
    { name: "Ben", gradePercentage: 92 },
    { name: "Cara", gradePercentage: 85 }
  ]);
  assert.deepStrictEqual(
    ranked.map((s) => s.name),
    ["Ben", "Cara", "Ana"]
  );

  const stats = computeClassStatistics([
    { name: "Ben", gradePercentage: 90 },
    { name: "Ana", gradePercentage: 70 }
  ]);
  assert.deepStrictEqual(stats, {
    count: 2,
    mean: 80,
    highest: 90,
    lowest: 70,
    passed: 1,
    failed: 1
  });

  const validResult = validateStudentInput(
    {
      name: "Maria Santos",
      quizScoresText: "60, 80, 90",
      activityScoresText: "85, 95",
      midtermText: "88",
      finalText: "92",
      dropLowestQuiz: true
    },
    []
  );
  assert.strictEqual(validResult.valid, true);
  assert.strictEqual(validResult.record.quizAvg, 85);

  const dupResult = validateStudentInput(
    {
      name: "maria santos",
      quizScoresText: "80",
      activityScoresText: "80",
      midtermText: "80",
      finalText: "80",
      dropLowestQuiz: false
    },
    [validResult.record]
  );
  assert.strictEqual(dupResult.valid, false);

  const mockStorage = createMemoryStorage();
  saveStudentsToStorage([validResult.record], mockStorage);
  const loaded = loadStudentsFromStorage(mockStorage);
  assert.strictEqual(loaded.length, 1);
  assert.strictEqual(loaded[0].name, "Maria Santos");

  console.log("All MCO 2 unit tests passed successfully!");
}

runTests();
