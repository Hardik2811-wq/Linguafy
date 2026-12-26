import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Gauge, LogIn, UserPlus } from 'lucide-react';
import { api, setSession } from '../api.js';
import { STARTING_LEVELS } from '../constants.js';
import useCountUp from '../hooks/useCountUp.js';
import BrandMark from './BrandMark.jsx';
import CausticCanvas from './CausticCanvas.jsx';

const CALIBRATION_MATRIX = {
  correct_certain: {
    points: 3,
    summary: 'Strong signal: both accuracy and certainty are confirmed.',
  },
  correct_fairly_sure: {
    points: 2,
    summary: 'Solid progress: accurate recall with steady confidence.',
  },
  correct_not_sure: {
    points: 0,
    summary: 'Guess protection: level stays anchored until recall is consistent.',
  },
  incorrect_not_sure: {
    points: -1,
    summary: 'Honest uncertainty softens the penalty and flags the topic.',
  },
  incorrect_fairly_sure: {
    points: -2,
    summary: 'Moderate adjustment: a gap in a structure you expected to know.',
  },
  incorrect_certain: {
    points: -3,
    summary: 'Priority blind spot: confident errors route straight to your heatmap.',
  },
};

export default function WelcomeAuth({ onAuthSuccess }) {
  const [mode, setMode] = useState('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [estimatedLevel, setEstimatedLevel] = useState('confident');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [previewCorrect, setPreviewCorrect] = useState(true);
  const [previewConfidence, setPreviewConfidence] = useState('certain');
  const [previewPace, setPreviewPace] = useState('on_pace');

  const calibrationKey = `${previewCorrect ? 'correct' : 'incorrect'}_${previewConfidence}`;
  const calibration = CALIBRATION_MATRIX[calibrationKey];
  const animatedMagnitude = useCountUp(Math.abs(calibration.points), 280);
  const deltaPrefix = calibration.points > 0 ? '+' : calibration.points < 0 ? '-' : '';
  const paceNote =
    previewPace === 'on_pace'
      ? 'On pace: recall speed matches the target response window.'
      : 'Slow pace: noted in your pacing profile for fluency practice.';

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    const trimmedName = name.trim();

    if (!trimmedEmail) {
      setError('Enter your email address to continue.');
      return;
    }
    if (mode === 'signup' && !trimmedName) {
      setError('Enter your name so your studio profile can be created.');
      return;
    }
    if (mode === 'signup' && password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (mode === 'signin' && !password) {
      setError('Enter your password to sign in.');
      return;
    }

    setSubmitting(true);
    try {
      const isSignup = mode === 'signup';
      const payload = isSignup
        ? { name: trimmedName, email: trimmedEmail, password, estimatedLevel }
        : { email: trimmedEmail, password };

      const data = await api(isSignup ? '/api/auth/signup' : '/api/auth/login', {
        method: 'POST',
        body: payload,
      });

      setSession({ token: data.token, user: data.user });
      await onAuthSuccess(data.user, { isSignup });
    } catch (err) {
      setError(err.message || 'Unable to complete authentication.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="welcome-stage">
      <div className="caustic-layer">
        <CausticCanvas />
      </div>

      <main className="welcome-grid">
        <div className="mobile-brand">
          <BrandMark />
          <span>Linguafy</span>
        </div>

        <section className="welcome-thesis" aria-label="Linguafy introduction">
          <div className="welcome-brand">
            <BrandMark />
            <span>Linguafy</span>
          </div>

          <h1>Measure fluency with precision and calm.</h1>

          <p className="lead">
            Adaptive CEFR placement, grammar calibration, writing analysis, vocabulary recall, and
            timed IELTS preparation in one studio.
          </p>

          <div className="calibration-preview" aria-label="Interactive calibration preview">
            <div className="calibration-header">
              <div>
                <strong>Confidence and pace calibration</strong>
                <p>Interactive preview of how placement scoring responds to your input.</p>
              </div>
              <span
                className={`placement-stat${previewPace === 'slow' ? ' is-slow' : ''}`}
                aria-label={`Pace signal: ${previewPace === 'slow' ? 'Slow pace' : 'On pace'}`}
              >
                <Gauge size={16} aria-hidden="true" />
                <span>{previewPace === 'slow' ? 'Slow pace' : 'On pace'}</span>
              </span>
            </div>

            <div className="calibration-axes">
              <div className="calibration-axis">
                <span>Outcome</span>
                <div className="confidence-row" role="group" aria-label="Sample answer outcome">
                  <button
                    type="button"
                    className="confidence-chip"
                    aria-pressed={previewCorrect}
                    onClick={() => setPreviewCorrect(true)}
                  >
                    Accurate
                  </button>
                  <button
                    type="button"
                    className="confidence-chip"
                    aria-pressed={!previewCorrect}
                    onClick={() => setPreviewCorrect(false)}
                  >
                    Incorrect
                  </button>
                </div>
              </div>

              <div className="calibration-axis">
                <span>Certainty</span>
                <div className="confidence-row" role="group" aria-label="Sample certainty">
                  {[
                    { id: 'certain', label: 'Certain' },
                    { id: 'fairly_sure', label: 'Fairly sure' },
                    { id: 'not_sure', label: 'Not sure' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="confidence-chip"
                      aria-pressed={previewConfidence === item.id}
                      onClick={() => setPreviewConfidence(item.id)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="calibration-axis">
                <span>Pace</span>
                <div className="confidence-row" role="group" aria-label="Sample response pace">
                  <button
                    type="button"
                    className="confidence-chip"
                    aria-pressed={previewPace === 'on_pace'}
                    onClick={() => setPreviewPace('on_pace')}
                  >
                    On pace
                  </button>
                  <button
                    type="button"
                    className="confidence-chip"
                    aria-pressed={previewPace === 'slow'}
                    onClick={() => setPreviewPace('slow')}
                  >
                    Slow pace
                  </button>
                </div>
              </div>
            </div>

            <div className="calibration-result" aria-live="polite">
              <div className="calibration-result__head">
                <span>Ability score movement</span>
                <strong key={calibrationKey} className="calibration-delta">
                  {deltaPrefix}
                  {animatedMagnitude} {Math.abs(calibration.points) === 1 ? 'point' : 'points'}
                </strong>
              </div>
              <p>{calibration.summary}</p>
              <p>{paceNote}</p>
            </div>
          </div>
        </section>

        <section className="auth-panel" aria-label="Account access">
          <div
            className="pill-tabs"
            role="group"
            aria-label="Authentication mode"
            style={{ '--tab-index': mode === 'signin' ? 0 : 1 }}
          >
            <span className="pill-tabs__thumb" aria-hidden="true" />
            <button
              type="button"
              aria-pressed={mode === 'signin'}
              className="pill-tab"
              onClick={() => switchMode('signin')}
            >
              Sign in
            </button>
            <button
              type="button"
              aria-pressed={mode === 'signup'}
              className="pill-tab"
              onClick={() => switchMode('signup')}
            >
              Create account
            </button>
          </div>

          <div className="auth-panel__header">
            <h2>{mode === 'signin' ? 'Return to your studio' : 'Create your studio profile'}</h2>
            <p>
              {mode === 'signin'
                ? 'Sign in with your email and password to resume training.'
                : 'Pick a starting level, then calibrate with a 30-question diagnostic.'}
            </p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {mode === 'signup' && (
              <div className="form-field">
                <label htmlFor="auth-name">Full name</label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  disabled={submitting}
                  required
                />
              </div>
            )}

            <div className="form-field">
              <label htmlFor="auth-email">Email address</label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                disabled={submitting}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'At least 8 characters' : 'Enter your password'}
                disabled={submitting}
                required
              />
            </div>

            {mode === 'signup' && (
              <div className="form-field">
                <span id="starting-level-label" className="form-label">
                  Starting comfort level
                </span>
                <div
                  className="level-selector"
                  role="group"
                  aria-labelledby="starting-level-label"
                >
                  {STARTING_LEVELS.map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      className="level-option"
                      aria-pressed={estimatedLevel === lvl.id}
                      onClick={() => setEstimatedLevel(lvl.id)}
                      disabled={submitting}
                    >
                      <span>{lvl.label}</span>
                      <small>{lvl.detail}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div className="form-error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn--primary btn--full"
              disabled={submitting}
            >
              <span>
                {submitting
                  ? mode === 'signin'
                    ? 'Signing in...'
                    : 'Creating account...'
                  : mode === 'signin'
                  ? 'Sign in'
                  : 'Create account'}
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="btn btn--clear btn--full"
              onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}
              disabled={submitting}
            >
              {mode === 'signin' ? (
                <UserPlus size={16} aria-hidden="true" />
              ) : (
                <LogIn size={16} aria-hidden="true" />
              )}
              <span>
                {mode === 'signin'
                  ? 'Need an account? Create one'
                  : 'Already registered? Sign in'}
              </span>
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
