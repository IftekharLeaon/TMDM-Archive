// ============================================================
// NoteShelf — admin panel logic
// Auth gate + CRUD for semesters/subjects + file upload + materials table
// ============================================================

(function () {
  "use strict";

  // ---------- local cache ----------
  let semesters = [];
  let subjects = [];
  let materials = [];
  let selectedFile = null;

  // ---------- DOM: shell ----------
  const loginScreen = document.getElementById("loginScreen");
  const dashboard = document.getElementById("dashboard");
  const loginForm = document.getElementById("loginForm");
  const loginError = document.getElementById("loginError");
  const loginBtn = document.getElementById("loginBtn");
  const whoEmail = document.getElementById("whoEmail");
  const logoutBtn = document.getElementById("logoutBtn");
  const toastEl = document.getElementById("toast");

  function toast(msg, isError) {
    toastEl.textContent = msg;
    toastEl.className = "toast show" + (isError ? " error" : "");
    setTimeout(() => { toastEl.className = "toast"; }, 3200);
  }

  // ---------- auth ----------
  auth.onAuthStateChanged((user) => {
    if (user) {
      loginScreen.style.display = "none";
      dashboard.style.display = "block";
      whoEmail.textContent = user.email;
      loadAllData();
    } else {
      loginScreen.style.display = "flex";
      dashboard.style.display = "none";
    }
  });

  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    loginError.classList.remove("show");
    loginBtn.disabled = true;
    loginBtn.textContent = "Signing in…";
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    auth.signInWithEmailAndPassword(email, password)
      .catch((err) => {
        loginError.textContent = "Couldn't sign in — check the email and password.";
        loginError.classList.add("show");
        console.error(err);
      })
      .finally(() => {
        loginBtn.disabled = false;
        loginBtn.textContent = "Sign in";
      });
  });

  logoutBtn.addEventListener("click", () => auth.signOut());

  // ---------- nav ----------
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".admin-panel").forEach(p => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("panel-" + btn.dataset.panel).classList.add("active");
    });
  });

  // ---------- data load ----------
  async function loadAllData() {
    try {
      const [semSnap, subSnap, matSnap] = await Promise.all([
        db.collection("semesters").orderBy("order", "asc").get(),
        db.collection("subjects").orderBy("order", "asc").get(),
        db.collection("materials").orderBy("uploadedAt", "desc").get()
      ]);
      semesters = semSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      subjects = subSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      materials = matSnap.docs.map(d => ({ id: d.id, ...d.data() }));

      renderSemesterSelects();
      renderSemestersTable();
      renderSubjectsTable();
      renderMaterialsTable();
      refreshUploadSubjects();
    } catch (err) {
      console.error(err);
      toast("Couldn't load data. Check your Firestore setup.", true);
    }
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str == null ? "" : String(str);
    return div.innerHTML;
  }
  function fmtSize(bytes) {
    if (!bytes && bytes !== 0) return "—";
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  }
  function fmtDate(ts) {
    if (!ts) return "—";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }

  // ============================================================
  // SEMESTERS
  // ============================================================

  const semesterForm = document.getElementById("semesterForm");
  semesterForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("semName").value.trim();
    const order = parseInt(document.getElementById("semOrder").value, 10) || 0;
    if (!name) return;
    try {
      await db.collection("semesters").add({ name, order });
      semesterForm.reset();
      document.getElementById("semOrder").value = 1;
      toast("Semester added.");
      loadAllData();
    } catch (err) {
      console.error(err);
      toast("Couldn't add semester.", true);
    }
  });

  function renderSemestersTable() {
    const body = document.getElementById("semestersTableBody");
    if (semesters.length === 0) {
      body.innerHTML = `<tr><td colspan="4" style="text-align:center; color:var(--ink-soft);">No semesters yet — add one above.</td></tr>`;
      return;
    }
    body.innerHTML = semesters.map(sem => {
      const subjCount = subjects.filter(s => s.semesterId === sem.id).length;
      return `<tr>
        <td>${escapeHtml(sem.name)}</td>
        <td class="mono">${sem.order ?? 0}</td>
        <td><span class="pill">${subjCount} subject${subjCount === 1 ? "" : "s"}</span></td>
        <td class="row-actions">
          <button class="icon-btn" data-edit-semester="${sem.id}" title="Edit">✎</button>
          <button class="icon-btn del" data-del-semester="${sem.id}" title="Delete">🗑</button>
        </td>
      </tr>`;
    }).join("");

    body.querySelectorAll("[data-edit-semester]").forEach(b =>
      b.addEventListener("click", () => openEdit("semester", b.dataset.editSemester)));
    body.querySelectorAll("[data-del-semester]").forEach(b =>
      b.addEventListener("click", () => deleteSemester(b.dataset.delSemester)));
  }

  async function deleteSemester(id) {
    const hasSubjects = subjects.some(s => s.semesterId === id);
    if (hasSubjects) {
      toast("Remove this semester's subjects first.", true);
      return;
    }
    if (!confirm("Delete this semester? This can't be undone.")) return;
    await db.collection("semesters").doc(id).delete();
    toast("Semester deleted.");
    loadAllData();
  }

  function renderSemesterSelects() {
    const opts = semesters.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join("");
    const placeholder = semesters.length === 0 ? `<option value="">Add a semester first</option>` : `<option value="">Select semester…</option>`;
    document.getElementById("upSemester").innerHTML = placeholder + opts;
    document.getElementById("subSemester").innerHTML = placeholder + opts;
  }

  // ============================================================
  // SUBJECTS
  // ============================================================

  const subjectForm = document.getElementById("subjectForm");
  subjectForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const semesterId = document.getElementById("subSemester").value;
    const code = document.getElementById("subCode").value.trim();
    const name = document.getElementById("subName").value.trim();
    if (!semesterId || !name) { toast("Pick a semester and enter a subject name.", true); return; }
    try {
      await db.collection("subjects").add({ semesterId, code, name, order: subjects.length });
      subjectForm.reset();
      toast("Subject added.");
      loadAllData();
    } catch (err) {
      console.error(err);
      toast("Couldn't add subject.", true);
    }
  });

  function renderSubjectsTable() {
    const body = document.getElementById("subjectsTableBody");
    if (subjects.length === 0) {
      body.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--ink-soft);">No subjects yet.</td></tr>`;
      return;
    }
    body.innerHTML = subjects.map(s => {
      const sem = semesters.find(x => x.id === s.semesterId);
      const fileCount = materials.filter(m => m.subjectId === s.id).length;
      return `<tr>
        <td class="mono">${escapeHtml(s.code || "—")}</td>
        <td>${escapeHtml(s.name)}</td>
        <td>${sem ? escapeHtml(sem.name) : "<em>unassigned</em>"}</td>
        <td><span class="pill">${fileCount}</span></td>
        <td class="row-actions">
          <button class="icon-btn" data-edit-subject="${s.id}" title="Edit">✎</button>
          <button class="icon-btn del" data-del-subject="${s.id}" title="Delete">🗑</button>
        </td>
      </tr>`;
    }).join("");

    body.querySelectorAll("[data-edit-subject]").forEach(b =>
      b.addEventListener("click", () => openEdit("subject", b.dataset.editSubject)));
    body.querySelectorAll("[data-del-subject]").forEach(b =>
      b.addEventListener("click", () => deleteSubject(b.dataset.delSubject)));
  }

  async function deleteSubject(id) {
    const hasMaterials = materials.some(m => m.subjectId === id);
    if (hasMaterials) {
      toast("Remove this subject's files first.", true);
      return;
    }
    if (!confirm("Delete this subject? This can't be undone.")) return;
    await db.collection("subjects").doc(id).delete();
    toast("Subject deleted.");
    loadAllData();
  }

  // ---------- upload form: subject select filtered by semester ----------
  const upSemesterSel = document.getElementById("upSemester");
  const upSubjectSel = document.getElementById("upSubject");
  upSemesterSel.addEventListener("change", refreshUploadSubjects);

  function refreshUploadSubjects() {
    const semId = upSemesterSel.value;
    const list = subjects.filter(s => s.semesterId === semId);
    upSubjectSel.innerHTML = list.length
      ? `<option value="">Select subject…</option>` + list.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join("")
      : `<option value="">No subjects in this semester</option>`;
  }

  // ============================================================
  // UPLOAD
  // ============================================================

  const dropzone = document.getElementById("dropzone");
  const fileInput = document.getElementById("fileInput");
  const fileNameLabel = document.getElementById("fileNameLabel");
  const uploadForm = document.getElementById("uploadForm");
  const uploadBtn = document.getElementById("uploadBtn");
  const progressTrack = document.getElementById("progressTrack");
  const progressFill = document.getElementById("progressFill");

  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("dragover", (e) => { e.preventDefault(); dropzone.classList.add("drag-over"); });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("drag-over"));
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("drag-over");
    if (e.dataTransfer.files.length) setSelectedFile(e.dataTransfer.files[0]);
  });
  fileInput.addEventListener("change", () => {
    if (fileInput.files.length) setSelectedFile(fileInput.files[0]);
  });

  function setSelectedFile(file) {
    selectedFile = file;
    fileNameLabel.textContent = `${file.name} (${fmtSize(file.size)})`;
  }

  uploadForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const semesterId = document.getElementById("upSemester").value;
    const subjectId = document.getElementById("upSubject").value;
    const title = document.getElementById("upTitle").value.trim();
    const description = document.getElementById("upDesc").value.trim();
    const tags = document.getElementById("upTags").value.split(",").map(t => t.trim()).filter(Boolean);

    if (!semesterId || !subjectId) { toast("Choose a semester and subject.", true); return; }
    if (!selectedFile) { toast("Choose a file to upload.", true); return; }
    if (selectedFile.size > 30 * 1024 * 1024) { toast("File is larger than 30 MB — pick a smaller file.", true); return; }

    uploadBtn.disabled = true;
    uploadBtn.textContent = "Uploading…";
    progressTrack.classList.add("show");
    progressFill.style.width = "0%";

    const path = `materials/${semesterId}/${subjectId}/${Date.now()}_${selectedFile.name}`;
    const ref = storage.ref().child(path);
    const task = ref.put(selectedFile);

    task.on("state_changed",
      (snap) => {
        const pct = (snap.bytesTransferred / snap.totalBytes) * 100;
        progressFill.style.width = pct + "%";
      },
      (err) => {
        console.error(err);
        toast("Upload failed. Try again.", true);
        resetUploadUI();
      },
      async () => {
        try {
          const fileURL = await task.snapshot.ref.getDownloadURL();
          await db.collection("materials").add({
            semesterId, subjectId, title, description, tags,
            fileName: selectedFile.name,
            fileURL,
            fileSize: selectedFile.size,
            storagePath: path,
            uploadedAt: firebase.firestore.FieldValue.serverTimestamp()
          });
          toast("Material uploaded.");
          uploadForm.reset();
          selectedFile = null;
          fileNameLabel.textContent = "";
          loadAllData();
        } catch (err) {
          console.error(err);
          toast("Saved file but couldn't save details. Try again.", true);
        }
        resetUploadUI();
      }
    );
  });

  function resetUploadUI() {
    uploadBtn.disabled = false;
    uploadBtn.textContent = "Upload material";
    setTimeout(() => { progressTrack.classList.remove("show"); progressFill.style.width = "0%"; }, 600);
  }

  // ============================================================
  // MATERIALS TABLE
  // ============================================================

  function renderMaterialsTable() {
    const body = document.getElementById("materialsTableBody");
    if (materials.length === 0) {
      body.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--ink-soft);">No materials uploaded yet.</td></tr>`;
      return;
    }
    body.innerHTML = materials.map(m => {
      const subj = subjects.find(s => s.id === m.subjectId);
      const sem = semesters.find(s => s.id === m.semesterId);
      return `<tr>
        <td>${escapeHtml(m.title || m.fileName)}</td>
        <td>${subj ? escapeHtml(subj.name) : "<em>—</em>"}</td>
        <td>${sem ? escapeHtml(sem.name) : "<em>—</em>"}</td>
        <td class="mono">${fmtSize(m.fileSize)}</td>
        <td class="mono">${fmtDate(m.uploadedAt)}</td>
        <td class="row-actions">
          <button class="icon-btn" data-edit-material="${m.id}" title="Edit">✎</button>
          <button class="icon-btn del" data-del-material="${m.id}" title="Delete">🗑</button>
        </td>
      </tr>`;
    }).join("");

    body.querySelectorAll("[data-edit-material]").forEach(b =>
      b.addEventListener("click", () => openEdit("material", b.dataset.editMaterial)));
    body.querySelectorAll("[data-del-material]").forEach(b =>
      b.addEventListener("click", () => deleteMaterial(b.dataset.delMaterial)));
  }

  async function deleteMaterial(id) {
    const m = materials.find(x => x.id === id);
    if (!m) return;
    if (!confirm(`Delete "${m.title || m.fileName}"? This can't be undone.`)) return;
    try {
      if (m.storagePath) {
        await storage.ref().child(m.storagePath).delete().catch(() => {});
      }
      await db.collection("materials").doc(id).delete();
      toast("Material deleted.");
      loadAllData();
    } catch (err) {
      console.error(err);
      toast("Couldn't delete material.", true);
    }
  }

  // ============================================================
  // GENERIC EDIT MODAL
  // ============================================================

  const editOverlay = document.getElementById("editOverlay");
  const editModalTitle = document.getElementById("editModalTitle");
  const editFields = document.getElementById("editFields");
  const editForm = document.getElementById("editForm");
  const editClose = document.getElementById("editClose");
  const editCancel = document.getElementById("editCancel");
  let editContext = null; // { type, id }

  function openEdit(type, id) {
    editContext = { type, id };
    if (type === "semester") {
      const item = semesters.find(s => s.id === id);
      editModalTitle.textContent = "Edit semester";
      editFields.innerHTML = `
        <div class="field"><label>Name</label><input type="text" id="ef_name" value="${escapeHtml(item.name)}" required></div>
        <div class="field"><label>Display order</label><input type="number" id="ef_order" value="${item.order ?? 0}"></div>`;
    } else if (type === "subject") {
      const item = subjects.find(s => s.id === id);
      const semOpts = semesters.map(s => `<option value="${s.id}" ${s.id === item.semesterId ? "selected" : ""}>${escapeHtml(s.name)}</option>`).join("");
      editModalTitle.textContent = "Edit subject";
      editFields.innerHTML = `
        <div class="field"><label>Semester</label><select id="ef_semester">${semOpts}</select></div>
        <div class="field"><label>Code</label><input type="text" id="ef_code" value="${escapeHtml(item.code || "")}"></div>
        <div class="field"><label>Name</label><input type="text" id="ef_name" value="${escapeHtml(item.name)}" required></div>`;
    } else if (type === "material") {
      const item = materials.find(m => m.id === id);
      editModalTitle.textContent = "Edit material";
      editFields.innerHTML = `
        <div class="field"><label>Title</label><input type="text" id="ef_title" value="${escapeHtml(item.title || "")}" required></div>
        <div class="field"><label>Description</label><textarea id="ef_desc">${escapeHtml(item.description || "")}</textarea></div>
        <div class="field"><label>Tags (comma separated)</label><input type="text" id="ef_tags" value="${escapeHtml((item.tags || []).join(", "))}"></div>`;
    }
    editOverlay.style.display = "flex";
  }

  function closeEdit() {
    editOverlay.style.display = "none";
    editContext = null;
  }
  editClose.addEventListener("click", closeEdit);
  editCancel.addEventListener("click", closeEdit);
  editOverlay.addEventListener("click", (e) => { if (e.target === editOverlay) closeEdit(); });

  editForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!editContext) return;
    const { type, id } = editContext;
    try {
      if (type === "semester") {
        await db.collection("semesters").doc(id).update({
          name: document.getElementById("ef_name").value.trim(),
          order: parseInt(document.getElementById("ef_order").value, 10) || 0
        });
      } else if (type === "subject") {
        await db.collection("subjects").doc(id).update({
          semesterId: document.getElementById("ef_semester").value,
          code: document.getElementById("ef_code").value.trim(),
          name: document.getElementById("ef_name").value.trim()
        });
      } else if (type === "material") {
        await db.collection("materials").doc(id).update({
          title: document.getElementById("ef_title").value.trim(),
          description: document.getElementById("ef_desc").value.trim(),
          tags: document.getElementById("ef_tags").value.split(",").map(t => t.trim()).filter(Boolean)
        });
      }
      toast("Saved.");
      closeEdit();
      loadAllData();
    } catch (err) {
      console.error(err);
      toast("Couldn't save changes.", true);
    }
  });

})();
