import { Link } from 'react-router-dom';
import type { AppState } from '../../context/appReducer';
import { canStartReview, getSetupStatus } from '../../context/appReducer';

interface SetupBannerProps {
  state: AppState;
  onStartReview?: () => void;
}

export function SetupBanner({ state, onStartReview }: SetupBannerProps) {
  const setup = getSetupStatus(state);

  if (setup.reviewStarted) return null;

  if (!setup.hasBilling) {
    return (
      <div className="setup-banner setup-banner-info">
        <strong>Dashboard खाली है।</strong>{' '}
        पहले <Link to="/">Upload &amp; Mapping</Link> tab से billing Excel upload करें।
      </div>
    );
  }

  const missing: string[] = [];
  if (!setup.hasMapping) missing.push('Confirm Mapping (Step B)');
  if (!setup.hasVerification) missing.push('Upload verification JSON (Step C)');

  if (missing.length > 0) {
    return (
      <div className="setup-banner setup-banner-warn">
        <strong>Setup incomplete:</strong> {missing.join(' · ')}.{' '}
        <Link to="/">Go to Upload &amp; Mapping</Link>
        {setup.rowCount > 0 && (
          <span className="setup-note"> — {setup.rowCount} Excel rows loaded, Gmail matching pending.</span>
        )}
      </div>
    );
  }

  if (canStartReview(state)) {
    return (
      <div className="setup-banner setup-banner-ready">
        <strong>Ready to review.</strong> Excel + mapping + verification JSON loaded ({setup.rowCount} rows).{' '}
        {onStartReview ? (
          <button type="button" className="btn btn-sm btn-primary" onClick={onStartReview}>
            Review शुरू करें
          </button>
        ) : (
          <Link to="/">Start from Upload tab</Link>
        )}
      </div>
    );
  }

  return null;
}
