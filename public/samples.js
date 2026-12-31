// Lorem ipsum days that show the effect while the diary is empty. They are made here and never saved.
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
const loremTile = n => {
  const w = LOREM[n % LOREM.length].replace(/[.,]/g, "").split(" "), at = n * 3 % (w.length - 2), shade = ["#ececec", "#dedede", "#d2d2d2", "#e6e6e6"][n % 4];
  const line = (t, y) => `<text x="36" y="${y}">${t}</text>`;
  return "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="480" height="480"><rect width="400" height="400" fill="${shade}"/><g font-family="Libre Baskerville,Baskerville,Georgia,serif" font-size="50" fill="#222">${line(w[at], 164)}${line(w[at + 1], 232)}${line(w[at + 2], 300)}</g></svg>`);
};
function sampleDays(lastKey, addDays) {
  const out = new Map();
  for (let i = 0; i < 52; i++) {
    if (i % 11 === 6) continue;
    const key = addDays(lastKey, -1 - i), media = [{src: loremTile(i)}];
    if (i % 4 === 0) media.push({src: loremTile(i + 5)});
    out.set(key, {key, text: LOREM[i % 8] + " " + LOREM[(i + 3) % 8], rating: i * 3 % 5, media, sample: true});
  }
  return out;
}
