import { Button, Disclosure, Tab } from './UI.tsx'
import { offline } from './pulse.ts'
import './settings.css'

type Props = {
  dark: boolean
  setDark: (dark: boolean) => void
  paused: boolean
  setPaused: (paused: boolean) => void
  particles: boolean
  setParticles: (visible: boolean) => void
  feedback: boolean
  toggleFeedback: () => void
  openHealth: () => void
  replayIntro: () => void
}

export function Settings({dark, setDark, paused, setPaused, particles, setParticles,
  feedback, toggleFeedback, openHealth, replayIntro}: Props) {
  return <div className="settings-content">
    <section aria-label="Preferences">
      <h3>Preferences</h3>
      <div className="settings-row">
        <span>Paper</span>
        <div role="group" aria-label="Paper theme">
          <Tab aria-pressed={!dark} onClick={() => setDark(false)}>Light</Tab>
          <Tab aria-pressed={dark} onClick={() => setDark(true)}>Dark</Tab>
        </div>
      </div>
      <button className="settings-row" role="switch" aria-label="Globe motion" aria-checked={!paused} onClick={() => setPaused(!paused)}>
        <span>Globe motion</span><span aria-hidden="true">{paused ? 'Off' : 'On'}</span>
      </button>
      <button className="settings-row" role="switch" aria-label="Tick sound and haptics" aria-checked={feedback} onClick={toggleFeedback}>
        <span>Tick sound and haptics</span><span aria-hidden="true">{feedback ? 'On' : 'Off'}</span>
      </button>
      <Disclosure title="Motion options">
        <button className="settings-row" role="switch" aria-label="Spread particles" aria-checked={particles} onClick={() => setParticles(!particles)}>
          <span>Spread particles</span><span aria-hidden="true">{particles ? 'On' : 'Off'}</span>
        </button>
      </Disclosure>
    </section>
    <section aria-label="Help and data">
      <h3>Help and data</h3>
      <Button level="tertiary" onClick={replayIntro}>Replay introduction →</Button>
      <Button className="open-source-health" level="tertiary" onClick={openHealth}>Source health →</Button>
      <Disclosure title="Keyboard shortcuts">
        <dl className="shortcut-list">
          <dt><kbd>1</kbd>–<kbd>4</kbd></dt><dd>Switch views</dd>
          <dt><kbd>Ctrl</kbd> or <kbd>⌘</kbd> + <kbd>K</kbd></dt><dd>Search</dd>
          <dt><kbd>[</kbd> and <kbd>]</kbd></dt><dd>Change reporting range, or replay depth on fixed-window views</dd>
          <dt><kbd>Space</kbd></dt><dd>Play or pause</dd>
          <dt><kbd>+</kbd> and <kbd>−</kbd></dt><dd>Zoom</dd>
          <dt><kbd>T</kbd></dt><dd>Trace a conversation</dd>
          <dt><kbd>Esc</kbd></dt><dd>Close the active panel</dd>
        </dl>
      </Disclosure>
      {!offline && <Disclosure title="About and policies">
        <div className="info-links">
          <a href="/about">About FESM →</a>
          <a href="/methodology">How it works →</a>
          <a href="/sources">Sources and attribution →</a>
          <a href="/privacy">Privacy →</a>
          <a href="/terms">Terms of use →</a>
          <a href="/contact">Contact and corrections →</a>
        </div>
      </Disclosure>}
    </section>
  </div>
}
