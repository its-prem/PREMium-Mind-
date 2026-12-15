/* === VARIABLES (Dark mode ke liye bas inhe change karein) === */
:root {
  --st-bg-card: #ffffff;
  --st-bg-soft: #f8fafc;
  --st-bg-hover: #f1f5f9;
  --st-border: #e2e8f0;
  --st-border-hover: #cbd5e1;
  --st-text: #0f172a;
  --st-muted: #64748b;
  --st-primary: #2563eb;
  --st-primary-soft: rgba(37, 99, 235, 0.1);
  --st-ok: #059669;
  --st-ok-bg: #ecfdf5;
  --st-warn: #d97706;
  --st-warn-bg: #fffbeb;
  --st-bad: #dc2626;
  --st-bad-bg: #fef2f2;
  --st-radius: 14px;
  --st-ease: cubic-bezier(0.22, 1, 0.36, 1);
}

/* === PAGE HEADER & TOOLBAR === */
.st-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.st-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: var(--st-bg-card);
  padding: 14px 16px;
  border-radius: var(--st-radius);
  border: 1px solid var(--st-border);
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.03);
}

.st-search-wrap {
  position: relative;
  flex: 1 1 260px;
  display: flex;
  align-items: center;
}

.st-search-wrap .adm-input {
  width: 100%;
  padding: 10px 36px 10px 14px;
  border-radius: 10px;
  border: 1px solid var(--st-border);
  background: var(--st-bg-soft);
  transition: all 0.25s var(--st-ease);
}

.st-search-wrap .adm-input:focus {
  background: #fff;
  border-color: var(--st-primary);
  box-shadow: 0 0 0 3px var(--st-primary-soft);
  outline: none;
}

.st-clear-btn {
  position: absolute;
  right: 10px;
  background: transparent;
  border: none;
  color: var(--st-muted);
  font-size: 1.1rem;
  cursor: pointer;
  line-height: 1;
  padding: 4px;
  border-radius: 6px;
  transition: color 0.2s, background 0.2s;
}

.st-clear-btn:hover {
  color: var(--st-text);
  background: var(--st-bg-hover);
}

.st-header-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.st-count-pill {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--st-muted);
  background: var(--st-bg-soft);
  border: 1px solid var(--st-border);
  padding: 6px 12px;
  border-radius: 999px;
}

/* === LIVE ONLINE BUTTON WITH PULSE === */
.st-online-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 1px solid rgba(5, 150, 105, 0.25);
  background: var(--st-ok-bg);
  color: var(--st-ok);
  font-weight: 600;
  font-size: 0.82rem;
  padding: 6px 13px;
  border-radius: 999px;
  cursor: pointer;
  transition: transform 0.2s var(--st-ease), box-shadow 0.2s var(--st-ease);
}

.st-online-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(5, 150, 105, 0.16);
}

.st-online-btn:active {
  transform: scale(0.97);
}

.st-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--st-ok);
  position: relative;
}

.st-dot::after {
  content: '';
  position: absolute;
  inset: -3px;
  border-radius: 50%;
  background: var(--st-ok);
  opacity: 0.45;
  animation: st-pulse 1.8s infinite ease-out;
}

@keyframes st-pulse {
  0% { transform: scale(0.8); opacity: 0.6; }
  100% { transform: scale(2.1); opacity: 0; }
}

/* === STUDENT CARDS GRID === */
.st-page .adm-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
  gap: 16px;
}

.st-card {
  background: var(--st-bg-card);
  border: 1px solid var(--st-border);
  border-radius: var(--st-radius);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  transition: transform 0.28s var(--st-ease), box-shadow 0.28s var(--st-ease), border-color 0.28s;
  animation: st-fadeUp 0.35s var(--st-ease) both;
}

.st-card:hover {
  transform: translateY(-3px);
  border-color: var(--st-border-hover);
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.07);
}

@keyframes st-fadeUp {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}

.st-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.st-user-info {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.st-avatar {
  width: 42px;
  height: 42px;
  flex-shrink: 0;
  border-radius: 12px;
  display: grid;
  place-items: center;
  font-weight: 700;
  font-size: 1rem;
  color: var(--st-primary);
  background: linear-gradient(135deg, #eff6ff, #dbeafe);
  border: 1px solid rgba(37, 99, 235, 0.15);
}

.st-name {
  font-weight: 700;
  font-size: 0.98rem;
  color: var(--st-text);
  display: block;
}

.st-email {
  font-size: 0.82rem;
  color: var(--st-muted);
  display: block;
}

.st-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  font-size: 0.8rem;
  color: var(--st-muted);
  background: var(--st-bg-soft);
  padding: 9px 12px;
  border-radius: 10px;
}

.st-seen-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 0.8rem;
}

.st-card-foot {
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid var(--st-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.st-owns {
  font-size: 0.84rem;
  color: var(--st-muted);
}

.st-owns b {
  color: var(--st-text);
}

.st-manage-btn {
  padding: 7px 14px;
  border-radius: 9px;
  font-weight: 600;
  transition: transform 0.2s var(--st-ease), background 0.2s, box-shadow 0.2s;
}

.st-manage-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 10px rgba(15, 23, 42, 0.1);
}

.st-manage-btn:active {
  transform: scale(0.96);
}

/* === PAGINATION === */
.st-page .adm-pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 8px 0;
}

/* === MODAL ENHANCEMENTS === */
.st-modal-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.st-modal-sub {
  font-size: 0.84rem;
  color: var(--st-muted);
  margin-top: -6px;
}

.st-section {
  background: var(--st-bg-soft);
  border: 1px solid var(--st-border);
  border-radius: 12px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.st-section-title {
  font-size: 0.76rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--st-muted);
}

.st-course-list {
  max-height: 42vh;
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-right: 4px;
}

/* Custom sleek scrollbar */
.st-course-list::-webkit-scrollbar {
  width: 6px;
}
.st-course-list::-webkit-scrollbar-thumb {
  background: #cbd5e1;
  border-radius: 999px;
}
.st-course-list::-webkit-scrollbar-track {
  background: transparent;
}

.st-course-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  background: var(--st-bg-card);
  border: 1px solid var(--st-border);
  border-radius: 10px;
  transition: border-color 0.2s, background 0.2s;
}

.st-course-row:hover {
  border-color: var(--st-border-hover);
  background: #fdfeff;
}

.st-course-info {
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 0.9rem;
  font-weight: 500;
}

.st-switches {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

.st-switch-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.78rem;
  color: var(--st-muted);
}

.st-danger-zone {
  margin-top: 4px;
  padding-top: 14px;
  border-top: 1px dashed rgba(220, 38, 38, 0.3);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.st-online-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--st-border);
  background: var(--st-bg-soft);
  margin-bottom: 8px;
  transition: background 0.2s, border-color 0.2s;
}

.st-online-row:hover {
  background: var(--st-bg-card);
  border-color: var(--st-border-hover);
}

/* === RESPONSIVE === */
@media (max-width: 600px) {
  .st-header {
    padding: 12px;
  }
  .st-page .adm-cards {
    grid-template-columns: 1fr;
  }
  .st-course-row {
    flex-direction: column;
    align-items: flex-start;
  }
  .st-switches {
    width: 100%;
    justify-content: flex-end;
    padding-top: 6px;
    border-top: 1px solid var(--st-bg-hover);
  }
  .st-danger-zone {
    flex-direction: column;
    align-items: stretch;
  }
}
