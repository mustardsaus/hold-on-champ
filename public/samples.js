// Lorem ipsum days that fill the wall around the real ones. They are made here and never saved.
const LOREM = [
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
  "Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
  "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.",
  "Nisi ut aliquip ex ea commodo consequat.",
  "Duis aute irure dolor in reprehenderit in voluptate velit esse.",
  "Cillum dolore eu fugiat nulla pariatur.",
  "Excepteur sint occaecat cupidatat non proident.",
  "Sunt in culpa qui officia deserunt mollit anim id est laborum."
];
// The icons that roll past on a sample day's reel, drawn on a 24 by 24 grid.
const circle = (x, y, r) => `M${x + r} ${y}a${r} ${r} 0 1 1-${2 * r} 0 ${r} ${r} 0 0 1 ${2 * r} 0z`;
const ICONS = [
  "M3 8.500A1.500 1.500 0 0 1 4.500 7h3L9 4.500h6L16.500 7h3A1.500 1.500 0 0 1 21 8.500v9a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17.500z" + circle(12, 13, 3.5),
  "M4 5h16l-8 8.500zM12 13.500V20.500M8 20.500h8M6.400 7.500h11.200M15 5l2-3",
  "M4 11a8 6.500 0 0 1 16 0zM3.500 14.200c1.400 0 1.400 1.300 2.800 1.300s1.400-1.300 2.900-1.300 1.400 1.300 2.800 1.300 1.400-1.300 2.800-1.300 1.400 1.300 2.900 1.300 1.400-1.300 2.800-1.300M4.500 18h15a2.500 2.500 0 0 1-2.500 2.500H7A2.500 2.500 0 0 1 4.500 18zM9 8.300v.01M12.300 7.300v.01M15.300 8.600v.01",
  "M5 9.500h12v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM17 11h1.500a2.250 2.250 0 0 1 0 5H17M9 3.500c-1 1.200 1 2 0 3.200M13 3.500c-1 1.200 1 2 0 3.200",
  "M9 17.500v-12l10-2v12" + circle(6.5, 17.5, 2.5) + circle(16.5, 15.5, 2.5),
  "M3.500 6.500c5-3 12-3 17 0L12 21zM5 9.100c4.500-2.400 9.500-2.400 14 0" + circle(10, 12, 1.1) + circle(13.3, 14, 1.1),
  "M21 3 3 10.500l6.500 3zM21 3l-7 18-4.500-7.500",
  "M12 6.500C10 5 7 4.500 3.500 4.500V18c3.500 0 6.500.5 8.500 2 2-1.500 5-2 8.500-2V4.500C17 4.500 14 5 12 6.500zV20",
  "M12 14.500V8M12 9.500C12 6 9.500 4 6 4c0 3.500 2.500 5.500 6 5.500zM12 12c0-3 2-4.700 5.500-4.700 0 3-2.500 4.700-5.500 4.700zM6.500 14.500h11L16 21H8z",
  "M7 7.500h10a5 5 0 0 1 4.900 6l-.6 2.800a2.200 2.200 0 0 1-3.900.9L15.500 15h-7l-1.900 2.200a2.200 2.200 0 0 1-3.900-.9l-.6-2.800a5 5 0 0 1 4.900-6zM8 9.800v3M6.500 11.300h3M15.500 10.300v.01M17.500 12.300v.01",
  "M7 11a5 5 0 0 1 10 0zM7 11h10l-5 10z",
  circle(5.5, 16.5, 3.5) + circle(18.5, 16.5, 3.5) + "M5.500 16.500 9 9.500h6.800l2.700 7M9 9.500l3 7 3.800-7M5.500 16.500H12M7.500 9.500h3M15.800 9.500 14.800 6.500h2.700",
  circle(12, 12, 4) + "M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400"
];
const iconTile = n => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-24 -24 72 72" width="480" height="480"><path fill="#f1f1f1" d="M-24-24h72v72h-72z"/><path d="${ICONS[n % ICONS.length]}" fill="none" stroke="#111" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
function sampleDays(lastKey, addDays, dayNumber, mixed) {      // mixed: real days are there too, so no made-up ratings
  const out = new Map();
  for (let i = 1; i <= 52; i++) {
    const key = addDays(lastKey, -i), n = dayNumber(key);         // the day itself decides, so a box looks the same tomorrow
    if (n % 11 === 6) continue;
    const media = [{src: iconTile(n)}];
    if (n % 4 === 0) media.push({src: iconTile(n + 5)});
    out.set(key, {key, text: LOREM[n % 8] + " " + LOREM[(n + 3) % 8], rating: mixed ? null : n * 3 % 5, media, sample: true});
  }
  return out;
}
