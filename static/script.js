// AI Study Assistant - client-side logic

// --- Tab navigation -------------------------------------------------------
const navBtns = document.querySelectorAll(".nav-btn");
const panels = document.querySelectorAll(".tab-panel");

navBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    navBtns.forEach((b) => b.classList.remove("active"));
    panels.forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.add("active");

    if (btn.dataset.tab === "dashboard-tab") {
      loadDashboard();
    }
  });
});

// --- Dashboard -------------------------------------------------------
async function loadDashboard() {
  try {
    const res = await fetch("/dashboard");
    const data = await res.json();

    document.getElementById("stat-docs").textContent = data.stats.documents_uploaded;
    document.getElementById("stat-quizzes").textContent = data.stats.quizzes_taken;
    document.getElementById("stat-avg").textContent = `${data.stats.average_score_percent}%`;
    document.getElementById("stat-best").textContent = data.stats.best_score;

    const historyList = document.getElementById("history-list");
    if (!data.history.length) {
      historyList.innerHTML = '<p class="muted">No quizzes taken yet. Head to the Quiz Me tab after uploading material!</p>';
      return;
    }
    historyList.innerHTML = "";
    data.history.forEach((h) => {
      const div = document.createElement("div");
      div.className = "history-item";
      const date = new Date(h.taken_at).toLocaleString();
      div.innerHTML = `<span>${h.topic || "Study Material"} — ${date}</span><strong>${h.score}/${h.total}</strong>`;
      historyList.appendChild(div);
    });
  } catch (err) {
    console.error("Failed to load dashboard", err);
  }
}

loadDashboard();

// --- Upload -------------------------------------------------------
const dropzone = document.getElementById("dropzone");
const dropzoneText = document.getElementById("dropzone-text");
const pdfFilesInput = document.getElementById("pdf-files");
const uploadBtn = document.getElementById("upload-btn");
const uploadStatus = document.getElementById("upload-status");
const fileList = document.getElementById("file-list");
const clearDocsBtn = document.getElementById("clear-docs-btn");

dropzone.addEventListener("click", () => pdfFilesInput.click());

pdfFilesInput.addEventListener("change", () => {
  const count = pdfFilesInput.files.length;
  dropzoneText.textContent = count ? `${count} file(s) selected` : "Click or drop one or more PDFs here";
});

["dragover", "dragenter"].forEach((evt) =>
  dropzone.addEventListener(evt, (e) => { e.preventDefault(); dropzone.classList.add("dragover"); })
);
["dragleave", "drop"].forEach((evt) =>
  dropzone.addEventListener(evt, (e) => { e.preventDefault(); dropzone.classList.remove("dragover"); })
);
dropzone.addEventListener("drop", (e) => {
  const files = e.dataTransfer.files;
  if (files.length) {
    pdfFilesInput.files = files;
    dropzoneText.textContent = `${files.length} file(s) selected`;
  }
});

uploadBtn.addEventListener("click", async () => {
  if (!pdfFilesInput.files.length) {
    setUploadStatus("Please choose at least one PDF file.", "error");
    return;
  }

  const formData = new FormData();
  for (const file of pdfFilesInput.files) formData.append("pdf_files", file);

  setUploadStatus("Uploading and processing... this can take a while for large PDFs.", "");
  uploadBtn.disabled = true;

  try {
    const res = await fetch("/upload", { method: "POST", body: formData });
    const data = await res.json();

    if (!res.ok) {
      setUploadStatus(data.error || "Upload failed.", "error");
      return;
    }

    setUploadStatus(data.message, "success");
    data.files.forEach((f) => {
      const li = document.createElement("li");
      li.textContent = f;
      fileList.appendChild(li);
    });
    pdfFilesInput.value = "";
    dropzoneText.textContent = "Click or drop one or more PDFs here";
    loadDashboard();
  } catch (err) {
    setUploadStatus("Network error while uploading.", "error");
  } finally {
    uploadBtn.disabled = false;
  }
});

function setUploadStatus(msg, type) {
  uploadStatus.textContent = msg;
  uploadStatus.className = "status-msg" + (type ? ` ${type}` : "");
}

clearDocsBtn.addEventListener("click", async () => {
  await fetch("/clear_documents", { method: "POST" });
  fileList.innerHTML = "";
  setUploadStatus("All study material cleared.", "success");
});

// --- Chat -------------------------------------------------------
const chatWindow = document.getElementById("chat-window");
const chatForm = document.getElementById("chat-form");
const questionInput = document.getElementById("question-input");
const clearChatBtn = document.getElementById("clear-chat-btn");

chatForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const question = questionInput.value.trim();
  if (!question) return;

  appendMessage(question, "user");
  questionInput.value = "";
  const typingEl = appendMessage("Thinking...", "bot", true);

  try {
    const res = await fetch("/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });
    const data = await res.json();
    typingEl.remove();

    if (!res.ok) {
      appendMessage(data.error || "Something went wrong.", "bot");
      return;
    }
    const sourcesText = data.sources && data.sources.length ? `Sources: ${data.sources.join(", ")}` : "";
    appendMessage(data.answer, "bot", false, sourcesText);
  } catch (err) {
    typingEl.remove();
    appendMessage("Network error while contacting the server.", "bot");
  }
});

function appendMessage(text, role, isTyping = false, sourcesText = "") {
  const div = document.createElement("div");
  div.className = role === "user" ? "user-msg" : "bot-msg";
  if (isTyping) div.classList.add("typing");
  div.textContent = text;
  if (sourcesText) {
    const src = document.createElement("div");
    src.className = "sources";
    src.textContent = sourcesText;
    div.appendChild(src);
  }
  chatWindow.appendChild(div);
  chatWindow.scrollTop = chatWindow.scrollHeight;
  return div;
}

clearChatBtn.addEventListener("click", async () => {
  await fetch("/clear_chat", { method: "POST" });
  chatWindow.innerHTML = '<div class="bot-msg intro">Chat history cleared. Ask me anything about your study material.</div>';
});

// --- Summary -------------------------------------------------------
const generateSummaryBtn = document.getElementById("generate-summary-btn");
const summaryLoading = document.getElementById("summary-loading");
const summaryOutput = document.getElementById("summary-output");

generateSummaryBtn.addEventListener("click", async () => {
  summaryOutput.textContent = "";
  summaryLoading.hidden = false;
  generateSummaryBtn.disabled = true;

  try {
    const res = await fetch("/summary", { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      summaryOutput.textContent = data.error || "Could not generate summary.";
      return;
    }
    summaryOutput.textContent = data.summary;
  } catch (err) {
    summaryOutput.textContent = "Network error while generating summary.";
  } finally {
    summaryLoading.hidden = true;
    generateSummaryBtn.disabled = false;
  }
});

// --- Key points -------------------------------------------------------
const generateKeypointsBtn = document.getElementById("generate-keypoints-btn");
const keypointsLoading = document.getElementById("keypoints-loading");
const keypointsOutput = document.getElementById("keypoints-output");

generateKeypointsBtn.addEventListener("click", async () => {
  keypointsOutput.innerHTML = "";
  keypointsLoading.hidden = false;
  generateKeypointsBtn.disabled = true;

  try {
    const res = await fetch("/key_points", { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      keypointsOutput.innerHTML = `<li>${data.error || "Could not generate key points."}</li>`;
      return;
    }
    data.key_points.forEach((point) => {
      const li = document.createElement("li");
      li.textContent = point;
      keypointsOutput.appendChild(li);
    });
  } catch (err) {
    keypointsOutput.innerHTML = "<li>Network error while generating key points.</li>";
  } finally {
    keypointsLoading.hidden = true;
    generateKeypointsBtn.disabled = false;
  }
});

// --- Quiz -------------------------------------------------------
const generateQuizBtn = document.getElementById("generate-quiz-btn");
const quizLoading = document.getElementById("quiz-loading");
const quizError = document.getElementById("quiz-error");
const quizForm = document.getElementById("quiz-form");
const submitQuizBtn = document.getElementById("submit-quiz-btn");
const quizResults = document.getElementById("quiz-results");

let currentQuizId = null;
let currentQuestions = [];

generateQuizBtn.addEventListener("click", async () => {
  quizError.hidden = true;
  quizResults.hidden = true;
  quizForm.innerHTML = "";
  submitQuizBtn.hidden = true;
  quizLoading.hidden = false;
  generateQuizBtn.disabled = true;

  const numQuestions = document.getElementById("num-questions").value || 5;

  try {
    const res = await fetch("/generate_quiz", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ num_questions: numQuestions }),
    });
    const data = await res.json();

    if (!res.ok) {
      quizError.textContent = data.error || "Could not generate quiz.";
      quizError.hidden = false;
      return;
    }

    currentQuizId = data.quiz_id;
    currentQuestions = data.questions;
    renderQuiz(currentQuestions);
    submitQuizBtn.hidden = false;
  } catch (err) {
    quizError.textContent = "Network error while generating quiz.";
    quizError.hidden = false;
  } finally {
    quizLoading.hidden = true;
    generateQuizBtn.disabled = false;
  }
});

function renderQuiz(questions) {
  quizForm.innerHTML = "";
  questions.forEach((q, idx) => {
    const block = document.createElement("div");
    block.className = "question-block";

    const title = document.createElement("div");
    title.className = "question-title";
    title.textContent = `${idx + 1}. ${q.question}`;
    block.appendChild(title);

    q.options.forEach((opt) => {
      const label = document.createElement("label");
      label.className = "option-label";
      const input = document.createElement("input");
      input.type = "radio";
      input.name = `question-${idx}`;
      input.value = opt;
      label.appendChild(input);
      label.append(opt);
      block.appendChild(label);
    });

    quizForm.appendChild(block);
  });
}

submitQuizBtn.addEventListener("click", async () => {
  const answers = {};
  currentQuestions.forEach((_, idx) => {
    const selected = quizForm.querySelector(`input[name="question-${idx}"]:checked`);
    answers[idx] = selected ? selected.value : "";
  });

  try {
    const res = await fetch("/submit_quiz", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quiz_id: currentQuizId, answers, topic: "Uploaded Study Material" }),
    });
    const data = await res.json();

    if (!res.ok) {
      quizError.textContent = data.error || "Could not submit quiz.";
      quizError.hidden = false;
      return;
    }

    renderQuizResults(data);
    submitQuizBtn.hidden = true;
    loadDashboard();
  } catch (err) {
    quizError.textContent = "Network error while submitting quiz.";
    quizError.hidden = false;
  }
});

function renderQuizResults(data) {
  quizResults.hidden = false;
  let html = `<p class="score-summary">You scored ${data.score} / ${data.total}</p>`;
  data.results.forEach((r, idx) => {
    const tagClass = r.is_correct ? "correct" : "incorrect";
    const tagText = r.is_correct ? "Correct" : "Incorrect";
    html += `
      <div style="margin-bottom:14px;">
        <strong>${idx + 1}. ${r.question}</strong>
        <span class="tag ${tagClass}">${tagText}</span><br/>
        <span class="muted">Your answer: ${r.selected || "(no answer)"}</span><br/>
        <span class="muted">Correct answer: ${r.correct_answer}</span>
      </div>`;
  });
  quizResults.innerHTML = html;
}
