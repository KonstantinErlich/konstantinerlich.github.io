// Light or dark, remembered between visits. Dark shows the layouts as SEM pictures, light in layer colors.
(() => {
  const root = document.documentElement, saved = () => { try { return localStorage.getItem('theme'); } catch { return null; } };
  const set = t => { root.dataset.theme = t === 'light' ? 'light' : 'dark'; const b = document.getElementById('theme'); if (b) b.setAttribute('aria-checked', t !== 'light');
    for (const i of document.querySelectorAll('img.plot, .plot img')) i.src = i.getAttribute('src').replace(/(_light)?\.svg$/, t === 'light' ? '_light.svg' : '.svg'); };
  set(saved());
  addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('button'); b.id = 'theme'; b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-label', 'Dark mode'); b.innerHTML = '<span>Light</span><i></i><span>Dark</span>'; document.querySelector('.top').append(b); set(root.dataset.theme);
    b.onclick = () => { const t = root.dataset.theme === 'light' ? 'dark' : 'light'; try { localStorage.setItem('theme', t); } catch { } set(t); dispatchEvent(new Event('themechange')); };
  });
  addEventListener('pageshow', e => { if (e.persisted && saved() && saved() !== root.dataset.theme) { set(saved()); dispatchEvent(new Event('themechange')); } }); // back button
})();
