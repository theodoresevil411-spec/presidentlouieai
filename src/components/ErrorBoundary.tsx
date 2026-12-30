import { Component, ReactNode } from 'react';
import { ShieldAlert } from 'lucide-react';

interface Props { children: ReactNode; resetKey?: string; }
interface State { hasError: boolean; }

// Catches render errors inside one page so a single broken view never takes
// down the whole shell, sidebar, or running lesson state.
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(error: unknown) {
    try { console.error('Page render error:', error); } catch { /* ignore */ }
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="page-content">
        <div className="card denied-card">
          <ShieldAlert size={40} />
          <h2>This view hit a problem</h2>
          <p className="muted">President Louie caught an error before it could break the whole app. Your account and progress are safe.</p>
          <div className="row gap-8 center-row wrap">
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Reload page</button>
            <a className="btn btn-ghost" href="/home">Go to Home</a>
          </div>
        </div>
      </div>
    );
  }
}
