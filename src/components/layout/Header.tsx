import { useApp } from '../../context/AppContext';

const GMAIL_ACCOUNTS = ['u/0', 'u/1', 'u/2', 'u/3'];

export function Header() {
  const { state, dispatch } = useApp();

  return (
    <header className="app-header">
      <div className="header-left">
        <h1>BeLife — Gmail Verification &amp; Rectification Dashboard</h1>
        <p className="header-sub">
          Excel ↔ Gmail audit review · corrections · billing export | Gmail data is READ-ONLY,
          original Excel कभी overwrite नहीं होता
        </p>
      </div>
      <div className="header-right">
        <label className="header-field">
          <span>Gmail account:</span>
          <select
            value={state.gmailAccount}
            onChange={(e) => dispatch({ type: 'SET_GMAIL_ACCOUNT', payload: e.target.value })}
          >
            {GMAIL_ACCOUNTS.map((acc) => (
              <option key={acc} value={acc}>{acc}</option>
            ))}
          </select>
        </label>
        <label className="header-field">
          <span>Reviewer:</span>
          <input
            type="text"
            value={state.reviewer}
            onChange={(e) => dispatch({ type: 'SET_REVIEWER', payload: e.target.value })}
            placeholder="ankit"
          />
        </label>
      </div>
    </header>
  );
}
