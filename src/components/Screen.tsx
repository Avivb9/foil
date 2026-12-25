import { Component, Suspense, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';

/** Catches a screen that could not be downloaded or drawn, so the visitor never faces a blank page. */
class Catch extends Component<{ at: string; children: ReactNode }, { failed: boolean; offline?: boolean }> {
  state = { failed: false, offline: false };
  static getDerivedStateFromError(e: unknown) {
    // A screen that could not be downloaded, or a fault in Foil itself.
    return { failed: true, offline: /import|fetch|load/i.test(e instanceof Error ? e.message : '') };
  }
  componentDidUpdate(was: { at: string }) {
    // Moving to another screen is a fresh start.
    if (this.state.failed && was.at !== this.props.at) this.setState({ failed: false });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-[60ch] px-5 py-16 sm:px-8">
        <h1 className="font-display text-[34px] font-extrabold leading-tight text-ember-900">This screen did not open</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-sand-800">{this.state.offline ? 'Check your connection, then load it again.' : 'Something in Foil went wrong. Load it again, and if it keeps happening, write to us from the Help page.'} Your saved work is not affected.</p>
        <button onClick={() => window.location.reload()} className="press mt-6 inline-flex min-h-12 items-center bg-canary-300 px-6 font-display text-[20px] font-bold text-ember-900 ring-2 ring-ember-900 hover:bg-ember-900 hover:text-canary-300">
          Load it again
        </button>
      </div>
    );
  }
}

/** A screen that is downloaded when it is opened. */
export function Screen({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <Catch at={pathname}>
      <Suspense fallback={<p role="status" className="px-5 py-16 text-[15px] text-sand-600 sm:px-8">Loading…</p>}>{children}</Suspense>
    </Catch>
  );
}
