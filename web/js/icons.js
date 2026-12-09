// Ikony liniowe z mockupu (stroke = currentColor).
const svg = (d, size = 24, sw = 2, extra = '') =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;

export const ICON = {
  // Zębatka (kształt jak Lucide „settings”), żeby nie myliła się ze słońcem od jasnego motywu.
  settings: (s = 24) => svg('<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"></path><circle cx="12" cy="12" r="3"></circle>', s),
  sync: (s = 16) => svg('<path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4"></path>', s),
  home: (s = 24) => svg('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"></path>', s),
  list: (s = 24) => svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"></path>', s),
  trend: (s = 24) => svg('<path d="M3 17l6-6 4 4 8-8M15 7h6v6"></path>', s),
  body: (s = 24) => svg('<circle cx="12" cy="4.5" r="2.5"></circle><path d="M5 9h14M12 9v6M8.5 21 12 15l3.5 6"></path>', s),
  chip: (s = 24) => svg('<rect x="6" y="6" width="12" height="12" rx="2"></rect><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"></path>', s),
  back: (s = 24) => svg('<path d="M19 12H5M11 6l-6 6 6 6"></path>', s),
  down: (s = 16) => svg('<path d="M12 5v14M6 13l6 6 6-6"></path>', s, 2.2),
  up: (s = 16) => svg('<path d="M12 19V5M6 11l6-6 6 6"></path>', s, 2.2),
  flat: (s = 16) => svg('<path d="M5 12h14"></path>', s, 2.2),
  wifiOff: (s = 22) => svg('<path d="M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.2-2.8M19 13a10 10 0 0 0-2.2-1.6M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 10.7 5M12 20h.01"></path>', s),
  okCircle: (s = 32) => svg('<circle cx="12" cy="12" r="9"></circle><path d="M8 12.5l3 3 5-6"></path>', s),
  help: (s = 32) => svg('<circle cx="12" cy="12" r="9"></circle><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01"></path>', s),
  info: (s = 22) => svg('<circle cx="12" cy="12" r="9"></circle><path d="M12 11v5M12 8h.01"></path>', s),
  pulse: (s = 22) => svg('<path d="M3 12h4l2-5 4 10 2-5h6"></path>', s),
  plus: (s = 20) => svg('<path d="M12 5v14M5 12h14"></path>', s),
  check: (s = 18) => svg('<path d="M5 12l5 5 9-10"></path>', s, 2.4),
  chevron: (s = 20) => svg('<path d="M9 6l6 6-6 6"></path>', s),
  scale: (s = 48) => svg('<rect x="3" y="3" width="18" height="18" rx="4"></rect><path d="M8 8.5a5 5 0 0 1 8 0L13 11"></path>', s, 1.5),
  upload: (s = 20) => svg('<path d="M12 15V3M7 8l5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"></path>', s),
  copy: (s = 18) => svg('<rect x="9" y="9" width="12" height="12" rx="2"></rect><path d="M5 15V5a2 2 0 0 1 2-2h10"></path>', s),
};
