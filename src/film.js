// Spielt die kurzen Filme ab: Vorgeschichte, ein Film je Raum und der Abspann. Untertitel stehen in content/filme.json.
import { seenFilms } from './storage.js';

const LOAD_LIMIT = 9000; // Millisekunden ohne Bild, dann geht es ohne Film weiter
const $ = (selector) => document.querySelector(selector);

export function createFilm(films, settings, audio) {
  const box = $('#film');
  const video = $('#film-video');
  const line = $('#film-line');
  const bar = $('#film-bar');
  let finish = null;
  let current = null;

  const url = (id) => new URL(`../assets/filme/${id}.mp4`, import.meta.url).href;
  const volume = () => { video.volume = settings.values.stimme; };
  settings.onChange((key) => { if (key === 'stimme') volume(); });

  video.addEventListener('timeupdate', () => {
    const now = video.currentTime;
    const text = settings.values.untertitel ? current?.text.find(([from, to]) => now >= from && now < to)?.[2] ?? '' : '';
    if (line.textContent !== text) line.textContent = text;
    line.hidden = !text;
    bar.style.transform = `scaleX(${video.duration ? now / video.duration : 0})`;
  });
  video.addEventListener('ended', () => finish?.('ende'));
  video.addEventListener('error', () => finish?.('fehler'));
  video.addEventListener('playing', () => box.classList.remove('waiting'));
  video.addEventListener('waiting', () => box.classList.add('waiting'));
  $('#film-skip').addEventListener('click', () => finish?.('uebersprungen'));
  addEventListener('keydown', (event) => {
    if (!finish || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (!['Space', 'Enter', 'Escape'].includes(event.code)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    finish('uebersprungen');
  }, { capture: true });

  return {
    has: (id) => !!films[id],
    seen: (id) => seenFilms.all().includes(id),
    get running() { return !!finish; },
    skip: () => finish?.('uebersprungen'),
    /** Spielt einen Film. Ergebnis: 'ende', 'uebersprungen' oder 'fehler' (dann geht es einfach ohne weiter). */
    play(id) {
      if (!films[id] || finish) return Promise.resolve('fehler');
      return new Promise((resolve) => {
        current = films[id];
        const limit = setTimeout(() => { if (video.readyState < 3) finish?.('fehler'); }, LOAD_LIMIT);
        finish = (how) => {
          clearTimeout(limit);
          finish = current = null;
          video.pause();
          video.removeAttribute('src');
          video.load();
          box.classList.remove('on');
          setTimeout(() => { if (!finish) box.hidden = true; }, 350);
          audio.film(false);
          if (how !== 'fehler') seenFilms.add(id);
          resolve(how);
        };
        audio.film(true);
        line.textContent = '';
        line.hidden = true;
        bar.style.transform = 'scaleX(0)';
        box.hidden = false;
        box.classList.add('waiting');
        requestAnimationFrame(() => box.classList.add('on'));
        video.src = url(id);
        volume();
        $('#film-skip').focus({ preventScroll: true });
        video.play().catch(() => {
          // Ohne vorherigen Klick erlauben Browser nur stumme Filme
          if (!finish) return;
          video.muted = true;
          video.play().catch(() => finish?.('fehler'));
        });
        video.muted = false;
      });
    },
  };
}
