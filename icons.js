/* LayerGryph Daily Planner: our own drawn icons (draft 2, 2026-12-04). No icon library, no emoji.
 * House style: square line ends, sharp corners, plus one flat "offset" shape (the same flat offset the cards use).
 * Each icon = [offset shape, lines]. 24 x 24 grid. Colour comes from currentColor, so every look recolours them. */
(function (root) {
  const I = {
    runway: ['<rect x="4.5" y="8.5" width="18" height="10"/>', '<rect x="3" y="7" width="18" height="10"/><path d="M9 7v10M14 7v10M18 4v16"/>'],
    inbox: ['<rect x="4.5" y="14.5" width="18" height="7"/>', '<path d="M3 13l2.5-7h13L21 13v7H3z"/><path d="M3 13h5.5l1.5 2.5h4l1.5-2.5H21"/>'],
    routines: ['<rect x="4.5" y="5.5" width="5" height="5"/><rect x="4.5" y="15.5" width="5" height="5"/>', '<rect x="3" y="4" width="5" height="5"/><rect x="3" y="14" width="5" height="5"/><path d="M4.4 6.4l1.3 1.3L9 4.2M11.5 6.5H21M11.5 16.5H21"/>'],
    more: ['<rect x="5" y="12" width="3.5" height="3.5"/><rect x="11.75" y="12" width="3.5" height="3.5"/><rect x="18.5" y="12" width="3.5" height="3.5"/>', '<rect x="3.5" y="10.5" width="3.5" height="3.5"/><rect x="10.25" y="10.5" width="3.5" height="3.5"/><rect x="17" y="10.5" width="3.5" height="3.5"/>'],
    plus: ['', '<path d="M12 4.5v15M4.5 12h15"/>'],
    sun: ['<circle cx="13.5" cy="13.5" r="4.5"/>', '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.7 1.7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7"/>'],
    moon: ['<path d="M21.5 16A8 8 0 1 1 11 5.5a6.5 6.5 0 0 0 10.5 10.5z"/>', '<path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z"/><path d="M16 4.5v3M14.5 6h3"/>'],
    loop: ['<rect x="6.5" y="8.5" width="12" height="8"/>', '<path d="M4 12V9.5A2.5 2.5 0 0 1 6.5 7H19M16 4l3 3-3 3M20 12v2.5a2.5 2.5 0 0 1-2.5 2.5H5M8 20l-3-3 3-3"/>'],
    pin: ['<circle cx="13.5" cy="11.5" r="6"/>', '<path d="M12 21.5S5.5 15.5 5.5 10a6.5 6.5 0 0 1 13 0c0 5.5-6.5 11.5-6.5 11.5z"/><circle cx="12" cy="10" r="2.3"/>'],
    light: ['<rect x="5" y="9" width="5" height="6"/>', '<rect x="3" y="7" width="16" height="10"/><path d="M21 10.5v3"/>'],
    settings: ['<rect x="14.5" y="6.5" width="4" height="4"/><rect x="8.5" y="16.5" width="4" height="4"/>', '<path d="M3.5 7H13M17 7h3.5M3.5 17H7M11 17h9.5"/><rect x="13" y="5" width="4" height="4"/><rect x="7" y="15" width="4" height="4"/>'],
    calendar: ['<rect x="14.5" y="14.5" width="4" height="4"/>', '<rect x="3" y="5" width="18" height="16"/><path d="M3 10h18M8 2.5V7M16 2.5V7"/>'],
    phone: ['<rect x="8.5" y="4.5" width="10" height="18"/>', '<rect x="7" y="3" width="10" height="18"/><path d="M10.5 17.5h3"/>'],
    save: ['<rect x="5.5" y="16.5" width="16" height="5"/>', '<path d="M12 3v11M7.5 9.5L12 14l4.5-4.5M4 15v5h16v-5"/>'],
    walk: ['<ellipse cx="9.5" cy="8.5" rx="2.6" ry="3.8"/><ellipse cx="17.5" cy="12.5" rx="2.6" ry="3.8"/>', '<ellipse cx="8" cy="7" rx="2.6" ry="3.8"/><circle cx="8" cy="15" r="1.9"/><ellipse cx="16" cy="11" rx="2.6" ry="3.8"/><circle cx="16" cy="19" r="1.9"/>'],
    book: ['<rect x="4.5" y="6.5" width="18" height="14"/>', '<path d="M3 5h6a3 3 0 0 1 3 3v12a2.5 2.5 0 0 0-2.5-2.5H3zM21 5h-6a3 3 0 0 0-3 3v12a2.5 2.5 0 0 1 2.5-2.5H21z"/>'],
    plant: ['<path d="M8.5 15.5h10l-1.5 7h-7z"/>', '<path d="M7 14h10l-1.5 7h-7zM12 14V8.5M12 11C8 11 6 9 6 5.5c4 0 6 2 6 5.5zM12 8.5c0-3.5 2-5.5 6-5.5 0 3.5-2 5.5-6 5.5z"/>'],
    dot: ['<circle cx="13.5" cy="13.5" r="5"/>', '<circle cx="12" cy="12" r="5"/>'],
    drop: ['<path d="M13.5 5.5s5.5 6 5.5 10a5.5 5.5 0 0 1-11 0c0-4 5.5-10 5.5-10z"/>', '<path d="M12 4s5.5 6 5.5 10a5.5 5.5 0 0 1-11 0C6.5 10 12 4 12 4z"/>'],
    lift: ['<rect x="7.5" y="8.5" width="3" height="10"/><rect x="16.5" y="8.5" width="3" height="10"/>', '<path d="M3 9.5v5M21 9.5v5M6 7v10M18 7v10M6 12h12"/>'],
    bag: ['<rect x="4.5" y="13.5" width="18" height="8"/>', '<rect x="3" y="7" width="18" height="13"/><path d="M9 7V4h6v3M3 12.5h18"/>'],
    laptop: ['<rect x="6.5" y="6.5" width="14" height="10"/>', '<rect x="5" y="5" width="14" height="10"/><path d="M2.5 19h19"/>'],
    heart: ['<path d="M13.5 21.5s-8-4.8-8-10.3A4.2 4.2 0 0 1 13.5 9a4.2 4.2 0 0 1 8 2.2c0 5.5-8 10.3-8 10.3z"/>', '<path d="M12 20s-8-4.8-8-10.3A4.2 4.2 0 0 1 12 7.5a4.2 4.2 0 0 1 8 2.2C20 15.2 12 20 12 20z"/>']
  };
  // Emoji saved by draft 1 (or typed by a buyer) map onto our icons; anything else is shown as text.
  const FROM = { '☀️': 'sun', '☀': 'sun', '🌙': 'moon', '🔁': 'loop', '🚶': 'walk', '📖': 'book', '🪴': 'plant', '•': 'dot', '📍': 'pin', '💧': 'drop', '❤️': 'heart' };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function icon(name, cls) {
    const k = I[name] ? name : FROM[name];
    if (!k) return name ? `<span class="gt">${esc(name)}</span>` : '';
    return `<svg class="gi${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g class="gs">${I[k][0]}</g><g class="gl">${I[k][1]}</g></svg>`;
  }
  // Icons a buyer can pick for a routine or habit.
  icon.choices = ['sun', 'moon', 'loop', 'walk', 'book', 'plant', 'drop', 'heart', 'lift', 'bag', 'laptop', 'dot'];
  icon.has = n => !!(I[n] || FROM[n]);
  root.DPIcon = icon;
  if (typeof module !== 'undefined') module.exports = icon;
})(typeof window !== 'undefined' ? window : globalThis);
