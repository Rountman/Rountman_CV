import { MQ } from './bp';

/**
 * Klidný režim: přepínač v hlavičce (SiteHeader.astro). Zapnutý = <html data-motion="calm"> a stejné chování jako
 * prefers-reduced-motion: registr efektů bere calm jako reduce (revert všech efektů, layout bez sticky scén a pásů,
 * Lenis vypnutý), 3D jádro jen poster. Stav v localStorage (klíč 'motion' = 'calm'); inline skript v <head>
 * (Base.astro) ho nastaví ještě před prvním vykreslením. Změna = událost 'motion:calm' na window
 * (motion/index.ts znovu inicializuje efekty, core/index.ts přepne poster / 3D).
 *
 * Tlačítko [data-calm-toggle] má bez JS atribut hidden (JS ho odstraní). Když je reduce nastavený v systému:
 * aria-pressed="true", disabled, vysvětlení v title a aria-describedby ([data-calm-desc]).
 */
export const CALM_KEY = 'motion';
export const isCalm = () => document.documentElement.dataset.motion === 'calm';

export function setCalm(on: boolean) {
  try {
    if (on) localStorage.setItem(CALM_KEY, 'calm');
    else localStorage.removeItem(CALM_KEY);
  } catch { /* soukromé okno / zakázané úložiště: platí jen do obnovení stránky */ }
  if (on) document.documentElement.dataset.motion = 'calm';
  else delete document.documentElement.dataset.motion;
  dispatchEvent(new CustomEvent('motion:calm', { detail: { calm: on } }));
}

export function initCalmToggle() {
  const btn = document.querySelector<HTMLButtonElement>('[data-calm-toggle]');
  if (!btn) return;
  const desc = document.querySelector<HTMLElement>('[data-calm-desc]');
  const reduce = matchMedia(MQ.reduce);
  const sync = () => {
    const system = reduce.matches;
    btn.setAttribute('aria-pressed', String(system || isCalm()));
    btn.disabled = system;
    if (system && desc) {
      btn.title = desc.textContent ?? '';
      btn.setAttribute('aria-describedby', desc.id);
    } else {
      btn.removeAttribute('title');
      btn.removeAttribute('aria-describedby');
    }
  };
  btn.hidden = false;
  btn.addEventListener('click', () => { if (!reduce.matches) setCalm(!isCalm()); });
  reduce.addEventListener('change', sync);
  addEventListener('motion:calm', sync);
  sync();
}
