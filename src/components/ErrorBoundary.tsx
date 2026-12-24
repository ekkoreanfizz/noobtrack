import { Component, type ReactNode } from 'react';

interface Props { /** What could not be shown: « Cette carte », « Cette page »… */ what?: string; /** Another value: the content is tried again. */ on?: unknown; children: ReactNode }
interface State { error: Error | null; copied: boolean }

/** Keeps a faulty card or page to itself: the rest of the app stays usable, and nothing is written to the data. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, copied: false };
  static getDerivedStateFromError(error: unknown): State { return { error: error instanceof Error ? error : new Error(String(error)), copied: false }; }
  componentDidUpdate(prev: Props) { if (this.state.error && prev.on !== this.props.on) this.setState({ error: null }); }
  copy = () => {
    const { error } = this.state;
    void navigator.clipboard?.writeText(`Noobitracker ${__APP_VERSION__}\n${error?.message}\n${error?.stack ?? ''}`).then(() => this.setState({ copied: true })).catch(() => undefined);
  };
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <section role="alert" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border-[1.5px] border-line-strong/60 bg-bg-card px-6 py-5 text-ink">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold">{this.props.what ?? 'Cette carte'} n’a pas pu s’afficher</h2>
          <p className="mt-0.5 text-[13px] text-ink-muted">Ce problème d’affichage n’efface pas tes données. Un nouvel essai suffit parfois.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={this.copy} title="Pour l’envoyer à la personne qui s’occupe de l’appli : le nom de l’erreur et l’endroit du code" className="rounded-full border-[1.5px] border-line-strong/60 px-3.5 py-1.5 text-[13px] font-semibold hover:bg-bg-hover">{this.state.copied ? 'Copié ✓' : 'Copier le détail du problème'}</button>
          <button type="button" onClick={() => this.setState({ error: null })} className="btn-primary rounded-full py-1.5 text-[13px]">Réessayer</button>
        </div>
      </section>
    );
  }
}
