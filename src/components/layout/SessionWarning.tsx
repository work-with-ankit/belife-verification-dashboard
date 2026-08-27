import { useEffect } from 'react';
import { useApp } from '../../context/AppContext';

export function SessionWarning() {
  const { state } = useApp();

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!state.sessionDirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [state.sessionDirty]);

  return (
    <div className={`session-warning ${state.sessionDirty ? 'session-warning-dirty' : ''}`} role="alert">
      <strong>Session memory only:</strong>{' '}
      {state.sessionDirty ? (
        <>
          Unsaved changes — Export tab → Save Session before closing this tab.
        </>
      ) : (
        <>
          यह dashboard browser storage use नहीं करता। Page बंद करने से पहले Export tab → Save Session
          ज़रूर करें, वरना review का काम खो जाएगा।
        </>
      )}
    </div>
  );
}
