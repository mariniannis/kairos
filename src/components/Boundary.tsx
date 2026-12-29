import { Component, type ReactNode } from 'react';
import { Kai } from './Kai';

/** Dacă un ecran crapă, restul aplicației rămâne în picioare, iar datele sunt deja salvate. */
export class Boundary extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  render() {
    if (!this.state.bad) return this.props.children;
    return (
      <main className="page" role="alert" style={{ alignItems: 'center', textAlign: 'center', paddingTop: 120 }}>
        <Kai mood="worried" size={96} />
        <h1 className="h2">Ecranul ăsta s-a blocat</h1>
        <p className="sub" style={{ margin: 0 }}>Ce ai salvat e în siguranță.</p>
        <button type="button" className="btn press" style={{ alignSelf: 'stretch' }} onClick={() => location.reload()}>Reîncarcă</button>
      </main>
    );
  }
}
