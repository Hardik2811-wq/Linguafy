import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Compass,
  Info,
  LayoutDashboard,
  Lock,
  LogOut,
  MessagesSquare,
  PenLine,
  SlidersHorizontal,
  Timer,
  User,
  X,
} from 'lucide-react';
import BrandMark from './BrandMark.jsx';

export const MODULES = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'placement', label: 'Placement', icon: Compass },
  { id: 'writing', label: 'Writing', icon: PenLine },
  { id: 'grammar', label: 'Grammar', icon: SlidersHorizontal },
  { id: 'vocabulary', label: 'Vocabulary', icon: BookOpen },
  { id: 'exam', label: 'Exam prep', icon: Timer },
  { id: 'roleplay', label: 'Roleplay', icon: MessagesSquare },
];

export default function WorkspaceShell({
  user,
  activeView,
  onNavigate,
  needsPlacement,
  onSignOut,
  toast,
  onDismissToast,
  children,
}) {
  const currentModule = MODULES.find((mod) => mod.id === activeView) || MODULES[0];

  const handleSelect = (modId) => {
    onNavigate(modId);
  };

  const ToastIcon =
    toast?.tone === 'success'
      ? CheckCircle2
      : toast?.tone === 'warning' || toast?.tone === 'error'
      ? AlertTriangle
      : Info;

  return (
    <div className="app-shell">
      <aside className="side-rail">
        <a
          href="#workspace-top"
          className="rail-brand"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(needsPlacement ? 'placement' : 'overview');
          }}
        >
          <BrandMark />
          <span>Linguafy</span>
        </a>

        <nav className="rail-nav" aria-label="Workspace modules">
          {MODULES.map((mod) => {
            const Icon = mod.icon;
            const locked = needsPlacement && mod.id !== 'placement';
            const isActive = activeView === mod.id;

            return (
              <button
                key={mod.id}
                type="button"
                className={`rail-item${isActive ? ' is-active' : ''}${locked ? ' is-locked' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                aria-label={
                  locked
                    ? `${mod.label}, locked until placement diagnostic completes`
                    : mod.label
                }
                title={locked ? 'Complete placement diagnostic to open' : mod.label}
                onClick={() => handleSelect(mod.id)}
              >
                <span className="rail-item__lead">
                  <Icon size={18} aria-hidden="true" />
                  <span>{mod.label}</span>
                </span>
                {locked && (
                  <span className="rail-item__lock" aria-hidden="true">
                    <Lock size={12} />
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {needsPlacement && (
          <div className="rail-lock-note" role="status">
            <strong>Diagnostic required</strong>
            <span>
              Complete your 30-question placement test to calibrate your CEFR level and open all
              seven training studios.
            </span>
            {activeView !== 'placement' && (
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => onNavigate('placement')}
              >
                Open placement
              </button>
            )}
          </div>
        )}
      </aside>

      <div className="app-main" id="workspace-top">
        <header className="topbar">
          <div className="topbar__group">
            <strong>{currentModule.label}</strong>
          </div>

          <div className="topbar__group">
            <span className="pill-tab topbar__user" aria-label={`Signed in as ${user?.name || 'Learner'}`}>
              <User size={15} aria-hidden="true" />
              <span>{user?.name || 'Learner'}</span>
            </span>
            {needsPlacement ? (
              <span className="pill-tab" aria-label="Calibration pending">
                <span>Diagnostic pending</span>
              </span>
            ) : (
              <span className="pill-tab is-active" aria-label={`CEFR level ${user?.level || 'B2'}`}>
                <span className="num">{user?.level || 'B2'}</span>
              </span>
            )}
            <button type="button" className="btn btn--ghost" onClick={onSignOut}>
              <LogOut size={16} aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </header>

        <main className="workspace-canvas">{children}</main>
      </div>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {MODULES.map((mod) => {
          const Icon = mod.icon;
          const locked = needsPlacement && mod.id !== 'placement';
          const isActive = activeView === mod.id;

          return (
            <button
              key={mod.id}
              type="button"
              className={`rail-item${isActive ? ' is-active' : ''}${locked ? ' is-locked' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              aria-label={
                locked
                  ? `${mod.label}, locked until placement diagnostic completes`
                  : mod.label
              }
              title={locked ? 'Complete placement diagnostic to open' : mod.label}
              onClick={() => handleSelect(mod.id)}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{mod.label}</span>
              {locked && <Lock size={12} className="rail-item__lock" aria-hidden="true" />}
            </button>
          );
        })}
      </nav>

      {toast && (
        <div
          className={`toast${toast.tone ? ` toast--${toast.tone}` : ''}`}
          role="status"
          aria-live="polite"
        >
          <span className="rail-item__lead">
            <ToastIcon size={16} aria-hidden="true" />
            <span>{toast.message}</span>
          </span>
          <button
            type="button"
            className="btn btn--ghost"
            aria-label="Dismiss notification"
            onClick={onDismissToast}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
