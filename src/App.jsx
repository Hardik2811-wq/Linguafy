import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, clearSession, getStoredUser, getToken, setSession } from './api.js';
import BrandMark from './components/BrandMark.jsx';
import WelcomeAuth from './components/WelcomeAuth.jsx';
import WorkspaceShell from './components/WorkspaceShell.jsx';
import Overview from './components/Overview.jsx';
import PlacementTest from './components/PlacementTest.jsx';
import WritingStudio from './components/WritingStudio.jsx';
import GrammarLab from './components/GrammarLab.jsx';
import VocabularyLab from './components/VocabularyLab.jsx';
import ExamPrep from './components/ExamPrep.jsx';
import RoleplayStudio from './components/RoleplayStudio.jsx';

export default function App() {
  const [booting, setBooting] = useState(Boolean(getToken()));
  const [user, setUser] = useState(() => getStoredUser());
  const [latestPlacement, setLatestPlacement] = useState(null);
  const [needsPlacement, setNeedsPlacement] = useState(false);
  const [activeView, setActiveView] = useState('overview');
  const [grammarPillar, setGrammarPillar] = useState('all');
  const [grammarFocusTopic, setGrammarFocusTopic] = useState(null);
  const [toast, setToast] = useState(null);

  const toastTimerRef = useRef(0);

  const showToast = useCallback((message, tone = 'success') => {
    window.clearTimeout(toastTimerRef.current);
    setToast({ message, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4500);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimerRef.current), []);

  const refreshPlacement = useCallback(async () => {
    try {
      const latest = await api('/api/placement/latest');
      const results = latest?.hasAttempt ? latest.results || null : null;
      setLatestPlacement(results);
      setNeedsPlacement(!results);
      return results;
    } catch {
      setLatestPlacement(null);
      setNeedsPlacement(false);
      return null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const token = getToken();
    if (!token) {
      setBooting(false);
      return undefined;
    }

    (async () => {
      try {
        const cachedUser = getStoredUser();
        const me = await api('/api/auth/me');
        if (cancelled) return;
        const verifiedUser =
          me.local_mode && me.user?.name === 'Learner' && cachedUser?.name
            ? { ...me.user, name: cachedUser.name, level: cachedUser.level || me.user.level }
            : me.user;
        setUser(verifiedUser);
        setSession({ token, user: verifiedUser });

        try {
          const latest = await api('/api/placement/latest');
          if (cancelled) return;
          const results = latest?.hasAttempt ? latest.results || null : null;
          setLatestPlacement(results);
          setNeedsPlacement(!results);
          setActiveView(!results ? 'placement' : 'overview');
        } catch {
          if (cancelled) return;
          setLatestPlacement(null);
          setNeedsPlacement(false);
          setActiveView('overview');
        }
      } catch {
        if (cancelled) return;
        clearSession();
        setUser(null);
        setLatestPlacement(null);
        setNeedsPlacement(false);
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleAuthSuccess = async (authenticatedUser, { isSignup = false } = {}) => {
    setUser(authenticatedUser);
    if (isSignup) {
      setLatestPlacement(null);
      setNeedsPlacement(true);
      setActiveView('placement');
      return;
    }

    setBooting(true);
    const results = await refreshPlacement();
    setActiveView(results ? 'overview' : 'placement');
    setBooting(false);
  };

  const handleSignOut = () => {
    clearSession();
    setUser(null);
    setLatestPlacement(null);
    setNeedsPlacement(false);
    setActiveView('overview');
    setGrammarPillar('all');
    setGrammarFocusTopic(null);
    setToast(null);
  };

  const handleNavigate = (view, options = {}) => {
    if (needsPlacement && view !== 'placement') {
      showToast('Complete the 30-question placement test to open all studios.', 'warning');
      setActiveView('placement');
      return;
    }
    if (view === 'grammar') {
      setGrammarPillar(options.pillar || 'all');
      setGrammarFocusTopic(options.focusTopic || null);
    }
    setActiveView(view);
  };

  const handlePlacementComplete = (results) => {
    setLatestPlacement(results || null);
    setNeedsPlacement(false);
    if (results?.finalLevel && user) {
      const updatedUser = { ...user, level: results.finalLevel };
      setUser(updatedUser);
      const token = getToken();
      if (token) setSession({ token, user: updatedUser });
    }
    showToast(`Diagnostic complete. Placed at CEFR ${results?.finalLevel || 'B2'}.`, 'success');
  };

  if (booting) {
    return (
      <div className="app-shell" aria-busy="true" aria-label="Loading Linguafy studio">
        <aside className="side-rail">
          <div className="rail-brand">
            <BrandMark />
            <span>Linguafy</span>
          </div>
          <div className="rail-nav">
            {[1, 2, 3, 4, 5, 6, 7].map((idx) => (
              <span className="skeleton skeleton--pill" key={idx} />
            ))}
          </div>
        </aside>
        <div className="app-main">
          <header className="topbar">
            <span className="skeleton skeleton--text" style={{ width: '140px' }} />
            <span className="skeleton skeleton--pill" style={{ width: '180px' }} />
          </header>
          <main className="workspace-canvas">
            <span className="skeleton skeleton--title" style={{ width: '280px' }} />
            <div className="metric-strip">
              {[1, 2, 3, 4].map((idx) => (
                <div className="metric-cell" key={idx}>
                  <span className="skeleton skeleton--text" style={{ width: '70%' }} />
                  <span className="skeleton skeleton--title" style={{ width: '45%' }} />
                </div>
              ))}
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (!user) {
    return <WelcomeAuth onAuthSuccess={handleAuthSuccess} />;
  }

  return (
    <WorkspaceShell
      user={user}
      activeView={activeView}
      onNavigate={handleNavigate}
      needsPlacement={needsPlacement}
      onSignOut={handleSignOut}
      toast={toast}
      onDismissToast={() => setToast(null)}
    >
      <div key={activeView} className="studio-enter">
        {activeView === 'overview' && (
          <Overview
            user={user}
            latestPlacement={latestPlacement}
            onNavigate={handleNavigate}
          />
        )}
        {activeView === 'placement' && (
          <PlacementTest
            user={user}
            latestPlacement={latestPlacement}
            onPlacementComplete={handlePlacementComplete}
            onNavigate={handleNavigate}
          />
        )}
        {activeView === 'writing' && <WritingStudio onNotify={showToast} />}
        {activeView === 'grammar' && (
          <GrammarLab
            user={user}
            onNotify={showToast}
            initialPillar={grammarPillar}
            focusTopic={grammarFocusTopic}
            onClearFocusTopic={() => setGrammarFocusTopic(null)}
          />
        )}
        {activeView === 'vocabulary' && <VocabularyLab onNotify={showToast} />}
        {activeView === 'exam' && <ExamPrep />}
        {activeView === 'roleplay' && <RoleplayStudio />}
      </div>
    </WorkspaceShell>
  );
}
