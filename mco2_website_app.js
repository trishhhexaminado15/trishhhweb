const WEIGHTS = Object.freeze({
  quizzes: 0.3,
  activities: 0.2,
  midterm: 0.2,
  finalExam: 0.3
});

const PASSING_GRADE = 75;
const STORAGE_KEY = "cpe2_mco2_class_record_v1";

function roundToTwo(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function parseScoreList(rawText) {
  if (typeof rawText !== "string") {
    return { valid: false, values: [] };
  }

  const trimmed = rawText.trim();
  if (trimmed.length === 0) {
    return { valid: false, values: [] };
  }

  const parts = trimmed.split(",");
  const parsed = [];

  for (let i = 0; i < parts.length; i++) {
    const token = parts[i].trim();
    if (token.length === 0 || !/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(token)) {
      return { valid: false, values: [] };
    }
    const num = Number(token);
    if (!Number.isFinite(num) || num < 0 || num > 100) {
      return { valid: false, values: [] };
    }
    parsed.push(num);
  }

  return { valid: parsed.length >= 1, values: parsed };
}

function parseSingleScore(rawText) {
  if (typeof rawText !== "string") {
    return { valid: false, value: null };
  }
  const token = rawText.trim();
  if (token.length === 0 || !/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(token)) {
    return { valid: false, value: null };
  }
  const num = Number(token);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    return { valid: false, value: null };
  }
  return { valid: true, value: num };
}

function applyDropLowestQuiz(quizScores, dropLowest) {
  if (!dropLowest || quizScores.length < 2) {
    return [...quizScores];
  }
  const sortedCopy = [...quizScores].sort((a, b) => a - b);
  return sortedCopy.slice(1);
}

function computeAverage(scores) {
  if (!Array.isArray(scores) || scores.length === 0) {
    return 0;
  }
  let sum = 0;
  for (let i = 0; i < scores.length; i++) {
    sum += scores[i];
  }
  return roundToTwo(sum / scores.length);
}

function computeWeightedGrade(quizAvg, activityAvg, midterm, finalExam) {
  const raw =
    quizAvg * WEIGHTS.quizzes +
    activityAvg * WEIGHTS.activities +
    midterm * WEIGHTS.midterm +
    finalExam * WEIGHTS.finalExam;
  return roundToTwo(raw);
}

function toEquivalent(gradePercentage) {
  if (gradePercentage >= 96) return "1.00";
  else if (gradePercentage >= 94) return "1.25";
  else if (gradePercentage >= 91) return "1.50";
  else if (gradePercentage >= 88) return "1.75";
  else if (gradePercentage >= 85) return "2.00";
  else if (gradePercentage >= 82) return "2.25";
  else if (gradePercentage >= 79) return "2.50";
  else if (gradePercentage >= 77) return "2.75";
  else if (gradePercentage >= PASSING_GRADE) return "3.00";
  else return "5.00";
}

function toRemark(gradePercentage) {
  const status = gradePercentage >= PASSING_GRADE ? "PASS" : "FAIL";
  switch (status) {
    case "PASS":
      return "Passed";
    case "FAIL":
    default:
      return "Failed";
  }
}

function rankStudentsByGrade(students) {
  const list = students.map((s) => ({ ...s }));
  const n = list.length;
  if (n <= 1) {
    return list;
  }

  let swapped;
  do {
    swapped = false;
    for (let i = 0; i < n - 1; i++) {
      if (list[i].gradePercentage < list[i + 1].gradePercentage) {
        const temp = list[i];
        list[i] = list[i + 1];
        list[i + 1] = temp;
        swapped = true;
      }
    }
  } while (swapped);

  return list;
}

function computeClassStatistics(students) {
  const count = students.length;
  if (count === 0) {
    return {
      count: 0,
      mean: 0,
      highest: 0,
      lowest: 0,
      passed: 0,
      failed: 0
    };
  }

  let sum = 0;
  let highest = students[0].gradePercentage;
  let lowest = students[0].gradePercentage;
  let passed = 0;
  let failed = 0;

  for (let i = 0; i < count; i++) {
    const grade = students[i].gradePercentage;
    sum += grade;
    if (grade > highest) highest = grade;
    if (grade < lowest) lowest = grade;
    if (grade >= PASSING_GRADE) {
      passed++;
    } else {
      failed++;
    }
  }

  return {
    count,
    mean: roundToTwo(sum / count),
    highest: roundToTwo(highest),
    lowest: roundToTwo(lowest),
    passed,
    failed
  };
}

function validateStudentInput(rawInput, existingStudents) {
  const errors = [];
  const name = typeof rawInput.name === "string" ? rawInput.name.trim() : "";

  if (!name) {
    errors.push("Student name is required.");
  } else {
    const duplicate = existingStudents.some(
      (s) => s.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      errors.push(`Student name "${name}" already exists in the class record.`);
    }
  }

  const quizParsed = parseScoreList(rawInput.quizScoresText);
  if (!quizParsed.valid) {
    errors.push("Quiz scores must have at least one valid number (0–100), comma-separated.");
  }

  const activityParsed = parseScoreList(rawInput.activityScoresText);
  if (!activityParsed.valid) {
    errors.push("Activity scores must have at least one valid number (0–100), comma-separated.");
  }

  const midtermParsed = parseSingleScore(rawInput.midtermText);
  if (!midtermParsed.valid) {
    errors.push("Midterm exam is required and must be a number from 0 to 100.");
  }

  const finalParsed = parseSingleScore(rawInput.finalText);
  if (!finalParsed.valid) {
    errors.push("Final exam is required and must be a number from 0 to 100.");
  }

  if (errors.length > 0) {
    return { valid: false, errors, record: null };
  }

  const effectiveQuizzes = applyDropLowestQuiz(
    quizParsed.values,
    Boolean(rawInput.dropLowestQuiz)
  );
  const quizAvg = computeAverage(effectiveQuizzes);
  const activityAvg = computeAverage(activityParsed.values);
  const gradePercentage = computeWeightedGrade(
    quizAvg,
    activityAvg,
    midtermParsed.value,
    finalParsed.value
  );
  const equivalent = toEquivalent(gradePercentage);
  const remark = toRemark(gradePercentage);

  return {
    valid: true,
    errors: [],
    record: {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      quizAvg,
      activityAvg,
      midterm: roundToTwo(midtermParsed.value),
      finalExam: roundToTwo(finalParsed.value),
      gradePercentage,
      equivalent,
      remark
    }
  };
}

function saveStudentsToStorage(students, storage = globalThis.localStorage) {
  if (!storage) return;
  storage.setItem(STORAGE_KEY, JSON.stringify(students));
}

function loadStudentsFromStorage(storage = globalThis.localStorage) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function renderAll(students, dom) {
  if (!dom) return;

  const ranked = rankStudentsByGrade(students);
  const stats = computeClassStatistics(students);

  dom.statCount.textContent = String(stats.count);
  dom.statMean.textContent = `${stats.mean.toFixed(2)}%`;
  dom.statHighest.textContent = `${stats.highest.toFixed(2)}%`;
  dom.statLowest.textContent = `${stats.lowest.toFixed(2)}%`;
  dom.statPassFail.textContent = `${stats.passed} / ${stats.failed}`;

  dom.tbody.innerHTML = "";
  if (ranked.length === 0) {
    const emptyRow = document.createElement("tr");
    emptyRow.className = "empty-row";
    const cell = document.createElement("td");
    cell.colSpan = 10;
    cell.textContent = "No student records yet. Add a student above to begin.";
    emptyRow.appendChild(cell);
    dom.tbody.appendChild(emptyRow);
    return;
  }

  ranked.forEach((student, index) => {
    const row = document.createElement("tr");

    const cells = [
      String(index + 1),
      student.name,
      `${student.quizAvg.toFixed(2)}%`,
      `${student.activityAvg.toFixed(2)}%`,
      student.midterm.toFixed(2),
      student.finalExam.toFixed(2),
      `${student.gradePercentage.toFixed(2)}%`,
      student.equivalent,
      student.remark
    ];

    cells.forEach((text, colIndex) => {
      const td = document.createElement("td");
      td.textContent = text;
      if (colIndex === 8) {
        td.className = student.remark === "Passed" ? "remark-passed" : "remark-failed";
      }
      row.appendChild(td);
    });

    const actionTd = document.createElement("td");
    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn btn-delete";
    deleteBtn.textContent = "Remove";
    deleteBtn.dataset.id = student.id;
    actionTd.appendChild(deleteBtn);
    row.appendChild(actionTd);

    dom.tbody.appendChild(row);
  });
}

function showErrors(errorBox, errors) {
  errorBox.innerHTML = "";
  const list = document.createElement("ul");
  list.style.paddingLeft = "1.2rem";
  errors.forEach((msg) => {
    const li = document.createElement("li");
    li.textContent = msg;
    list.appendChild(li);
  });
  errorBox.appendChild(list);
  errorBox.classList.remove("hidden");
}

function hideErrors(errorBox) {
  errorBox.innerHTML = "";
  errorBox.classList.add("hidden");
}

function initApp() {
  if (typeof document === "undefined") return;

  const form = document.getElementById("grade-form");
  if (!form) return;

  const dom = {
    nameInput: document.getElementById("student-name"),
    quizInput: document.getElementById("quiz-scores"),
    activityInput: document.getElementById("activity-scores"),
    midtermInput: document.getElementById("midterm-exam"),
    finalInput: document.getElementById("final-exam"),
    dropLowestCheckbox: document.getElementById("drop-lowest-quiz"),
    errorBox: document.getElementById("error-box"),
    clearBtn: document.getElementById("clear-record-btn"),
    tbody: document.getElementById("record-tbody"),
    statCount: document.getElementById("stat-count"),
    statMean: document.getElementById("stat-mean"),
    statHighest: document.getElementById("stat-highest"),
    statLowest: document.getElementById("stat-lowest"),
    statPassFail: document.getElementById("stat-pass-fail")
  };

  let students = loadStudentsFromStorage();
  renderAll(students, dom);

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const result = validateStudentInput(
      {
        name: dom.nameInput.value,
        quizScoresText: dom.quizInput.value,
        activityScoresText: dom.activityInput.value,
        midtermText: dom.midtermInput.value,
        finalText: dom.finalInput.value,
        dropLowestQuiz: dom.dropLowestCheckbox.checked
      },
      students
    );

    if (!result.valid) {
      showErrors(dom.errorBox, result.errors);
      return;
    }

    hideErrors(dom.errorBox);
    students.push(result.record);
    saveStudentsToStorage(students);
    renderAll(students, dom);
    form.reset();
    dom.nameInput.focus();
  });

  dom.tbody.addEventListener("click", (event) => {
    const target = event.target;
    if (target instanceof HTMLElement && target.matches("button[data-id]")) {
      const idToRemove = target.dataset.id;
      students = students.filter((s) => s.id !== idToRemove);
      saveStudentsToStorage(students);
      renderAll(students, dom);
    }
  });

  dom.clearBtn.addEventListener("click", () => {
    students = [];
    saveStudentsToStorage(students);
    hideErrors(dom.errorBox);
    renderAll(students, dom);
  });
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", initApp);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    WEIGHTS,
    PASSING_GRADE,
    STORAGE_KEY,
    parseScoreList,
    parseSingleScore,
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
  };
}
