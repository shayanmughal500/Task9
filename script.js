/**
 * ════════════════════════════════════════════════
 *  STUDENT REGISTRATION SYSTEM — script.js
 *  Features:
 *    - Full form validation with real-time feedback
 *    - Add / Edit / Delete student records
 *    - Search / filter table
 *    - Sort columns (name, email, course)
 *    - Duplicate email detection
 *    - Toast notifications
 *    - Confirm-before-delete modal
 *    - LocalStorage persistence
 *    - Record counter (header + badge)
 * ════════════════════════════════════════════════
 */

'use strict';

/* ────────────────────────────────────────────────
   STATE
──────────────────────────────────────────────── */
let students      = [];        // master array of student objects
let editingId     = null;      // id of record currently being edited
let deleteTargetId = null;     // id queued for deletion
let sortState     = { col: null, dir: 'asc' }; // current sort column + direction
let nextId        = 1;         // auto-increment id

/* ────────────────────────────────────────────────
   DOM REFERENCES
──────────────────────────────────────────────── */
const form          = document.getElementById('registrationForm');
const fFullName     = document.getElementById('fullName');
const fEmail        = document.getElementById('email');
const fPhone        = document.getElementById('phone');
const fCourse       = document.getElementById('course');
const submitBtn     = document.getElementById('submitBtn');
const submitText    = document.getElementById('submitText');
const submitIcon    = document.getElementById('submitIcon');
const cancelEditBtn = document.getElementById('cancelEditBtn');
const formCard      = document.querySelector('.form-card');
const formTitle     = document.getElementById('formTitle');
const formSubtitle  = document.getElementById('formSubtitle');
const formTitleIcon = document.getElementById('formTitleIcon');

const tableSection  = document.getElementById('tableSection');
const tableBody     = document.getElementById('tableBody');
const tableWrap     = document.getElementById('tableWrap');
const emptyState    = document.getElementById('emptyState');
const recordBadge   = document.getElementById('recordBadge');
const totalCount    = document.getElementById('totalCount');
const searchInput   = document.getElementById('searchInput');

const confirmOverlay    = document.getElementById('confirmOverlay');
const confirmDeleteBtn  = document.getElementById('confirmDeleteBtn');
const confirmTitle      = document.querySelector('.confirm-box h4');
const confirmMessage    = document.querySelector('.confirm-box p');
const heroCount         = document.getElementById('heroCount');

/* ────────────────────────────────────────────────
   INIT — load from localStorage
──────────────────────────────────────────────── */
(function init() {
  const saved = localStorage.getItem('srs_students');
  if (saved) {
    students = JSON.parse(saved);
    // Ensure nextId is always higher than any existing id
    students.forEach(s => { if (s.id >= nextId) nextId = s.id + 1; });
  }
  renderTable();
  setupLiveValidation();
})();

/* ────────────────────────────────────────────────
   PERSISTENCE
──────────────────────────────────────────────── */
function saveToStorage() {
  localStorage.setItem('srs_students', JSON.stringify(students));
}

/* ────────────────────────────────────────────────
   VALIDATION RULES
──────────────────────────────────────────────── */
const RULES = {
  name: {
    test : (v) => /^[a-zA-Z\s\u0600-\u06FF]{3,60}$/.test(v.trim()),
    msg  : 'Name must be 3–60 characters (letters only)',
  },
  email: {
    test : (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()),
    msg  : 'Please enter a valid email address',
  },
  phone: {
    test : (v) => /^\+?[\d\s\-]{10,15}$/.test(v.trim()),
    msg  : 'Phone must be 10–15 digits (+ allowed)',
  },
  course: {
    test : (v) => v !== '',
    msg  : 'Please select a course',
  },
};

/**
 * Validate a single field.
 * @param {string} field  - 'name' | 'email' | 'phone' | 'course'
 * @param {string} value  - current field value
 * @param {boolean} showUI - update DOM error/valid classes
 * @returns {boolean}
 */
function validateField(field, value, showUI = true) {
  const rule   = RULES[field];
  const valid  = rule.test(value);
  if (!showUI) return valid;

  const fg  = document.getElementById(`fg-${field}`);
  const err = document.getElementById(`err-${field}`);

  fg.classList.remove('valid', 'error');
  err.textContent = '';

  if (!valid && value.trim() !== '') {
    fg.classList.add('error');
    err.textContent = rule.msg;
  } else if (valid) {
    fg.classList.add('valid');
  }

  return valid;
}

/**
 * Validate the entire form.
 * @returns {boolean} true if all fields are valid
 */
function validateForm() {
  const name   = fFullName.value;
  const email  = fEmail.value;
  const phone  = fPhone.value;
  const course = fCourse.value;

  const v1 = validateField('name',   name,   true);
  const v2 = validateField('email',  email,  true);
  const v3 = validateField('phone',  phone,  true);
  const v4 = validateField('course', course, true);

  // Force-show errors for empty required fields
  const fields = [
    { key: 'name',   val: name,   el: fFullName },
    { key: 'email',  val: email,  el: fEmail },
    { key: 'phone',  val: phone,  el: fPhone },
    { key: 'course', val: course, el: fCourse },
  ];

  fields.forEach(({ key, val }) => {
    if (val.trim() === '' || val === '') {
      const fg  = document.getElementById(`fg-${key}`);
      const err = document.getElementById(`err-${key}`);
      fg.classList.remove('valid');
      fg.classList.add('error');
      err.textContent = RULES[key].msg;
    }
  });

  return v1 && v2 && v3 && v4;
}

/* ────────────────────────────────────────────────
   LIVE VALIDATION (on input / change)
──────────────────────────────────────────────── */
function setupLiveValidation() {
  fFullName.addEventListener('input',  () => validateField('name',   fFullName.value));
  fEmail.addEventListener('input',     () => validateField('email',  fEmail.value));
  fPhone.addEventListener('input',     () => validateField('phone',  fPhone.value));
  fCourse.addEventListener('change',   () => validateField('course', fCourse.value));
}

/* ────────────────────────────────────────────────
   FORM SUBMIT
──────────────────────────────────────────────── */
form.addEventListener('submit', function (e) {
  e.preventDefault();

  if (!validateForm()) {
    showToast('Please fix the errors before submitting.', 'error');
    return;
  }

  const name   = fFullName.value.trim();
  const email  = fEmail.value.trim().toLowerCase();
  const phone  = fPhone.value.trim();
  const course = fCourse.value;

  // Duplicate email check (skip own record when editing)
  const duplicate = students.find(s =>
    s.email.toLowerCase() === email && s.id !== editingId
  );

  if (duplicate) {
    const fg  = document.getElementById('fg-email');
    const err = document.getElementById('err-email');
    fg.classList.remove('valid');
    fg.classList.add('error');
    err.textContent = 'This email is already registered.';
    showToast('Duplicate email detected.', 'error');
    return;
  }

  if (editingId !== null) {
    // ── UPDATE existing record ──
    const idx = students.findIndex(s => s.id === editingId);
    if (idx !== -1) {
      students[idx] = { ...students[idx], name, email, phone, course };
      showToast(`"${name}" updated successfully!`, 'success');
    }
    cancelEdit();
  } else {
    // ── ADD new record ──
    const student = {
      id      : nextId++,
      name,
      email,
      phone,
      course,
      dateAdded: new Date().toLocaleDateString('en-GB', {
        day: '2-digit', month: 'short', year: 'numeric',
      }),
    };
    students.push(student);
    showToast(`"${name}" registered successfully!`, 'success');
  }

  saveToStorage();
  renderTable();
  resetForm();
});

/* ────────────────────────────────────────────────
   RESET FORM
──────────────────────────────────────────────── */
function resetForm() {
  form.reset();
  ['name', 'email', 'phone', 'course'].forEach(field => {
    const fg  = document.getElementById(`fg-${field}`);
    const err = document.getElementById(`err-${field}`);
    fg.classList.remove('valid', 'error');
    err.textContent = '';
  });
}

function handleReset() {
  if (editingId !== null) cancelEdit();
  else resetForm();
}

/* ────────────────────────────────────────────────
   EDIT RECORD
──────────────────────────────────────────────── */
function editRecord(id) {
  const student = students.find(s => s.id === id);
  if (!student) return;

  editingId = id;

  // Populate form
  fFullName.value = student.name;
  fEmail.value    = student.email;
  fPhone.value    = student.phone;
  fCourse.value   = student.course;

  // Run validation to show green valid states
  ['name', 'email', 'phone', 'course'].forEach(f => {
    const val = f === 'name'   ? student.name
              : f === 'email'  ? student.email
              : f === 'phone'  ? student.phone
              : student.course;
    validateField(f, val, true);
  });

  // Switch UI to edit mode
  formCard.classList.add('edit-mode');
  formTitle.textContent    = 'Edit Student Record';
  formSubtitle.textContent = `Editing: ${student.name}`;
  formTitleIcon.querySelector('i').className = 'bi bi-pencil-fill';
  submitText.textContent   = 'Save Changes';
  submitIcon.className     = 'bi bi-check-lg';
  cancelEditBtn.classList.remove('d-none');

  // Scroll to form
  document.querySelector('.form-section').scrollIntoView({ behavior: 'smooth', block: 'start' });

  // Highlight editing row in table
  document.querySelectorAll('#tableBody tr').forEach(tr => {
    tr.classList.toggle('row-highlight', parseInt(tr.dataset.id) === id);
  });
}

/* ────────────────────────────────────────────────
   CANCEL EDIT
──────────────────────────────────────────────── */
function cancelEdit() {
  editingId = null;

  // Restore form UI
  formCard.classList.remove('edit-mode');
  formTitle.textContent    = 'Register New Student';
  formSubtitle.textContent = 'Fill in the details below to add a student record';
  formTitleIcon.querySelector('i').className = 'bi bi-person-plus-fill';
  submitText.textContent   = 'Register Student';
  submitIcon.className     = 'bi bi-person-check-fill';
  cancelEditBtn.classList.add('d-none');

  resetForm();

  // Remove row highlight
  document.querySelectorAll('#tableBody tr').forEach(tr => {
    tr.classList.remove('row-highlight');
  });
}

/* ────────────────────────────────────────────────
   CONFIRM MODAL HELPERS
──────────────────────────────────────────────── */
function setConfirmModal(title, message) {
  confirmTitle.textContent   = title;
  confirmMessage.textContent = message;
}

function resetConfirmModal() {
  setConfirmModal(
    'Delete Record?',
    'This action cannot be undone. The student record will be permanently removed.'
  );
}

/* ────────────────────────────────────────────────
   DELETE RECORD — with confirmation modal
──────────────────────────────────────────────── */
function deleteRecord(id) {
  deleteTargetId = id;
  resetConfirmModal();
  confirmOverlay.classList.add('active');

  confirmDeleteBtn.onclick = function () {
    const idx = students.findIndex(s => s.id === deleteTargetId);
    if (idx !== -1) {
      const name = students[idx].name;
      students.splice(idx, 1);
      saveToStorage();
      renderTable();
      showToast(`"${name}" has been deleted.`, 'warning');
    }
    closeConfirm();

    // If we were editing the deleted record, cancel edit
    if (editingId === deleteTargetId) cancelEdit();
  };
}

function closeConfirm() {
  confirmOverlay.classList.remove('active');
  deleteTargetId = null;
  resetConfirmModal();
}

// Close modal on overlay click
confirmOverlay.addEventListener('click', function (e) {
  if (e.target === confirmOverlay) closeConfirm();
});

/* ────────────────────────────────────────────────
   CLEAR ALL RECORDS
──────────────────────────────────────────────── */
function clearAllRecords() {
  if (students.length === 0) {
    showToast('No records to clear.', 'info');
    return;
  }

  deleteTargetId = 'ALL';
  setConfirmModal(
    'Clear All Records?',
    `This will permanently remove all ${students.length} student record${students.length !== 1 ? 's' : ''}.`
  );
  confirmOverlay.classList.add('active');

  confirmDeleteBtn.onclick = function () {
    students = [];
    nextId   = 1;
    saveToStorage();
    renderTable();
    cancelEdit();
    showToast('All records cleared.', 'warning');
    closeConfirm();
  };
}

/* ────────────────────────────────────────────────
   SEARCH / FILTER TABLE
──────────────────────────────────────────────── */
function filterTable() {
  const q = searchInput.value.toLowerCase().trim();
  renderTable(q);
}

/* ────────────────────────────────────────────────
   SORT TABLE
──────────────────────────────────────────────── */
function sortTable(col) {
  if (sortState.col === col) {
    sortState.dir = sortState.dir === 'asc' ? 'desc' : 'asc';
  } else {
    sortState.col = col;
    sortState.dir = 'asc';
  }

  // Update header icons
  document.querySelectorAll('.students-table th.sortable').forEach(th => {
    th.classList.remove('sort-asc', 'sort-desc');
    if (th.dataset.col === col) {
      th.classList.add(sortState.dir === 'asc' ? 'sort-asc' : 'sort-desc');
    }
  });

  renderTable(searchInput.value.toLowerCase().trim());
}

/* ────────────────────────────────────────────────
   RENDER TABLE
──────────────────────────────────────────────── */
function renderTable(query = '') {
  // 1. Filter
  let list = students.filter(s => {
    if (!query) return true;
    return (
      s.name.toLowerCase().includes(query)   ||
      s.email.toLowerCase().includes(query)  ||
      s.phone.toLowerCase().includes(query)  ||
      s.course.toLowerCase().includes(query)
    );
  });

  // 2. Sort
  if (sortState.col) {
    list = [...list].sort((a, b) => {
      const va = a[sortState.col].toLowerCase();
      const vb = b[sortState.col].toLowerCase();
      return sortState.dir === 'asc'
        ? va.localeCompare(vb)
        : vb.localeCompare(va);
    });
  }

  // 3. Update counters
  updateCounters(students.length);

  // 4. Toggle empty state vs table
  if (students.length === 0) {
    emptyState.style.display = 'block';
    tableWrap.style.display  = 'none';
    return;
  }

  emptyState.style.display = 'none';
  tableWrap.style.display  = 'block';

  // 5. Build rows
  if (list.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align:center;padding:40px;color:var(--text-muted);font-size:.88rem;">
          <i class="bi bi-search" style="font-size:1.5rem;display:block;margin-bottom:8px;opacity:.4"></i>
          No results found for "<strong>${escapeHTML(query)}</strong>"
        </td>
      </tr>`;
    return;
  }

  tableBody.innerHTML = list.map((s, idx) => `
    <tr data-id="${s.id}" class="${s.id === editingId ? 'row-highlight' : ''}">
      <td class="td-num">${idx + 1}</td>
      <td>
        <div class="td-name">
          <div class="avatar-chip">${getInitials(s.name)}</div>
          <span class="name-text">${escapeHTML(s.name)}</span>
        </div>
      </td>
      <td><span class="email-text">${escapeHTML(s.email)}</span></td>
      <td><span class="phone-text">${escapeHTML(s.phone)}</span></td>
      <td>
        <span class="course-badge ${getCourseBadgeClass(s.course)}">
          ${escapeHTML(s.course)}
        </span>
      </td>
      <td><span class="date-text">${s.dateAdded}</span></td>
      <td>
        <div class="actions-cell">
          <button
            class="btn-edit"
            title="Edit record"
            onclick="editRecord(${s.id})"
          ><i class="bi bi-pencil-fill"></i></button>
          <button
            class="btn-delete"
            title="Delete record"
            onclick="deleteRecord(${s.id})"
          ><i class="bi bi-trash3-fill"></i></button>
        </div>
      </td>
    </tr>
  `).join('');
}

/* ────────────────────────────────────────────────
   COUNTER UPDATES
──────────────────────────────────────────────── */
function updateCounters(count) {
  totalCount.textContent  = count;
  recordBadge.textContent = `${count} record${count !== 1 ? 's' : ''}`;
  if (heroCount) heroCount.textContent = count;
}

/* ────────────────────────────────────────────────
   HELPERS
──────────────────────────────────────────────── */

/** Escape user input to prevent XSS */
function escapeHTML(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

/** Get 1–2 letter initials from full name */
function getInitials(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Map course name to a CSS badge class */
function getCourseBadgeClass(course) {
  const map = {
    'Web Development'       : 'badge-web',
    'Mobile App Development': 'badge-mobile',
    'Data Science & AI'     : 'badge-data',
    'Cybersecurity'         : 'badge-cyber',
    'Cloud Computing'       : 'badge-cloud',
    'UI/UX Design'          : 'badge-design',
    'DevOps Engineering'    : 'badge-devops',
    'Blockchain Development': 'badge-blockchain',
  };
  return map[course] || 'badge-default';
}

/* ────────────────────────────────────────────────
   TOAST NOTIFICATION
──────────────────────────────────────────────── */
const TOAST_ICONS = {
  success : 'bi-check-circle-fill',
  error   : 'bi-x-circle-fill',
  warning : 'bi-exclamation-circle-fill',
  info    : 'bi-info-circle-fill',
};

/**
 * Display a toast notification.
 * @param {string} message
 * @param {'success'|'error'|'warning'|'info'} type
 * @param {number} duration  ms before auto-dismiss (default 3500)
 */
function showToast(message, type = 'info', duration = 3500) {
  const container = document.getElementById('toastContainer');
  const toast     = document.createElement('div');
  toast.className = `toast-msg toast-${type}`;
  toast.innerHTML = `
    <i class="bi ${TOAST_ICONS[type]} toast-icon"></i>
    <span>${escapeHTML(message)}</span>
  `;
  container.appendChild(toast);

  // Auto-dismiss
  setTimeout(() => {
    toast.classList.add('toast-exit');
    toast.addEventListener('animationend', () => toast.remove(), { once: true });
  }, duration);
}

/* ────────────────────────────────────────────────
   KEYBOARD SHORTCUTS
──────────────────────────────────────────────── */
document.addEventListener('keydown', function (e) {
  // Escape — cancel edit or close modal
  if (e.key === 'Escape') {
    if (confirmOverlay.classList.contains('active')) {
      closeConfirm();
    } else if (editingId !== null) {
      cancelEdit();
    }
  }
});

/* ────────────────────────────────────────────────
   EXPOSE GLOBALS (called from HTML onclick attrs)
──────────────────────────────────────────────── */
window.editRecord      = editRecord;
window.deleteRecord    = deleteRecord;
window.closeConfirm    = closeConfirm;
window.cancelEdit      = cancelEdit;
window.resetForm       = resetForm;
window.handleReset     = handleReset;
window.filterTable     = filterTable;
window.sortTable       = sortTable;
window.clearAllRecords = clearAllRecords;
