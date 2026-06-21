// ============================================================
// NoteShelf — public site logic
// Reads semesters → subjects → materials from Firestore and
// renders the drawer / index-card / checkout-slip browsing UI.
// ============================================================

(function () {
  "use strict";

  // ---------- local cache ----------
  let semesters = [];   // [{id, name, order}]
  let subjects = [];    // [{id, name, code, semesterId, order}]
  let materials = [];   // [{id, title, description, subjectId, semesterId, fileName, fileURL, fileSize, uploadedAt, tags}]
  let activeSemesterId = null;

  // ---------- DOM ----------
  const drawerTabsEl = document.getElementById("drawerTabs");
  const cardGridEl = document.getElementById("cardGrid");
  const sectionLabelEl = document.getElementById("sectionLabel");
  const searchInput = document.getElementById("searchInput");
  const modalOverlay = document.getElementById("modalOverlay");
  const modalCode = document.getElementById("modalCode");
  const modalTitle = document.getElementById("modalTitle");
  const slipList = document.getElementById("slipList");
  const modalClose = document.getElementById("modalClose");

  // ---------- helpers ----------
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

  function fileExt(name) {
    if (!name) return "FILE";
    const parts = name.split(".");
    return parts.length > 1 ? parts.pop().toUpperCase().slice(0, 4) : "FILE";
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str == null ? "" : String(str);
    return div.innerHTML;
  }

  function showSkeletons() {
    drawerTabsEl.innerHTML = `<div class="skeleton" style="width:140px;height:54px;"></div>
      <div class="skeleton" style="width:140px;height:54px;"></div>
      <div class="skeleton" style="width:140px;height:54px;"></div>`;
    cardGridEl.innerHTML = `<div class="skeleton" style="height:130px;"></div>
      <div class="skeleton" style="height:130px;"></div>
      <div class="skeleton" style="height:130px;"></div>`;
  }

  // ---------- data load ----------
  async function loadAll() {
    showSkeletons();
    try {
      const [semSnap, subSnap, matSnap] = await Promise.all([
        db.collection("semesters").orderBy("order", "asc").get(),
        db.collection("subjects").orderBy("order", "asc").get(),
        db.collection("materials").orderBy("uploadedAt", "desc").get()
      ]);

      semesters = semSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      subjects = subSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      materials = matSnap.docs.map(d => ({ id: d.id, ...d.data() }));

      if (semesters.length === 0) {
        renderNoData();
        return;
      }

      activeSemesterId = semesters[0].id;
      renderDrawerTabs();
      renderCardGrid();
    } catch (err) {
      console.error(err);
      cardGridEl.innerHTML = `<div class="empty-state"><div class="glyph">⚠</div>
        <p>Couldn't load materials right now. Check your connection and try again.</p></div>`;
      drawerTabsEl.innerHTML = "";
    }
  }

  function renderNoData() {
    drawerTabsEl.innerHTML = "";
    cardGridEl.innerHTML = `<div class="empty-state"><div class="glyph">🗄</div>
      <p>No materials uploaded yet. Once an admin adds a semester and uploads files, they'll show up here.</p></div>`;
  }

  // ---------- rendering: drawer tabs (semesters) ----------
  function renderDrawerTabs() {
    drawerTabsEl.innerHTML = semesters.map(sem => {
      const subjCount = subjects.filter(s => s.semesterId === sem.id).length;
      const active = sem.id === activeSemesterId ? "active" : "";
      return `<button class="drawer-tab ${active}" data-id="${sem.id}">
        ${escapeHtml(sem.name)}
        <span class="count">${subjCount} subject${subjCount === 1 ? "" : "s"}</span>
      </button>`;
    }).join("");

    drawerTabsEl.querySelectorAll(".drawer-tab").forEach(btn => {
      btn.addEventListener("click", () => {
        activeSemesterId = btn.dataset.id;
        searchInput.value = "";
        renderDrawerTabs();
        renderCardGrid();
      });
    });
  }

  // ---------- rendering: index cards (subjects) ----------
  function renderCardGrid() {
    const query = searchInput.value.trim().toLowerCase();

    let list;
    if (query) {
      sectionLabelEl.textContent = `Results for "${searchInput.value.trim()}"`;
      list = subjects.filter(s => {
        const inSubject = (s.name || "").toLowerCase().includes(query) || (s.code || "").toLowerCase().includes(query);
        const inMaterials = materials.some(m => m.subjectId === s.id &&
          ((m.title || "").toLowerCase().includes(query) || (m.tags || []).some(t => t.toLowerCase().includes(query))));
        return inSubject || inMaterials;
      });
    } else {
      const sem = semesters.find(s => s.id === activeSemesterId);
      sectionLabelEl.textContent = sem ? sem.name : "Subjects";
      list = subjects.filter(s => s.semesterId === activeSemesterId);
    }

    if (list.length === 0) {
      cardGridEl.innerHTML = `<div class="empty-state"><div class="glyph">📂</div>
        <p>${query ? "No subjects or files match your search." : "No subjects added to this semester yet."}</p></div>`;
      return;
    }

    cardGridEl.innerHTML = list.map(s => {
      const count = materials.filter(m => m.subjectId === s.id).length;
      const semName = query ? (semesters.find(x => x.id === s.semesterId) || {}).name : null;
      return `<button class="index-card" data-id="${s.id}">
        <span class="code">${escapeHtml(s.code || "GEN")}${semName ? " · " + escapeHtml(semName) : ""}</span>
        <h3>${escapeHtml(s.name)}</h3>
        <span class="meta"><span>${count} file${count === 1 ? "" : "s"}</span><span class="open">Open →</span></span>
      </button>`;
    }).join("");

    cardGridEl.querySelectorAll(".index-card").forEach(card => {
      card.addEventListener("click", () => openSubjectModal(card.dataset.id));
    });
  }

  // ---------- rendering: modal (materials / checkout slips) ----------
  function openSubjectModal(subjectId) {
    const subject = subjects.find(s => s.id === subjectId);
    if (!subject) return;

    modalCode.textContent = subject.code || "GEN";
    modalTitle.textContent = subject.name;

    const files = materials.filter(m => m.subjectId === subjectId);

    if (files.length === 0) {
      slipList.innerHTML = `<div class="empty-state"><div class="glyph">📭</div><p>No files uploaded for this subject yet.</p></div>`;
    } else {
      slipList.innerHTML = files.map(m => `
        <div class="slip">
          <div class="slip-icon">${fileExt(m.fileName)}</div>
          <div class="slip-info">
            <div class="name">${escapeHtml(m.title || m.fileName)}</div>
            ${m.description ? `<div class="desc">${escapeHtml(m.description)}</div>` : ""}
            <div class="sub-meta">${fmtSize(m.fileSize)} · added ${fmtDate(m.uploadedAt)}</div>
          </div>
          <a class="stamp-btn" href="${m.fileURL}" target="_blank" rel="noopener noreferrer" download>
            ⬇ Get
          </a>
        </div>
      `).join("");
    }

    modalOverlay.classList.add("show");
    modalOverlay.style.display = "flex";
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    modalOverlay.style.display = "none";
    document.body.style.overflow = "";
  }

  modalClose.addEventListener("click", closeModal);
  modalOverlay.addEventListener("click", (e) => {
    if (e.target === modalOverlay) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });

  // ---------- search ----------
  let searchDebounce;
  searchInput.addEventListener("input", () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(renderCardGrid, 150);
  });

  // ---------- init ----------
  loadAll();
})();
